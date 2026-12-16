import WidgetKit
import SwiftUI
import AppIntents
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Bundle

#if SCHEDULE_WIDGETS_EXTENSION
@main
struct ScheduleWidgetsBundle: WidgetBundle {
    var body: some Widget {
        if #available(iOS 17.0, *) { ScheduleQuickAccessWidget() }
        NextLectureWidget()
        ReadinessWidget()
        if #available(iOS 16.2, *) { NextLectureLiveActivity() }
        if #available(iOS 16.2, *) { JadwalMomentLiveActivity() }
        if #available(iOS 18.0, *) {
            TodayScheduleControl()
            ScheduleChangesControl()
        }
    }
}
#endif

/// Opens the user's schedule directly from Control Center or the Lock Screen.
@available(iOS 18.0, *)
struct TodayScheduleControl: ControlWidget {
    static let kind = "com.schedulekw.today-control"

    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: OpenTodayScheduleIntent()) {
                Label("جدول اليوم", systemImage: "calendar")
            }
        }
        .displayName("جدول اليوم")
        .description("افتح جدولك اليوم في تطبيق القرار الأكاديمي.")
    }
}

/// Opens «تغييرات الجدول» from Control Center or the Lock Screen. Nothing is decided there: it only opens the screen.
@available(iOS 18.0, *)
struct ScheduleChangesControl: ControlWidget {
    static let kind = "com.schedulekw.changes-control"

    var body: some ControlWidgetConfiguration {
        StaticControlConfiguration(kind: Self.kind) {
            ControlWidgetButton(action: OpenScheduleChangesIntent()) {
                Label("تغييرات الجدول", systemImage: "arrow.triangle.2.circlepath")
            }
        }
        .displayName("تغييرات الجدول")
        .description("افتح تغييرات الجدول والموافقات في تطبيق القرار الأكاديمي.")
    }
}

// MARK: - Intents that open the app (shared by the app, its controls and Siri)
//
// Compiled into the app and the widget extension: the controls name them, and the app runs them.
// iOS 26 and later read `supportedModes`; earlier systems read `openAppWhenRun`.

/// «افتح جدول اليوم»: the timetable screen, from Siri, Shortcuts, Spotlight or Control Center.
@available(iOS 16.0, *)
struct OpenTodayScheduleIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح جدول اليوم"
    static var description = IntentDescription("يفتح شاشة جدول اليوم في القرار الأكاديمي.")
    @available(iOS, introduced: 16.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        #if !SCHEDULE_WIDGETS_EXTENSION
        await MainActor.run { ShellModel.shared.open(IntentRoute.timetable) }
        #endif
        return .result()
    }
}

/// Opens «تغييرات الجدول» (requests and approvals). Nothing is decided from Siri: every approval
/// stays a tap on the screen itself.
@available(iOS 16.0, *)
struct OpenScheduleChangesIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح تغييرات الجدول"
    static var description = IntentDescription("تفتح شاشة تغييرات الجدول والموافقات إن كانت صفتك تتيحها.")
    @available(iOS, introduced: 16.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(iOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        #if !SCHEDULE_WIDGETS_EXTENSION
        await MainActor.run { ShellModel.shared.open(IntentRoute.changes) }
        #endif
        return .result()
    }
}

/// The shell destinations the intents open (the web's own menu ids).
enum IntentRoute {
    static let timetable = "schedules"
    static let changes = "scheduleChanges"
}

// MARK: - The Live Activity's own button (iOS 17)

/// «إخفاء لليوم» on the Live Activity: ends it now, and the app starts none again until the next Kuwait day.
/// Runs in the app's process (a Live Activity intent); touches nothing but the activity and that one day.
@available(iOS 17.0, *)
struct HideLiveLectureTodayIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "إخفاء محاضرة اليوم من شاشة القفل"
    static var description = IntentDescription("يُخفي بطاقة المحاضرة التالية من شاشة القفل حتى الغد.")
    static var isDiscoverable = false

    func perform() async throws -> some IntentResult {
        #if !SCHEDULE_WIDGETS_EXTENSION
        // The app's process: the day is written, the cards end, their tokens are unregistered through the kit's outbox
        // (which survives a relaunch), and the server is told to open none today.
        if #available(iOS 16.2, *) { await LiveLecture.shared.hideToday() }
        #endif
        return .result()
    }
}

// MARK: - Timeline

@available(iOS 16.1, *)
struct BriefEntry: TimelineEntry {
    let date: Date
    let briefing: Briefing?
    /// The lecture the person stepped to with the widget's buttons (iOS 17), while that choice is fresh.
    var pin: WidgetFocus? = nil
}

@available(iOS 16.1, *)
struct BriefProvider: TimelineProvider {
    func placeholder(in context: Context) -> BriefEntry { BriefEntry(date: Date(), briefing: .placeholder) }

    func getSnapshot(in context: Context, completion: @escaping (BriefEntry) -> Void) {
        let stored = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)
        let now = Date()
        completion(BriefEntry(date: now, briefing: stored?.today(at: now) ?? (context.isPreview ? .placeholder : nil), pin: WidgetFocusStore.read()))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<BriefEntry>) -> Void) {
        let now = Date()
        let stored = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)
        let pin = WidgetFocusStore.read()
        // A new entry at every start and end today, so «التالية» moves on by itself,
        // and one when a chosen lecture fades back to «الآن».
        var dates = [now]
        if let stored {
            dates += stored.changePoints.filter { $0 > now }.prefix(40)
        }
        if let pin, pin.isFresh(at: now) { dates.append(pin.expires) }
        dates = Array(Set(dates)).sorted()
        // Each entry sees only its own Kuwait day: an old snapshot never passes for today.
        let entries = dates.map { BriefEntry(date: $0, briefing: stored?.today(at: $0), pin: pin) }
        // Ask again at the next Kuwait midnight: a new day has new rows.
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        let midnight = cal.nextDate(after: now, matching: DateComponents(hour: 0, minute: 5), matchingPolicy: .nextTime) ?? now.addingTimeInterval(6 * 3600)
        completion(Timeline(entries: entries, policy: .after(midnight)))
    }
}

// MARK: - Shared pieces

