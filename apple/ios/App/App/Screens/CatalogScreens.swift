import SwiftUI

// MARK: - الفصول والكليات (native CRUD)
//
// Same endpoints, same server-side guards and the same «لو حذفت؟» check as the web. Sections,
// instructors and courses (and the colleges' mobility matrix) stay in the web.

/// Asks the server what depends on a record before deleting it, then deletes (or says why not).
@MainActor
final class CatalogDeleteFlow: ObservableObject {
    struct Ask: Identifiable { let id = UUID(); let name: String; let entity: String; let recordId: Int; let impact: DeleteImpact; let path: String; var note: String? = nil }
    @Published var ask: Ask?
    @Published var blocked: String?
    @Published var checking = false
    @Published var deleting = false

    func start(entity: String, path: String, id: Int, name: String, note: String? = nil) async {
        guard !checking else { return }
        checking = true; defer { checking = false }
        do {
            let impact = try await ScheduleNative.service.deleteImpact(entity: entity, id: id)
            if let b = impact.blockers.first { KitHaptics.warning(); blocked = b.message; return }
            ask = Ask(name: name, entity: entity, recordId: id, impact: impact, path: path, note: note)
        } catch let e as KitError { blocked = e.message }
        catch { blocked = KitAPI.classify(error).message }
    }

    /// Returns an error message, or nil on success.
    func confirm(_ ask: Ask) async -> String? {
        guard !deleting else { return "" }   // a second tap while the first delete is running does nothing
        deleting = true; defer { deleting = false }
        do { try await ScheduleNative.service.delete(path: ask.path, id: ask.recordId); KitHaptics.success(); return nil }
        catch let e as KitError { KitHaptics.error(); return e.message }
        catch { return KitAPI.classify(error).message }
    }
}

private struct DeleteDialogs: ViewModifier {
    @ObservedObject var flow: CatalogDeleteFlow
    var onConfirm: (CatalogDeleteFlow.Ask) -> Void
    func body(content: Content) -> some View {
        content
            .alert("لا يمكن الحذف", isPresented: Binding(get: { flow.blocked != nil }, set: { if !$0 { flow.blocked = nil } })) {
                Button("حسناً", role: .cancel) {}
            } message: { Text(flow.blocked ?? "") }
            .confirmationDialog("حذف «\(flow.ask?.name ?? "")»؟", isPresented: Binding(get: { flow.ask != nil }, set: { if !$0 { flow.ask = nil } }),
                                titleVisibility: .visible, presenting: flow.ask) { ask in
                Button("احذف", role: .destructive) { onConfirm(ask) }
                Button("تراجع", role: .cancel) {}
            } message: { ask in
                Text((ask.impact.total > 0 ? "يرتبط به \(ask.impact.total) عنصراً. \(ask.impact.warnings.first?.message ?? "") لا يمكن التراجع عن الحذف." : "لا شيء مرتبط به. لا يمكن التراجع عن الحذف.") + (ask.note.map { " \($0)" } ?? ""))
            }
    }
}

// MARK: Terms

struct NativeTermsScreen: View {
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var session = ScheduleNative.session
    @ObservedObject private var me = ScheduleNative.me
    @StateObject private var items = KitResource<[ScheduleTerm]>()
    @StateObject private var flow = CatalogDeleteFlow()
    @State private var query = ""
    @State private var editing: TermDraft?
    @State private var notice: String?

