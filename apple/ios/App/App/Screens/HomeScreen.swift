import SwiftUI

// MARK: - الرئيسية (native): today's decision, today's lectures, the numbers of the scope

struct NativeHomeScreen: View {
    @Environment(\.dynamicTypeSize) private var typeSize
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    /// Stat cards sit side by side; at the accessibility text sizes they stack one under the other so no figure or label is cut.
    private var statColumns: [GridItem] {
        typeSize.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.adaptive(minimum: 150), spacing: KitTheme.Space.m)]
    }
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var session = ScheduleNative.session
    @ObservedObject private var me = ScheduleNative.me
    @StateObject private var dash = KitResource<DashboardData>()
    @StateObject private var pulse = KitResource<LivingPulse>()
    @StateObject private var overview = KitResource<IntelligenceOverview>()
    @State private var termOverride: Int?
    @State private var attentionOpen = false

    var body: some View {
        NativeNav(embedded: embedded) {
            Group {
                if session.expired, dash.value == nil {
                    NativeSessionNotice(openWeb: openWeb)
                } else {
                    KitResourceView(resource: dash, retry: { Task { await reload(force: true) } }) { data in
                        ScrollView {
                            content(data)
                                .padding(.horizontal, KitTheme.Space.l).padding(.vertical, KitTheme.Space.m)
                                .frame(maxWidth: 760)
                                .frame(maxWidth: .infinity)
                        }
                        .refreshable { await reload(force: true) }
                    }
                }
            }
            .navigationTitle("الرئيسية")
            .toolbar { NativeToolbar(model: model, openWeb: openWeb) }
            .kitBackdrop()
        }
        .task(id: "\(session.identity ?? "-")|\(termOverride ?? 0)") { await reload() }
    }

    private func reload(force: Bool = false) async {
        await me.load(force: force)
        let term = termOverride
        let store = ScheduleNative.store
        async let main: () = dash.load(key: "dashboard:\(term ?? 0)", store: store, force: force) {
            try await ScheduleNative.service.dashboard(termId: term)
        }
        if me.value?.canManageSchedule == true {
            // The two enrichment reads the web home makes for a manager: each optional, neither blanks the screen.
            async let living: () = pulse.load(key: "pulse:\(term ?? 0)", store: store, force: force) {
                try await ScheduleNative.service.pulse(termId: term)
            }
            async let facts: () = overview.load(key: "overview:\(term ?? 0)", store: store, force: force) {
                try await ScheduleNative.service.overview(termId: term)
            }
            _ = await (main, living, facts)
        } else { await main }
    }

    // MARK: Content

    @ViewBuilder
    private func content(_ d: DashboardData) -> some View {
        let personal = d.workspace?.mode == "personal"
        let rows: [DashboardData.TodayRow] = personal ? (d.workspace?.personalToday ?? []) : (d.today ?? [])
        let termEmpty = d.home?.empty == true
        VStack(alignment: .leading, spacing: KitTheme.Space.l) {
            header(d)
            termNotice(d)
            if me.value?.canManageSchedule == true, !termEmpty { decisionCard }
            Button { KitHaptics.select(); model.open("schedules") } label: {
                TodayHero(dayName: d.dayName ?? "", weekend: d.weekend == true, rows: rows, total: d.dashboardTotal ?? rows.count, personal: personal)
            }
            .buttonStyle(KitPress())
            .accessibilityHint("يفتح الجدول الدراسي")
            .kitReveal()
            if !termEmpty { signals(d, rows: rows) }
            if !termEmpty, d.weekend != true { dayStrip(rows) }
            if !rows.isEmpty { todayList(rows, personal: personal) }
            if !termEmpty { healthRibbon(d.workspace) }
            metrics(d)
            if !termEmpty { compareNote(d) }
            if let ws = d.workspace, !termEmpty { workspace(ws, previous: d.previous, history: d.history ?? []) }
            if let history = d.history, history.count > 1 { trend(history) }
            shortcuts
            webBoards
        }
    }

    private func header(_ d: DashboardData) -> some View {
        let hour = TimetableLogic.kuwaitClock(Date()).minutes / 60
        return VStack(alignment: .leading, spacing: 6) {
            Text(hour < 12 ? "صباح الخير" : "مساء الخير").font(.subheadline).foregroundStyle(KitTheme.textSecondary)
            if let name = me.value?.user?.Name, !name.isEmpty { Text(name).font(KitTheme.title()) }
            HStack(spacing: 6) {
                KitChip(text: HomeLogic.dateLabel(), tint: KitTheme.textSecondary)
                if let role = me.value?.role?.label { KitChip(text: role) }
                if let term = d.latestTermName, !term.isEmpty { KitChip(text: term, tint: KitTheme.info) }
                if me.value?.user?.IsDemo == true { KitChip(text: "بيئة تجريبية", tint: KitTheme.warning) }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }

    @ViewBuilder
    private func termNotice(_ d: DashboardData) -> some View {
        if let home = d.home {
            if home.empty == true {
                VStack(alignment: .leading, spacing: 8) {
                    Label(home.awaitingApproval == true ? "لم يُعتمد جدولُ هذا الفصل بعد" : "لا مواعيد في هذا الفصل بعد", systemImage: "calendar.badge.clock")
                        .font(KitTheme.headline())
                    Text(home.awaitingApproval == true ? "يظهر الجدول هنا بعد قبول التسجيل." : "ستظهر الأرقام حين تُضاف المواعيد.")
                        .font(.subheadline).foregroundStyle(KitTheme.textSecondary)
                    termButtons(home)
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .kitCard()
            } else if home.explicit == true || home.fallback == true || home.upcoming != nil {
                HStack { termButtons(home); Spacer(minLength: 0) }
            }
        }
    }

    @ViewBuilder
    private func termButtons(_ home: DashboardData.Home) -> some View {
        HStack(spacing: 8) {
            if let up = home.upcoming {
                Button { KitHaptics.select(); termOverride = up.termId } label: { Label("افتح \(up.termName)", systemImage: "arrow.forward.circle") }
                    .buttonStyle(.bordered).tint(KitTheme.accent)
            }
            if termOverride != nil || home.explicit == true || home.fallback == true, let def = home.defaultTermName, !def.isEmpty {
                Button { KitHaptics.select(); termOverride = nil } label: { Label("العودة إلى \(def)", systemImage: "arrow.uturn.backward") }
                    .buttonStyle(.bordered).tint(KitTheme.textSecondary)
            }
        }
        .font(.footnote)
    }

    // MARK: Today's decision (from the living pulse)

    @ViewBuilder
    private var decisionCard: some View {
        let items = pulse.value?.pulse?.items?.filter { !($0.title ?? "").isEmpty } ?? []
        let primary = items.first
        let tone: Color = primary == nil ? KitTheme.success : (primary!.tone == .critical ? KitTheme.danger : primary!.tone == .warning ? KitTheme.warning : KitTheme.info)
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: primary == nil ? "checkmark.seal.fill" : (primary!.tone == .critical ? "exclamationmark.shield.fill" : "exclamationmark.circle.fill"))
                .font(.title2).foregroundStyle(tone)
            VStack(alignment: .leading, spacing: 4) {
                Text("قرار اليوم").font(.caption).foregroundStyle(KitTheme.textSecondary)
                if pulse.value == nil, case .loading = pulse.state { KitSkeletonBlock(height: 16, width: 180) }
                else {
                    Text(primary?.title ?? "الجدول سليم").font(KitTheme.headline())
                    Text(primary?.detail ?? "لا توجد أمور تتطلب قراراً في القراءة الحالية.")
                        .font(.subheadline).foregroundStyle(KitTheme.textSecondary).fixedSize(horizontal: false, vertical: true)
                }
                if primary != nil {
                    Button { KitHaptics.select(); model.open("schedules") } label: {
                        Label("معالجة", systemImage: "arrow.backward.circle")
                    }
                    .font(.footnote.weight(.semibold)).buttonStyle(.bordered).tint(tone).controlSize(.small)
                    .accessibilityLabel("معالجة: \(primary?.title ?? "")")
                    .padding(.top, 2)
                }
            }
            Spacer(minLength: 0)
            VStack(alignment: .trailing, spacing: 6) {
                if let health = pulse.value?.pulse?.health?.score {
                    VStack(spacing: 0) {
                        Text("\(health)").font(KitTheme.number(.title3)).foregroundStyle(tone)
                        Text("الصحة").font(.caption2).foregroundStyle(KitTheme.textSecondary)
                    }
                    .accessibilityElement(children: .combine)
                }
                if min(3, items.count) > 1 {
                    Text("\(min(3, items.count))").font(.caption.weight(.bold).monospacedDigit())
                        .foregroundStyle(.white).frame(minWidth: 22, minHeight: 22)
                        .background(Circle().fill(tone))
                        .accessibilityLabel("\(min(3, items.count)) أمور تستحق الانتباه")
                }
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
        .overlay(alignment: .leading) { Rectangle().fill(tone).frame(width: 3).clipShape(RoundedRectangle(cornerRadius: 2)) }
        .kitReveal(delay: 0.03)
        if items.count > 1 { attentionList(items) }
    }

    /// «يحتاج انتباهك»: the next two matters, each with «معالجة», and «عرض الكل» when there are more (the web's list).
    private func attentionList(_ items: [LivingPulse.Item]) -> some View {
        let shown = Array(items.prefix(3).dropFirst())
        return VStack(alignment: .leading, spacing: 0) {
            Button {
                KitHaptics.select()
                withAnimation(KitMotion.animation(.easeInOut(duration: 0.25), reduce: reduceMotion)) { attentionOpen.toggle() }
            } label: {
                HStack(spacing: 8) {
                    Image(systemName: "exclamationmark.shield").foregroundStyle(KitTheme.warning)
                    Text("يحتاج انتباهك").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                    Text("\(items.count - 1) إضافية").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    Spacer()
                    Image(systemName: "chevron.down").font(.caption.weight(.semibold)).foregroundStyle(KitTheme.textSecondary)
                        .rotationEffect(.degrees(attentionOpen ? 180 : 0))
                }
                .padding(KitTheme.Space.m)
                .contentShape(Rectangle())
            }
            .buttonStyle(.plain)
            .accessibilityValue(attentionOpen ? "مفتوحة" : "مطوية")
            if attentionOpen {
                ForEach(Array(shown.enumerated()), id: \.element.id) { index, item in
                    Divider().overlay(KitTheme.separator)
                    HStack(alignment: .top, spacing: 10) {
                        Text("\(index + 2)").font(.caption.weight(.bold).monospacedDigit())
                            .foregroundStyle(.white).frame(width: 22, height: 22)
                            .background(Circle().fill(item.tone == .critical ? KitTheme.danger : item.tone == .warning ? KitTheme.warning : KitTheme.info))
                            .accessibilityHidden(true)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(item.title ?? "").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                            if let detail = item.detail, !detail.isEmpty {
                                Text(detail).font(.caption).foregroundStyle(KitTheme.textSecondary).fixedSize(horizontal: false, vertical: true)
                            }
                        }
                        Spacer(minLength: 0)
                        Button { KitHaptics.select(); model.open("schedules") } label: { Image(systemName: "arrow.backward.circle") }
                            .font(.title3).foregroundStyle(KitTheme.accent)
                            .accessibilityLabel("معالجة: \(item.title ?? "")")
                    }
                    .padding(.horizontal, KitTheme.Space.m).padding(.vertical, 10)
                }
                if items.count > 3 {
                    Divider().overlay(KitTheme.separator)
                    Button { KitHaptics.select(); model.open("intelligence") } label: {
                        Text("عرض الكل · \(items.count)").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .foregroundStyle(KitTheme.accent)
                }
            }
        }
        .kitCard(padding: 0)
    }

    // MARK: Readiness signals (the web's «مؤشرات الجاهزية»)

    @ViewBuilder
    private func signals(_ d: DashboardData, rows: [DashboardData.TodayRow]) -> some View {
        let manager = me.value?.canManageSchedule == true
        let items = pulse.value?.pulse?.items?.filter { !($0.title ?? "").isEmpty } ?? []
        let critical = manager ? items.filter { $0.tone == .critical }.count : 0
        let peakRooms = d.workspace?.peakOccupiedRooms ?? 0
        let gap = overview.value?.metrics?.avgInstructorGap
        let ready = HomeLogic.percent(pulse.value?.pulse?.health?.quality)
        let count = 1 + (critical > 0 ? 1 : 0) + (peakRooms > 0 ? 1 : 0) + (gap != nil ? 1 : 0) + (ready != nil ? 1 : 0)
        if count > 1 {
            LazyVGrid(columns: typeSize.isAccessibilitySize ? [GridItem(.flexible())] : [GridItem(.adaptive(minimum: 104), spacing: KitTheme.Space.s)],
                      spacing: KitTheme.Space.s) {
                signal("محاضرات اليوم", "\(rows.count)")
                if critical > 0 { signal("تعارضات حرجة", "\(critical)", tint: KitTheme.danger) }
                if peakRooms > 0 { signal("قاعات مشغولة", "\(peakRooms)") }
                if let gap { signal("متوسط الفراغ", HomeLogic.compactDuration(minutes: gap)) }
                if let ready {
                    VStack(spacing: 6) {
                        NativeRing(percent: ready, tint: ready >= 85 ? KitTheme.success : ready < 30 ? KitTheme.danger : KitTheme.accent, label: "الجاهزية")
                        Text("الجاهزية").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    }
                    .frame(maxWidth: .infinity, minHeight: 96)
                    .kitCard(padding: KitTheme.Space.s)
                }
            }
            .kitReveal(delay: 0.05)
        }
    }

    private func signal(_ title: String, _ value: String, tint: Color = KitTheme.textPrimary) -> some View {
        VStack(spacing: 4) {
            Text(value).font(KitTheme.number(.title2)).foregroundStyle(tint).monospacedDigit()
                .lineLimit(1).minimumScaleFactor(0.6)
                .contentTransition(.numericText())
            Text(title).font(.caption).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.center)
        }
        .frame(maxWidth: .infinity, minHeight: 96)
        .kitCard(padding: KitTheme.Space.s)
        .accessibilityElement(children: .combine)
    }

    // MARK: Today's shape, hour by hour (the web's day strip)

    private func dayStrip(_ rows: [DashboardData.TodayRow]) -> some View {
        let load = HomeLogic.hourLoad(rows)
        let peak = max(1, load.map(\.count).max() ?? 1)
        return TimelineView(.periodic(from: .now, by: 60)) { context in
            let live = HomeLogic.liveHour(nowMinutes: TimetableLogic.kuwaitClock(context.date).minutes)
            VStack(alignment: .leading, spacing: 8) {
                HStack(alignment: .firstTextBaseline, spacing: 6) {
                    Text("\(rows.count)").font(KitTheme.number(.title2))
                    Text("اليوم").font(.subheadline).foregroundStyle(KitTheme.textSecondary)
                    Spacer()
                    Text("ضغط اليوم على ساعاته").font(.caption).foregroundStyle(KitTheme.textSecondary)
                }
                HStack(alignment: .bottom, spacing: 4) {
                    ForEach(load, id: \.hour) { slot in
                        let now = slot.hour == live
                        Button { KitHaptics.select(); model.open("schedules") } label: {
                            VStack(spacing: 2) {
                                Text(slot.count > 0 ? "\(slot.count)" : " ").font(.caption2.weight(.semibold).monospacedDigit())
                                    .foregroundStyle(now ? KitTheme.accent : KitTheme.textSecondary)
                                GeometryReader { g in
                                    VStack(spacing: 0) {
                                        Spacer(minLength: 0)
                                        RoundedRectangle(cornerRadius: 3, style: .continuous)
                                            .fill(now ? KitTheme.accent : KitTheme.accent.opacity(slot.count > 0 ? 0.45 : 0.12))
                                            .frame(height: max(3, g.size.height * CGFloat(slot.count) / CGFloat(peak)))
                                    }
                                }
                                .frame(height: 56)
                            }
                            .overlay(alignment: .bottom) {
                                if now { Capsule().fill(KitTheme.accent).frame(height: 2).offset(y: 4) }
                            }
                        }
                        .buttonStyle(.plain)
                        .frame(maxWidth: .infinity)
                        .accessibilityLabel(slot.count > 0 ? "\(String(format: "%02d:00", slot.hour)) — \(ArabicCount.countOf(slot.count, ArabicCount.lecture))" : "\(String(format: "%02d:00", slot.hour)) — لا محاضرات")
                        .accessibilityValue(now ? "الآن" : "")
                    }
                }
                .environment(\.layoutDirection, .rightToLeft)
                HStack {
                    ForEach([8, 11, 14, 17, 20], id: \.self) { h in
                        Text(String(format: "%02d", h)).font(.caption2.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
                        if h != 20 { Spacer() }
                    }
                }
                .accessibilityHidden(true)
                if rows.isEmpty {
                    Label("لا محاضرات", systemImage: "checkmark.circle").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .kitCard()
        }
    }

    // MARK: The schedule's health (the web's «صحة الجدول»)

    @ViewBuilder
    private func healthRibbon(_ ws: DashboardData.Workspace?) -> some View {
        let h = pulse.value?.pulse?.health
        let loading = me.value?.canManageSchedule == true && h == nil && pulse.value == nil && { if case .loading = pulse.state { return true } else { return false } }()
        if h != nil || loading {
            let lines: [(String, Int?)] = [
                ("جودة", HomeLogic.percent(h?.quality)),
                ("مرونة", HomeLogic.percent(h?.resilience)),
                ("عدالة", HomeLogic.percent(h?.fairness)),
            ] + (ws.map { [("إشغال", Optional($0.roomOccupancyPeak ?? 0))] } ?? [])
            VStack(alignment: .leading, spacing: 10) {
                Label("صحة الجدول", systemImage: "checkmark.circle").font(.subheadline.weight(.semibold))
                ForEach(lines, id: \.0) { label, value in
                    HStack(spacing: 10) {
                        Text(label).font(.footnote).foregroundStyle(KitTheme.textSecondary).frame(width: 52, alignment: .leading)
                        GeometryReader { g in
                            ZStack(alignment: .leading) {
                                Capsule().fill(KitTheme.separator.opacity(0.6))
                                if let value {
                                    Capsule().fill(healthTint(value, occupancy: label == "إشغال"))
                                        .frame(width: max(4, g.size.width * CGFloat(value) / 100))
                                }
                            }
                        }
                        .frame(height: 8)
                        Text(value.map { "\($0)٪" } ?? "—").font(.footnote.weight(.semibold).monospacedDigit()).frame(minWidth: 40, alignment: .trailing)
                    }
                    .accessibilityElement(children: .ignore)
                    .accessibilityLabel("مؤشر \(label)")
                    .accessibilityValue(value.map { "\($0) بالمئة" } ?? "قيد القراءة")
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .kitCard()
        }
    }

    private func healthTint(_ value: Int, occupancy: Bool) -> Color {
        switch HomeLogic.healthTone(value, occupancy: occupancy) {
        case "bad": return KitTheme.danger
        case "good": return KitTheme.success
        case "calm": return KitTheme.info
        default: return KitTheme.warning
        }
    }

    /// «الخط يغطي X ← Y · n فصول»: what the sparklines span.
    @ViewBuilder
    private func compareNote(_ d: DashboardData) -> some View {
        if let h = d.history, h.count > 1, let first = h.first?.termName, let last = h.last?.termName {
            Text("الخط يغطي \(first) ← \(last) · \(ArabicCount.countOf(h.count, ArabicCount.term))")
                .font(.caption).foregroundStyle(KitTheme.textSecondary)
        } else if let prev = d.previous?.termName, !prev.isEmpty {
            Text("المقارنة مع \(prev)").font(.caption).foregroundStyle(KitTheme.textSecondary)
        }
    }

    /// What stays on the web home: the live boards, the opening and the decision cards — one tap away.
    private var webBoards: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("في الرئيسية على الويب أيضاً: الحرم الحي، الإنذار المبكر للفصل، نبض القاعات، فيلم الفصل وبصمة القسم، وافتتاحية اليوم.")
                .font(.footnote).foregroundStyle(KitTheme.textSecondary).fixedSize(horizontal: false, vertical: true)
            Button { openWeb() } label: { Label("افتح الرئيسية في الويب", systemImage: "safari") }
                .buttonStyle(.bordered).tint(KitTheme.accent)
        }
    }

    // MARK: Today's lectures

    private func todayList(_ rows: [DashboardData.TodayRow], personal: Bool) -> some View {
        VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            NativeSectionHeader(title: personal ? "محاضراتك اليوم" : "محاضرات اليوم", detail: "\(rows.count)")
            VStack(spacing: 0) {
                ForEach(Array(rows.prefix(12).enumerated()), id: \.element.id) { index, row in
                    if index > 0 { Divider().overlay(KitTheme.separator) }
                    TodayRowView(row: row)
                }
                if rows.count > 12 {
                    Divider().overlay(KitTheme.separator)
                    Button { model.open("schedules") } label: {
                        Text("عرض الكل (\(rows.count))").font(.subheadline.weight(.semibold)).frame(maxWidth: .infinity).padding(.vertical, 10)
                    }
                    .foregroundStyle(KitTheme.accent)
                }
            }
            .kitCard(padding: 0)
        }
    }

    // MARK: Numbers

    private func metrics(_ d: DashboardData) -> some View {
        let m = d.metrics ?? .init()
        return VStack(alignment: .leading, spacing: KitTheme.Space.s) {
            NativeSectionHeader(title: "النظام في أرقام")
            LazyVGrid(columns: statColumns, spacing: KitTheme.Space.m) {
                NativeStatTile(title: "مقرر", value: m.courses, symbol: "books.vertical")
                NativeStatTile(title: "موعد", value: m.schedules, symbol: "calendar",
                               delta: HomeLogic.delta(m.schedules, d.previous?.schedules),
                               series: (d.history ?? []).map(\.schedules), seriesLabel: "مواعيد آخر الفصول")
                NativeStatTile(title: "فصل", value: m.terms, symbol: "calendar.badge.clock")
                NativeStatTile(title: "عضو هيئة تدريس", value: m.instructors, symbol: "person.2",
                               delta: HomeLogic.delta(m.instructors, d.previous?.instructors),
                               series: (d.history ?? []).map(\.instructors), seriesLabel: "أساتذة آخر الفصول")
            }
        }
    }

    private func workspace(_ ws: DashboardData.Workspace, previous: DashboardData.TermPoint?, history: [DashboardData.TermPoint]) -> some View {
        let days = ws.weekdayLoad ?? []
        let maxDay = max(1, days.map(\.count).max() ?? 1)
        return VStack(alignment: .leading, spacing: KitTheme.Space.m) {
            NativeSectionHeader(title: ws.mode == "admin" ? "الجامعة هذا الفصل" : ws.mode == "personal" ? "جدولك هذا الفصل" : "نطاقك هذا الفصل")
            LazyVGrid(columns: statColumns, spacing: KitTheme.Space.m) {
                NativeStatTile(title: "موعد", value: ws.activeSchedules ?? 0, symbol: "calendar",
                               delta: HomeLogic.delta(ws.activeSchedules ?? 0, previous?.schedules))
                NativeStatTile(title: "قاعة", value: ws.uniqueRooms ?? 0, symbol: "building.2",
                               delta: HomeLogic.delta(ws.uniqueRooms ?? 0, previous?.rooms),
                               series: history.map(\.rooms), seriesLabel: "قاعات آخر الفصول")
                NativeStatTile(title: "أستاذ", value: ws.uniqueInstructors ?? 0, symbol: "person.2",
                               delta: HomeLogic.delta(ws.uniqueInstructors ?? 0, previous?.instructors))
                if let peak = ws.roomOccupancyPeak {
                    HStack(spacing: 12) {
                        NativeRing(percent: peak, tint: HomeLogic.occupancyTone(peak) == "warning" ? KitTheme.warning : KitTheme.accent)
                        Text("ذروة إشغال القاعات").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                    }
                    .frame(maxWidth: .infinity, alignment: .leading)
                    .kitCard(padding: KitTheme.Space.m)
                }
            }
            if !days.isEmpty {
                VStack(alignment: .leading, spacing: 10) {
                    Text("حمل أيام الأسبوع").font(.subheadline.weight(.semibold))
                    ForEach(days, id: \.label) { NativeBarRow(label: $0.label, value: $0.count, maximum: maxDay) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .kitCard()
            }
            if let hours = ws.busiestHours, !hours.isEmpty {
                let top = max(1, hours.map(\.count).max() ?? 1)
                VStack(alignment: .leading, spacing: 10) {
                    Text("أكثر الساعات ازدحاماً").font(.subheadline.weight(.semibold))
                    ForEach(hours, id: \.hour) { NativeBarRow(label: $0.hour, value: $0.count, maximum: top, tint: KitTheme.info) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .kitCard()
            }
            if let rooms = ws.busiestRooms, !rooms.isEmpty {
                let top = max(1, rooms.map(\.count).max() ?? 1)
                VStack(alignment: .leading, spacing: 10) {
                    Text("أكثر القاعات استعمالاً").font(.subheadline.weight(.semibold))
                    ForEach(rooms, id: \.room) { NativeBarRow(label: $0.room, value: $0.count, maximum: top, tint: KitTheme.warning) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .kitCard()
            }
        }
    }

    private func trend(_ history: [DashboardData.TermPoint]) -> some View {
        let top = max(1, history.map(\.schedules).max() ?? 1)
        return VStack(alignment: .leading, spacing: 10) {
            NativeSectionHeader(title: "اتجاه المواعيد", detail: "آخر \(history.count) فصول")
            ForEach(history, id: \.termId) { NativeBarRow(label: $0.termName ?? "", value: $0.schedules, maximum: top) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
    }

    private var shortcuts: some View {
        let list: [(String, String, String)] = [
            ("schedules", "الجدول الدراسي", "calendar"),
            ("scheduleChanges", "تغييرات الجدول", "arrow.left.arrow.right"),
            ("instructorRequests", "رغبات الأساتذة", "envelope"),
            ("studentRegistration", "كشف التسجيل", "checklist"),
        ].filter { id, _, _ in let r = model.resolve(id); return r.tab != nil || r.menu != nil }
        return Group {
            if !list.isEmpty {
                VStack(alignment: .leading, spacing: KitTheme.Space.s) {
                    NativeSectionHeader(title: "انتقال سريع")
                    LazyVGrid(columns: statColumns, spacing: KitTheme.Space.m) {
                        ForEach(list, id: \.0) { id, title, symbol in
                            Button { KitHaptics.select(); model.open(id) } label: {
                                HStack(spacing: 10) {
                                    Image(systemName: symbol).foregroundStyle(KitTheme.accent)
                                    Text(title).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary).lineLimit(1)
                                    Spacer(minLength: 0)
                                    Image(systemName: "chevron.backward").font(.caption).foregroundStyle(KitTheme.textSecondary)
                                }
                                .kitCard(padding: KitTheme.Space.m)
                            }
                            .buttonStyle(KitPress())
                        }
                    }
                }
            }
        }
    }
}

// MARK: - Pieces

struct TodayRowView: View {
    let row: DashboardData.TodayRow
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 2) {
                Text(row.startTime).font(.subheadline.weight(.bold).monospacedDigit())
                Text(row.endTime).font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
            }
            .frame(width: 52)
            VStack(alignment: .leading, spacing: 3) {
                Text(row.courseName ?? "").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                HStack(spacing: 8) {
                    if let code = row.courseCode, !code.isEmpty { Text(code).monospacedDigit() }
                    if !row.roomLabel.isEmpty { Label(row.roomLabel, systemImage: "mappin.and.ellipse").labelStyle(.titleAndIcon) }
                }
                .font(.caption).foregroundStyle(KitTheme.textSecondary)
                if let who = row.instructorName, !who.isEmpty { Text(who).font(.caption).foregroundStyle(KitTheme.textSecondary) }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, KitTheme.Space.m).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// The big «اليوم» card: what is running, what is next, how many are left.
struct TodayHero: View {
    let dayName: String
    let weekend: Bool
    let rows: [DashboardData.TodayRow]
    let total: Int
    let personal: Bool

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let now = TimetableLogic.kuwaitClock(context.date).minutes
            let current = HomeLogic.current(rows, nowMinutes: now)
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(dayName.isEmpty ? "اليوم" : "اليوم — \(dayName)").font(.subheadline.weight(.semibold)).foregroundStyle(.white.opacity(0.85))
                    Spacer()
                    Image(systemName: weekend ? "moon.stars" : "calendar").foregroundStyle(.white.opacity(0.85))
                }
                if weekend {
                    Text("عطلة نهاية الأسبوع").font(KitTheme.title()).foregroundStyle(.white)
                    Text("الجمعة والسبت لا دراسة فيهما.").font(.subheadline).foregroundStyle(.white.opacity(0.8))
                } else if rows.isEmpty {
                    Text("لا محاضرات اليوم").font(KitTheme.title()).foregroundStyle(.white)
                } else if let current {
                    let phase = HomeLogic.phase(start: current.startTime, end: current.endTime, nowMinutes: now)
                    Text(current.courseName ?? "").font(KitTheme.title()).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 10) {
                        switch phase {
                        case .running(let left): Label("جارية الآن — تنتهي بعد \(HomeLogic.spoken(minutes: left))", systemImage: "play.circle.fill")
                        case .upcoming(let left): Label("التالية بعد \(HomeLogic.spoken(minutes: left))", systemImage: "clock")
                        case .done: Label("انتهت", systemImage: "checkmark.circle")
                        }
                    }
                    .font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                    HStack(spacing: 12) {
                        Text("\(current.startTime) – \(current.endTime)").monospacedDigit()
                        if !current.roomLabel.isEmpty { Label(current.roomLabel, systemImage: "mappin.and.ellipse") }
                    }
                    .font(.footnote).foregroundStyle(.white.opacity(0.85))
                } else {
                    Text("انتهت محاضرات اليوم").font(KitTheme.title()).foregroundStyle(.white)
                }
                if !weekend, !rows.isEmpty {
                    Text(personal ? "\(rows.count) في جدولك اليوم" : "\(total) موعداً اليوم")
                        .font(.caption.weight(.semibold)).foregroundStyle(.white.opacity(0.9))
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background(Capsule().fill(.white.opacity(0.18)))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(KitTheme.Space.l)
            .background(
                LinearGradient(colors: [KitTheme.brand, KitTheme.brand.opacity(0.8)], startPoint: .topLeading, endPoint: .bottomTrailing),
                in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
            .accessibilityElement(children: .combine)
        }
    }
}