@available(iOS 16.1, *)
private extension View {
    @ViewBuilder
    func field(_ family: WidgetFamily) -> some View {
        let accessory = family == .accessoryCircular || family == .accessoryRectangular || family == .accessoryInline
        if #available(iOS 17.0, *) {
            if accessory {
                containerBackground(for: .widget) { Color.clear }
            } else {
                containerBackground(for: .widget) { BrandField() }
            }
        } else if accessory {
            self
        } else {
            padding().background(BrandField())
        }
    }
}

/// Deep green, a soft jade glow and a hairline of gold: the same ground on every surface.
@available(iOS 16.1, *)
struct BrandField: View {
    var body: some View {
        ZStack {
            Brand.field
            RadialGradient(colors: [Brand.jade.opacity(0.35), .clear], center: .topTrailing, startRadius: 4, endRadius: 220)
            RadialGradient(colors: [Brand.gold.opacity(0.16), .clear], center: .bottomLeading, startRadius: 2, endRadius: 180)
        }
    }
}

@available(iOS 16.1, *)
private struct Eyebrow: View {
    let text: String
    var symbol: String
    var color: Color = Brand.gold
    var body: some View {
        HStack(spacing: 4) {
            Image(systemName: symbol).font(.system(size: 10, weight: .bold))
            Text(text).font(.system(size: 11, weight: .bold, design: .rounded))
        }
        .foregroundStyle(color)
    }
}

private func scheduleURL(_ id: String) -> URL { URL(string: "schedulekw://open/\(id)")! }

// MARK: - «المحاضرة التالية»

@available(iOS 16.1, *)
struct NextLectureWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "NextLecture", provider: BriefProvider()) { entry in
            NextLectureView(entry: entry)
        }
        .configurationDisplayName("المحاضرة التالية")
        .description("محاضرة اليوم التالية وعدٌّ تنازلي حتى بدئها. في الحجمين المتوسط والكبير تنقّل بين محاضرات يومك بالأزرار.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge, .accessoryRectangular, .accessoryInline, .accessoryCircular])
        .accountCarPlayPolicy()
    }
}

@available(iOS 16.1, *)
struct NextLectureView: View {
    let entry: BriefEntry
    var familyOverride: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var systemFamily
    private var family: WidgetFamily { familyOverride ?? systemFamily }

    var body: some View {
        content
            .environment(\.layoutDirection, .rightToLeft)
            .environment(\.locale, Locale(identifier: "ar"))
            .field(family)
            .widgetURL(scheduleURL("schedules"))
    }

    @ViewBuilder private var content: some View {
        let focus = entry.briefing?.focus(at: entry.date)
        switch family {
        case .accessoryInline:
            if let focus {
                // The course name stays off a locked Lock Screen (the person's setting for sensitive widget content).
                Text(focus.running ? "الآن حتى \(ArabicText.clock(focus.lecture.end)) · \(focus.lecture.title)" : "\(ArabicText.when(focus.lecture.start)) · \(focus.lecture.title)")
                    .privacySensitive()
            } else {
                Text("لا محاضرات باقية اليوم")
            }
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Image(systemName: focus?.running == true ? "play.circle.fill" : "calendar")
                        .font(.system(size: 12, weight: .semibold))
                    Text(focus.map { ArabicText.clock($0.running ? $0.lecture.end : $0.lecture.start) } ?? "—")
                        .font(.system(size: 13, weight: .bold, design: .rounded).monospacedDigit())
                        .minimumScaleFactor(0.6)
                }
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 1) {
                if let focus {
                    Text(focus.running ? "الجارية حتى \(ArabicText.clock(focus.lecture.end))" : "التالية \(ArabicText.when(focus.lecture.start))")
                        .font(.system(size: 12, weight: .bold, design: .rounded)).widgetAccentable()
                    Text(focus.lecture.title).font(.system(size: 14, weight: .semibold)).lineLimit(1).privacySensitive()
                    Text(focus.lecture.room.isEmpty ? focus.lecture.courseCode : focus.lecture.room)
                        .font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(1).privacySensitive()
                } else {
                    Text("القرار الأكاديمي").font(.system(size: 12, weight: .bold, design: .rounded)).widgetAccentable()
                    Text("لا محاضرات باقية اليوم").font(.system(size: 14, weight: .semibold)).lineLimit(2)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        case .systemMedium:
            if #available(iOS 17.0, *) { BrowsingMedium(entry: entry) } else { medium(focus) }
        case .systemLarge:
            DayBoard(entry: entry)
        default:
            small(focus)
        }
    }

