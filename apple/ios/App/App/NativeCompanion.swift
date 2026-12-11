import SwiftUI
import UIKit
import WidgetKit
import CoreSpotlight
import AppIntents
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Companion: keeps the widgets, the Live Activity and Spotlight in step with the page
//
// Every number here is something the page already read for the signed-in
// person, with the page's session, from the same endpoints its screens use.
// The companion only stores the last reading and hands it to the system.

@MainActor
final class Companion: ObservableObject {
    static let shared = Companion()

    @Published private(set) var briefing: Briefing? = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)
    /// «المحاضرة التالية على شاشة القفل» (Live Activity). On unless the person turns it off.
    @Published var liveEnabled: Bool = UserDefaults.standard.object(forKey: "liveLecture") as? Bool ?? true {
        didSet { UserDefaults.standard.set(liveEnabled, forKey: "liveLecture"); syncLive() }
    }

    private var tick: Timer?
    private var signedOutWork: DispatchWorkItem?
    private var lastCollect: Date = .distantPast
    #if DEBUG
    private var previewLectures: [BriefLecture]?
    #endif

    // MARK: Messages from the page

    func receive(kind: String, _ dict: [String: Any]) {
        switch kind {
        case "briefing": takeBriefing(dict)
        case "signals": takeSignals(dict["signals"] as? [String: Any])
        case "index": takeIndex(dict)
        default: break
        }
    }

    func signedIn() {
        signedOutWork?.cancel()
        #if DEBUG
        if UserDefaults.standard.bool(forKey: "LivePreviewNow") {
            DispatchQueue.main.asyncAfter(deadline: .now() + 8) { Task { await self.previewSunday() } }
        }
        #endif
        if Date().timeIntervalSince(lastCollect) > 10 * 60 {
            lastCollect = Date()
            DispatchQueue.main.asyncAfter(deadline: .now() + 4) { ShellModel.shared.collect() }
        }
    }

    /// The page shows the sign-in screen and stays there: nothing of the last account remains outside the app.
    func maybeSignedOut() {
        signedOutWork?.cancel()
        let work = DispatchWorkItem { [weak self] in
            guard let self, !ShellModel.shared.signedIn, ShellModel.shared.pageReady else { return }
            self.forget()
        }
        signedOutWork = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 8, execute: work)
    }

    func becameActive() {
        if ShellModel.shared.signedIn { ShellModel.shared.brief() }
        syncLive()
    }

    private func forget() {
        briefing = nil
        ScheduleShared.remove(ScheduleShared.snapshotFile)
        ScheduleShared.remove(ScheduleShared.widgetFocusFile)
        ScheduleShared.remove(ScheduleShared.indexFile)
        ScheduleShared.remove(Destinations.file)
        CSSearchableIndex.default().deleteSearchableItems(withDomainIdentifiers: [SpotlightIndex.domain]) { _ in }
        KitSpotlight.clear(domain: SpotlightIndex.screensDomain)
        UIApplication.shared.shortcutItems = []   // the Home Screen quick actions are this role's screens: none for the next person
        ShellContinuity.shared.stop()
        WidgetCenter.shared.reloadAllTimelines()
        WatchLink.shared.signedOut()   // and the Apple Watch forgets the day too
        endLive()
        UserDefaults.standard.removeObject(forKey: LiveDismissal.key)   // «إخفاء لليوم» was the last person's choice
        lastCollect = .distantPast
    }

    /// Whose readings the stored briefing, search index and destinations are. A different person
    /// (or another role) on the same device starts clean: nothing of the last account stays behind.
    private static let accountKeyDefaults = "briefingAccount"

    private func switchAccountIfNeeded(_ account: String) {
        guard !account.isEmpty else { return }
        let known = UserDefaults.standard.string(forKey: Self.accountKeyDefaults)
        guard known != account else { return }
        UserDefaults.standard.set(account, forKey: Self.accountKeyDefaults)
        guard known != nil else { return }   // first reading on this install: nothing earlier to clear
        forget()
        UserDefaults.standard.set(account, forKey: Self.accountKeyDefaults)
        DispatchQueue.main.asyncAfter(deadline: .now() + 2) {
            ShellModel.shared.collect()
            ShellModel.shared.republishDestinations()
        }
    }

    private func takeBriefing(_ dict: [String: Any]) {
        switchAccountIfNeeded((dict["account"] as? String) ?? "")
        let rows = dict["today"] as? [[String: Any]] ?? []
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        let weekend = (dict["weekend"] as? Bool) ?? false
        let day = cal.startOfDay(for: Date())
        func at(_ raw: Any?) -> Date? {
            let parts = String(describing: raw ?? "").split(separator: ":").compactMap { Int($0) }
            guard parts.count >= 2 else { return nil }
            return cal.date(byAdding: .minute, value: parts[0] * 60 + parts[1], to: day)
        }
        let lectures: [BriefLecture] = rows.compactMap { r in
            guard let s = at(r["start"]), let e = at(r["end"]), e > s else { return nil }
            return BriefLecture(id: (r["id"] as? Int) ?? 0,
                                courseName: (r["courseName"] as? String) ?? "",
                                courseCode: (r["courseCode"] as? String) ?? "",
                                instructor: (r["instructor"] as? String) ?? "",
                                room: (r["room"] as? String) ?? "",
                                start: s, end: e)
        }.sorted { $0.start < $1.start }
        var next = Briefing(updatedAt: Date(),
                            termName: (dict["term"] as? String) ?? "",
                            weekend: weekend,
                            lectures: lectures,
                            conflicts: briefing?.conflicts, readiness: briefing?.readiness, headline: briefing?.headline)
        merge(dict["signals"] as? [String: Any], into: &next)
        store(next)
    }

    private func takeSignals(_ s: [String: Any]?) {
        guard var next = briefing else { return }
        merge(s, into: &next)
        if next != briefing { store(next) }
    }

    private func merge(_ s: [String: Any]?, into b: inout Briefing) {
        guard let s, (s["seen"] as? Bool) == true else { return }
        if let c = s["conflicts"] as? Int { b.conflicts = c }
        if let r = s["readiness"] as? Int { b.readiness = r }
        if let h = s["headline"] as? String, !h.isEmpty { b.headline = h }
    }

    private func store(_ b: Briefing) {
        var b = b
        #if DEBUG
        // Debug preview only: keep the coming Sunday's real lectures while the weekend reading is empty.
        if Self.previewLive, b.lectures.isEmpty, let kept = previewLectures { b.lectures = kept }
        #endif
        let changed = b.lectures != briefing?.lectures || b.conflicts != briefing?.conflicts
            || b.readiness != briefing?.readiness || b.weekend != briefing?.weekend
        withAnimation(UIAccessibility.isReduceMotionEnabled ? nil : .spring(response: 0.45, dampingFraction: 0.85)) { briefing = b }
        ScheduleShared.write(b, to: ScheduleShared.snapshotFile)
        if changed { WidgetCenter.shared.reloadAllTimelines() }
        WatchLink.shared.briefingStored(b)   // the Apple Watch shows the same reading
        syncLive()
        planTick()
    }

    /// While the app is open, «التالية» moves on at each start and end without asking the page again.
    private func planTick() {
        tick?.invalidate()
        guard let next = briefing?.changePoints.first(where: { $0 > Date() }) else { return }
        tick = Timer.scheduledTimer(withTimeInterval: max(1, next.timeIntervalSinceNow + 1), repeats: false) { _ in
            Task { @MainActor in
                Companion.shared.objectWillChange.send()
                Companion.shared.syncLive()
                Companion.shared.planTick()
            }
        }
    }

    // MARK: Live Activity

    func syncLive() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        #if DEBUG
        NSLog("[Live] sync enabled=%d auth=%d lectures=%d focus=%d", liveEnabled ? 1 : 0,
              ActivityAuthorizationInfo().areActivitiesEnabled ? 1 : 0, briefing?.lectures.count ?? -1,
              briefing?.focus(at: Date()) == nil ? 0 : 1)
        #endif
        // «إخفاء لليوم» on the activity: nothing returns to the Lock Screen until the next Kuwait day.
        let hiddenToday = LiveDismissal.isHidden(storedDay: UserDefaults.standard.string(forKey: LiveDismissal.key), at: Date())
        guard liveEnabled, !hiddenToday, ActivityAuthorizationInfo().areActivitiesEnabled,
              let b = briefing, let focus = b.focus(at: Date()),
              focus.running || focus.lecture.start.timeIntervalSinceNow < 3 * 3600 || Self.previewLive else {
            endLive()
            return
        }
        let l = focus.lecture
        let state = NextLectureAttributes.ContentState(
            courseName: l.courseName, courseCode: l.courseCode, room: l.room, instructor: l.instructor,
            start: l.start, end: l.end, after: b.lectures.filter { $0.start > l.start }.count)
        let content = ActivityContent(state: state, staleDate: l.end)
        let all = Activity<NextLectureAttributes>.activities
        // An ended or dismissed activity can linger in the list; it is never shown again, so start afresh.
        for gone in all where gone.activityState != .active {
            Task { await gone.end(nil, dismissalPolicy: .immediate) }
        }
        let running = all.filter { $0.activityState == .active }
        #if DEBUG
        NSLog("[Live] activities=%d active=%d", all.count, running.count)
        #endif
        if let current = running.first {
            for extra in running.dropFirst() { Task { await extra.end(nil, dismissalPolicy: .immediate) } }
            if current.content.state != state { Task { await current.update(content) } }
        } else {
            do {
                _ = try Activity.request(attributes: NextLectureAttributes(termName: b.termName), content: content, pushType: nil)
            } catch {
                NSLog("[Live] request failed: %@", String(describing: error))
            }
        }
        #endif
    }

    #if DEBUG
    /// Debug only (`-LivePreviewNow YES`), for reviewing the widgets and the Live Activity on a
    /// weekend, when /api/dashboard rightly has no rows: the real first lectures of the coming
    /// Sunday, read from GET /api/schedules with the page's session. Never in a release build.
    private func previewSunday() async {
        guard let web = ShellModel.shared.bridge.webView else { return }
        let js = """
        const r = await fetch('/api/schedules', {credentials:'include'}); if (!r.ok) return [];
        const rows = await r.json();
        return (Array.isArray(rows) ? rows : []).filter(x => x.fsunday)
          .sort((a, b) => String(a.fstarttime).localeCompare(String(b.fstarttime))).slice(0, 8)
          .map(x => ({ id: x.id || 0, course: String(x.AdCourseId || ''), instructor: String(x.AdInstructorId || ''),
                       start: String(x.fstarttime || ''), end: String(x.fendtime || ''),
                       room: [x.AdRoomCode, x.AdRoomHall].filter(Boolean).join(' · ') }));
        """
        guard let raw = try? await web.callAsyncJavaScript(js, contentWorld: .page) as? [[String: Any]], !raw.isEmpty else { return }
        let index = ScheduleShared.read([IndexedItem].self, from: ScheduleShared.indexFile) ?? []
        func name(_ kind: ScheduleItemKind, _ id: Any?) -> (String, String) {
            let key = "\(kind.rawValue):\(id ?? "")"
            let item = index.first { $0.key == key }
            return (item?.title ?? "", item?.subtitle ?? "")
        }
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        let sunday = cal.nextDate(after: Date(), matching: DateComponents(weekday: 1), matchingPolicy: .nextTime) ?? Date()
        func at(_ s: Any?) -> Date? {
            let p = String(describing: s ?? "").split(separator: ":").compactMap { Int($0) }
            guard p.count >= 2 else { return nil }
            return cal.date(byAdding: .minute, value: p[0] * 60 + p[1], to: sunday)
        }
        let lectures: [BriefLecture] = raw.compactMap { r in
            guard let s = at(r["start"]), let e = at(r["end"]), e > s else { return nil }
            let course = name(.course, r["course"])
            return BriefLecture(id: (r["id"] as? Int) ?? 0, courseName: course.0, courseCode: course.1,
                                instructor: name(.instructor, r["instructor"]).0, room: (r["room"] as? String) ?? "",
                                start: s, end: e)
        }
        guard !lectures.isEmpty else { return }
        var b = briefing ?? Briefing(updatedAt: Date(), termName: "", weekend: true, lectures: [], conflicts: nil, readiness: nil, headline: nil)
        b.lectures = lectures
        b.updatedAt = Date()
        previewLectures = lectures
        NSLog("[LivePreview] %d Sunday lectures, first %@", lectures.count, lectures[0].title)
        store(b)
        if #available(iOS 16.1, *) { WidgetGallery.renderIfAsked(from: b) }
    }
    #endif

    /// Debug only: show the Live Activity for the real next lecture even when it is more than three hours away.
    private static var previewLive: Bool {
        #if DEBUG
        return UserDefaults.standard.bool(forKey: "LivePreviewNow")
        #else
        return false
        #endif
    }

    func endLive() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        for a in Activity<NextLectureAttributes>.activities { Task { await a.end(nil, dismissalPolicy: .immediate) } }
        #endif
    }

    // MARK: Spotlight and Siri

    private func takeIndex(_ dict: [String: Any]) {
        func list(_ key: String, _ kind: ScheduleItemKind) -> [IndexedItem] {
            (dict[key] as? [[String: Any]] ?? []).compactMap { d in
                guard let id = d["id"] as? String, let title = d["title"] as? String, !title.isEmpty else { return nil }
                return IndexedItem(kind: kind, id: id, title: title, subtitle: (d["subtitle"] as? String) ?? "")
            }
        }
        let items = list("courses", .course) + list("instructors", .instructor) + list("rooms", .room)
        guard !items.isEmpty else { return }
        ScheduleShared.write(items, to: ScheduleShared.indexFile)
        SpotlightIndex.replace(with: items)
    }

    /// The destinations the page offers this role, for «افتح … في SCHEDULE».
    func saveDestinations(_ items: [ShellNavItem]) {
        let list = items.map { Destination(id: $0.id, title: $0.label) }
        ScheduleShared.write(list, to: Destinations.file)
        // The screens this role has, searchable by name («shell:<id>»). Replaced whole: the next role starts clean.
        KitSpotlight.replace(domain: SpotlightIndex.screensDomain, appName: "القرار الأكاديمي",
                             entries: items.map { KitSpotlight.Entry(id: $0.id, title: $0.label, detail: "القرار الأكاديمي", keywords: [$0.label, "الجدول", "SCHEDULE"]) })
        // Home Screen quick actions: the role's first screens (the dock first), each only opens its destination.
        let primary = ShellModel.shared.tabs + items.filter { item in !ShellModel.shared.tabs.contains { $0.id == item.id } }
        UIApplication.shared.shortcutItems = primary.prefix(4).map {
            UIApplicationShortcutItem(type: NativeEntry.shortcutType, localizedTitle: $0.label, localizedSubtitle: nil,
                                      icon: UIApplicationShortcutIcon(systemImageName: ShellSymbols.symbol(for: $0.id)),
                                      userInfo: ["id": $0.id as NSString])
        }
        if #available(iOS 16.4, *) { ScheduleShortcuts.updateAppShortcutParameters() }
    }
}

