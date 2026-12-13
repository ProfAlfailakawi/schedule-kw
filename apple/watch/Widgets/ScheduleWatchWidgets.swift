import RelevanceKit
import SwiftUI
import WidgetKit

// MARK: - Complications and the Smart Stack
//
// Both widgets read the snapshot the watch app keeps in the shared keychain item (WatchVault): no network,
// no App Group. The timeline has an entry at every moment what they say changes (starts, ends, the
// countdown appearing, midnight), so the face stays right without waking anything. Each entry carries how
// relevant it is (TimelineEntryRelevance), and `relevance()` tells the system when the day's lectures are,
// so the Smart Stack raises «يومي» as a lecture nears.

@main
struct ScheduleWatchWidgets: WidgetBundle {
    var body: some Widget {
        NextLectureComplication()
        DayStackWidget()
        RoleComplication()
    }
}

struct WatchEntry: TimelineEntry {
    let date: Date
    let snapshot: WatchSnapshot?
    let relevance: TimelineEntryRelevance?
}

struct WatchDayProvider: TimelineProvider {
    func placeholder(in context: Context) -> WatchEntry {
        WatchEntry(date: Date(), snapshot: .sample(at: Date(), text: .current), relevance: nil)
    }

    func getSnapshot(in context: Context, completion: @escaping (WatchEntry) -> Void) {
        let now = Date()
        let kept = WatchVault.read()
        // The gallery shows a sample day while the watch has nothing to show yet.
        let shown = context.isPreview && !WatchSnapshot.day(kept, at: now).hasDay ? .sample(at: now, text: .current) : kept
        completion(WatchEntry(date: now, snapshot: shown, relevance: nil))
    }

    func getTimeline(in context: Context, completion: @escaping (Timeline<WatchEntry>) -> Void) {
        let now = Date()
        guard let s = WatchVault.read() else {
            // Nothing yet: the app reloads the widgets when the first snapshot arrives.
            completion(Timeline(entries: [WatchEntry(date: now, snapshot: nil, relevance: nil)], policy: .never))
            return
        }
        let entries = s.timelineDates(from: now).map { date in
            WatchEntry(date: date, snapshot: s, relevance: TimelineEntryRelevance(score: s.relevance(at: date)))
        }
        completion(Timeline(entries: entries, policy: .atEnd))
    }

    /// When the day's lectures are (from a little before each until it ends), for the Smart Stack.
    func relevance() async -> WidgetRelevance<Void> {
        guard let s = WatchVault.read() else { return WidgetRelevance([]) }
        return WidgetRelevance(s.relevantSpans(from: Date()).map(Self.attribute))
    }

    private static func attribute(_ span: DateInterval) -> WidgetRelevanceAttribute<Void> {
        if #available(watchOS 26.0, *) {
            return WidgetRelevanceAttribute(context: .date(interval: span, kind: .scheduled))
        }
        return WidgetRelevanceAttribute(context: .date(from: span.start, to: span.end))
    }
}

// MARK: - «المحاضرة التالية»: every complication shape

struct NextLectureComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WatchKinds.next, provider: WatchDayProvider()) { entry in
            NextLectureView(entry: entry)
        }
        .configurationDisplayName(WatchText.current.nextName)
        .description(WatchText.current.nextDescription)
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}

// MARK: - «يومي»: the Smart Stack card

struct DayStackWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WatchKinds.day, provider: WatchDayProvider()) { entry in
            DayCardView(entry: entry)
        }
        .configurationDisplayName(WatchText.current.dayName)
        .description(WatchText.current.dayDescription)
        .supportedFamilies([.accessoryRectangular])
    }
}

// MARK: - «دوري»: the one number of the person's work, on every complication shape
//
// Committee chair: «تسليم الجدول: 3 أيام». Head of department: «ينتظر توقيعك: 2». Registrars: «سلّم 14 من 22». Deans: «مقبول 8 من 12».
// A role with no number of its own (or a reading too old to count on) shows the next lecture instead, so the face is never empty.

struct RoleComplication: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: WatchKinds.role, provider: WatchDayProvider()) { entry in
            RoleFaceView(entry: entry)
        }
        .configurationDisplayName(WatchText.current.roleFaceName)
        .description(WatchText.current.roleFaceDescription)
        .supportedFamilies([.accessoryCircular, .accessoryRectangular, .accessoryInline, .accessoryCorner])
    }
}