    private func small(_ focus: (lecture: BriefLecture, running: Bool)?) -> some View {
        VStack(alignment: .leading, spacing: 6) {
            if let focus {
                Eyebrow(text: focus.running ? "الجارية الآن" : "التالية", symbol: focus.running ? "dot.radiowaves.left.and.right" : "clock")
                Text(focus.lecture.title)
                    .font(.system(size: 17, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(3)
                    .minimumScaleFactor(0.8)
                Spacer(minLength: 0)
                Countdown(lecture: focus.lecture, running: focus.running, size: 22)
                Label(focus.lecture.room.isEmpty ? focus.lecture.courseCode : focus.lecture.room, systemImage: "mappin.and.ellipse")
                    .font(.system(size: 11, weight: .medium))
                    .foregroundStyle(.white.opacity(0.75))
                    .lineLimit(1)
            } else {
                EmptyDay(briefing: entry.briefing)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func medium(_ focus: (lecture: BriefLecture, running: Bool)?) -> some View {
        HStack(alignment: .top, spacing: 14) {
            small(focus).frame(maxWidth: .infinity)
            Rectangle().fill(Brand.gold.opacity(0.25)).frame(width: 1)
            VStack(alignment: .leading, spacing: 8) {
                Eyebrow(text: "بعدها", symbol: "list.bullet", color: Brand.jade)
                let rest = (entry.briefing?.lectures ?? [])
                    .filter { $0.start > entry.date && $0.id != focus?.lecture.id }
                    .sorted { $0.start < $1.start }
                if rest.isEmpty {
                    Text(focus == nil ? "يومٌ هادئ" : "لا شيء بعدها اليوم")
                        .font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.7))
                } else {
                    ForEach(rest.prefix(3)) { lecture in
                        HStack(spacing: 8) {
                            Text(ArabicText.clock(lecture.start))
                                .font(.system(size: 12, weight: .bold, design: .rounded).monospacedDigit())
                                .foregroundStyle(Brand.gold)
                                .environment(\.layoutDirection, .leftToRight)
                            Text(lecture.title).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(1)
                        }
                    }
                    if rest.count > 3 {
                        Text("و\(ArabicText.lectures(rest.count - 3)) أخرى").font(.system(size: 11)).foregroundStyle(.white.opacity(0.6))
                    }
                }
                Spacer(minLength: 0)
                if let b = entry.briefing {
                    Text("آخر قراءة \(b.updatedAt, style: .relative)")
                        .font(.system(size: 10)).foregroundStyle(.white.opacity(0.45)).lineLimit(1)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

private struct StillRenderingKey: EnvironmentKey { static let defaultValue = false }
extension EnvironmentValues {
    /// Set only by the app's debug gallery, which draws these views into still images.
    var stillRendering: Bool {
        get { self[StillRenderingKey.self] }
        set { self[StillRenderingKey.self] = newValue }
    }
}

/// How far a lecture has run. On a device it moves by itself (the system's timer bar);
/// a still image gets the same bar drawn at the current moment.
@available(iOS 16.1, *)
struct LectureBar: View {
    let start: Date
    let end: Date
    @Environment(\.stillRendering) private var still

    var body: some View {
        if still {
            let span = max(end.timeIntervalSince(start), 1)
            let done = min(max(Date().timeIntervalSince(start) / span, 0), 1)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(.white.opacity(0.18))
                    Capsule().fill(LinearGradient(colors: [Brand.jade, Brand.gold], startPoint: .leading, endPoint: .trailing))
                        .frame(width: max(g.size.width * done, done > 0 ? 6 : 0))
                }
            }
            .frame(height: 5)
        } else {
            ProgressView(timerInterval: start...end, countsDown: false) { EmptyView() } currentValueLabel: { EmptyView() }
                .tint(Brand.gold)
        }
    }
}

/// The countdown before a lecture, or a bar through it while it runs.
@available(iOS 16.1, *)
struct Countdown: View {
    let lecture: BriefLecture
    let running: Bool
    var size: CGFloat = 22

    var body: some View {
        if running {
            VStack(alignment: .leading, spacing: 4) {
                LectureBar(start: lecture.start, end: lecture.end)
                Text("حتى \(ArabicText.clock(lecture.end))")
                    .font(.system(size: 12, weight: .semibold, design: .rounded).monospacedDigit())
                    .foregroundStyle(.white.opacity(0.85))
            }
        } else if lecture.start.timeIntervalSinceNow < 3 * 3600 {
            Text(timerInterval: min(Date(), lecture.start)...lecture.start, countsDown: true)
                .font(.system(size: size, weight: .heavy, design: .rounded).monospacedDigit())
                .foregroundStyle(Brand.gold)
                .environment(\.layoutDirection, .leftToRight)
                .frame(maxWidth: .infinity, alignment: .leading)
        } else {
            Text(ArabicText.when(lecture.start))
                .font(.system(size: size * 0.8, weight: .heavy, design: .rounded).monospacedDigit())
                .foregroundStyle(Brand.gold)
                .lineLimit(1).minimumScaleFactor(0.6)
        }
    }
}

@available(iOS 16.1, *)
private struct EmptyDay: View {
    let briefing: Briefing?
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Eyebrow(text: "القرار الأكاديمي", symbol: "calendar")
            Spacer(minLength: 0)
            Image(systemName: briefing == nil ? "iphone.and.arrow.forward" : (briefing!.weekend ? "sun.max" : "checkmark.seal"))
                .font(.system(size: 26, weight: .semibold))
                .foregroundStyle(Brand.jade)
            Text(briefing == nil ? "افتح القرار الأكاديمي مرةً لتظهر هنا محاضراتك" : (briefing!.weekend ? "عطلة نهاية الأسبوع" : "لا محاضرات باقية اليوم"))
                .font(.system(size: 14, weight: .bold, design: .rounded))
                .foregroundStyle(.white)
                .lineLimit(3)
        }
    }
}

// MARK: - Browsing today from the widget (iOS 17 buttons)
//
// The buttons only move which of today's lectures the widget shows. They read the same snapshot the
// widget already has (the shared keychain item), store the choice beside it, and touch nothing else:
// no network, no account, no change to the schedule.

enum WidgetFocusStore {
    static func read() -> WidgetFocus? {
        ScheduleShared.read(WidgetFocus.self, from: ScheduleShared.widgetFocusFile)
    }

    static func write(_ focus: WidgetFocus?) {
        if let focus { ScheduleShared.write(focus, to: ScheduleShared.widgetFocusFile) }
        else { ScheduleShared.remove(ScheduleShared.widgetFocusFile) }
    }
}

/// «السابقة» / «التالية» on the widget.
@available(iOS 17.0, *)
struct StepLectureIntent: AppIntent {
    static var title: LocalizedStringResource = "تنقّل بين محاضرات اليوم"
    static var description = IntentDescription("يعرض في الودجت المحاضرة السابقة أو التالية من محاضرات اليوم.")
    static var isDiscoverable = false

    @Parameter(title: "الخطوة") var delta: Int

    init() { delta = 1 }
    init(delta: Int) { self.delta = delta }

    func perform() async throws -> some IntentResult {
        let now = Date()
        if let b = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)?.today(at: now) {
            WidgetFocusStore.write(b.step(delta, at: now, pin: WidgetFocusStore.read()))
        }
        return .result()
    }
}

/// A tapped row of «يومي», or «الآن» (an empty key) to follow the clock again.
@available(iOS 17.0, *)
struct FocusLectureIntent: AppIntent {
    static var title: LocalizedStringResource = "اعرض محاضرة في الودجت"
    static var description = IntentDescription("يعرض في الودجت محاضرةً من محاضرات اليوم، أو يعود إلى الآن.")
    static var isDiscoverable = false

    @Parameter(title: "المحاضرة") var key: String

    init() { key = "" }
    init(key: String) { self.key = key }

    func perform() async throws -> some IntentResult {
        let now = Date()
        let b = ScheduleShared.read(Briefing.self, from: ScheduleShared.snapshotFile)?.today(at: now)
        WidgetFocusStore.write(key.isEmpty ? nil : b?.pin(key: key, at: now))
        return .result()
    }
}

extension LectureFocus {
    /// The small label above the lecture's name.
    var eyebrow: (text: String, symbol: String) {
        switch phase {
        case .running: return ("الجارية الآن", "dot.radiowaves.left.and.right")
        case .done: return ("انتهت", "checkmark.circle")
        case .upcoming: return (pinned ? "لاحقاً اليوم" : "التالية", "clock")
        }
    }
}

/// ‹ 2 / 5 › and «الآن» when the person has stepped away from the clock.
@available(iOS 17.0, *)
private struct LectureControls: View {
    let focus: LectureFocus

    var body: some View {
        HStack(spacing: 6) {
            Button(intent: StepLectureIntent(delta: -1)) {
                Image(systemName: "chevron.backward").font(.system(size: 12, weight: .bold))
                    .frame(width: 28, height: 26)
            }
            .disabled(!focus.hasPrevious)
            .accessibilityLabel("المحاضرة السابقة")
            Text("\(focus.index + 1) / \(focus.count)")
                .font(.system(size: 11, weight: .bold, design: .rounded).monospacedDigit())
                .foregroundStyle(.white.opacity(0.8))
                .environment(\.layoutDirection, .leftToRight)
                .contentTransition(.numericText())
                .accessibilityLabel("المحاضرة \(focus.index + 1) من \(focus.count)")
            Button(intent: StepLectureIntent(delta: 1)) {
                Image(systemName: "chevron.forward").font(.system(size: 12, weight: .bold))
                    .frame(width: 28, height: 26)
            }
            .disabled(!focus.hasNext)
            .accessibilityLabel("المحاضرة التالية")
            if focus.pinned {
                Spacer(minLength: 2)
                Button(intent: FocusLectureIntent(key: "")) {
                    Label("الآن", systemImage: "scope").font(.system(size: 11, weight: .bold, design: .rounded))
                        .padding(.horizontal, 6).frame(height: 26)
                }
                .accessibilityLabel("عد إلى المحاضرة الجارية أو التالية")
            }
        }
        .buttonStyle(.plain)
        .foregroundStyle(Brand.gold)
        .background(Capsule().fill(.white.opacity(0.08)))
    }
}

/// The left half of the medium widget and the head of «يومي»: the shown lecture with its clock.
@available(iOS 16.1, *)
private struct ShownLecture: View {
    let focus: LectureFocus
    var titleSize: CGFloat = 17

    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            Eyebrow(text: focus.eyebrow.text, symbol: focus.eyebrow.symbol, color: focus.phase == .done ? .white.opacity(0.6) : Brand.gold)
            Text(focus.lecture.title)
                .font(.system(size: titleSize, weight: .bold, design: .rounded))
                .foregroundStyle(.white)
                .lineLimit(2)
                .minimumScaleFactor(0.8)
                .contentTransition(.opacity)
            Spacer(minLength: 0)
            if focus.phase == .done {
                Text("\(ArabicText.clock(focus.lecture.start)) – \(ArabicText.clock(focus.lecture.end))")
                    .font(.system(size: 15, weight: .heavy, design: .rounded).monospacedDigit())
                    .foregroundStyle(.white.opacity(0.6))
                    .environment(\.layoutDirection, .leftToRight)
                    .frame(maxWidth: .infinity, alignment: .leading)
            } else {
                Countdown(lecture: focus.lecture, running: focus.phase == .running, size: 22)
            }
            Label(focus.lecture.room.isEmpty ? focus.lecture.courseCode : focus.lecture.room, systemImage: "mappin.and.ellipse")
                .font(.system(size: 11, weight: .medium))
                .foregroundStyle(.white.opacity(0.75))
                .lineLimit(1)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }
}

/// Medium on iOS 17: the shown lecture, what follows it, and the buttons to move through the day.
@available(iOS 17.0, *)
private struct BrowsingMedium: View {
    let entry: BriefEntry

    var body: some View {
        if let b = entry.briefing, let focus = b.shown(at: entry.date, pin: entry.pin) {
            HStack(alignment: .top, spacing: 14) {
                ShownLecture(focus: focus)
                Rectangle().fill(Brand.gold.opacity(0.25)).frame(width: 1)
                VStack(alignment: .leading, spacing: 7) {
                    Eyebrow(text: "بعدها", symbol: "list.bullet", color: Brand.jade)
                    let rest = Array(b.ordered.dropFirst(focus.index + 1))
                    if rest.isEmpty {
                        Text("لا شيء بعدها اليوم").font(.system(size: 13, weight: .medium)).foregroundStyle(.white.opacity(0.7))
                    } else {
                        ForEach(rest.prefix(2), id: \.key) { lecture in
                            HStack(spacing: 8) {
                                Text(ArabicText.clock(lecture.start))
                                    .font(.system(size: 12, weight: .bold, design: .rounded).monospacedDigit())
                                    .foregroundStyle(Brand.gold)
                                    .environment(\.layoutDirection, .leftToRight)
                                Text(lecture.title).font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(1)
                            }
                        }
                        if rest.count > 2 {
                            Text("و\(ArabicText.lectures(rest.count - 2)) أخرى").font(.system(size: 11)).foregroundStyle(.white.opacity(0.6))
                        }
                    }
                    Spacer(minLength: 0)
                    if focus.count > 1 { LectureControls(focus: focus) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
            }
        } else {
            EmptyDay(briefing: entry.briefing)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

/// «يومي» (large): the whole day as a line of stations. The shown lecture sits on top with its clock;
/// every row below can be tapped (iOS 17) to bring it up there.
@available(iOS 16.1, *)
private struct DayBoard: View {
    let entry: BriefEntry
    private static let rows = 6

    var body: some View {
        if let b = entry.briefing, let focus = b.shown(at: entry.date, pin: pinIfInteractive) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Eyebrow(text: "يومي", symbol: "calendar.day.timeline.left")
                    Spacer(minLength: 4)
                    Text(ArabicText.lectures(focus.count))
                        .font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.6))
                }
                ShownLecture(focus: focus, titleSize: 19)
                    .frame(height: 112)
                if #available(iOS 17.0, *) {
                    if focus.count > 1 { LectureControls(focus: focus) }
                }
                Rectangle().fill(Brand.gold.opacity(0.22)).frame(height: 1)
                VStack(alignment: .leading, spacing: 0) {
                    ForEach(window(b.ordered, around: focus.index), id: \.key) { lecture in
                        row(lecture, selected: lecture.key == focus.lecture.key)
                    }
                }
                Spacer(minLength: 0)
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        } else {
            EmptyDay(briefing: entry.briefing)
                .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }

    private var pinIfInteractive: WidgetFocus? {
        if #available(iOS 17.0, *) { return entry.pin }
        return nil
    }

    /// Up to six rows, keeping the shown lecture in view.
    private func window(_ list: [BriefLecture], around index: Int) -> [BriefLecture] {
        guard list.count > Self.rows else { return list }
        let start = min(max(index - 2, 0), list.count - Self.rows)
        return Array(list[start..<(start + Self.rows)])
    }

    @ViewBuilder private func row(_ lecture: BriefLecture, selected: Bool) -> some View {
        let content = StationRow(lecture: lecture, phase: lecture.phase(at: entry.date), selected: selected)
        if #available(iOS 17.0, *) {
            Button(intent: FocusLectureIntent(key: lecture.key)) { content }.buttonStyle(.plain)
        } else {
            content
        }
    }
}

@available(iOS 16.1, *)
private struct StationRow: View {
    let lecture: BriefLecture
    let phase: BriefLecture.Phase
    let selected: Bool

    var body: some View {
        HStack(spacing: 10) {
            ZStack {
                Rectangle().fill(.white.opacity(0.16)).frame(width: 2)
                Circle()
                    .fill(phase == .running ? Brand.jade : (phase == .done ? Color.white.opacity(0.35) : Color.clear))
                    .overlay(Circle().strokeBorder(phase == .upcoming ? Brand.gold : .clear, lineWidth: 2))
                    .frame(width: 10, height: 10)
            }
            .frame(width: 12)
            Text(ArabicText.clock(lecture.start))
                .font(.system(size: 12, weight: .bold, design: .rounded).monospacedDigit())
                .foregroundStyle(phase == .done ? .white.opacity(0.45) : Brand.gold)
                .environment(\.layoutDirection, .leftToRight)
                .frame(width: 40, alignment: .leading)
            Text(lecture.title)
                .font(.system(size: 13, weight: selected ? .bold : .semibold))
                .foregroundStyle(.white.opacity(phase == .done ? 0.55 : 1))
                .lineLimit(1)
            Spacer(minLength: 4)
            if !lecture.room.isEmpty {
                Text(lecture.room).font(.system(size: 11)).foregroundStyle(.white.opacity(0.55)).lineLimit(1)
            }
        }
        .padding(.horizontal, 6)
        .frame(height: 30)
        .background(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .fill(selected ? Brand.gold.opacity(0.14) : .clear)
        )
        .overlay(
            RoundedRectangle(cornerRadius: 9, style: .continuous)
                .strokeBorder(selected ? Brand.gold.opacity(0.45) : .clear, lineWidth: 1)
        )
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(selected ? .isSelected : [])
    }
}

// MARK: - «الجاهزية»

@available(iOS 16.1, *)
struct ReadinessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "Readiness", provider: BriefProvider()) { entry in
            ReadinessView(entry: entry)
        }
        .configurationDisplayName("جاهزية الجدول")
        .description("نسبة الجاهزية وعدد التعارضات الحرجة كما تعرضها اللوحة الرئيسية.")
        .supportedFamilies([.systemSmall, .accessoryCircular, .accessoryRectangular])
        .accountCarPlayPolicy()
    }
}