// MARK: - Spotlight

enum ScheduleItemKind: String, Codable, CaseIterable {
    case course, instructor, room
    var noun: String {
        switch self {
        case .course: return "مقرر"
        case .instructor: return "أستاذ"
        case .room: return "قاعة"
        }
    }
    var symbol: String {
        switch self {
        case .course: return "book.closed"
        case .instructor: return "person"
        case .room: return "door.left.hand.open"
        }
    }
}

struct IndexedItem: Codable, Hashable {
    let kind: ScheduleItemKind
    let id: String
    let title: String
    let subtitle: String
    var key: String { "\(kind.rawValue):\(id)" }
}

enum SpotlightIndex {
    static let domain = "schedule.directory"
    /// The role's own screens (see Companion.saveDestinations): one vocabulary with the other apps («shell:<id>»).
    static let screensDomain = "shell.destinations"

    static func replace(with items: [IndexedItem]) {
        // Courses and rooms only: a person's name (an instructor) is never put in the system-wide index.
        // The in-app search and the Shortcuts «ابحث في SCHEDULE» still find instructors from the stored list.
        let searchable: [CSSearchableItem] = items.filter { $0.kind != .instructor }.map { item in
            let a = CSSearchableItemAttributeSet(contentType: .text)
            a.title = item.title
            a.contentDescription = [item.kind.noun, item.subtitle].filter { !$0.isEmpty }.joined(separator: " · ")
            a.keywords = [item.kind.noun, item.subtitle, "القرار الأكاديمي", "SCHEDULE", "الجدول"].filter { !$0.isEmpty }
            let searchableItem = CSSearchableItem(uniqueIdentifier: item.key, domainIdentifier: domain, attributeSet: a)
            searchableItem.expirationDate = Date().addingTimeInterval(14 * 24 * 3600)
            // iOS 18: the result is also the Shortcuts entity, so Spotlight offers «ابحث في SCHEDULE» on it.
            if #available(iOS 18.0, *) { searchableItem.associateAppEntity(ScheduleItemEntity(item), priority: 0) }
            return searchableItem
        }
        let index = CSSearchableIndex.default()
        index.deleteSearchableItems(withDomainIdentifiers: [domain]) { _ in
            index.indexSearchableItems(searchable) { _ in }
        }
    }

