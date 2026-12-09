import SwiftUI

// MARK: - تغييرات الجدول (native): the approval inbox and the registrar's decisions
//
// Native: the inbox per term, each department's file (status, rounds, signatures, deadline, blockers),
// accept / return, deadline and extension. Web: the line-by-line review of what changed, notes on slots,
// signing and submitting (they stay there and every screen has the button).

struct NativeChangesScreen: View {
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void
    var embedded = false
    @ObservedObject private var session = ScheduleNative.session
    @ObservedObject private var me = ScheduleNative.me
    @StateObject private var terms = KitResource<[ScheduleTerm]>()
    @StateObject private var inbox = KitResource<ApprovalInbox>()
    @State private var termId = 0
    @State private var filter: String?
    @State private var showDeadline = false
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        NativeNav(embedded: embedded) {
            Group {
                if session.expired, inbox.value == nil {
                    NativeSessionNotice(openWeb: openWeb)
                } else if let mine = me.value, !mine.opensChanges {
                    KitEmptyView(symbol: "arrow.left.arrow.right", title: "هذه الشاشة لمن يراجع الجداول أو يعتمدها",
                                 message: "يمكنك قراءة الجدول من «الجدول الدراسي».", actionTitle: "افتح في الويب", action: openWeb)
                } else {
                    KitResourceView(resource: inbox, retry: { Task { await load(force: true) } }) { data in list(data) }
                }
            }
            .navigationTitle("تغييرات الجدول")
            .navigationBarTitleDisplayModeInline()
            .toolbar { NativeToolbar(model: model, openWeb: openWeb) }
            .navigationDestination(for: ApprovalInboxRow.self) { row in
                ChangesDetailView(row: row, termId: termId, openWeb: openWeb) { Task { await load(force: true) } }
            }
            .kitBackdrop()
        }
        .task(id: "\(session.identity ?? "-")|\(termId)") { await load() }
        .sheet(isPresented: $showDeadline) {
            DeadlineSheet(termId: termId, current: inbox.value?.termDeadline) { Task { await load(force: true) } }
        }
    }

    private func load(force: Bool = false) async {
        await me.load()
        let store = ScheduleNative.store
        if termId == 0 {
            await terms.load(key: "terms", store: store, force: force) { try await ScheduleNative.service.terms() }
            if let t = ChangesLogic.defaultTerm(terms.value ?? []) { termId = t.id }
            return   // the task re-runs with the term
        }
        let t = termId
        await inbox.load(key: "inbox:\(t)", store: store, force: force) { try await ScheduleNative.service.inbox(termId: t) }
        if force, terms.value == nil { await terms.load(key: "terms", store: store, force: true) { try await ScheduleNative.service.terms() } }
    }

    // MARK: Inbox

    private func list(_ data: ApprovalInbox) -> some View {
        let rows = data.rows.filter { row in
            switch filter {
            case "submitted": return row.status == "submitted"
            case "returned": return row.status == "returned"
            case "accepted": return row.status == "accepted"
            case "late": return row.late == true
            default: return true
            }
        }
        let t = data.totals ?? .init()
        return ScrollView {
            VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                termBar(data)
                ScrollView(.horizontal, showsIndicators: false) {
                    HStack(spacing: 8) {
                        totalChip(nil, "الكل", data.rows.count, KitTheme.textSecondary)
                        totalChip("submitted", "عند التسجيل", t.waiting, KitTheme.info)
                        totalChip("returned", "مُرجَعة", t.returned, KitTheme.warning)
                        totalChip("accepted", "معتمدة", t.accepted, KitTheme.success)
                        totalChip("late", "متأخرة", t.late, KitTheme.danger)
                    }
                }
                if rows.isEmpty {
                    KitEmptyView(symbol: "tray", title: "لا أقسام في هذه الحالة", message: "غيّر التصفية أو الفصل.")
                        .frame(height: 260)
                } else {
                    ForEach(rows) { row in
                        NavigationLink(value: row) { ChangesRowCard(row: row) }
                            .buttonStyle(KitPress())
                            .simultaneousGesture(TapGesture().onEnded { KitHaptics.select() })
                    }
                }
            }
            .padding(KitTheme.Space.l)
            .frame(maxWidth: 760).frame(maxWidth: .infinity)
        }
        .refreshable { await load(force: true) }
    }

    /// Side by side at normal sizes; stacked at accessibility sizes, where the term name would otherwise be squeezed into a column.
    private func termBar(_ data: ApprovalInbox) -> some View {
        let layout = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 10)) : AnyLayout(HStackLayout(spacing: 10))
        return layout {
            Menu {
                ForEach((terms.value ?? []).sorted { $0.AdTermId > $1.AdTermId }) { t in
                    Button(t.name) { KitHaptics.select(); termId = t.id; filter = nil }
                }
            } label: {
                Label((terms.value ?? []).first { $0.id == termId }?.name ?? "الفصل", systemImage: "calendar.badge.clock")
                    .font(.footnote.weight(.semibold))
                    .padding(.horizontal, 12).padding(.vertical, 7)
                    .background(Capsule().fill(KitTheme.surface))
                    .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.5))
            }
            .foregroundStyle(KitTheme.textPrimary)
            if !typeSize.isAccessibilitySize { Spacer() }
            if let d = data.termDeadline, !d.isEmpty {
                Label("موعد التسليم \(d)", systemImage: "flag.checkered").font(.footnote).foregroundStyle(KitTheme.textSecondary)
            }
            if me.value?.role?.canManageDeadline == true || me.value?.isPower == true {
                Button { KitHaptics.select(); showDeadline = true } label: { Image(systemName: "pencil.circle") }
                    .accessibilityLabel("تعديل موعد التسليم")
            }
        }
    }

    private func totalChip(_ key: String?, _ title: String, _ count: Int, _ tint: Color) -> some View {
        let on = filter == key
        return Button { KitHaptics.select(); filter = key } label: {
            HStack(spacing: 5) {
                Text(title)
                Text("\(count)").monospacedDigit().fontWeight(.bold)
            }
            .font(.footnote.weight(.semibold))
            .padding(.horizontal, 12).padding(.vertical, 7)
            .foregroundStyle(on ? Color.white : tint)
            .background(Capsule().fill(on ? tint : tint.opacity(0.13)))
        }
        .accessibilityAddTraits(on ? .isSelected : [])
    }
}