@available(iOS 16.1, *)
struct ReadinessView: View {
    let entry: BriefEntry
    var familyOverride: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var systemFamily
    private var family: WidgetFamily { familyOverride ?? systemFamily }

    var body: some View {
        content
            .environment(\.layoutDirection, .rightToLeft)
            .environment(\.locale, Locale(identifier: "ar"))
            .field(family)
            .widgetURL(scheduleURL("intelligence"))
    }

    private var readiness: Int? { entry.briefing?.readiness }
    private var conflicts: Int { entry.briefing?.conflicts ?? 0 }
    /// Most roles (deans, registrars, advisors…) are not shown a readiness figure on the home screen.
    /// For them "no conflicts" would be an invention: say what the screen says instead.
    private var hasReading: Bool { entry.briefing?.readiness != nil || entry.briefing?.conflicts != nil }
    private var status: String {
        if entry.briefing == nil { return "افتح القرار الأكاديمي مرةً" }
        if hasReading { return ArabicText.conflicts(conflicts) }
        return entry.briefing?.headline ?? "لا تُعرض الجاهزية لصفتك"
    }

    @ViewBuilder private var content: some View {
        switch family {
        case .accessoryCircular:
            if let r = readiness {
                Gauge(value: Double(r), in: 0...100) {
                    Image(systemName: "checkmark.shield")
                } currentValueLabel: {
                    Text("\(r)").font(.system(.body, design: .rounded).monospacedDigit())
                }
                .gaugeStyle(.accessoryCircularCapacity)
            } else {
                ZStack { AccessoryWidgetBackground(); Image(systemName: "checkmark.shield") }
            }
        case .accessoryRectangular:
            VStack(alignment: .leading, spacing: 2) {
                Text("جاهزية الجدول").font(.system(size: 12, weight: .bold, design: .rounded)).widgetAccentable()
                Text(readiness.map { "\($0)%" } ?? "—").font(.system(size: 18, weight: .heavy, design: .rounded).monospacedDigit())
                Text(status).font(.system(size: 12)).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            VStack(alignment: .leading, spacing: 8) {
                Eyebrow(text: "الجاهزية", symbol: "checkmark.shield")
                HStack {
                    Spacer(minLength: 0)
                    Ring(value: readiness)
                    Spacer(minLength: 0)
                }
                Spacer(minLength: 0)
                HStack(spacing: 5) {
                    Circle().fill(hasReading && conflicts > 0 ? Brand.warning : Brand.jade).frame(width: 7, height: 7)
                    Text(status)
                        .font(.system(size: 12, weight: .semibold))
                        .foregroundStyle(.white.opacity(0.9))
                        .lineLimit(1).minimumScaleFactor(0.8)
                }
            }
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        }
    }
}

@available(iOS 16.1, *)
private struct Ring: View {
    let value: Int?
    var body: some View {
        ZStack {
            Circle().stroke(Brand.jade.opacity(0.22), lineWidth: 9)
            Circle()
                .trim(from: 0, to: CGFloat(value ?? 0) / 100)
                .stroke(AngularGradient(colors: [Brand.jade, Brand.gold, Brand.jade], center: .center),
                        style: StrokeStyle(lineWidth: 9, lineCap: .round))
                .rotationEffect(.degrees(-90))
            VStack(spacing: -2) {
                Text(value.map { "\($0)" } ?? "—")
                    .font(.system(size: 26, weight: .heavy, design: .rounded).monospacedDigit())
                    .foregroundStyle(.white)
                Text("٪").font(.system(size: 11, weight: .bold)).foregroundStyle(Brand.gold)
            }
        }
        .frame(width: 78, height: 78)
    }
}

// MARK: - Live Activity and Dynamic Island
//
// The card shows the course CODE and the room (both sensitive: hidden while the device is locked if the person asked for that)
// and times. Never a course name, an instructor or the term. Numbers are Latin in both languages and roll when they change;
// text follows Dynamic Type up to the first accessibility size; the Always-On display gets quieter colours.

/// Where a tap goes: the timetable, or the changes page when the card says something moved.
private func lectureURL(_ s: LiveLectureState) -> URL { scheduleURL(s.changed == nil ? "schedules" : "scheduleChanges") }

@available(iOS 16.2, *)
struct NextLectureLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: NextLectureAttributes.self) { context in
            LiveFamily {
                LectureSmall(state: context.state, stale: context.isStale)
            } full: {
                LockScreenLecture(state: context.state, stale: context.isStale)
            }
            .activityBackgroundTint(Color(red: 0.05, green: 0.19, blue: 0.16))
            .activitySystemActionForegroundColor(Brand.gold)
            .widgetURL(lectureURL(context.state))
        } dynamicIsland: { context in
            let s = context.state
            let stale = context.isStale
            let url = lectureURL(s)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.leading) { Link(destination: url) { IslandLeading(state: s, stale: stale) } }
                DynamicIslandExpandedRegion(.trailing) { Link(destination: url) { IslandTrailing(state: s, stale: stale) } }
                DynamicIslandExpandedRegion(.center) { Link(destination: url) { IslandCenter(state: s, stale: stale) } }
                DynamicIslandExpandedRegion(.bottom) { IslandBottom(state: s, stale: stale) }
            } compactLeading: {
                IslandGlyph(state: s, stale: stale)
            } compactTrailing: {
                IslandTimer(state: s, stale: stale)
                    .font(.system(.caption, design: .rounded).weight(.bold))
                    .frame(maxWidth: 52)
            } minimal: {
                IslandGlyph(state: s, stale: stale)
            }
            .keylineTint(Brand.gold)
            .widgetURL(url)
        }
        .liveSmallFamily()
    }
}