    /// A Spotlight result was opened: search the web for it, as a person would.
    @MainActor
    static func open(_ identifier: String) -> Bool {
        let items = ScheduleShared.read([IndexedItem].self, from: ScheduleShared.indexFile) ?? []
        guard let item = items.first(where: { $0.key == identifier }) else { return false }
        ShellModel.shared.search(for: item.title)
        return true
    }
}

// MARK: - App Intents (Siri, Shortcuts, Spotlight actions)

struct Destination: Codable, Hashable { let id: String; let title: String }
enum Destinations { static let file = "destinations.json" }

@available(iOS 16.0, *)
struct ScreenEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "شاشة"
    static var defaultQuery = ScreenQuery()
    let id: String
    let title: String
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(title)") }
}

@available(iOS 16.0, *)
struct ScreenQuery: EntityStringQuery {
    private var all: [ScreenEntity] {
        (ScheduleShared.read([Destination].self, from: Destinations.file) ?? []).map { ScreenEntity(id: $0.id, title: $0.title) }
    }
    func entities(for identifiers: [String]) async throws -> [ScreenEntity] { all.filter { identifiers.contains($0.id) } }
    func suggestedEntities() async throws -> [ScreenEntity] { all }
    func entities(matching string: String) async throws -> [ScreenEntity] {
        all.filter { $0.title.localizedCaseInsensitiveContains(string) }
    }
}