// MARK: - Row

func changesTint(_ status: String) -> Color {
    switch ChangesLogic.tone(status) {
    case .waiting: return KitTheme.info
    case .attention: return KitTheme.warning
    case .done: return KitTheme.success
    case .neutral: return KitTheme.textSecondary
    }
}

struct ChangesRowCard: View {
    let row: ApprovalInboxRow
    @Environment(\.dynamicTypeSize) private var typeSize
    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            let header = typeSize.isAccessibilitySize ? AnyLayout(VStackLayout(alignment: .leading, spacing: 6)) : AnyLayout(HStackLayout(alignment: .firstTextBaseline))
            header {
                VStack(alignment: .leading, spacing: 2) {
                    Text(row.sectionName ?? "قسم").font(KitTheme.headline()).foregroundStyle(KitTheme.textPrimary)
                    Text(row.collegeName ?? "").font(.caption).foregroundStyle(KitTheme.textSecondary)
                }
                if !typeSize.isAccessibilitySize { Spacer() }
                KitChip(text: row.statusLabel ?? ChangesLogic.statusLabel(row.status), tint: changesTint(row.status), filled: row.status == "accepted")
            }
            HStack(spacing: 12) {
                if let n = row.rowCount { Label("\(n) موعد", systemImage: "calendar") }
                if let r = row.round, r > 0 { Label("الجولة \(r)", systemImage: "arrow.triangle.2.circlepath") }
            }
            .font(.caption).foregroundStyle(KitTheme.textSecondary)
            HStack(spacing: 6) {
                if (row.blockingConflicts ?? 0) > 0 { KitChip(text: "\(row.blockingConflicts!) مانع اعتماد", tint: KitTheme.danger, filled: true) }
                if (row.openNotes ?? 0) > 0 { KitChip(text: "\(row.openNotes!) ملاحظة مفتوحة", tint: KitTheme.warning) }
                if (row.answeredNotes ?? 0) > 0 { KitChip(text: "\(row.answeredNotes!) ردّ بانتظار القرار", tint: KitTheme.info) }
                if (row.pendingAdditions ?? 0) > 0 { KitChip(text: "\(row.pendingAdditions!) إضافة", tint: KitTheme.info) }
                if row.late == true { KitChip(text: "متأخر", tint: KitTheme.danger, filled: true) }
                if row.extensionRequest != nil { KitChip(text: "طلب تمديد", tint: KitTheme.info) }
            }
            if let line = ChangesLogic.deadlineText(row.deadline), row.status != "accepted" {
                Text(line).font(.caption).foregroundStyle(row.deadline?.tone == "late" || row.deadline?.past == true ? KitTheme.danger : KitTheme.textSecondary)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
        .overlay(alignment: .leading) { Rectangle().fill(changesTint(row.status)).frame(width: 3).clipShape(RoundedRectangle(cornerRadius: 2)) }
        .accessibilityElement(children: .combine)
        .accessibilityHint("يفتح ملف القسم")
    }
}