/// The card's mode by its own dates: a card that was not refreshed still turns «running» and then «ended» on time.
/// A card that is stale AND still says «running» past its end is read as ended.
private func lectureMode(_ s: LiveLectureState, _ stale: Bool) -> LiveLectureState.Mode { s.mode(at: Date()) }

@available(iOS 16.2, *)
struct IslandGlyph: View {
    let state: LiveLectureState
    let stale: Bool
    var body: some View {
        let symbol: String = {
            switch lectureMode(state, stale) {
            case .cancelled: return "xmark.circle.fill"
            case .ended: return "checkmark.circle.fill"
            case .running: return "dot.radiowaves.left.and.right"
            case .upcoming: return "book.closed.fill"
            }
        }()
        Image(systemName: symbol).foregroundStyle(Brand.gold)
            .liveSpoken(state.spoken())
    }
}

@available(iOS 16.2, *)
struct IslandLeading: View {
    let state: LiveLectureState
    var stale = false
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            IslandGlyph(state: state, stale: stale)
            Text(verbatim: state.courseCode).font(.caption2.weight(.semibold)).foregroundStyle(.secondary).lineLimit(1)
                .privacySensitive()
        }
        .padding(.leading, 4)
        .liveTypeCap().liveDirection(english: state.english)
    }
}