@available(iOS 16.0, *)
struct ScheduleItemEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "عنصر في الجدول"
    static var defaultQuery = ScheduleItemQuery()
    let id: String
    let title: String
    let subtitle: String
    let kind: ScheduleItemKind
    var displayRepresentation: DisplayRepresentation {
        DisplayRepresentation(title: "\(title)",
                              subtitle: "\([kind.noun, subtitle].filter { !$0.isEmpty }.joined(separator: " · "))",
                              image: .init(systemName: kind.symbol))
    }
    init(_ item: IndexedItem) { id = item.key; title = item.title; subtitle = item.subtitle; kind = item.kind }
}

@available(iOS 16.0, *)
struct ScheduleItemQuery: EntityStringQuery {
    private var all: [IndexedItem] { ScheduleShared.read([IndexedItem].self, from: ScheduleShared.indexFile) ?? [] }
    func entities(for identifiers: [String]) async throws -> [ScheduleItemEntity] {
        let wanted = Set(identifiers)
        return all.filter { wanted.contains($0.key) }.map(ScheduleItemEntity.init)
    }
    func suggestedEntities() async throws -> [ScheduleItemEntity] { [] }
    func entities(matching string: String) async throws -> [ScheduleItemEntity] {
        let q = string.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return [] }
        return all.filter { $0.title.localizedCaseInsensitiveContains(q) || $0.subtitle.localizedCaseInsensitiveContains(q) }
            .prefix(30).map(ScheduleItemEntity.init)
    }
}

@available(iOS 16.0, *)
struct NextLectureIntent: AppIntent {
    static var title: LocalizedStringResource = "المحاضرة التالية"
    static var description = IntentDescription("تقول محاضرة اليوم التالية كما تعرضها لوحة القرار الأكاديمي.")
    /// The answer names a course and a room: on a locked device Siri and Shortcuts ask to unlock first.
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    /// Silent: returns the line as a value plus the visual card; nothing is spoken.
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ShowsSnippetView {
        let b = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)
        let now = Date()
        return .result(value: BriefingText.next(b, at: now), view: NextLectureSnippet(briefing: b, now: now))
    }
}

@available(iOS 16.0, *)
struct ReadinessIntent: AppIntent {
    static var title: LocalizedStringResource = "جاهزية الجدول"
    static var description = IntentDescription("نسبة الجاهزية والتعارضات الحرجة كما تعرضها اللوحة الرئيسية.")
    /// Institution figures of the signed-in person: not shown on a locked device.
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    /// Silent: a value and the same card, no spoken dialog.
    func perform() async throws -> some IntentResult & ReturnsValue<String> & ShowsSnippetView {
        let now = Date()
        guard let b = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile) else {
            return .result(value: "افتح القرار الأكاديمي مرةً وسجّل الدخول أولاً.", view: IntentCard(briefing: nil, now: now))
        }
        guard let r = b.readiness else {
            return .result(value: b.headline ?? "اللوحة لا تعرض الجاهزية لهذه الصفة.", view: IntentCard(briefing: b, now: now))
        }
        return .result(value: "الجاهزية \(r)٪، و\(ArabicText.conflicts(b.conflicts ?? 0)).", view: IntentCard(briefing: b, now: now))
    }
}

@available(iOS 16.0, *)
struct OpenScreenIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح شاشة في القرار الأكاديمي"
    static var description = IntentDescription("تفتح أي شاشة تتيحها صفتك في التطبيق.")
    @available(iOS, introduced: 16.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    /// Optional: without a screen it opens the home screen.
    @Parameter(title: "الشاشة") var screen: ScreenEntity?

    static var parameterSummary: some ParameterSummary { Summary("افتح \(\.$screen)") }

    func perform() async throws -> some IntentResult {
        let id = screen?.id ?? "dashboard"
        await MainActor.run { ShellModel.shared.open(id) }
        return .result()
    }
}

@available(iOS 16.0, *)
struct FindInScheduleIntent: AppIntent {
    static var title: LocalizedStringResource = "ابحث في القرار الأكاديمي"
    static var description = IntentDescription("تفتح البحث الشامل على مقرر أو أستاذ أو قاعة.")
    @available(iOS, introduced: 16.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    /// Optional: without an item it opens the search itself.
    @Parameter(title: "العنصر") var item: ScheduleItemEntity?

    static var parameterSummary: some ParameterSummary { Summary("ابحث عن \(\.$item)") }

    func perform() async throws -> some IntentResult {
        let title = item?.title
        await MainActor.run {
            if let title { ShellModel.shared.search(for: title) } else { ShellModel.shared.openSearch() }
        }
        return .result()
    }
}

/// One of today's lectures, from the home screen's last reading (no instructor names: the list can be a
/// whole department's for some roles, and a person's name never leaves the app through Shortcuts).
@available(iOS 16.0, *)
struct LectureEntity: AppEntity {
    static var typeDisplayRepresentation: TypeDisplayRepresentation = "محاضرة اليوم"
    static var defaultQuery = LectureQuery()

    let id: String
    @Property(title: "المقرر") var course: String
    @Property(title: "رمز المقرر") var code: String
    @Property(title: "القاعة") var room: String
    @Property(title: "تبدأ") var start: Date
    @Property(title: "تنتهي") var end: Date

    init(_ l: BriefLecture) {
        id = l.key
        course = l.title
        code = l.courseCode
        room = l.room
        start = l.start
        end = l.end
    }