    var body: some View {
        NativeNav(embedded: embedded) {
            Group {
                if session.expired, items.value == nil { NativeSessionNotice(openWeb: openWeb) }
                else if me.value != nil, me.value?.can(5) == false {
                    KitEmptyView(symbol: "hand.raised", title: "إدارة الفصول لمن لديه صلاحيتها", actionTitle: "افتح في الويب", action: openWeb)
                } else {
                    KitResourceView(resource: items, retry: { Task { await load(force: true) } }) { list in content(list) }
                }
            }
            .navigationTitle("الفصول الدراسية")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                NativeToolbar(model: model, openWeb: openWeb)
                ToolbarItem(placement: .primaryAction) {
                    Button { KitHaptics.select(); editing = TermDraft(suggestedAfter: TermLogic.sortedNewest(items.value ?? []).first) } label: { Image(systemName: "plus") }
                        .accessibilityLabel("فصل جديد")
                        .disabled(me.value?.can(5) != true)
                }
            }
            .searchable(text: $query, prompt: "ابحث باسم الفصل")
            .kitBackdrop()
        }
        .task(id: session.identity ?? "-") { await load() }
        .sheet(item: $editing) { draft in
            TermEditor(draft: draft, existing: items.value ?? []) { await afterSave(draft.id == nil ? "أُنشئ الفصل" : "حُفظ الفصل") }
        }
        .modifier(DeleteDialogs(flow: flow) { ask in Task { await finishDelete(ask) } })
    }

    private func load(force: Bool = false) async {
        await me.load()
        await items.load(key: "terms", store: ScheduleNative.store, force: force) { try await ScheduleNative.service.terms() }
    }

    private func afterSave(_ message: String) async { notice = message; await load(force: true) }

    private func finishDelete(_ ask: CatalogDeleteFlow.Ask) async {
        if let error = await flow.confirm(ask) { if !error.isEmpty { flow.blocked = error } } else { notice = "حُذف الفصل"; await load(force: true) }
    }

    private func content(_ all: [ScheduleTerm]) -> some View {
        let q = TimetableLogic.fold(query)
        // Newest first by the academic calendar (الأول → الثاني → الصيفي), not by record id — as the web lists them.
        let list = TermLogic.sortedNewest(all).filter { q.isEmpty || TimetableLogic.fold($0.name).contains(q) }
        let now = Date()
        return VStack(spacing: 0) {
            if let notice { NativeActionBanner(message: notice, tone: KitTheme.success).padding(KitTheme.Space.l) }
            if list.isEmpty {
                KitEmptyView(symbol: "calendar.badge.clock", title: query.isEmpty ? "لا فصول بعد" : "لا فصل مطابق",
                             message: query.isEmpty ? "أنشئ الفصل الأول ليظهر في الجداول والتقارير." : "جرّب عبارة أخرى أو امسح البحث.")
            } else {
                List {
                    Section {
                        ForEach(list) { t in
                            Button { KitHaptics.select(); editing = TermDraft(t) } label: { TermRow(term: t, status: TermLogic.status(t, in: all, now: now)) }
                                .buttonStyle(.plain)
                                .listRowBackground(KitTheme.surface)
                                .swipeActions(edge: .trailing) {
                                    Button(role: .destructive) { Task { await flow.start(entity: "term", path: "/api/terms", id: t.id, name: t.name, note: autoTermNote(t)) } } label: { Label("حذف", systemImage: "trash") }
                                    Button { editing = TermDraft(t) } label: { Label("تعديل", systemImage: "pencil") }.tint(KitTheme.info)
                                }
                                .contextMenu {
                                    Button { editing = TermDraft(t) } label: { Label("تعديل", systemImage: "pencil") }
                                    Button(role: .destructive) { Task { await flow.start(entity: "term", path: "/api/terms", id: t.id, name: t.name, note: autoTermNote(t)) } } label: { Label("حذف", systemImage: "trash") }
                                }
                        }
                    } header: {
                        HStack(spacing: 6) {
                            Image(systemName: "calendar")
                            Text("الخط الزمني الأكاديمي")
                            Spacer()
                            Text(ArabicCount.countOf(list.count, ArabicCount.term)).monospacedDigit()
                        }
                        .accessibilityElement(children: .combine)
                    }
                    if me.value?.user?.IsRootAdmin == true {
                        Section {
                            Button { openWeb() } label: { Label("سقف وحدات الطالب في «مساري»", systemImage: "safari") }
                        } footer: { Text("سقف الوحدات للجامعة كلها يُضبط في صفحة الفصول على الويب.") }
                    }
                }
                .scrollContentBackground(.hidden)
                .refreshable { await load(force: true) }
            }
        }
    }

    /// The term the automatic task creates now comes back after it is deleted: say so before deleting (as the web does).
    private func autoTermNote(_ t: ScheduleTerm) -> String? {
        TermLogic.sameName(TermLogic.autoTermDueName(), t.AdTermName)
            ? "هذا هو الفصل الذي تنشئه المهمة التلقائية الآن، فسيُعاد إنشاؤه في دورتها التالية." : nil
    }
}