@available(iOS 16.2, *)
struct IslandTrailing: View {
    let state: LiveLectureState
    var stale = false
    var body: some View {
        IslandTimer(state: state, stale: stale).font(.system(.title3, design: .rounded).weight(.heavy))
            .padding(.trailing, 4)
            .liveTypeCap()
    }
}

@available(iOS 16.2, *)
struct IslandCenter: View {
    let state: LiveLectureState
    var stale = false
    var body: some View {
        Text(verbatim: headline(state, lectureMode(state, stale)))
            .font(.headline).lineLimit(1)
            .liveTypeCap().liveDirection(english: state.english)
    }
}

/// The one line that says what the card is: «الجارية الآن» / «المحاضرة التالية» / «أُلغيت» / «انتهت».
private func headline(_ s: LiveLectureState, _ mode: LiveLectureState.Mode) -> String {
    switch mode {
    case .cancelled: return s.english ? "Cancelled" : "أُلغيت المحاضرة"
    case .ended: return s.english ? "Ended" : "انتهت المحاضرة"
    case .running: return s.english ? "Running now" : "الجارية الآن"
    case .upcoming:
        if s.isBetweenLectures(at: Date()) { return s.english ? "Between lectures" : "بين المحاضرتين" }
        return s.english ? "Next lecture" : "المحاضرة التالية"
    }
}

@available(iOS 16.2, *)
struct IslandBottom: View {
    let state: LiveLectureState
    var stale = false
    var body: some View {
        let mode = lectureMode(state, stale)
        VStack(spacing: 6) {
            VStack(spacing: 6) {
                HStack {
                    if !state.room.isEmpty {
                        Label { Text(verbatim: state.room) } icon: { Image(systemName: "mappin.and.ellipse") }.privacySensitive()
                    }
                    Spacer()
                    Text(verbatim: "\(ArabicText.clock(state.start)) – \(ArabicText.clock(state.end))").liveNumeric()
                        .environment(\.layoutDirection, .leftToRight)
                }
                .font(.caption.weight(.medium))
                if state.changed == .room {
                    Text(verbatim: state.english ? "The room changed" : "تغيّرت القاعة")
                        .font(.caption.weight(.bold)).foregroundStyle(Brand.gold)
                }
                if mode == .running || mode == .upcoming { LectureBar(start: state.start, end: state.end) }
            }
            .liveSpoken(state.spoken())
            if #available(iOS 17.0, *) {
                HStack { Spacer(minLength: 0); HideTodayButton(english: state.english) }
            }
        }
        .liveTypeCap().liveDirection(english: state.english)
    }
}