    var displayRepresentation: DisplayRepresentation {
        let time = "\(ArabicText.clock(start)) – \(ArabicText.clock(end))"
        return DisplayRepresentation(title: "\(course)",
                                     subtitle: "\([time, room].filter { !$0.isEmpty }.joined(separator: " · "))",
                                     image: .init(systemName: "book.closed"))
    }
}

@available(iOS 16.0, *)
struct LectureQuery: EntityQuery {
    private var today: [BriefLecture] { ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)?.today(at: Date()).ordered ?? [] }
    func entities(for identifiers: [String]) async throws -> [LectureEntity] {
        let wanted = Set(identifiers)
        return today.filter { wanted.contains($0.key) }.map(LectureEntity.init)
    }
    func suggestedEntities() async throws -> [LectureEntity] { today.map(LectureEntity.init) }
}

/// «جدول اليوم»: today's lectures as a card and as values for Shortcuts. Silent, read-only.
@available(iOS 16.0, *)
struct TodayLecturesIntent: AppIntent {
    static var title: LocalizedStringResource = "جدول اليوم"
    static var description = IntentDescription("محاضرات اليوم كما تعرضها لوحة القرار الأكاديمي، مع ما بقي منها.")
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    func perform() async throws -> some IntentResult & ReturnsValue<[LectureEntity]> & ShowsSnippetView {
        let now = Date()
        let b = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)?.today(at: now)
        return .result(value: (b?.ordered ?? []).map(LectureEntity.init), view: DaySnippet(briefing: b, now: now))
    }
}

@available(iOS 16.0, *)
struct ScheduleShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: NextLectureIntent(), phrases: [
            "My next lecture in \(.applicationName)",
            "What's my next class in \(.applicationName)",
            "Next lecture in \(.applicationName)",
            "\(.applicationName) next lecture",
        ], shortTitle: "محاضرتي القادمة", systemImageName: "clock")
        AppShortcut(intent: TodayLecturesIntent(), phrases: [
            "Today's schedule in \(.applicationName)",
            "Today's lectures in \(.applicationName)",
        ], shortTitle: "جدول اليوم", systemImageName: "calendar.day.timeline.left")
        AppShortcut(intent: OpenTodayScheduleIntent(), phrases: [
            "Open today's timetable in \(.applicationName)",
            "Open my timetable in \(.applicationName)",
        ], shortTitle: "افتح جدول اليوم", systemImageName: "calendar")
        AppShortcut(intent: OpenScheduleChangesIntent(), phrases: [
            "Open schedule changes in \(.applicationName)",
            "Open approvals in \(.applicationName)",
        ], shortTitle: "تغييرات الجدول", systemImageName: "arrow.triangle.2.circlepath")
        AppShortcut(intent: ReadinessIntent(), phrases: [
            "Schedule readiness in \(.applicationName)",
            "How many conflicts in \(.applicationName)",
        ], shortTitle: "جاهزية الجدول", systemImageName: "checkmark.shield")
        AppShortcut(intent: OpenScreenIntent(), phrases: [
            "Open \(\.$screen) in \(.applicationName)",
            "Open a screen in \(.applicationName)",
        ], shortTitle: "افتح شاشة", systemImageName: "rectangle.stack")
        AppShortcut(intent: FindInScheduleIntent(), phrases: [
            "Search \(.applicationName)",
        ], shortTitle: "ابحث في الجدول", systemImageName: "magnifyingglass")
    }
}

/// What Siri shows under its answer: the same card as the widget.
struct IntentCard: View {
    let briefing: Briefing?
    let now: Date
    var body: some View {
        TodayCard(briefing: briefing, now: now, compact: true)
            .padding(12)
            .environment(\.layoutDirection, .rightToLeft)
    }
}

/// «محاضرتي القادمة»: the lecture with its clock — a countdown before it, a bar through it — its room
/// and what follows. Drawn silently under Siri / in Shortcuts; nothing is spoken.
struct NextLectureSnippet: View {
    let briefing: Briefing?
    let now: Date

    var body: some View {
        Group {
            if let b = briefing, let f = b.focus(at: now) {
                VStack(alignment: .leading, spacing: 10) {
                    HStack {
                        Label(f.running ? "الجارية الآن" : "محاضرتي القادمة",
                              systemImage: f.running ? "dot.radiowaves.left.and.right" : "clock")
                            .font(.caption.weight(.bold)).foregroundStyle(Brand.gold)
                        Spacer()
                        Text("القرار الأكاديمي").font(.caption2.weight(.heavy)).foregroundStyle(.white.opacity(0.45))
                    }
                    HStack(alignment: .center, spacing: 12) {
                        VStack(alignment: .leading, spacing: 4) {
                            Text(f.lecture.title)
                                .font(.system(.title3, design: .rounded).weight(.bold))
                                .foregroundStyle(.white).lineLimit(2)
                            if !f.lecture.courseCode.isEmpty, !f.lecture.courseName.isEmpty {
                                Text(f.lecture.courseCode).font(.footnote.weight(.medium)).foregroundStyle(.white.opacity(0.7))
                            }
                        }
                        Spacer(minLength: 0)
                        VStack(alignment: .trailing, spacing: 2) {
                            Text(timerInterval: f.running ? f.lecture.start...f.lecture.end : min(now, f.lecture.start)...f.lecture.start,
                                 countsDown: true)
                                .font(.system(size: 30, weight: .heavy, design: .rounded).monospacedDigit())
                                .foregroundStyle(Brand.gold)
                                .multilineTextAlignment(.trailing)
                                .environment(\.layoutDirection, .leftToRight)
                                .frame(maxWidth: 130)
                            Text(f.running ? "حتى \(ArabicText.clock(f.lecture.end))" : "تبدأ \(ArabicText.when(f.lecture.start, now: now))")
                                .font(.caption2.weight(.semibold)).foregroundStyle(.white.opacity(0.7))
                        }
                    }
                    if #available(iOS 16.1, *) { LectureBar(start: f.lecture.start, end: f.lecture.end) }
                    HStack(spacing: 10) {
                        if !f.lecture.room.isEmpty {
                            Label(f.lecture.room, systemImage: "mappin.and.ellipse")
                                .padding(.horizontal, 8).padding(.vertical, 4)
                                .background(Capsule().fill(Brand.jade.opacity(0.22)))
                        }
                        Text("\(ArabicText.clock(f.lecture.start)) – \(ArabicText.clock(f.lecture.end))")
                            .monospacedDigit().environment(\.layoutDirection, .leftToRight)
                        Spacer(minLength: 0)
                        let after = b.lectures.filter { $0.start > f.lecture.start }.count
                        if after > 0 { Text("وبعدها \(ArabicText.lectures(after))") }
                    }
                    .font(.caption.weight(.medium))
                    .foregroundStyle(.white.opacity(0.8))
                }
                .padding(16)
                .background(snippetField)
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
                .accessibilityElement(children: .combine)
            } else {
                TodayCard(briefing: briefing, now: now, compact: true)
            }
        }
        .padding(12)
        .environment(\.layoutDirection, .rightToLeft)
    }
}

