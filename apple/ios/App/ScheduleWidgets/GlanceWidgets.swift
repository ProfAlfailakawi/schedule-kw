import WidgetKit
import SwiftUI
import AppIntents

// The widgets built on the day thread (Shared/DayRibbon.swift): «يومي كله», a chosen department, and the car.

/// Today's thread inside another widget.
@available(iOS 16.1, *)
struct ThreadLine: View {
    let entry: BriefEntry
    var height: CGFloat = 20
    var hours = false
    @Environment(\.widgetRenderingMode) private var mode

    var body: some View {
        let lectures = entry.briefing?.ordered ?? []
        DayRibbon(lectures: lectures, now: entry.date,
                  span: DayRibbonSpan(lectures.map { (ScheduleDay.minutes($0.start), ScheduleDay.minutes($0.end)) }),
                  height: height, hours: hours, plain: mode != .fullColor)
    }
}

/// «كيف يومي كله؟»: the day on its thread; the large size strings the five days under each other.
@available(iOS 16.1, *)
struct WholeDayView: View {
    let entry: BriefEntry
    var caption = "يومي"
    var note: String? = nil
    var section: Int? = nil
    var familyOverride: WidgetFamily? = nil
    @Environment(\.widgetFamily) private var systemFamily
    @Environment(\.widgetRenderingMode) private var mode
    private var family: WidgetFamily { familyOverride ?? systemFamily }
    private static let dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"]

    var body: some View {
        content
            .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
            .environment(\.layoutDirection, .rightToLeft)
            .environment(\.locale, Locale(identifier: "ar"))
            .field(family)
            .widgetURL(scheduleURL("schedules"))
    }

    private var lectures: [BriefLecture] { entry.briefing?.ordered ?? [] }

    @ViewBuilder private var content: some View {
        if entry.briefing == nil || entry.stale {
            EmptyDay(briefing: entry.briefing, stale: entry.stale)
        } else {
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 4) {
                    Eyebrow(text: caption, symbol: "calendar.day.timeline.right")
                    Spacer(minLength: 4)
                    if entry.old, let at = entry.briefing?.updatedAt {
                        Text("آخر تحديث \(at, style: .relative)").font(.system(size: 10)).foregroundStyle(.white.opacity(0.6)).lineLimit(1)
                    } else {
                        Text(ArabicText.lectures(lectures.count)).font(.system(size: 11, weight: .semibold)).foregroundStyle(.white.opacity(0.7)).lineLimit(1)
                    }
                }
                if let note { Text(note).font(.system(size: 10)).foregroundStyle(Brand.gold).lineLimit(1) }
                if family == .systemLarge, let week = entry.week {
                    weekBoard(week)
                } else {
                    today
                }
            }
        }
    }

    @ViewBuilder private var today: some View {
        let focus = entry.briefing?.focus(at: entry.date)
        Spacer(minLength: 0)
        DayRibbon(lectures: lectures, now: entry.date, span: DayRibbonSpan(ranges(lectures)),
                  height: family == .systemSmall ? 30 : 38, hours: family != .systemSmall, plain: mode != .fullColor)
        Spacer(minLength: 0)
        if let focus {
            HStack(spacing: 6) {
                Text(focus.running ? "حتى \(ArabicText.clock(focus.lecture.end))" : ArabicText.clock(focus.lecture.start))
                    .font(.system(size: 17, weight: .heavy, design: .rounded).monospacedDigit())
                    .foregroundStyle(Brand.gold)
                Text(focus.lecture.room.isEmpty ? focus.lecture.courseCode : focus.lecture.room)
                    .font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(1).privacySensitive()
                Spacer(minLength: 0)
            }
        } else {
            Text(entry.briefing?.weekend == true ? "عطلة نهاية الأسبوع" : (lectures.isEmpty ? "لا محاضرات اليوم" : "انتهت محاضرات اليوم"))
                .font(.system(size: 13, weight: .bold, design: .rounded)).foregroundStyle(.white).lineLimit(2)
        }
    }

    private func weekBoard(_ week: ScheduleGlance) -> some View {
        let today = ScheduleDay.weekday(entry.date)
        let days = (0..<5).map { ScheduleDay.lectures(week, day: $0, on: entry.date, names: ScheduleDay.names(entry.briefing), section: section) }
        let span = DayRibbonSpan(ranges(days.flatMap { $0 }))
        return VStack(spacing: 6) {
            ForEach(0..<5, id: \.self) { d in
                let list = d == today ? lectures : days[d]
                HStack(spacing: 8) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text(Self.dayNames[d]).font(.system(size: 12, weight: d == today ? .heavy : .semibold, design: .rounded))
                            .foregroundStyle(d == today ? Brand.gold : .white.opacity(0.75))
                        Text(ArabicText.lectures(list.count)).font(.system(size: 9)).foregroundStyle(.white.opacity(0.5))
                    }
                    .lineLimit(1).minimumScaleFactor(0.8)
                    .frame(width: 66, alignment: .leading)
                    DayRibbon(lectures: list, now: d == today ? entry.date : nil, span: span, height: 34, plain: mode != .fullColor)
                }
                .padding(.horizontal, 6).padding(.vertical, 2)
                .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.white.opacity(d == today ? 0.09 : 0)))
            }
            Spacer(minLength: 0)
        }
    }

    private func ranges(_ list: [BriefLecture]) -> [(Int, Int)] {
        list.map { (ScheduleDay.minutes($0.start), ScheduleDay.minutes($0.end)) }
    }
}