struct TermRow: View {
    let term: ScheduleTerm
    var status: TermLogic.Status = .open
    @Environment(\.dynamicTypeSize) private var typeSize

    private var tint: Color {
        switch status { case .current: return KitTheme.success; case .open: return KitTheme.info; case .closed, .ended: return KitTheme.textSecondary }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            if !typeSize.isAccessibilitySize {
                Image(systemName: status == .current ? "calendar.circle.fill" : "calendar")
                    .font(.title3).foregroundStyle(tint).frame(width: 28)
                    .accessibilityHidden(true)
            }
            VStack(alignment: .leading, spacing: 4) {
                let header = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 4)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline))
                header {
                    Text(term.name).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                    if !typeSize.isAccessibilitySize { Spacer(minLength: 8) }
                    KitChip(text: TermLogic.pill(status), tint: tint, filled: status == .current)
                }
                Text(TermLogic.line(status)).font(.caption).foregroundStyle(KitTheme.textSecondary)
                HStack(spacing: 10) {
                    if let cal = TermLogic.calendar(term) {
                        Label("\u{2066}\(cal.start) ← \(cal.end)\u{2069} · \(ArabicCount.countOf(cal.weeks, ArabicCount.week))\(cal.guess ? " (التقويم المعتاد)" : "")",
                              systemImage: "calendar.badge.clock")
                    }
                    if let d = term.AdTermSubmissionDeadline, !d.isEmpty { Label(d, systemImage: "flag.checkered") }
                }
                .font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
            }
        }
        .padding(.vertical, 3)
        .accessibilityElement(children: .combine)
    }
}

struct TermDraft: Identifiable {
    let id: Int?
    var name = ""
    var hasStart = false
    var start = Date()
    var weeks = 14
    /// A term saved without a length keeps having none unless one is chosen (editing never invents 14 weeks).
    var hasWeeks = true
    var closed = false
    /// The name was proposed after this term («اقتُرح تلقائياً بعد …»); nil when typed or edited.
    var suggestedAfter: String?
    /// The dates follow the name until the person touches them (الصيفي takes 7 weeks, not 14).
    var datesTouched = false

    init() { id = nil }
    /// A new term: the next one in sequence after the newest, with the usual calendar — the web's one-click case.
    init(suggestedAfter newest: ScheduleTerm?) {
        id = nil
        let suggestion = TermLogic.suggestNextName(newest?.AdTermName)
        name = suggestion
        if !suggestion.isEmpty { suggestedAfter = newest?.AdTermName }
        applyDefaultDates()
    }
    init(_ t: ScheduleTerm) {
        id = t.id; name = t.name; closed = t.AdTermClosed == true
        if let d = ChangesLogic.parseISODate(t.AdTermStart) { hasStart = true; start = d }
        hasWeeks = (t.AdTermWeeks ?? 0) > 0
        weeks = t.AdTermWeeks ?? 14
        datesTouched = true
    }

    mutating func applyDefaultDates() {
        guard let d = TermLogic.defaultDates(name), let date = ChangesLogic.parseISODate(d.start) else { return }
        hasStart = true; start = date; weeks = d.weeks; hasWeeks = true
    }

    /// «ينتهي التدريس يوم …» — the last Thursday, from the start and the weeks.
    var endLine: String {
        guard hasStart, let end = TermLogic.endDate(start: ChangesLogic.isoDate(start), weeks: weeks) else {
            return "بدون تاريخ بداية، التقويم المُشترَك يقدّر الفصل — ويعلن ذلك للمشترك."
        }
        return "ينتهي التدريس يوم \u{2066}\(end)\u{2069} — التقويم المُشترَك يبدأ وينتهي بهذين التاريخين بالضبط."
    }