/// «جدول اليوم»: the day as a column of stations — done, running, still to come.
struct DaySnippet: View {
    let briefing: Briefing?
    let now: Date

    var body: some View {
        Group {
            if let b = briefing?.today(at: now), !b.lectures.isEmpty {
                VStack(alignment: .leading, spacing: 8) {
                    HStack {
                        Label("جدول اليوم", systemImage: "calendar.day.timeline.left")
                            .font(.caption.weight(.bold)).foregroundStyle(Brand.gold)
                        Spacer()
                        Text(BriefingText.day(b, at: now)).font(.caption2.weight(.semibold)).foregroundStyle(.white.opacity(0.7))
                    }
                    ForEach(b.ordered.prefix(8), id: \.key) { l in
                        let phase = l.phase(at: now)
                        HStack(spacing: 10) {
                            Image(systemName: phase == .done ? "checkmark.circle.fill" : (phase == .running ? "largecircle.fill.circle" : "circle"))
                                .foregroundStyle(phase == .done ? Color.white.opacity(0.4) : (phase == .running ? Brand.jade : Brand.gold))
                            Text(ArabicText.clock(l.start))
                                .font(.system(.footnote, design: .rounded).weight(.bold).monospacedDigit())
                                .foregroundStyle(phase == .done ? Color.white.opacity(0.45) : Brand.gold)
                                .environment(\.layoutDirection, .leftToRight)
                            Text(l.title).font(.subheadline.weight(phase == .running ? .bold : .semibold))
                                .foregroundStyle(.white.opacity(phase == .done ? 0.55 : 1)).lineLimit(1)
                            Spacer(minLength: 4)
                            if !l.room.isEmpty {
                                Text(l.room).font(.caption).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
                            }
                        }
                    }
                    if b.lectures.count > 8 {
                        Text("و\(ArabicText.lectures(b.lectures.count - 8)) أخرى").font(.caption2).foregroundStyle(.white.opacity(0.6))
                    }
                }
                .padding(16)
                .background(snippetField)
                .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
            } else {
                TodayCard(briefing: briefing, now: now, compact: true)
            }
        }
        .padding(12)
        .environment(\.layoutDirection, .rightToLeft)
    }
}

private var snippetField: some View {
    ZStack {
        Brand.field
        RadialGradient(colors: [Brand.jade.opacity(0.35), .clear], center: .topTrailing, startRadius: 4, endRadius: 240)
        RadialGradient(colors: [Brand.gold.opacity(0.14), .clear], center: .bottomLeading, startRadius: 2, endRadius: 200)
    }
}

// MARK: - Today card (native, at the top of «المزيد» and the sidebar)

