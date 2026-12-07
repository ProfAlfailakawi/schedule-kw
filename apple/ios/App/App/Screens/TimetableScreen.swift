import SwiftUI

// MARK: - الجدول الدراسي (native, read-only): list / week / rooms
//
// Editing, publishing, import and drag-and-drop stay in the web (the button on every screen lifts the
// native layer and shows the same destination there).

enum TimetableMode: String, CaseIterable, Identifiable {
    case list, week, rooms
    var id: String { rawValue }
    var title: String { self == .list ? "قائمة" : self == .week ? "أسبوع" : "قاعات" }
    var symbol: String { self == .list ? "list.bullet" : self == .week ? "calendar" : "building.2" }
}

struct NativeTimetableScreen: View {
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var session = ScheduleNative.session
    @ObservedObject private var me = ScheduleNative.me
    @ObservedObject private var router = NativeRouter.shared
    @StateObject private var ws = KitResource<ScheduleWorkspace>()

    @State private var collegeId = 0
    @State private var sectionId = 0
    @State private var termId = 0
    @State private var loadedKey = ""
    @AppStorage("native.timetable.mode") private var modeRaw = TimetableMode.list.rawValue
    @State private var query = ""
    @State private var instructorId: Int?
    @State private var dayFilter: Int?
    @State private var selected: ScheduleRow?
    @State private var weekDay = TimetableLogic.kuwaitClock(Date()).weekday < 5 ? TimetableLogic.kuwaitClock(Date()).weekday : 0

    private var mode: TimetableMode { TimetableMode(rawValue: modeRaw) ?? .list }
    private var requestKey: String { "\(session.identity ?? "-")|\(collegeId)|\(sectionId)|\(termId)" }

    var body: some View {
        NativeNav(embedded: embedded) {
            Group {
                if session.expired, ws.value == nil {
                    NativeSessionNotice(openWeb: openWeb)
                } else if me.value != nil, me.value?.canManageSchedule == false, ws.value == nil, case .failed = ws.state {
                    KitEmptyView(symbol: "hand.raised", title: "ليس لحسابك جدول للعرض هنا", message: "افتح الاستعلامات من القائمة.", actionTitle: "افتح في الويب", action: openWeb)
                } else {
                    KitResourceView(resource: ws, retry: { Task { await load(force: true) } }) { data in
                        loaded(data)
                    }
                }
            }
            .navigationTitle("الجدول الدراسي")
            .navigationBarTitleDisplayModeInline()
            .toolbar { NativeToolbar(model: model, openWeb: openWeb) }
            .searchable(text: $query, placement: .navigationBarDrawer(displayMode: .automatic), prompt: "ابحث عن مقرر أو أستاذ أو قاعة")
            .kitBackdrop()
        }
        .task(id: requestKey) { if requestKey != loadedKey { await load() } }
        .task(id: "live|\(session.identity ?? "-")|\(termId)") { await listenForChanges() }
        .onReceive(router.$timetableQuery) { q in
            if let q { query = q; router.timetableQuery = nil }
        }
        .sheet(item: $selected) { row in
            if let data = ws.value {
                TimetableRowSheet(row: row, data: data, conflicts: TimetableLogic.conflicts(in: data.rows),
                                  onInstructor: { id in selected = nil; instructorId = id; modeRaw = TimetableMode.week.rawValue },
                                  openWeb: { selected = nil; openWeb() })
            }
        }
    }

    // MARK: Loading

    private func load(force: Bool = false) async {
        await me.load()
        let (c, s, t) = (collegeId, sectionId, termId)
        let key = "workspace:\(c):\(s):\(t)"
        await ws.load(key: key, store: ScheduleNative.store, force: force) {
            try await ScheduleNative.service.workspace(collegeId: c, sectionId: s, termId: t)
        }
        if let ctx = ws.value?.context {
            // The server settled on a scope (first open, or coerced to the person's own): adopt it without reloading.
            let nc = ctx.collegeId ?? c, ns = ctx.sectionId ?? s, nt = ctx.termId ?? t
            loadedKey = "\(session.identity ?? "-")|\(nc)|\(ns)|\(nt)"
            if (nc, ns, nt) != (c, s, t) { collegeId = nc; sectionId = ns; termId = nt }
            else { loadedKey = requestKey }
        }
    }