    var body: [String: Any] {
        var b: [String: Any] = ["AdTermName": name.trimmingCharacters(in: .whitespacesAndNewlines)]
        if hasWeeks || hasStart { b["AdTermWeeks"] = weeks }
        if hasStart { b["AdTermStart"] = ChangesLogic.isoDate(start) }
        // Creating a future term never announces it as ended; editing writes the state explicitly.
        if id != nil || closed { b["AdTermClosed"] = closed }
        return b
    }
}

struct TermEditor: View {
    @State var draft: TermDraft
    let existing: [ScheduleTerm]
    var saved: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false
    @State private var error: String?

    init(draft: TermDraft, existing: [ScheduleTerm] = [], saved: @escaping () async -> Void) {
        _draft = State(initialValue: draft); self.existing = existing; self.saved = saved
    }

    private var weeksBinding: Binding<Int> {
        Binding(get: { draft.weeks }, set: { draft.weeks = $0; draft.hasWeeks = true; draft.datesTouched = true })
    }

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    TextField("مثال: الفصل الأول 2027/2028", text: $draft.name)
                        .onChange(of: draft.name) { _ in
                            // On create, the usual calendar follows the name until a date is touched.
                            if draft.id == nil, !draft.datesTouched { draft.applyDefaultDates() }
                        }
                } header: { Text("اسم الفصل") } footer: {
                    if draft.id == nil, let after = draft.suggestedAfter, draft.name == TermLogic.suggestNextName(after) {
                        Label("اقتُرح تلقائياً بعد «\(after)» — عدّله إن رغبت.", systemImage: "sparkles")
                    }
                }
                Section {
                    Toggle("تاريخ بدء", isOn: Binding(get: { draft.hasStart }, set: { draft.hasStart = $0; draft.datesTouched = true }))
                    if draft.hasStart {
                        DatePicker("يبدأ في", selection: Binding(get: { draft.start }, set: { draft.start = $0; draft.datesTouched = true }), displayedComponents: .date)
                            .environment(\.calendar, Calendar(identifier: .gregorian)).environment(\.timeZone, TimeZoneKuwait.zone)
                    }
                    Stepper(value: weeksBinding, in: 1...30) {
                        Text(draft.hasWeeks || draft.hasStart ? "المدة: \(ArabicCount.countOf(draft.weeks, ArabicCount.week))" : "المدة: غير محدّدة").monospacedDigit()
                    }
                } header: { Text("التقويم") } footer: { Text(draft.endLine) }
                Section { Toggle("انتهى هذا الفصل", isOn: $draft.closed) } footer: { Text("تُخفى أدوات استعارة القاعات بين الأقسام، والفصل المنتهي لا يُوضع له موعد تسليم ويُقرأ للأرشيف والتقارير.") }
                if let error { Section { NativeActionBanner(message: error) } }
            }
            .navigationTitle(draft.id == nil ? "فصل جديد" : "تعديل الفصل")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إلغاء") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("حفظ") { Task { await save() } }.disabled(busy || draft.name.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .interactiveDismissDisabled(busy)
        }
        .kitSheetFrame()
        .presentationDetents([.large])
    }

    private func save() async {
        // The same name twice is refused before it is sent, as the web refuses it.
        if let clash = existing.first(where: { $0.AdTermId != draft.id && TermLogic.sameName($0.AdTermName, draft.name) }) {
            KitHaptics.error(); error = "الفصل «\(clash.name)» مسجّلٌ من قبل."; return
        }
        busy = true; error = nil; defer { busy = false }
        do {
            try await ScheduleNative.service.save(path: "/api/terms", id: draft.id, body: draft.body)
            KitHaptics.success(); dismiss(); await saved()
        } catch let e as KitError { KitHaptics.error(); error = e.message } catch { self.error = KitAPI.classify(error).message }
    }
}