// MARK: - A department's file

struct ChangesDetailView: View {
    let row: ApprovalInboxRow
    let termId: Int
    var openWeb: () -> Void
    var changed: () -> Void
    @ObservedObject private var me = ScheduleNative.me
    @StateObject private var detail = KitResource<ApprovalDetail>()
    @State private var busy = false
    @State private var error: String?
    @State private var done: String?
    @State private var confirm: Pending?
    @State private var showExtension = false

    enum Pending: String, Identifiable { case accept, returnIt; var id: String { rawValue } }

    var body: some View {
        KitResourceView(resource: detail, retry: { Task { await load(force: true) } }) { d in
            ScrollView {
                VStack(alignment: .leading, spacing: KitTheme.Space.m) {
                    statusCard(d)
                    if let error { NativeActionBanner(message: error) }
                    if let done { NativeActionBanner(message: done, tone: KitTheme.success) }
                    decisionCard(d)
                    deadlineCard(d)
                    if let rounds = d.approval.rounds, !rounds.isEmpty { roundsCard(rounds) }
                    if let sigs = d.approval.signatures, !sigs.isEmpty { signaturesCard(sigs) }
                    webCard
                }
                .padding(KitTheme.Space.l)
                .frame(maxWidth: 760).frame(maxWidth: .infinity)
            }
            .refreshable { await load(force: true) }
        }
        .navigationTitle(row.sectionName ?? "القسم")
        .navigationBarTitleDisplayModeInline()
        .kitBackdrop()
        .task { await load() }
        .sheet(isPresented: $showExtension) {
            ExtensionSheet(row: row, termId: termId, detail: detail.value) { await afterWrite("حُفظ التمديد") }
        }
    }

    private func load(force: Bool = false) async {
        await me.load()
        let (c, s, t) = (row.collegeId, row.sectionId, termId)
        await detail.load(key: "approval:\(c):\(s):\(t)", store: ScheduleNative.store, force: force) {
            try await ScheduleNative.service.approval(collegeId: c, sectionId: s, termId: t)
        }
    }

    private func afterWrite(_ message: String) async {
        KitHaptics.success()
        done = message; error = nil
        await load(force: true)
        changed()
    }

    // MARK: Cards

    private func statusCard(_ d: ApprovalDetail) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack {
                KitChip(text: d.statusLabel ?? ChangesLogic.statusLabel(d.approval.status), tint: changesTint(d.approval.status), filled: true)
                Spacer()
                Text("الجولة \(d.approval.currentRound)").font(.footnote).foregroundStyle(KitTheme.textSecondary)
            }
            Text(row.collegeName ?? "").font(.footnote).foregroundStyle(KitTheme.textSecondary)
            LazyVGrid(columns: [GridItem(.adaptive(minimum: 110), spacing: 8)], spacing: 8) {
                fact("المواعيد", d.rowCount ?? row.rowCount ?? 0, KitTheme.textPrimary)
                fact("موانع الاعتماد", d.blockingConflicts ?? 0, (d.blockingConflicts ?? 0) > 0 ? KitTheme.danger : KitTheme.success)
                fact("ملاحظات التسجيل", d.openRegistrarNotes ?? 0, (d.openRegistrarNotes ?? 0) > 0 ? KitTheme.warning : KitTheme.textPrimary)
                if let n = d.regulationNotices, n > 0 { fact("تنبيهات لائحية", n, KitTheme.warning) }
                if let n = d.missingCapacity, n > 0 { fact("مقررات بلا سعة", n, KitTheme.warning) }
                if let n = d.missingRanks, n > 0 { fact("أساتذة بلا درجة", n, KitTheme.warning) }
            }
            if let lock = d.lockReason, !lock.isEmpty { Label(lock, systemImage: "lock").font(.footnote).foregroundStyle(KitTheme.textSecondary) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
    }