    /// Server-sent events: a colleague saved something, so read again (quietly).
    private func listenForChanges() async {
        guard session.identity != nil, ws.value != nil else { return }
        var pending: Task<Void, Never>?
        do {
            for try await event in ScheduleNative.session.api.events("/api/schedules/events") where event.event == "schedules" {
                pending?.cancel()
                pending = Task {
                    try? await Task.sleep(nanoseconds: 300_000_000)
                    guard !Task.isCancelled else { return }
                    await load(force: true)
                }
            }
        } catch {}
        pending?.cancel()
    }

    // MARK: Content

    @ViewBuilder
    private func loaded(_ data: ScheduleWorkspace) -> some View {
        let instructors = Dictionary(data.instructors.map { ($0.id, $0.name) }, uniquingKeysWith: { a, _ in a })
        let courses = Dictionary(data.courses.map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        let conflicts = TimetableLogic.conflicts(in: data.rows)
        let rows = TimetableLogic.filter(data.rows, query: query, instructorId: instructorId, day: mode == .list ? dayFilter : nil,
                                         instructorName: { instructors[$0 ?? -1] ?? "" }, courseCode: { courses[$0 ?? -1]?.CourseCode ?? "" })
        let ctx = TimetableContext(instructors: instructors, courses: courses, conflicts: conflicts, visiting: Set(data.visitingInstructorIds ?? []))
        VStack(spacing: 0) {
            filters(data)
            Picker("العرض", selection: $modeRaw) {
                ForEach(TimetableMode.allCases) { Label($0.title, systemImage: $0.symbol).tag($0.rawValue) }
            }
            .pickerStyle(.segmented)
            .padding(.horizontal, KitTheme.Space.l).padding(.bottom, KitTheme.Space.s)
            .onChange(of: modeRaw) { _ in KitHaptics.select() }
            if !conflicts.isEmpty {
                HStack(spacing: 6) {
                    Image(systemName: "exclamationmark.triangle.fill")
                    Text("\(conflicts.count) موعداً فيه تعارض في هذا الجدول").font(.footnote.weight(.semibold))
                    Spacer()
                }
                .foregroundStyle(KitTheme.danger)
                .padding(.horizontal, KitTheme.Space.l).padding(.bottom, 6)
                .accessibilityElement(children: .combine)
            }
            if rows.isEmpty {
                KitEmptyView(symbol: query.isEmpty && instructorId == nil ? "calendar.badge.exclamationmark" : "magnifyingglass",
                             title: query.isEmpty && instructorId == nil ? "لا مواعيد لهذا القسم في هذا الفصل" : "لا نتائج",
                             message: query.isEmpty && instructorId == nil ? "اختر قسماً أو فصلاً آخر." : "جرّب كلمة أخرى أو أزل التصفية.",
                             actionTitle: instructorId != nil ? "أزل تصفية الأستاذ" : nil,
                             action: instructorId != nil ? { instructorId = nil } : nil)
            } else {
                switch mode {
                case .list: listMode(rows, ctx)
                case .week: TimetableWeek(rows: rows, ctx: ctx, day: $weekDay) { selected = $0 }
                case .rooms: roomsMode(rows, ctx)
                }
            }
        }
    }

    // Filters: term, college, department, and the instructor peek.
    private func filters(_ data: ScheduleWorkspace) -> some View {
        let sections = data.sections.filter { collegeId == 0 || $0.AdCollegeId == collegeId }
        let terms = data.terms.sorted { $0.AdTermId > $1.AdTermId }
        return ScrollView(.horizontal, showsIndicators: false) {
            HStack(spacing: 8) {
                filterMenu(icon: "calendar.badge.clock", title: terms.first { $0.id == termId }?.name ?? "الفصل") {
                    ForEach(terms) { t in Button(t.name) { KitHaptics.select(); termId = t.id } }
                }
                if data.colleges.count > 1 {
                    filterMenu(icon: "building.columns", title: data.colleges.first { $0.id == collegeId }?.name ?? "الكلية") {
                        ForEach(data.colleges) { c in
                            Button(c.name) {
                                KitHaptics.select(); collegeId = c.id
                                sectionId = data.sections.first { $0.AdCollegeId == c.id }?.id ?? 0
                            }
                        }
                    }
                }
                if sections.count > 1 || sectionId == 0 {
                    filterMenu(icon: "rectangle.3.group", title: sections.first { $0.id == sectionId }?.name ?? "القسم") {
                        ForEach(sections) { s in Button(s.name) { KitHaptics.select(); sectionId = s.id } }
                    }
                }
                if let id = instructorId {
                    Button { KitHaptics.select(); instructorId = nil } label: {
                        Label(data.instructors.first { $0.id == id }?.name ?? "أستاذ", systemImage: "xmark.circle.fill")
                            .font(.footnote.weight(.semibold))
                            .padding(.horizontal, 12).padding(.vertical, 7)
                            .background(Capsule().fill(KitTheme.accent.opacity(0.16)))
                    }
                    .foregroundStyle(KitTheme.accent)
                    .accessibilityHint("يزيل تصفية الأستاذ")
                }
            }
            .padding(.horizontal, KitTheme.Space.l).padding(.vertical, KitTheme.Space.s)
        }
    }

    private func filterMenu<M: View>(icon: String, title: String, @ViewBuilder items: () -> M) -> some View {
        Menu { items() } label: {
            HStack(spacing: 6) {
                Image(systemName: icon)
                Text(title).lineLimit(1)
                Image(systemName: "chevron.down").font(.caption2)
            }
            .font(.footnote.weight(.semibold))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .background(Capsule().fill(KitTheme.surface))
            .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.5))
        }
        .foregroundStyle(KitTheme.textPrimary)
    }

    // MARK: List

    private func listMode(_ rows: [ScheduleRow], _ ctx: TimetableContext) -> some View {
        let groups = TimetableLogic.byDay(rows)
        return ScrollView {
            // Day chips.
            ScrollView(.horizontal, showsIndicators: false) {
                HStack(spacing: 8) {
                    dayChip(nil, "الكل")
                    ForEach(0..<5, id: \.self) { dayChip($0, TimetableLogic.dayNames[$0]) }
                }
                .padding(.horizontal, KitTheme.Space.l)
            }
            LazyVStack(alignment: .leading, spacing: KitTheme.Space.m, pinnedViews: [.sectionHeaders]) {
                ForEach(groups) { group in
                    Section {
                        ForEach(group.rows) { row in
                            Button { KitHaptics.select(); selected = row } label: { TimetableRowCard(row: row, ctx: ctx) }
                                .buttonStyle(KitPress())
                        }
                    } header: {
                        HStack {
                            Text(TimetableLogic.dayNames[group.day]).font(KitTheme.headline())
                            Spacer()
                            Text("\(group.rows.count)").font(.footnote.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
                        }
                        .padding(.vertical, 6).padding(.horizontal, 2)
                        .background(KitTheme.background)
                        .accessibilityAddTraits(.isHeader)
                    }
                }
            }
            .padding(.horizontal, KitTheme.Space.l).padding(.vertical, KitTheme.Space.s)
            .frame(maxWidth: 760).frame(maxWidth: .infinity)
        }
        .refreshable { await load(force: true) }
    }

    private func dayChip(_ day: Int?, _ title: String) -> some View {
        let on = dayFilter == day
        return Button { KitHaptics.select(); dayFilter = day } label: {
            Text(title).font(.footnote.weight(.semibold))
                .padding(.horizontal, 12).padding(.vertical, 6)
                .foregroundStyle(on ? Color.white : KitTheme.textPrimary)
                .background(Capsule().fill(on ? KitTheme.brand : KitTheme.surface))
                .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: on ? 0 : 0.5))
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }

    // MARK: Rooms

    @State private var openRooms: Set<String> = []

    private func roomsMode(_ rows: [ScheduleRow], _ ctx: TimetableContext) -> some View {
        let groups = TimetableLogic.byRoom(rows)
        let top = max(1, groups.map(\.weeklyMinutes).max() ?? 1)
        return ScrollView {
            LazyVStack(spacing: KitTheme.Space.m) {
                ForEach(groups) { g in
                    let open = openRooms.contains(g.key)
                    VStack(alignment: .leading, spacing: 10) {
                        Button {
                            KitHaptics.select()
                            withAnimation(KitMotion.quick) { if open { openRooms.remove(g.key) } else { openRooms.insert(g.key) } }
                        } label: {
                            VStack(alignment: .leading, spacing: 8) {
                                HStack {
                                    Image(systemName: "door.left.hand.closed").foregroundStyle(KitTheme.accent)
                                    Text(g.label).font(KitTheme.headline()).foregroundStyle(KitTheme.textPrimary)
                                    Spacer()
                                    Text("\(g.rows.count) موعد").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                                    Image(systemName: open ? "chevron.up" : "chevron.down").font(.caption).foregroundStyle(KitTheme.textSecondary)
                                }
                                NativeBarRow(label: "ساعات", value: g.weeklyMinutes / 60, maximum: max(1, top / 60))
                            }
                        }
                        .buttonStyle(.plain)
                        if open {
                            VStack(spacing: 8) {
                                ForEach(g.rows) { row in
                                    Button { KitHaptics.select(); selected = row } label: { TimetableRowCard(row: row, ctx: ctx, showRoom: false) }
                                        .buttonStyle(KitPress())
                                }
                            }
                            .transition(.opacity)
                        }
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .kitCard()
                }
            }
            .padding(KitTheme.Space.l)
            .frame(maxWidth: 760).frame(maxWidth: .infinity)
        }
        .refreshable { await load(force: true) }
    }
}