// MARK: Colleges

struct NativeCollegesScreen: View {
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var session = ScheduleNative.session
    @ObservedObject private var me = ScheduleNative.me
    @StateObject private var items = KitResource<[ScheduleCollege]>()
    @StateObject private var flow = CatalogDeleteFlow()
    @State private var query = ""
    @State private var editing: CollegeDraft?
    @State private var notice: String?
    @State private var issued: [IssuedAccount] = []

    var body: some View {
        NativeNav(embedded: embedded) {
            Group {
                if session.expired, items.value == nil { NativeSessionNotice(openWeb: openWeb) }
                else if me.value != nil, me.value?.can(2) == false {
                    KitEmptyView(symbol: "hand.raised", title: "إدارة الكليات لمن لديه صلاحيتها", actionTitle: "افتح في الويب", action: openWeb)
                } else {
                    KitResourceView(resource: items, retry: { Task { await load(force: true) } }) { list in content(list) }
                }
            }
            .navigationTitle("الكليات")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                NativeToolbar(model: model, openWeb: openWeb)
                ToolbarItem(placement: .primaryAction) {
                    Button { KitHaptics.select(); editing = CollegeDraft() } label: { Image(systemName: "plus") }
                        .accessibilityLabel("كلية جديدة").disabled(me.value?.can(2) != true)
                }
            }
            .searchable(text: $query, prompt: "ابحث باسم الكلية أو رمزها")
            .kitBackdrop()
        }
        .task(id: session.identity ?? "-") { await load() }
        .sheet(item: $editing) { draft in
            CollegeEditor(draft: draft) { accounts in
                notice = draft.id == nil ? "أُنشئت الكلية" : "حُفظت الكلية"
                if !accounts.isEmpty { issued = accounts }
                await load(force: true)
            }
        }
        .sheet(isPresented: Binding(get: { !issued.isEmpty }, set: { if !$0 { issued = [] } })) { IssuedAccountsSheet(accounts: issued) }
        .modifier(DeleteDialogs(flow: flow) { ask in Task { await finishDelete(ask) } })
    }

    private func load(force: Bool = false) async {
        await me.load()
        await items.load(key: "colleges", store: ScheduleNative.store, force: force) { try await ScheduleNative.service.colleges() }
    }

    private func finishDelete(_ ask: CatalogDeleteFlow.Ask) async {
        if let error = await flow.confirm(ask) { if !error.isEmpty { flow.blocked = error } } else { notice = "حُذفت الكلية"; await load(force: true) }
    }

    private func content(_ all: [ScheduleCollege]) -> some View {
        let q = TimetableLogic.fold(query)
        let list = all.filter { q.isEmpty || TimetableLogic.fold($0.name).contains(q) || TimetableLogic.fold($0.AdCollegeCode ?? "").contains(q) }
        return VStack(spacing: 0) {
            if let notice { NativeActionBanner(message: notice, tone: KitTheme.success).padding(KitTheme.Space.l) }
            if list.isEmpty {
                KitEmptyView(symbol: "building.columns", title: query.isEmpty ? "لا كليات بعد" : "لا نتائج")
            } else {
                List {
                    ForEach(list) { c in
                        Button { KitHaptics.select(); editing = CollegeDraft(c) } label: {
                            HStack {
                                VStack(alignment: .leading, spacing: 3) {
                                    Text(c.name).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                                    if let code = c.AdCollegeCode { Text("الرمز \(code)").font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary) }
                                }
                                Spacer()
                            }
                        }
                        .buttonStyle(.plain)
                        .listRowBackground(KitTheme.surface)
                        .swipeActions(edge: .trailing) {
                            Button(role: .destructive) { Task { await flow.start(entity: "college", path: "/api/colleges", id: c.id, name: c.name) } } label: { Label("حذف", systemImage: "trash") }
                            Button { editing = CollegeDraft(c) } label: { Label("تعديل", systemImage: "pencil") }.tint(KitTheme.info)
                        }
                    }
                    Section { Button { openWeb() } label: { Label("مصفوفة التنقل بين المباني في الويب", systemImage: "safari") } }
                        footer: { Text("تحديد زمن التنقل بين مباني الكلية يبقى في الويب.") }
                }
                .scrollContentBackground(.hidden)
                .refreshable { await load(force: true) }
            }
        }
    }
}

