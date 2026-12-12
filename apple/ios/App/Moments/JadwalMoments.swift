import UIKit
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - The approval and deadline cards on the Lock Screen (app side)
//
// App only: no server part. The cards are started, updated and ended here, while the app runs (it comes to the front, the changes
// badge moves, a sign-in). Nothing here can end or update a card while the app is closed: the card says so itself by being marked
// old at its stale date, and the system's own limit ends it. See apple/LIVE_ACTIVITY.md.

/// What this phone remembers for the calm charter (switches, hidden events, the counters).
@MainActor
enum JadwalCalm {
    static let book = JadwalCalmBook(store: LiveCalmStore(prefix: "jadwal.live"))
}

@MainActor
final class JadwalMoments: ObservableObject {
    static let shared = JadwalMoments()

    /// Who this person is to the cards (nil: no cards for this role). Kept across launches so the settings row is there at once.
    @Published private(set) var audience: JadwalAudience? = JadwalAudience(rawValue: UserDefaults.standard.string(forKey: Keys.audience) ?? "")

    private enum Keys {
        static let audience = "jadwal.live.audience"
        static let role = "jadwal.live.role"
    }
    private var lastRefresh = Date.distantPast
    private var lastApplied: Date?
    private var lastReading: JadwalReading?
    private var lastBadge: Int?
    private var refreshing = false
    private var hostBox: AnyObject?
    private var observing = false

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private var host: JadwalMomentHost {
        if let h = hostBox as? JadwalMomentHost { return h }
        let h = JadwalMomentHost()
        hostBox = h
        return h
    }
    #endif

    private var english: Bool { LiveLecture.shared.english }

    // MARK: Launch