@available(iOS 16.2, *)
struct IslandTimer: View {
    let state: LiveLectureState
    var stale = false
    var body: some View {
        let now = Date()
        Group {
            switch lectureMode(state, stale) {
            case .upcoming: Text(timerInterval: now...max(state.start, now.addingTimeInterval(1)), countsDown: true)
            case .running: Text(timerInterval: state.start...state.end, countsDown: true)
            case .ended: Text(verbatim: "—")
            case .cancelled: Text(verbatim: "—")
            }
        }
        .liveNumeric()
        .foregroundStyle(Brand.gold)
        .multilineTextAlignment(.trailing)
        .environment(\.layoutDirection, .leftToRight)
        // The system draws this timer in the numerals of the locale it is given. The compact and expanded-trailing island regions
        // do not go through `liveDirection`, so on an Arabic phone they drew Arabic-Indic digits beside the Latin clock below.
        .environment(\.locale, Locale(identifier: state.english ? "en_US_POSIX" : "ar_KW@numbers=latn"))
    }
}

/// The small view (Apple Watch Smart Stack, CarPlay): the one thing that matters, big.
@available(iOS 16.2, *)
struct LectureSmall: View {
    let state: LiveLectureState
    let stale: Bool
    var body: some View {
        VStack(alignment: .leading, spacing: 2) {
            Text(verbatim: state.courseCode).font(.headline).lineLimit(1).privacySensitive()
            IslandTimer(state: state, stale: stale).font(.title2.weight(.bold))
            Text(verbatim: headline(state, lectureMode(state, stale))).font(.caption2).foregroundStyle(.secondary)
        }
        .liveSpoken(state.spoken())
        .liveTypeCap().liveDirection(english: state.english)
    }
}

@available(iOS 16.2, *)
struct LockScreenLecture: View {
    let state: LiveLectureState
    var stale = false
    @Environment(\.isLuminanceReduced) private var dim
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        let now = Date()
        let mode = lectureMode(state, stale)
        let gold = LiveDim.color(Brand.gold, dim)
        VStack(alignment: .leading, spacing: 10) {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    Label(headline(state, mode), systemImage: mode == .running ? "dot.radiowaves.left.and.right" : mode == .cancelled ? "xmark.circle" : "clock")
                        .font(.footnote.weight(.bold)).foregroundStyle(gold)
                    Spacer()
                    if !typeSize.isAccessibilitySize {
                        Text(verbatim: state.english ? "Academic Decision" : "القرار الأكاديمي").font(.caption2.weight(.heavy)).foregroundStyle(.white.opacity(0.5))
                    }
                }
                HStack(alignment: .center, spacing: 12) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(verbatim: state.courseCode).font(.title3.weight(.bold)).foregroundStyle(.white).lineLimit(1).privacySensitive()
                        if !state.room.isEmpty {
                            Label { Text(verbatim: state.room) } icon: { Image(systemName: "mappin.and.ellipse") }
                                .font(.caption.weight(.medium)).foregroundStyle(.white.opacity(0.75)).lineLimit(1).privacySensitive()
                        }
                        if state.changed == .room {
                            Text(verbatim: state.english ? "The room changed" : "تغيّرت القاعة").font(.caption.weight(.bold)).foregroundStyle(gold)
                        }
                    }
                    Spacer(minLength: 0)
                    VStack(alignment: .trailing, spacing: 2) {
                        IslandTimer(state: state, stale: stale).font(.system(.title, design: .rounded).weight(.heavy)).frame(maxWidth: 140)
                        if mode == .running || mode == .upcoming {
                            Text(verbatim: mode == .running ? (state.english ? "until \(ArabicText.clock(state.end))" : "حتى \(ArabicText.clock(state.end))")
                                                           : (state.english ? "starts \(ArabicText.clock(state.start))" : "تبدأ \(ArabicText.clock(state.start))"))
                                .font(.caption2.weight(.semibold)).foregroundStyle(.white.opacity(0.7))
                        }
                    }
                }
                if mode == .running || mode == .upcoming, !dim { LectureBar(start: state.start, end: state.end) }
            }
            .liveSpoken(state.spoken(at: now))
            HStack(alignment: .center) {
                if state.after > 0, mode != .cancelled, !typeSize.isAccessibilitySize {
                    Text(verbatim: state.english ? "\(state.after) more today" : "وبعدها \(ArabicText.lectures(state.after)) اليوم")
                        .font(.caption2).foregroundStyle(.white.opacity(0.6))
                }
                Spacer(minLength: 0)
                if #available(iOS 17.0, *), !dim { HideTodayButton(english: state.english) }
            }
        }
        .padding(16)
        .background { if dim { Color.black } else { BrandField() } }
        .liveTypeCap().liveDirection(english: state.english)
    }
}

/// «إخفاء لليوم»: the activity's one button. It hides the card; the schedule itself is untouched.
@available(iOS 17.0, *)
struct HideTodayButton: View {
    var english = false
    var body: some View {
        Button(intent: HideLiveLectureTodayIntent()) {
            Label(english ? "Hide for today" : "إخفاء لليوم", systemImage: "eye.slash")
                .font(.caption2.weight(.bold))
                .padding(.horizontal, 8).frame(minHeight: 24)
        }
        .buttonStyle(.plain)
        .foregroundStyle(Brand.gold)
        .background(.white.opacity(0.12), in: Capsule())
        .accessibilityLabel(english ? "Hide the next lecture from the Lock Screen until tomorrow" : "إخفاء المحاضرة التالية من شاشة القفل حتى الغد")
    }
}