struct CollegeDraft: Identifiable {
    let id: Int?
    var code = ""
    var name = ""
    init() { id = nil }
    init(_ c: ScheduleCollege) { id = c.id; code = c.AdCollegeCode ?? ""; name = c.name }
}

struct CollegeEditor: View {
    @State var draft: CollegeDraft
    var saved: ([IssuedAccount]) async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var busy = false
    @State private var error: String?

    init(draft: CollegeDraft, saved: @escaping ([IssuedAccount]) async -> Void) { _draft = State(initialValue: draft); self.saved = saved }

    var body: some View {
        NavigationStack {
            Form {
                Section("بيانات الكلية") {
                    TextField("رمز الكلية", text: $draft.code).kitPlainTyping()
                    TextField("اسم الكلية", text: $draft.name)
                }
                if draft.id == nil {
                    Section { EmptyView() } footer: { Text("تُنشأ مع الكلية حسابات العميد والعميد المساعد بكلمات سر أولى تظهر لك مرة واحدة.") }
                }
                if let error { Section { NativeActionBanner(message: error) } }
            }
            .navigationTitle(draft.id == nil ? "كلية جديدة" : "تعديل الكلية")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إلغاء") { dismiss() } }
                ToolbarItem(placement: .confirmationAction) {
                    Button("حفظ") { Task { await save() } }
                        .disabled(busy || draft.name.trimmingCharacters(in: .whitespaces).isEmpty || draft.code.trimmingCharacters(in: .whitespaces).isEmpty)
                }
            }
            .interactiveDismissDisabled(busy)
        }
        .kitSheetFrame()
        .presentationDetents([.medium, .large])
    }

    private func save() async {
        busy = true; error = nil; defer { busy = false }
        let code = draft.code.trimmingCharacters(in: .whitespaces), name = draft.name.trimmingCharacters(in: .whitespaces)
        do {
            var accounts: [IssuedAccount] = []
            if draft.id == nil { accounts = try await ScheduleNative.service.createCollege(code: code, name: name) }
            else { try await ScheduleNative.service.save(path: "/api/colleges", id: draft.id, body: ["AdCollegeCode": code, "AdCollegeName": name]) }
            KitHaptics.success(); dismiss(); await saved(accounts)
        } catch let e as KitError { KitHaptics.error(); error = e.message } catch { self.error = KitAPI.classify(error).message }
    }
}

/// First passwords, shown once, to hand to their owners (who must change them at first sign-in).
struct IssuedAccountsSheet: View {
    let accounts: [IssuedAccount]
    @Environment(\.dismiss) private var dismiss
    var body: some View {
        NavigationStack {
            List {
                Section {
                    ForEach(accounts) { a in
                        VStack(alignment: .leading, spacing: 4) {
                            Text(a.label ?? "").font(.subheadline.weight(.semibold))
                            Text(a.login).font(.callout.monospaced()).textSelection(.enabled).environment(\.layoutDirection, .leftToRight)
                            Text(a.password ?? "").font(.callout.monospaced()).textSelection(.enabled).environment(\.layoutDirection, .leftToRight)
                        }
                        .accessibilityElement(children: .combine)
                    }
                } header: { Text("أُنشئت حسابات الكلية") } footer: {
                    Text("كلمات السر الأولى تظهر هنا مرة واحدة. سلّمها لأصحابها؛ يُطلب تغييرها عند أول دخول.")
                }
            }
            .navigationTitle("الحسابات الجديدة")
            .navigationBarTitleDisplayModeInline()
            .toolbar { ToolbarItem(placement: .confirmationAction) { Button("تم") { dismiss() } } }
        }
        .kitSheetFrame()
        .presentationDetents([.medium])
    }
}