struct RoleFaceView: View {
    let entry: WatchEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let text = WatchText.current
        let glance = entry.snapshot.flatMap { s -> WatchRoleGlance? in
            guard s.status == .signedIn else { return nil }
            return text.roleGlance(s.extras, now: entry.date)
        }
        if let glance {
            numbers(glance)
                .watchLanguage(text)
                .containerBackground(for: .widget) { WatchStyle.field }
        } else {
            // No number to show: the next lecture, as the other complication draws it.
            NextLectureView(entry: entry)
        }
    }

    @ViewBuilder
    private func numbers(_ g: WatchRoleGlance) -> some View {
        let tone = g.tone.map { WatchStyle.theme.color(for: $0) } ?? WatchStyle.gold
        switch family {
        case .accessoryCircular:
            ZStack {
                AccessoryWidgetBackground()
                VStack(spacing: 0) {
                    Text(g.big)
                        .font(.system(.title3, design: .rounded).weight(.bold).monospacedDigit())
                        .minimumScaleFactor(0.5)
                        .lineLimit(1)
                        .foregroundStyle(tone)
                    Text(g.caption).font(.system(size: 9)).lineLimit(1).minimumScaleFactor(0.6)
                }
                .padding(2)
            }
        case .accessoryCorner:
            Text(g.big)
                .font(.system(.title3, design: .rounded).weight(.semibold).monospacedDigit())
                .foregroundStyle(tone)
                .widgetCurvesContent()
                .widgetLabel { Text(g.caption) }
        case .accessoryInline:
            Text(g.line)
        default:
            VStack(alignment: .leading, spacing: 1) {
                Text(g.caption).font(.caption2.weight(.semibold)).foregroundStyle(WatchStyle.jade).widgetAccentable()
                Text(g.big).font(.system(.title2, design: .rounded).weight(.bold).monospacedDigit()).foregroundStyle(tone)
                    .lineLimit(1).minimumScaleFactor(0.6)
                Text(g.line).font(.caption2).foregroundStyle(.secondary).lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: - What an entry says

private struct Glance {
    let day: WatchDay
    let snapshot: WatchSnapshot?
    let date: Date
    let text = WatchText.current

    init(_ entry: WatchEntry) {
        day = WatchSnapshot.day(entry.snapshot, at: entry.date)
        snapshot = entry.snapshot
        date = entry.date
    }

    func clock(_ d: Date) -> String { snapshot?.clock(d) ?? "" }

    /// «قاعة 204 · CS101»: where first, then the code (when the name is not already the code).
    func place(_ f: WatchFocus) -> String {
        let code = f.item.title.isEmpty ? "" : f.item.code
        return [f.item.place, code].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    /// «التالية · 10:00» or «الجارية الآن · حتى 11:15».
    func heading(_ f: WatchFocus) -> String {
        f.running ? "\(text.running) · \(text.until(clock(f.item.end)))" : "\(text.next) · \(clock(f.item.start))"
    }

    /// The short line of a state with nothing to count down to.
    var stateLine: String { text.kit.shortLine(for: day) }

    /// What VoiceOver says for the whole widget: clock times, never «in N minutes» (the widget is only redrawn
    /// at its timeline entries), and for an old reading, when it was read.
    var spoken: String {
        guard let s = snapshot else { return stateLine }
        switch day {
        case .focus(let f): return text.glanceLabel(f, clock: s.clock)
        case .stale(let at): return text.staleGlanceLabel(text.stale, readAt: at, now: date, zone: s.timeZone)
        case .partial(let at): return text.staleGlanceLabel(text.partial, readAt: at, now: date, zone: s.timeZone)
        default: return stateLine
        }
    }

    var hasChanges: Bool { snapshot?.hasChanges(at: date) ?? false }
}

struct NextLectureView: View {
    let entry: WatchEntry
    @Environment(\.widgetFamily) private var family

    var body: some View {
        let g = Glance(entry)
        content(g)
            .watchLanguage(g.text)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(g.spoken)
            .containerBackground(for: .widget) { WatchStyle.field }
    }

    @ViewBuilder
    private func content(_ g: Glance) -> some View {
        switch family {
        case .accessoryCircular: CircularFace(g: g)
        case .accessoryCorner: CornerFace(g: g)
        case .accessoryInline: InlineFace(g: g)
        default: RectangularFace(g: g)
        }
    }
}

struct DayCardView: View {
    let entry: WatchEntry

    var body: some View {
        let g = Glance(entry)
        DayCard(g: g)
            .watchLanguage(g.text)
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(g.spoken)
            .containerBackground(for: .widget) { WatchStyle.field }
    }
}

// MARK: - Shapes

/// The start time in a ring that empties as the lecture nears (or the end time in a ring that fills while it runs).
private struct CircularFace: View {
    let g: Glance

    var body: some View {
        switch g.day {
        case .focus(let f) where f.running:
            ring(f.item.start...f.item.end, countsDown: false, clock: g.clock(f.item.end))
        case .focus(let f) where f.showsCountdown(at: g.date):
            ring(f.item.start.addingTimeInterval(-3 * 3600)...f.item.start, countsDown: true, clock: g.clock(f.item.start))
        case .focus(let f):
            ZStack {
                AccessoryWidgetBackground()
                stack(clock: g.clock(f.item.start))
            }
        default:
            ZStack {
                AccessoryWidgetBackground()
                Image(systemName: WatchStyle.symbol(for: g.day))
                    .font(.title3)
                    .widgetAccentable()
            }
        }
    }

    private func ring(_ span: ClosedRange<Date>, countsDown: Bool, clock: String) -> some View {
        ZStack {
            ProgressView(timerInterval: span, countsDown: countsDown) {
                EmptyView()
            } currentValueLabel: {
                EmptyView()
            }
            .progressViewStyle(.circular)
            .tint(WatchStyle.gold)
            stack(clock: clock)
        }
    }

    private func stack(clock: String) -> some View {
        VStack(spacing: 0) {
            Image(systemName: WatchStyle.itemSymbol)
                .font(.system(size: 10))
                .widgetAccentable()
            Text(clock)
                .font(.system(.body, design: .rounded).weight(.semibold).monospacedDigit())
                .minimumScaleFactor(0.6)
                .lineLimit(1)
        }
    }
}

/// The time in the corner, with the hall along the bezel.
private struct CornerFace: View {
    let g: Glance

    var body: some View {
        switch g.day {
        case .focus(let f):
            Text(g.clock(f.running ? f.item.end : f.item.start))
                .font(.system(.title3, design: .rounded).weight(.semibold).monospacedDigit())
                .widgetCurvesContent()
                .widgetLabel {
                    Text(g.place(f).isEmpty ? f.item.name : g.place(f))
                }
        default:
            Image(systemName: WatchStyle.symbol(for: g.day))
                .font(.title3)
                .widgetAccentable()
                .widgetLabel {
                    Text(g.stateLine)
                }
        }
    }
}

/// One line above the time: «التالية · 10:00 · قاعة 204», shortened to fit.
private struct InlineFace: View {
    let g: Glance

    var body: some View {
        switch g.day {
        case .focus(let f):
            ViewThatFits {
                Text(g.place(f).isEmpty ? g.heading(f) : "\(g.heading(f)) · \(g.place(f))")
                Text(g.heading(f))
                Text(g.clock(f.running ? f.item.end : f.item.start))
            }
        default:
            Text(g.stateLine)
        }
    }
}

/// Three lines: what and when, the course, where.
private struct RectangularFace: View {
    let g: Glance

    var body: some View {
        switch g.day {
        case .focus(let f):
            VStack(alignment: .leading, spacing: 1) {
                Label(g.heading(f), systemImage: WatchStyle.itemSymbol)
                    .font(.caption2.weight(.semibold))
                    .widgetAccentable()
                Text(f.item.name)
                    .font(.headline)
                    .lineLimit(1)
                Text(g.place(f))
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            StateLines(g: g)
        }
    }
}

/// The Smart Stack card: the same three lines, with the live countdown and the «تغييرات الجدول» mark.
private struct DayCard: View {
    let g: Glance

    var body: some View {
        switch g.day {
        case .focus(let f):
            VStack(alignment: .leading, spacing: 1) {
                HStack(spacing: 4) {
                    Image(systemName: WatchStyle.itemSymbol)
                    Text(f.running ? g.text.running : g.text.next)
                    Spacer(minLength: 2)
                    if g.hasChanges {
                        Image(systemName: WatchStyle.changesSymbol)
                            .foregroundStyle(WatchStyle.gold)
                    }
                }
                .font(.caption2.weight(.semibold))
                .foregroundStyle(f.running ? WatchStyle.gold : WatchStyle.jade)
                .widgetAccentable()
                Text(f.item.name)
                    .font(.headline)
                    .lineLimit(1)
                HStack(spacing: 4) {
                    if f.showsCountdown(at: g.date) {
                        Text(timerInterval: f.countdown(from: g.date), countsDown: true)
                            .monospacedDigit()
                            .foregroundStyle(WatchStyle.gold)
                            .clockDirection()
                            .fixedSize()
                    } else {
                        Text(g.clock(f.item.start))
                            .monospacedDigit()
                            .foregroundStyle(WatchStyle.gold)
                    }
                    if !g.place(f).isEmpty {
                        Text(g.place(f))
                            .foregroundStyle(.secondary)
                            .lineLimit(1)
                    }
                }
                .font(.caption2)
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        default:
            StateLines(g: g)
        }
    }
}

private struct StateLines: View {
    let g: Glance

    var body: some View {
        VStack(alignment: .leading, spacing: 1) {
            Label(WatchText.current.appName, systemImage: WatchStyle.symbol(for: g.day))
                .font(.caption2.weight(.semibold))
                .foregroundStyle(WatchStyle.jade)
                .widgetAccentable()
            Text(g.stateLine)
                .font(.headline)
                .lineLimit(2)
            if case .stale(let read) = g.day {
                Text(g.text.lastUpdate(g.text.when(read, now: g.date, zone: g.snapshot?.timeZone ?? .current)))
                    .font(.caption2)
                    .foregroundStyle(.secondary)
                    .lineLimit(1)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}