// MARK: - Shared lookups for the timetable views

struct TimetableContext {
    let instructors: [Int: String]
    let courses: [Int: ScheduleCourse]
    let conflicts: [Int: Set<TimetableLogic.Conflict>]
    let visiting: Set<Int>

    func instructor(_ row: ScheduleRow) -> String {
        guard let id = row.AdInstructorId, let name = instructors[id], !name.isEmpty else { return "" }
        return visiting.contains(id) ? "\(name) · منتدب" : name
    }
    func code(_ row: ScheduleRow) -> String { courses[row.AdCourseId ?? -1]?.CourseCode ?? "" }
}

struct TimetableRowCard: View {
    let row: ScheduleRow
    let ctx: TimetableContext
    var showRoom = true

    var body: some View {
        let clashes = ctx.conflicts[row.id] ?? []
        HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 2) {
                Text(row.start).font(.subheadline.weight(.bold).monospacedDigit())
                Text(row.end).font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
            }
            .frame(width: 52)
            VStack(alignment: .leading, spacing: 4) {
                Text(row.courseName ?? "مقرر").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                    .multilineTextAlignment(.leading).fixedSize(horizontal: false, vertical: true)
                HStack(spacing: 8) {
                    let code = ctx.code(row)
                    if !code.isEmpty { Text(code).monospacedDigit() }
                    if let s = row.sectionCode, !s.isEmpty { Text("شعبة \(s)") }
                    if showRoom, !row.roomLabel.isEmpty { Label(row.roomLabel, systemImage: "mappin.and.ellipse") }
                }
                .font(.caption).foregroundStyle(KitTheme.textSecondary)
                let who = ctx.instructor(row)
                if !who.isEmpty { Text(who).font(.caption).foregroundStyle(KitTheme.textSecondary) }
                HStack(spacing: 6) {
                    ForEach(row.days, id: \.self) { KitChip(text: TimetableLogic.dayNames[$0], tint: KitTheme.textSecondary) }
                    if clashes.contains(.instructor) { KitChip(text: "تعارض أستاذ", tint: KitTheme.danger, filled: true) }
                    if clashes.contains(.room) { KitChip(text: "تعارض قاعة", tint: KitTheme.danger, filled: true) }
                }
            }
            Spacer(minLength: 0)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard(padding: KitTheme.Space.m)
        .overlay(alignment: .leading) {
            if !clashes.isEmpty { Rectangle().fill(KitTheme.danger).frame(width: 3).clipShape(RoundedRectangle(cornerRadius: 2)) }
        }
        .accessibilityElement(children: .combine)
        .accessibilityHint("يفتح التفاصيل")
    }
}