    private func fact(_ title: String, _ value: Int, _ tint: Color) -> some View {
        VStack(alignment: .leading, spacing: 2) {
            Text("\(value)").font(KitTheme.number(.title3)).foregroundStyle(tint)
            Text(title).font(.caption).foregroundStyle(KitTheme.textSecondary)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .padding(10)
        .background(KitTheme.surfaceRaised, in: RoundedRectangle(cornerRadius: KitTheme.Radius.s, style: .continuous))
        .accessibilityElement(children: .combine)
    }

    @ViewBuilder
    private func decisionCard(_ d: ApprovalDetail) -> some View {
        if let mine = me.value, mine.role?.canReview == true {
            let rules = ChangesLogic.decisions(me: mine, detail: d)
            VStack(alignment: .leading, spacing: 10) {
                NativeSectionHeader(title: "قرار التسجيل")
                if d.approval.status == "submitted" || d.approval.status == "accepted" {
                    HStack(spacing: 10) {
                        Button { KitHaptics.tap(); confirm = .returnIt } label: {
                            Label(d.approval.status == "accepted" ? "إعادة فتح وإرجاع" : "إرجاع للقسم", systemImage: "arrow.uturn.backward")
                                .frame(maxWidth: .infinity)
                        }
                        .buttonStyle(.bordered).tint(KitTheme.warning).disabled(!rules.canReturn || busy)
                        if d.approval.status == "submitted" {
                            Button { KitHaptics.tap(); confirm = .accept } label: {
                                Label("قبول نهائي", systemImage: "checkmark.seal").frame(maxWidth: .infinity)
                            }
                            .buttonStyle(.borderedProminent).tint(KitTheme.brand).disabled(!rules.canAccept || busy)
                        }
                    }
                    .controlSize(.large)
                    if let why = rules.reason { Text(why).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
                } else {
                    Text("لا قرار مطلوباً الآن: الجدول \(ChangesLogic.statusLabel(d.approval.status)).").font(.footnote).foregroundStyle(KitTheme.textSecondary)
                }
                if busy { ProgressView().frame(maxWidth: .infinity) }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .kitCard()
            .confirmationDialog(confirm == .accept ? "قبول الجدول نهائياً؟" : "إرجاع الجدول للقسم؟", isPresented: Binding(get: { confirm != nil }, set: { if !$0 { confirm = nil } }), titleVisibility: .visible, presenting: confirm) { action in
                Button(action == .accept ? "قبول نهائي" : "إرجاع للقسم", role: action == .accept ? nil : .destructive) { Task { await decide(action, d) } }
                Button("تراجع", role: .cancel) {}
            } message: { action in
                Text(action == .accept ? "يُغلق ما بقي من ملاحظات التسجيل ويصير الجدول معتمداً." : "ستُرسل ملاحظات التسجيل المفتوحة (\(d.openRegistrarNotes ?? 0)) مع الإرجاع.")
            }
        }
    }

    private func decide(_ action: Pending, _ d: ApprovalDetail) async {
        busy = true; error = nil; done = nil
        defer { busy = false }
        do {
            try await ScheduleNative.service.decide(action == .accept ? "accept" : "return", collegeId: row.collegeId, sectionId: row.sectionId,
                                                    termId: termId, expectation: ChangesLogic.expectation(d))
            await afterWrite(action == .accept ? "اعتُمد الجدول" : "أُرجع الجدول للقسم")
        } catch let e as KitError {
            KitHaptics.error()
            error = e.message
            if case .conflict = e { await load(force: true) }   // show what it is now
        } catch { self.error = KitAPI.classify(error).message }
    }

    private func deadlineCard(_ d: ApprovalDetail) -> some View {
        VStack(alignment: .leading, spacing: 8) {
            NativeSectionHeader(title: "موعد التسليم")
            if let line = ChangesLogic.deadlineText(d.deadline) {
                Label(line, systemImage: "flag.checkered").font(.subheadline)
                    .foregroundStyle(d.deadline?.past == true ? KitTheme.danger : KitTheme.textPrimary)
            } else { Text("لم يُحدَّد موعد لهذا الفصل.").font(.subheadline).foregroundStyle(KitTheme.textSecondary) }
            if let until = d.approval.extensionUntil {
                Label("تمديد حتى \(until)\(d.approval.extensionReason.map { " — \($0)" } ?? "")", systemImage: "calendar.badge.plus")
                    .font(.footnote).foregroundStyle(KitTheme.textSecondary)
            }
            if let req = row.extensionRequest {
                Label("طلب تمديد \(req.days.map { "\($0) أيام" } ?? "")\(req.reason.map { " — \($0)" } ?? "")", systemImage: "hand.raised")
                    .font(.footnote).foregroundStyle(KitTheme.info)
            }
            if me.value?.role?.canExtendDeadline == true || me.value?.isPower == true {
                Button { KitHaptics.select(); showExtension = true } label: { Label("منح تمديد أو إلغاؤه", systemImage: "calendar.badge.plus") }
                    .buttonStyle(.bordered).tint(KitTheme.accent)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
    }

    private func roundsCard(_ rounds: [ApprovalDetail.Round]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            NativeSectionHeader(title: "الجولات")
            ForEach(rounds.sorted { $0.number > $1.number }) { r in
                VStack(alignment: .leading, spacing: 2) {
                    Text("الجولة \(r.number)\(r.amendment == true ? " — تعديل بعد الاعتماد" : "")").font(.subheadline.weight(.semibold))
                    if let at = r.submittedAt { eventLine("سُلّم", at, r.submittedBy) }
                    if let at = r.returnedAt { eventLine("أُرجع", at, r.returnedBy, extra: r.returnedNoteCount.map { "\($0) ملاحظة" }) }
                    if let at = r.acceptedAt { eventLine("قُبل", at, r.acceptedBy) }
                }
                .frame(maxWidth: .infinity, alignment: .leading)
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
    }

    private func eventLine(_ what: String, _ at: String, _ by: String?, extra: String? = nil) -> some View {
        Text([what, String(at.prefix(10)), by, extra].compactMap { $0 }.joined(separator: " · "))
            .font(.caption).foregroundStyle(KitTheme.textSecondary)
    }

    private func signaturesCard(_ sigs: [ApprovalDetail.Signature]) -> some View {
        VStack(alignment: .leading, spacing: 10) {
            NativeSectionHeader(title: "التوقيعات")
            ForEach(sigs) { s in
                HStack {
                    Image(systemName: "signature").foregroundStyle(KitTheme.success)
                    VStack(alignment: .leading, spacing: 2) {
                        Text(s.roleLabel ?? s.stage ?? "").font(.subheadline.weight(.semibold))
                        Text([s.userName, s.at.map { String($0.prefix(10)) }].compactMap { $0 }.joined(separator: " · "))
                            .font(.caption).foregroundStyle(KitTheme.textSecondary)
                    }
                }
                .accessibilityElement(children: .combine)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard()
    }

    private var webCard: some View {
        VStack(alignment: .leading, spacing: 8) {
            Text("المراجعة سطراً بسطر (ما تغيّر)، الملاحظات على الخانات، التوقيع والإرسال وسحب التسليم تبقى في الويب.")
                .font(.footnote).foregroundStyle(KitTheme.textSecondary)
            Button { openWeb() } label: { Label("افتح المراجعة في الويب", systemImage: "safari") }
                .buttonStyle(.bordered).tint(KitTheme.accent)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: - Sheets

private struct DateField: View {
    let title: String
    @Binding var date: Date
    var body: some View {
        DatePicker(title, selection: $date, displayedComponents: .date)
            .environment(\.calendar, Calendar(identifier: .gregorian))
            .environment(\.timeZone, TimeZoneKuwait.zone)
    }
}

struct ExtensionSheet: View {
    let row: ApprovalInboxRow
    let termId: Int
    let detail: ApprovalDetail?
    var saved: () async -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var date = Date().addingTimeInterval(5 * 86_400)
    @State private var reason = ""
    @State private var busy = false
    @State private var error: String?
    @State private var confirmCancel = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DateField(title: "التمديد حتى", date: $date)
                    TextField("السبب (اختياري)", text: $reason, axis: .vertical).lineLimit(1...3)
                } footer: {
                    if let s = row.suggestedExtensionUntil { Text("التاريخ المقترح لطلب القسم: \(s)") }
                }
                if let error { Section { NativeActionBanner(message: error) } }
                Section {
                    Button { Task { await submit(until: ChangesLogic.isoDate(date)) } } label: { Label("منح التمديد", systemImage: "checkmark") }
                        .disabled(busy)
                    if detail?.approval.extensionUntil != nil {
                        Button(role: .destructive) { confirmCancel = true } label: { Label("إلغاء التمديد الحالي", systemImage: "xmark") }.disabled(busy)
                    }
                }
            }
            .navigationTitle("تمديد موعد التسليم")
            .navigationBarTitleDisplayModeInline()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
            .onAppear { if let d = ChangesLogic.parseISODate(row.suggestedExtensionUntil) { date = d } }
            .confirmationDialog("إلغاء التمديد الحالي؟", isPresented: $confirmCancel, titleVisibility: .visible) {
                Button("إلغاء التمديد", role: .destructive) { Task { await submit(until: "") } }
                Button("تراجع", role: .cancel) {}
            } message: { Text("يعود موعد القسم إلى موعد الفصل.") }
        }
        .kitSheetFrame()
        .presentationDetents([.medium, .large])
    }

    private func submit(until: String) async {
        busy = true; error = nil; defer { busy = false }
        do {
            try await ScheduleNative.service.extend(collegeId: row.collegeId, sectionId: row.sectionId, termId: termId, until: until, reason: reason)
            dismiss()
            await saved()
        } catch let e as KitError { KitHaptics.error(); error = e.message } catch { self.error = KitAPI.classify(error).message }
    }
}

struct DeadlineSheet: View {
    let termId: Int
    let current: String?
    var saved: () -> Void
    @Environment(\.dismiss) private var dismiss
    @State private var date = Date().addingTimeInterval(14 * 86_400)
    @State private var busy = false
    @State private var error: String?
    @State private var confirmLift = false

    var body: some View {
        NavigationStack {
            Form {
                Section {
                    DateField(title: "آخر موعد لتسليم الجداول", date: $date)
                } footer: { Text("يظهر لكل قسم. إزالة الموعد ترفع القيد عن الفصل.") }
                if let error { Section { NativeActionBanner(message: error) } }
                Section {
                    Button { Task { await submit(ChangesLogic.isoDate(date)) } } label: { Label("حفظ الموعد", systemImage: "checkmark") }.disabled(busy)
                    if current != nil {
                        Button(role: .destructive) { confirmLift = true } label: { Label("رفع الموعد", systemImage: "xmark") }.disabled(busy)
                    }
                }
            }
            .navigationTitle("موعد التسليم")
            .navigationBarTitleDisplayModeInline()
            .toolbar { ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } } }
            .onAppear { if let d = ChangesLogic.parseISODate(current) { date = d } }
            .confirmationDialog("رفع موعد التسليم؟", isPresented: $confirmLift, titleVisibility: .visible) {
                Button("ارفع الموعد", role: .destructive) { Task { await submit("") } }
                Button("تراجع", role: .cancel) {}
            } message: { Text("يُرفع القيد عن كل أقسام الفصل.") }
        }
        .kitSheetFrame()
        .presentationDetents([.medium])
    }

    private func submit(_ value: String) async {
        busy = true; error = nil; defer { busy = false }
        do {
            try await ScheduleNative.service.setDeadline(termId: termId, deadline: value)
            KitHaptics.success(); dismiss(); saved()
        } catch let e as KitError { KitHaptics.error(); error = e.message } catch { self.error = KitAPI.classify(error).message }
    }
}