/// The kind people already placed, redrawn as the day thread.
@available(iOS 17.0, *)
struct ScheduleQuickAccessWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ScheduleQuickAccess", provider: BriefProvider()) { entry in
            WholeDayView(entry: entry)
        }
        .configurationDisplayName("يومي كله")
        .description("يومك على خيطٍ واحد: المحاضرات والفراغات ومؤشر الآن. وفي الحجم الكبير أسبوعك كله.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .accountCarPlayPolicy()
        .schedulePush()
    }
}

// MARK: - «قسم محدد»

@available(iOS 17.0, *)
struct ScheduleSectionEntity: AppEntity {
    let id: String
    let name: String
    static var typeDisplayRepresentation = TypeDisplayRepresentation(name: "القسم")
    var displayRepresentation: DisplayRepresentation { DisplayRepresentation(title: "\(name)") }
    static var defaultQuery = ScheduleSectionQuery()
}

/// The departments of this person's own week: nothing they could not already see in the app.
@available(iOS 17.0, *)
struct ScheduleSectionQuery: EntityQuery {
    private func all() -> [ScheduleSectionEntity] {
        (GlanceSource<ScheduleGlance>.schedule.saved?.reading.sections ?? []).map { ScheduleSectionEntity(id: String($0.id), name: $0.name) }
    }
    /// A removed department stays as itself, so the widget can say why it shows everything instead.
    func entities(for identifiers: [String]) async throws -> [ScheduleSectionEntity] {
        let known = all()
        return identifiers.map { id in known.first { $0.id == id } ?? ScheduleSectionEntity(id: id, name: "قسم لم يعد متاحاً") }
    }
    func suggestedEntities() async throws -> [ScheduleSectionEntity] { all() }
}

@available(iOS 17.0, *)
struct ScheduleSectionIntent: WidgetConfigurationIntent {
    static var title: LocalizedStringResource = "اختيار القسم"
    static var description = IntentDescription("اتركه فارغاً ليبقى «تلقائي»: كل أقسامك.")
    @Parameter(title: "القسم (فارغ: تلقائي)") var section: ScheduleSectionEntity?
}

@available(iOS 17.0, *)
struct SectionEntry: TimelineEntry {
    let base: BriefEntry
    var section: Int? = nil
    var caption = "كل أقسامي"
    var note: String? = nil
    var date: Date { base.date }
    var relevance: TimelineEntryRelevance? { base.relevance }
}

@available(iOS 17.0, *)
struct SectionProvider: AppIntentTimelineProvider {
    func placeholder(in context: Context) -> SectionEntry { SectionEntry(base: .sample, caption: "قسمي") }