// MARK: - Week

struct TimetableWeek: View {
    let rows: [ScheduleRow]
    let ctx: TimetableContext
    @Binding var day: Int
    var onSelect: (ScheduleRow) -> Void
    @Environment(\.layoutDirection) private var direction

    private let hourHeight: CGFloat = 64
    private let gutter: CGFloat = 46

    var body: some View {
        GeometryReader { geo in
            let wide = geo.size.width >= 700
            VStack(spacing: 0) {
                if !wide {
                    Picker("اليوم", selection: $day) {
                        ForEach(0..<5, id: \.self) { Text(TimetableLogic.dayNames[$0]).tag($0) }
                    }
                    .pickerStyle(.segmented)
                    .padding(.horizontal, KitTheme.Space.l).padding(.bottom, KitTheme.Space.s)
                    .onChange(of: day) { _ in KitHaptics.select() }
                } else {
                    HStack(spacing: 0) {
                        Color.clear.frame(width: gutter)
                        ForEach(0..<5, id: \.self) { d in
                            Text(TimetableLogic.dayNames[d]).font(.footnote.weight(.bold)).frame(maxWidth: .infinity)
                        }
                    }
                    .padding(.vertical, 6)
                    .padding(.horizontal, KitTheme.Space.l)
                }
                ScrollView {
                    let span = TimetableLogic.hourSpan(rows)
                    HStack(alignment: .top, spacing: 0) {
                        VStack(spacing: 0) {
                            ForEach(Array(span.lowerBound..<span.upperBound), id: \.self) { h in
                                Text(TimetableLogic.clock(h * 60)).font(.caption2.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
                                    .frame(height: hourHeight, alignment: .top)
                            }
                        }
                        .frame(width: gutter)
                        if wide {
                            ForEach(0..<5, id: \.self) { d in column(d, span: span, width: (geo.size.width - gutter - 2 * KitTheme.Space.l) / 5) }
                        } else {
                            column(day, span: span, width: geo.size.width - gutter - 2 * KitTheme.Space.l)
                        }
                    }
                    .padding(.horizontal, KitTheme.Space.l).padding(.bottom, KitTheme.Space.xl)
                }
            }
        }
    }

    private func column(_ d: Int, span: ClosedRange<Int>, width: CGFloat) -> some View {
        let placed = TimetableLogic.place(rows.filter { $0.days.contains(d) })
        let total = CGFloat(span.upperBound - span.lowerBound) * hourHeight
        let sign: CGFloat = direction == .rightToLeft ? -1 : 1
        return TimelineView(.periodic(from: Date(), by: 60)) { timeline in
            let clock = TimetableLogic.kuwaitClock(timeline.date)
            let showNow = clock.weekday == d &&
                clock.minutes >= span.lowerBound * 60 && clock.minutes < span.upperBound * 60
            ZStack(alignment: .topLeading) {
                VStack(spacing: 0) {
                    ForEach(Array(span.lowerBound..<span.upperBound), id: \.self) { _ in
                        Rectangle().fill(KitTheme.separator.opacity(0.6)).frame(height: 0.5).frame(maxWidth: .infinity, alignment: .top)
                            .frame(height: hourHeight, alignment: .top)
                    }
                }
                ForEach(placed) { p in
                    let y = CGFloat(TimetableLogic.minutes(p.row.start) - span.lowerBound * 60) / 60 * hourHeight
                    let h = max(22, CGFloat(TimetableLogic.minutes(p.row.end) - TimetableLogic.minutes(p.row.start)) / 60 * hourHeight - 2)
                    let w = (width - 2) / CGFloat(p.lanes)
                    let clash = !(ctx.conflicts[p.row.id] ?? []).isEmpty
                    Button { KitHaptics.select(); onSelect(p.row) } label: {
                        VStack(alignment: .leading, spacing: 1) {
                            Text(p.row.courseName ?? "").font(.caption2.weight(.bold)).lineLimit(h > 46 ? 3 : 1)
                            if h > 36 { Text(p.row.roomLabel).font(.system(size: 9)).lineLimit(1) }
                            if h > 56 { Text(TimetableLogic.range(p.row)).font(.system(size: 9).monospacedDigit()).lineLimit(1) }
                        }
                        .foregroundStyle(KitTheme.textPrimary)
                        .padding(4)
                        .frame(width: w - 2, height: h, alignment: .topLeading)
                        .background((clash ? KitTheme.danger : KitTheme.accent).opacity(0.18), in: RoundedRectangle(cornerRadius: 6, style: .continuous))
                        .overlay(alignment: .leading) { Rectangle().fill(clash ? KitTheme.danger : KitTheme.accent).frame(width: 3).clipShape(RoundedRectangle(cornerRadius: 1.5)) }
                    }
                    .buttonStyle(.plain)
                    .offset(x: sign * (CGFloat(p.lane) * w + 1), y: y)
                    .accessibilityLabel("\(p.row.courseName ?? "مقرر"), \(TimetableLogic.range(p.row)), \(p.row.roomLabel)")
                }
                if showNow {
                    let y = CGFloat(clock.minutes - span.lowerBound * 60) / 60 * hourHeight
                    HStack(spacing: 4) {
                        TimetableNowMarker()
                        Rectangle().fill(KitTheme.danger).frame(height: 2)
                    }
                    .frame(height: 14)
                    .offset(y: y - 7)
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("الوقت الحالي، \(TimetableLogic.clock(clock.minutes))")
                }
            }
            .frame(width: width, height: total, alignment: .topLeading)
        }
    }
}

private struct TimetableNowMarker: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var isPulsing = false