// Home Screen reading of the app's existing, role-scoped briefing.
@available(iOS 17.0, *)
struct ScheduleQuickAccessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ScheduleQuickAccess", provider: BriefProvider()) { entry in
            QuickPanel(title: "الجدول", tint: Color(red: 0.1451, green: 0.2941, blue: 0.4627),
                first: ("جدول اليوم", "calendar", scheduleURL("schedules")),
                second: ("الجاهزية", "checkmark.circle", scheduleURL("intelligence")), reading: reading(entry), symbol: "calendar")
        }
        .configurationDisplayName("الجدول · نظرة موجزة")
        .description("نظرة على المعلومات المتاحة في التطبيق.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
    }

    private func reading(_ entry: BriefEntry) -> QuickReading? {
        guard let b = entry.briefing else { return nil }
        let focus = b.focus(at: entry.date)
        var metrics: [(String, Int)] = []
        if let ready = b.readiness { metrics.append(("الجاهزية ٪", ready)) }
        if let conflicts = b.conflicts { metrics.append(("التعارضات", conflicts)) }
        let lecture = focus?.lecture
        return QuickReading(headline: lecture?.courseName ?? b.headline ?? "جدول اليوم",
            detail: lecture.map { "\($0.room) · " + (focus?.running == true ? "جارية الآن" : "التالية") } ?? b.termName,
            metrics: metrics, url: scheduleURL("schedules"), date: b.updatedAt,
            compactHeadline: lecture.map { $0.start.formatted(date: .omitted, time: .shortened) } ?? "جدول اليوم",
            compactDetail: lecture == nil ? "" : (focus?.running == true ? "محاضرة جارية" : "المحاضرة التالية"))
    }
}

@available(iOS 17.0, *)
private struct QuickReading {
    var headline: String
    var detail: String
    var metrics: [(String, Int)]
    var url: URL
    var date: Date?
    var english = false
    var progress: Double? = nil
    var compactHeadline: String? = nil
    var compactDetail: String? = nil
}

@available(iOS 17.0, *)
private struct QuickPanel: View {
    let title: String
    let tint: Color
    let first: (String, String, URL)
    let second: (String, String, URL)
    let reading: QuickReading?
    let symbol: String
    @Environment(\.widgetFamily) private var family

    var body: some View {
        Group {
            if family == .systemSmall {
                VStack(alignment: .leading, spacing: 8) {
                    Label(title, systemImage: symbol).font(.caption.weight(.semibold))
                    Spacer(minLength: 0)
                    Text(reading?.compactHeadline ?? first.0)
                        .font(.headline.weight(.semibold)).lineLimit(3)
                    if let detail = reading?.compactDetail, !detail.isEmpty {
                        Text(detail).font(.caption).lineLimit(1).foregroundStyle(.white.opacity(0.8))
                    }
                }
            } else {
        VStack(alignment: .leading, spacing: 9) {
            HStack(spacing: 7) {
                Image(systemName: symbol).font(.caption.weight(.semibold))
                    .padding(6).background(.white.opacity(0.17), in: Circle())
                Text(title).font(.subheadline.weight(.semibold))
                Spacer(minLength: 0)
                if let date = reading?.date {
                    Text(date, style: .relative).font(.caption2).foregroundStyle(.white.opacity(0.8))
                }
            }
            if let reading {
                Link(destination: reading.url) {
                    VStack(alignment: .leading, spacing: 4) {
                        Text(reading.headline).font(.headline.weight(.semibold)).lineLimit(family == .systemLarge ? 4 : 2)
                        if !reading.detail.isEmpty {
                            Text(reading.detail).font(.caption).foregroundStyle(.white.opacity(0.84)).lineLimit(2)
                        }
                        if let progress = reading.progress {
                            ProgressView(value: progress).tint(.white)
                        }
                    }.frame(maxWidth: .infinity, alignment: .leading)
                }.privacySensitive()
                if !reading.metrics.isEmpty {
                    HStack(spacing: 6) {
                        ForEach(Array(reading.metrics.prefix(2).enumerated()), id: \.offset) { _, metric in
                            HStack(spacing: 5) {
                                Text("\(metric.1)").font(.subheadline.monospacedDigit().weight(.bold))
                                Text(metric.0).font(.caption2).lineLimit(1).minimumScaleFactor(0.7)
                            }
                            .frame(maxWidth: .infinity)
                            .padding(.vertical, 5)
                            .background(.white.opacity(0.15), in: RoundedRectangle(cornerRadius: 9))
                        }
                    }.privacySensitive()
                }
            }
            if family == .systemLarge || reading == nil {
                Spacer(minLength: 0)
                HStack(spacing: 8) {
                    shortcut(first)
                    shortcut(second)
                }
            }
        }
            }
        }
        .widgetURL(reading?.url ?? first.2)
        .foregroundStyle(.white)
        .environment(\.layoutDirection, reading?.english == true ? .leftToRight : .rightToLeft)
        .containerBackground(for: .widget) {
            ZStack(alignment: .topTrailing) {
                LinearGradient(colors: [tint, tint.opacity(0.85), Color(white: 0.09)], startPoint: .topLeading, endPoint: .bottomTrailing)
                Circle().stroke(.white.opacity(0.08), lineWidth: 20).frame(width: 120, height: 120).offset(x: 35, y: -65)
            }.clipped()
        }
    }

    private func shortcut(_ item: (String, String, URL)) -> some View {
        Link(destination: item.2) {
            HStack(spacing: 6) {
                Image(systemName: item.1).font(.caption.weight(.semibold))
                Text(item.0).font(.caption.weight(.semibold)).lineLimit(2)
                Spacer(minLength: 0)
            }.padding(9).frame(maxWidth: .infinity, alignment: .leading)
                .background(.white.opacity(0.16), in: RoundedRectangle(cornerRadius: 11))
        }
    }
}

/// CarPlay displays small widgets in a shared vehicle. Keep account-specific screens disfavored there.
extension WidgetConfiguration {
    func accountCarPlayPolicy() -> some WidgetConfiguration {
        if #available(iOS 17.0, *) {
            return disfavoredLocations(carPlayAccountLocations, for: [.systemSmall])
        }
        return self
    }
}

@available(iOS 17.0, *)
private var carPlayAccountLocations: [WidgetLocation] {
    if #available(iOS 26.0, *) { return [.carPlay] }
    return []
}