struct TodayCard: View {
    let briefing: Briefing?
    var now: Date = Date()
    var compact = false
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let focus = briefing?.focus(at: now)
        // Very large text: one column, the gauge or countdown under the words (rule ق17).
        let layout = typeSize > .xxxLarge
            ? AnyLayout(VStackLayout(alignment: .leading, spacing: 12))
            : AnyLayout(HStackLayout(alignment: .center, spacing: 14))
        layout {
            VStack(alignment: .leading, spacing: 6) {
                Label(focus == nil ? "اليوم" : (focus!.running ? "الجارية الآن" : "التالية"),
                      systemImage: focus?.running == true ? "dot.radiowaves.left.and.right" : "clock")
                    .font(.caption.weight(.bold))
                    .foregroundStyle(Brand.gold)
                if let focus {
                    Text(focus.lecture.title)
                        .font(.system(.headline, design: .rounded).weight(.bold))
                        .foregroundStyle(.white)
                        .lineLimit(2)
                    HStack(spacing: 8) {
                        Text(focus.running ? "حتى \(ArabicText.clock(focus.lecture.end))" : ArabicText.when(focus.lecture.start, now: now))
                            .monospacedDigit()
                        if !focus.lecture.room.isEmpty {
                            Text("·")
                            Text(focus.lecture.room).lineLimit(1)
                        }
                    }
                    .font(.footnote.weight(.medium))
                    .foregroundStyle(.white.opacity(0.78))
                } else {
                    Text(briefing == nil ? "تظهر هنا محاضرتك التالية" : (briefing!.weekend ? "عطلة نهاية الأسبوع" : "لا محاضرات باقية اليوم"))
                        .font(.system(.headline, design: .rounded).weight(.bold))
                        .foregroundStyle(.white)
                    if let h = briefing?.headline {
                        Text(h).font(.footnote).foregroundStyle(.white.opacity(0.75)).lineLimit(2)
                    }
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            if let r = briefing?.readiness {
                MiniGauge(value: r, conflicts: briefing?.conflicts ?? 0)
            } else if let focus, !focus.running, focus.lecture.start.timeIntervalSince(now) < 3 * 3600 {
                Text(timerInterval: now...focus.lecture.start, countsDown: true)
                    .font(.system(.title2, design: .rounded).weight(.heavy).monospacedDigit())
                    .foregroundStyle(Brand.gold)
                    .environment(\.layoutDirection, .leftToRight)
                    .frame(maxWidth: 110)
            }
        }
        .padding(compact ? 14 : 16)
        .background(
            ZStack {
                Brand.field
                RadialGradient(colors: [Brand.jade.opacity(0.35), .clear], center: .topTrailing, startRadius: 4, endRadius: 240)
            }
        )
        .clipShape(RoundedRectangle(cornerRadius: 20, style: .continuous))
        .overlay(RoundedRectangle(cornerRadius: 20, style: .continuous).strokeBorder(Brand.gold.opacity(0.22), lineWidth: 1))
        .accessibilityElement(children: .combine)
    }
}

private struct MiniGauge: View {
    let value: Int
    let conflicts: Int
    @State private var shown: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    var body: some View {
        VStack(spacing: 4) {
            ZStack {
                Circle().stroke(Brand.jade.opacity(0.25), lineWidth: 6)
                Circle()
                    .trim(from: 0, to: shown)
                    .stroke(AngularGradient(colors: [Brand.jade, Brand.gold, Brand.jade], center: .center),
                            style: StrokeStyle(lineWidth: 6, lineCap: .round))
                    .rotationEffect(.degrees(-90))
                Text("\(value)")
                    .font(.system(.callout, design: .rounded).weight(.heavy).monospacedDigit())
                    .foregroundStyle(.white)
                    .contentTransition(.numericText())
            }
            .frame(width: 50, height: 50)
            HStack(spacing: 3) {
                Circle().fill(conflicts > 0 ? Brand.warning : Brand.jade).frame(width: 6, height: 6)
                Text(conflicts > 0 ? "\(conflicts) حرجة" : "سليم")
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(.white.opacity(0.85))
            }
        }
        .onAppear { withAnimation(reduceMotion ? nil : .spring(response: 0.9, dampingFraction: 0.8).delay(0.15)) { shown = CGFloat(value) / 100 } }
        .onChange(of: value) { v in withAnimation(reduceMotion ? nil : .spring(response: 0.6, dampingFraction: 0.85)) { shown = CGFloat(v) / 100 } }
        .accessibilityLabel("الجاهزية \(value) بالمئة، \(ArabicText.conflicts(conflicts))")
    }
}

// MARK: - Launch curtain: the OS launch frame, held until the page has drawn

/// The same flat frame the OS already shows from LaunchScreen.storyboard, so the only splash the person sees is the
/// one that is already there: no re-drawn mark, nothing animated, nothing that can move with Reduce Motion on.
/// The picture sits INSIDE a layout-neutral frame, so the curtain never makes the ZStack wider than the window.
struct LaunchCurtain: View {
    var body: some View {
        Color("ShellBackground")
            .overlay { Image("Splash").resizable().scaledToFill() }
            .clipped()
            .ignoresSafeArea()
            .accessibilityHidden(true)
    }
}

// MARK: - Debug-only widget gallery
//
// `-LivePreviewNow YES -WidgetGallery YES` draws the real widget, Live Activity and
// Dynamic Island views (the same code the extension runs) into PNG boards under
// Documents/gallery, for reviewing them in light and dark without a device. The
// coming Sunday's real lectures are moved in time so one is about to start and one
// is running. Never compiled into a release build.
#if DEBUG
import WidgetKit

@available(iOS 16.1, *)
@MainActor
enum WidgetGallery {
    static func renderIfAsked(from b: Briefing) {
        guard UserDefaults.standard.bool(forKey: "WidgetGallery"), let first = b.lectures.map(\.start).min() else { return }
        let dir = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("gallery")
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)

        func moved(_ offset: TimeInterval) -> Briefing {
            var c = b
            let d = Date().addingTimeInterval(offset).timeIntervalSince(first)
            c.lectures = b.lectures.map {
                BriefLecture(id: $0.id, courseName: $0.courseName, courseCode: $0.courseCode, instructor: $0.instructor,
                             room: $0.room, start: $0.start.addingTimeInterval(d), end: $0.end.addingTimeInterval(d))
            }
            c.weekend = false
            return c
        }
        let soon = moved(42 * 60), now = moved(-25 * 60)
        var weekend = b
        weekend.lectures = []
        weekend.weekend = true

        func state(_ x: Briefing) -> NextLectureAttributes.ContentState {
            let f = x.focus(at: Date())!.lecture
            return .init(courseName: f.courseName, courseCode: f.courseCode, room: f.room, instructor: f.instructor,
                         start: f.start, end: f.end, after: x.lectures.filter { $0.start > f.start }.count)
        }

        for scheme in [ColorScheme.light, .dark] {
            let tag = scheme == .light ? "light" : "dark"
            save(Board(scheme: scheme, title: "الشاشة الرئيسية") {
                HStack(spacing: 18) {
                    Tile("التالية · صغير") { Home(w: 170) { NextLectureView(entry: .init(date: Date(), briefing: soon), familyOverride: .systemSmall) } }
                    Tile("الجاهزية · صغير") { Home(w: 170) { ReadinessView(entry: .init(date: Date(), briefing: b), familyOverride: .systemSmall) } }
                }
                Tile("المحاضرة الجارية · متوسط") { Home(w: 358) { NextLectureView(entry: .init(date: Date(), briefing: now), familyOverride: .systemMedium) } }
                HStack(spacing: 18) {
                    Tile("نهاية الأسبوع") { Home(w: 170) { NextLectureView(entry: .init(date: Date(), briefing: weekend), familyOverride: .systemSmall) } }
                    Tile("قبل أول فتح") { Home(w: 170) { NextLectureView(entry: .init(date: Date(), briefing: nil), familyOverride: .systemSmall) } }
                }
            }, "home-\(tag)", dir)

            save(Board(scheme: scheme, title: "شاشة القفل والجزيرة") {
                Tile("Live Activity · قبل البدء") { Card { LockScreenLecture(state: state(soon), term: b.termName) } }
                Tile("Live Activity · أثناء المحاضرة") { Card { LockScreenLecture(state: state(now), term: b.termName) } }
                Tile("الجزيرة · مختصرة") { CompactIsland(state: state(soon)) }
                Tile("الجزيرة · موسّعة") { ExpandedIsland(state: state(now)) }
                Tile("ودجات شاشة القفل") {
                    HStack(spacing: 12) {
                        Accessory(w: 72, h: 72, round: true) { ReadinessView(entry: .init(date: Date(), briefing: b), familyOverride: .accessoryCircular) }
                        Accessory(w: 72, h: 72, round: true) { NextLectureView(entry: .init(date: Date(), briefing: soon), familyOverride: .accessoryCircular) }
                        Accessory(w: 170, h: 72, round: false) { NextLectureView(entry: .init(date: Date(), briefing: soon), familyOverride: .accessoryRectangular) }
                    }
                }
                Tile("سطر فوق الساعة") {
                    NextLectureView(entry: .init(date: Date(), briefing: soon), familyOverride: .accessoryInline)
                        .font(.system(size: 15, weight: .semibold)).foregroundStyle(.white)
                        .padding(.horizontal, 16).padding(.vertical, 8)
                        .background(Capsule().fill(.black.opacity(0.35)))
                }
            }, "lock-\(tag)", dir)
        }
        NSLog("[Gallery] wrote boards to %@", dir.path)
    }