    var body: some View {
        ZStack {
            Circle()
                .fill(KitTheme.danger.opacity(isPulsing ? 0 : 0.24))
                .frame(width: isPulsing ? 14 : 8, height: isPulsing ? 14 : 8)
            Circle().fill(KitTheme.danger).frame(width: 6, height: 6)
        }
        .frame(width: 14, height: 14)
        .onAppear {
            guard !reduceMotion else { return }
            startPulse()
        }
        .onChange(of: reduceMotion) { value in
            if value {
                var transaction = Transaction()
                transaction.disablesAnimations = true
                withTransaction(transaction) { isPulsing = false }
            } else {
                startPulse()
            }
        }
        .accessibilityHidden(true)
    }

    private func startPulse() {
        withAnimation(.easeInOut(duration: 1.2).repeatForever(autoreverses: true)) { isPulsing = true }
    }
}

// MARK: - Row detail

struct TimetableRowSheet: View {
    let row: ScheduleRow
    let data: ScheduleWorkspace
    let conflicts: [Int: Set<TimetableLogic.Conflict>]
    var onInstructor: (Int) -> Void
    var openWeb: () -> Void
    @Environment(\.dismiss) private var dismiss

    var body: some View {
        let course = data.courses.first { $0.id == row.AdCourseId }
        let instructor = data.instructors.first { $0.id == row.AdInstructorId }
        let clashes = conflicts[row.id] ?? []
        let others = data.rows.filter { TimetableLogic.overlaps(row, $0) && (
            ($0.AdInstructorId != nil && $0.AdInstructorId == row.AdInstructorId) || (!row.roomKey.isEmpty && $0.roomKey == row.roomKey)) }
        NavigationStack {
            List {
                Section {
                    LabeledContent("المقرر", value: row.courseName ?? "—")
                    if let code = course?.CourseCode { LabeledContent("الرمز", value: code) }
                    if let s = row.sectionCode { LabeledContent("الشعبة", value: s) }
                    if let c = course?.CourseCredit { LabeledContent("الوحدات", value: "\(c)") }
                }
                Section {
                    LabeledContent("الأيام", value: row.days.map { TimetableLogic.dayNames[$0] }.joined(separator: " · "))
                    LabeledContent("الوقت", value: TimetableLogic.range(row)).monospacedDigit()
                    LabeledContent("القاعة", value: row.roomLabel.isEmpty ? "—" : row.roomLabel)
                    if let d = row.detail, !d.isEmpty { LabeledContent("ملاحظة", value: d) }
                }
                if let instructor {
                    Section("الأستاذ") {
                        Text(instructor.name)
                        if let load = instructor.AdInstructorLoad { LabeledContent("النصاب", value: "\(load) ساعة") }
                        Button { KitHaptics.select(); onInstructor(instructor.id) } label: { Label("عرض أسبوع الأستاذ", systemImage: "calendar.day.timeline.leading") }
                    }
                }
                if !clashes.isEmpty {
                    Section {
                        ForEach(others) { o in
                            VStack(alignment: .leading, spacing: 2) {
                                Text(o.courseName ?? "مقرر").font(.subheadline.weight(.semibold))
                                Text("\(TimetableLogic.range(o)) — \(o.roomLabel)").font(.caption).foregroundStyle(KitTheme.textSecondary)
                            }
                        }
                    } header: {
                        Text(clashes.contains(.instructor) && clashes.contains(.room) ? "تعارض أستاذ وقاعة" : clashes.contains(.instructor) ? "تعارض أستاذ" : "تعارض قاعة")
                            .foregroundStyle(KitTheme.danger)
                    }
                }
                Section {
                    Button { openWeb() } label: { Label("تحرير هذا الموعد ونشره في الويب", systemImage: "safari") }
                } footer: { Text("التحرير والنشر والاستيراد وفحص التعارضات الكامل في الويب.") }
            }
            .navigationTitle("تفاصيل الموعد")
            .navigationBarTitleDisplayModeInline()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
        }
        .presentationDetents([.medium, .large])
    }
}

// MARK: - Small cross-version helpers

extension View {
    /// `.navigationBarTitleDisplayMode(.inline)` where it exists (not on macOS).
    @ViewBuilder func navigationBarTitleDisplayModeInline() -> some View {
        #if os(iOS)
        navigationBarTitleDisplayMode(.inline)
        #else
        self
        #endif
    }
}