    private func choice(_ intent: ScheduleSectionIntent) -> (section: Int?, caption: String, note: String?) {
        guard let chosen = intent.section else { return (nil, "كل أقسامي", nil) }
        let saved = GlanceSource<ScheduleGlance>.schedule.saved
        if let id = Int(chosen.id), let match = saved?.reading.sections.first(where: { $0.id == id }) { return (id, match.name, nil) }
        return (nil, "كل أقسامي", saved == nil ? "يظهر القسم بعد اتصال الودجت" : "القسم المختار لم يعد متاحاً")
    }

    private func entry(_ base: BriefEntry, _ intent: ScheduleSectionIntent) -> SectionEntry {
        let c = choice(intent)
        return SectionEntry(base: base, section: c.section, caption: c.caption, note: c.note)
    }

    func snapshot(for configuration: ScheduleSectionIntent, in context: Context) async -> SectionEntry {
        let (briefing, saved) = BriefEntry.stored()
        if briefing == nil, context.isPreview { return placeholder(in: context) }
        return entry(.at(Date(), briefing: briefing, saved: saved, pin: nil, section: choice(configuration).section), configuration)
    }

    func timeline(for configuration: ScheduleSectionIntent, in context: Context) async -> Timeline<SectionEntry> {
        let answer = await GlanceSource<ScheduleGlance>.schedule.refresh()
        let t = BriefProvider.timeline(failed: answer == .failed, needle: true, section: choice(configuration).section)
        return Timeline(entries: t.entries.map { entry($0, configuration) }, policy: t.policy)
    }
}

@available(iOS 17.0, *)
struct ScheduleSectionWidget: Widget {
    var body: some WidgetConfiguration {
        AppIntentConfiguration(kind: "ScheduleSection", intent: ScheduleSectionIntent.self, provider: SectionProvider()) { entry in
            WholeDayView(entry: entry.base, caption: entry.caption, note: entry.note, section: entry.section)
        }
        .configurationDisplayName("يوم قسم")
        .description("خيط يوم قسمٍ تختاره من أقسامك، أو «تلقائي» لها كلها.")
        .supportedFamilies([.systemSmall, .systemMedium, .systemLarge])
        .accountCarPlayPolicy()
        .schedulePush()
    }
}

// MARK: - The car: a time and a room, no course name, no buttons

@available(iOS 17.0, *)
struct ScheduleCarWidget: Widget {
    var body: some WidgetConfiguration {
        StaticConfiguration(kind: "ScheduleCar", provider: BriefProvider(needle: false)) { entry in
            ScheduleCarView(entry: entry)
        }
        .configurationDisplayName("موعدي القادم · للسيارة")
        .description("الوقت والقاعة بخطٍّ كبير، بلا اسم المقرر.")
        .supportedFamilies([.systemSmall])
        .schedulePush()
    }
}

@available(iOS 17.0, *)
struct ScheduleCarView: View {
    let entry: BriefEntry

    var body: some View {
        let focus = entry.stale ? nil : entry.briefing?.focus(at: entry.date)
        VStack(alignment: .leading, spacing: 4) {
            if let focus {
                Text(ArabicText.clock(focus.running ? focus.lecture.end : focus.lecture.start))
                    .font(.system(size: 46, weight: .heavy, design: .rounded).monospacedDigit())
                    .foregroundStyle(Brand.gold)
                    .widgetAccentable()
                    .lineLimit(1).minimumScaleFactor(0.6)
                Text((focus.running ? "حتى · " : "") + (focus.lecture.room.isEmpty ? "بلا قاعة" : focus.lecture.room))
                    .font(.system(size: 20, weight: .bold, design: .rounded))
                    .foregroundStyle(.white)
                    .lineLimit(1).minimumScaleFactor(0.6)
                    .privacySensitive()
            } else {
                Image(systemName: entry.briefing == nil || entry.stale ? "iphone" : "checkmark.seal")
                    .font(.system(size: 28, weight: .bold)).foregroundStyle(Brand.jade)
                Text(entry.briefing == nil || entry.stale ? "افتح التطبيق" : "لا محاضرات باقية")
                    .font(.system(size: 17, weight: .bold, design: .rounded)).foregroundStyle(.white)
                    .lineLimit(2).minimumScaleFactor(0.8)
            }
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .leading)
        .environment(\.layoutDirection, .rightToLeft)
        .field(.systemSmall)
        .widgetURL(scheduleURL("schedules"))
    }
}