    private static func save<V: View>(_ view: V, _ name: String, _ dir: URL) {
        let r = ImageRenderer(content: view)
        r.scale = 2
        r.proposedSize = .init(width: 420, height: nil)
        guard let data = r.uiImage?.pngData() else { NSLog("[Gallery] could not draw %@", name); return }
        do { try data.write(to: dir.appendingPathComponent("\(name).png")) } catch { NSLog("[Gallery] %@: %@", name, String(describing: error)) }
    }
}

@available(iOS 16.1, *)
private struct Board<Content: View>: View {
    let scheme: ColorScheme
    let title: String
    @ViewBuilder let content: Content
    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            Text(title).font(.system(size: 20, weight: .heavy, design: .rounded))
                .foregroundStyle(scheme == .dark ? .white : Brand.deep)
            content
        }
        .padding(20)
        .frame(width: 420, alignment: .leading)
        .background(
            ZStack {
                LinearGradient(colors: scheme == .dark
                               ? [Color(red: 0.10, green: 0.12, blue: 0.13), Color(red: 0.03, green: 0.05, blue: 0.06)]
                               : [Color(red: 0.93, green: 0.92, blue: 0.88), Color(red: 0.80, green: 0.86, blue: 0.83)],
                               startPoint: .top, endPoint: .bottom)
                RadialGradient(colors: [Brand.brass.opacity(scheme == .dark ? 0.22 : 0.18), .clear], center: .topLeading, startRadius: 0, endRadius: 360)
            }
        )
        .environment(\.colorScheme, scheme)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.stillRendering, true)
    }
}

@available(iOS 16.1, *)
private struct Tile<Content: View>: View {
    let label: String
    @ViewBuilder let content: Content
    init(_ label: String, @ViewBuilder content: () -> Content) { self.label = label; self.content = content() }
    @Environment(\.colorScheme) private var scheme
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Text(label).font(.system(size: 11, weight: .semibold)).foregroundStyle(scheme == .dark ? .white.opacity(0.6) : .black.opacity(0.5))
            content
        }
    }
}

@available(iOS 16.1, *)
private struct Home<Content: View>: View {
    let w: CGFloat
    @ViewBuilder let content: Content
    var body: some View {
        content
            .padding(16)
            .frame(width: w, height: 170)
            .background(BrandField())
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .shadow(color: .black.opacity(0.25), radius: 10, y: 5)
    }
}

@available(iOS 16.1, *)
private struct Card<Content: View>: View {
    @ViewBuilder let content: Content
    var body: some View {
        content
            .frame(width: 376)
            .clipShape(RoundedRectangle(cornerRadius: 24, style: .continuous))
            .shadow(color: .black.opacity(0.25), radius: 10, y: 5)
            .environment(\.layoutDirection, .rightToLeft)
    }
}

@available(iOS 16.1, *)
private struct Accessory<Content: View>: View {
    let w: CGFloat, h: CGFloat, round: Bool
    @ViewBuilder let content: Content
    var body: some View {
        content
            .foregroundStyle(.white)
            .padding(round ? 6 : 10)
            .frame(width: w, height: h)
            .background(round ? AnyShape(Circle()).fill(.black.opacity(0.35)) : AnyShape(RoundedRectangle(cornerRadius: 14)).fill(.black.opacity(0.35)))
            .environment(\.colorScheme, .dark)
    }
}

@available(iOS 16.1, *)
private struct CompactIsland: View {
    let state: NextLectureAttributes.ContentState
    var body: some View {
        HStack(spacing: 0) {
            Image(systemName: "book.closed.fill").foregroundStyle(Brand.gold).padding(.leading, 14)
            Spacer(minLength: 126)
            IslandTimer(state: state)
                .font(.system(.caption, design: .rounded).weight(.bold).monospacedDigit())
                .frame(maxWidth: 52).padding(.trailing, 14)
        }
        .frame(width: 250, height: 37)
        .background(Capsule().fill(.black))
        .environment(\.colorScheme, .dark)
        .environment(\.layoutDirection, .leftToRight)
    }
}

@available(iOS 16.1, *)
private struct ExpandedIsland: View {
    let state: NextLectureAttributes.ContentState
    var body: some View {
        VStack(spacing: 10) {
            HStack(alignment: .top) {
                IslandLeading(state: state)
                Spacer()
                IslandCenter(state: state).padding(.top, 2)
                Spacer()
                IslandTrailing(state: state)
            }
            IslandBottom(state: state)
        }
        .foregroundStyle(.white)
        .padding(.horizontal, 18).padding(.vertical, 16)
        .frame(width: 376)
        .background(RoundedRectangle(cornerRadius: 44, style: .continuous).fill(.black))
        .environment(\.colorScheme, .dark)
        .environment(\.layoutDirection, .leftToRight)
    }
}
#endif

@available(iOS 18.0, *)
extension ScheduleItemEntity: IndexedEntity {}