    /// From `didFinishLaunching`: clears duplicate cards left by a forced quit, and watches the lecture card (it outranks these).
    func start() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), !observing else { return }
        observing = true
        host.kit.start()
        Task { [weak self] in
            for await lecture in Activity<NextLectureAttributes>.activityUpdates {
                self?.reapply()
                Task { [weak self] in
                    for await _ in lecture.activityStateUpdates { self?.reapply() }
                }
            }
        }
        #endif
    }

    // MARK: When to read

    /// The app came to the front, or the page said the changes badge moved. Cheap: one read at most every ten minutes unless `force`.
    func refresh(force: Bool = false) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), !refreshing, ShellModel.shared.signedIn, host.kit.enabled else { return }
        let gap: TimeInterval = force ? 60 : 10 * 60
        guard Date().timeIntervalSince(lastRefresh) >= gap else { reapply(); return }
        refreshing = true
        lastRefresh = Date()
        Task {
            defer { refreshing = false }
            await read()
        }
        #endif
    }

    func changesBadge(_ badge: Int?) {
        guard badge != lastBadge else { return }
        let first = lastBadge == nil
        lastBadge = badge
        if !first { refresh(force: true) }
    }

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private func read() async {
        await ScheduleNative.me.load()
        guard let me = ScheduleNative.me.value else { return }
        // Administrators and the demo account have no cycle of their own to follow.
        let roleID = me.role?.id
        let who = (me.user?.IsDemo == true || me.isPower) ? nil : JadwalAudience.of(roleID: roleID)
        if who != audience {
            audience = who
            UserDefaults.standard.set(who?.rawValue, forKey: Keys.audience)
        }
        UserDefaults.standard.set(roleID, forKey: Keys.role)
        guard who != nil else { apply(reading: nil, endAllWhenNone: true); return }
        let service = ScheduleNative.service
        do {
            let terms = try await service.terms()
            guard let term = terms.filter({ $0.AdTermClosed != true }).max(by: { $0.AdTermId < $1.AdTermId }) ?? terms.max(by: { $0.AdTermId < $1.AdTermId }) else { return }
            let inbox = try await service.inbox(termId: term.AdTermId)
            let readAt = Date()
            let reading = JadwalReading(
                roleID: roleID, rows: inbox.rows.map(Self.row), termDeadline: (inbox.termDeadline ?? term.AdTermSubmissionDeadline).map { String($0.prefix(10)) },
                lateTotal: inbox.totals?.late ?? 0, readAt: readAt, english: english)
            // A slow answer must not overwrite a fresher one.
            guard JadwalSync.accepts(readAt: readAt, lastApplied: lastApplied) else { return }
            lastApplied = readAt
            lastReading = reading
            apply(reading: reading)
        } catch {
            // Offline, refused, or a server error: nothing starts, updates or ends on a failed read. The cards age by themselves.
            apply(reading: nil)
        }
    }

    private static func row(_ r: ApprovalInboxRow) -> JadwalRow {
        JadwalRow(status: r.status, round: r.round ?? 0, deadline: (r.deadline?.effective).map { String($0.prefix(10)) }, late: r.late == true,
                  pendingAdditions: r.pendingAdditions ?? 0, hasExtensionRequest: r.extensionRequest != nil, updatedAt: date(r.updatedAt))
    }

    private static func date(_ text: String?) -> Date? {
        guard let text else { return nil }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: text) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: text)
    }
    #endif

    // MARK: Cards

    /// The cached reading again (a setting changed, a lecture card came or went): no network.
    func reapply() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        apply(reading: lastReading)
        #endif
    }

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private func lectureCardLive() -> Bool {
        Activity<NextLectureAttributes>.activities.contains { $0.activityState == .active || $0.activityState == .stale }
    }

    @available(iOS 16.2, *)
    private func apply(reading: JadwalReading?, endAllWhenNone: Bool = false, now: Date = Date()) {
        let kit = host.kit
        guard kit.enabled else { kit.endAll(); return }
        // No cards for this role (or another role signed in): whatever is up goes. A failed read never gets here.
        if endAllWhenNone { kit.endAll(); lastReading = nil; return }
        let book = JadwalCalm.book
        let plan = JadwalSync.plan(reading: reading, cards: kit.cards(), lectureCardLive: lectureCardLive(),
                                   hide: book.hideMemory, settings: book.settings, now: now)
        for id in plan.forget { kit.unregister(id) }
        for id in plan.end { kit.end(kit.activity(id)) }
        guard let m = plan.moment else { return }
        let current = kit.activity(plan.keep)
        if m.state.isFinal {
            // «تم الاعتماد» stays a few minutes where a card already is; it never starts a card just to say it.
            if let current, let at = m.finalAt {
                kit.end(current, final: m.state, linger: max(0, LiveLifetime.dismissalDate(finalAt: at, now: now).timeIntervalSince(now)))
                book.seen(kind: m.kind, event: m.state.event)
            }
            return
        }
        let score: Double = m.candidate.priority == .endsSoonest ? 100 : (m.candidate.priority == .needsYou ? 80 : 30)
        let content = ActivityContent(state: m.state, staleDate: m.staleAt, relevanceScore: score)
        if let current {
            kit.update(current, content: content)
        } else {
            kit.request(JadwalMomentAttributes(kind: m.kind.rawValue), content: content)
        }
        book.seen(kind: m.kind, event: m.state.event)
    }
    #endif

    // MARK: The person's own words

    /// «أخفِ» on the card. Ends it, remembers the event, and asks once after the third.
    func hide(label: String) async {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), let kind = JadwalKind(rawValue: label) else { return }
        let kit = host.kit
        let card = kit.activities.first { $0.attributes.kind == label }
        let event = card?.content.state.event
        if let card, let wait = kit.end(card) { await wait.value }
        if case .askToStop = JadwalCalm.book.hide(kind: kind, event: event) { await askIfPending() }
        #endif
    }

    /// A swipe is the same as the button, for the event last shown.
    fileprivate func swiped(label: String) {
        guard let kind = JadwalKind(rawValue: label) else { return }
        if case .askToStop = JadwalCalm.book.hide(kind: kind, event: nil) { Task { await askIfPending() } }
    }

    /// The one question, once per kind. Only with the app in front (a hide from the Lock Screen waits for the next time it opens).
    func askIfPending() async {
        let book = JadwalCalm.book
        guard let raw = book.askPending, let kind = JadwalKind(rawValue: raw), UIApplication.shared.applicationState == .active,
              let top = Self.topController() else { return }
        book.askPending = nil
        let q = JadwalCardWords.stopQuestion(english: english)
        let stop: Bool = await withCheckedContinuation { cont in
            let alert = UIAlertController(title: nil, message: q.text, preferredStyle: .alert)
            alert.addAction(UIAlertAction(title: q.keep, style: .cancel) { _ in cont.resume(returning: false) })
            alert.addAction(UIAlertAction(title: q.stop, style: .destructive) { _ in cont.resume(returning: true) })
            top.present(alert, animated: true)
        }
        book.answer(kind: kind, stop: stop)
        if stop { reapply() }
    }

    private static func topController() -> UIViewController? {
        let scene = UIApplication.shared.connectedScenes.compactMap { $0 as? UIWindowScene }.first { $0.activationState == .foregroundActive }
        var top = scene?.windows.first(where: \.isKeyWindow)?.rootViewController
        while let next = top?.presentedViewController { top = next }
        return top
    }

    /// The settings page saved a change: cards of a kind that went off leave now; one that came on appears at the next read.
    func settingsChanged() {
        reapply()
        refresh(force: true)
    }

    /// Another person, or nobody: nothing of the last person stays on the Lock Screen, in the choices, or in memory.
    func forget() {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) { host.kit.endAll() }
        #endif
        lastReading = nil
        lastApplied = nil
        lastBadge = nil
        lastRefresh = .distantPast
        JadwalCalm.book.forgetPerson()
        UserDefaults.standard.removeObject(forKey: Keys.audience)
        UserDefaults.standard.removeObject(forKey: Keys.role)
        audience = nil
    }
}

#if canImport(ActivityKit)
/// This app's side of LiveActivityKit for the moments: the kind is the key. App only, so no push token is ever registered anywhere
/// (`registration` and `startRegistration` say nothing, and the kit then posts nothing).
@available(iOS 16.2, *)
@MainActor
final class JadwalMomentHost: LiveHost {
    typealias Attributes = JadwalMomentAttributes

    private(set) lazy var kit = LiveCoordinator(
        host: self,
        paths: LivePaths(register: "/api/live-moment/none", unregister: "/api/live-moment/none", prefix: "jadwal.live"),
        transport: LiveTransport(baseURL: KitConfig.current.baseURL))

    func liveKey(_ attributes: JadwalMomentAttributes) -> String { attributes.kind }
    func registration(_ activity: Activity<JadwalMomentAttributes>, token: String) -> [String: String]? { nil }
    func startRegistration(token: String) -> [String: String]? { nil }
    func dismissedByPerson(key: String) { JadwalMoments.shared.swiped(label: key) }
}
#endif
