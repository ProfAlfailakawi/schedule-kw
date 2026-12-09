import SwiftUI

// MARK: - مركز الإشعارات (native)

struct NativeNotificationsSheet: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var session = ScheduleNative.session
    @StateObject private var data = KitResource<NotificationsData>()
    @State private var locallySeen: Set<String> = []
    /// Set by a host that is not a sheet (the Mac shows this screen in its detail column): how to leave it.
    var close: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismissSheet
    private func dismiss() { if let close { close() } else { dismissSheet() } }

    var body: some View {
        NavigationStack {
            Group {
                if session.expired, data.value == nil {
                    NativeSessionNotice { dismiss(); model.openWebBell() }
                } else {
                    KitResourceView(resource: data, retry: { Task { await load(force: true) } }) { d in content(d) }
                }
            }
            .navigationTitle("الإشعارات")
            .navigationBarTitleDisplayModeInline()
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Menu {
                        Button { markAll() } label: { Label("تعليم الكل مقروءاً", systemImage: "checkmark.circle") }
                        Button { dismiss(); model.openWebBell() } label: { Label("افتح مركز الإشعارات في الويب", systemImage: "safari") }
                    } label: { Image(systemName: "ellipsis.circle") }
                }
            }
            .kitBackdrop()
        }
        .task(id: session.identity ?? "-") { await load() }
    }

    private func load(force: Bool = false) async {
        await data.load(key: "notifications", store: ScheduleNative.store, force: force) { try await ScheduleNative.service.notifications() }
    }

    private func seenSet(_ d: NotificationsData) -> Set<String> { Set(d.seen ?? []).union(locallySeen) }

    @ViewBuilder
    private func content(_ d: NotificationsData) -> some View {
        let seen = seenSet(d)
        let groups = NotificationLogic.groups(d.items)
        if groups.isEmpty {
            KitEmptyView(symbol: "checkmark.circle", title: "لا إشعارات", message: "كل شيءٍ على ما يرام — لا إشعارات.")
        } else {
            List {
                // The web panel's header: what waits for this person, then the term it reads.
                Section {
                    HStack(spacing: 10) {
                        Image(systemName: groups.first?.id == "mine" ? "bolt.circle.fill" : "checkmark.circle.fill")
                            .font(.title3)
                            .foregroundStyle(groups.first?.id == "mine" ? KitTheme.warning : KitTheme.success)
                        VStack(alignment: .leading, spacing: 2) {
                            Text(NotificationLogic.mineSummary(d.items)).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                            if let term = d.termName, !term.isEmpty { Text(term).font(.caption).foregroundStyle(KitTheme.textSecondary) }
                        }
                    }
                    .accessibilityElement(children: .combine)
                    .listRowBackground(KitTheme.surface)
                }
                ForEach(groups) { group in
                    Section {
                        ForEach(group.items) { item in
                            Button { open(item, d) } label: { NotificationRow(item: item, unread: !NotificationLogic.isSeen(item, seen: seen)) }
                                .buttonStyle(.plain)
                                .listRowBackground(KitTheme.surface)
                        }
                    } header: {
                        HStack(spacing: 6) {
                            Text(group.label)
                            Text("\(group.items.count)").monospacedDigit()
                                .padding(.horizontal, 7).padding(.vertical, 1)
                                .background(Capsule().fill(KitTheme.textSecondary.opacity(0.15)))
                        }
                        .accessibilityElement(children: .combine)
                    }
                }
            }
            .scrollContentBackground(.hidden)
            .refreshable { await load(force: true) }
        }
    }

    private func markAll() {
        guard let d = data.value else { return }
        KitHaptics.success()
        // Only what has not been sent yet: a second tap on «mark all» sends nothing.
        let keys = d.items.map(NotificationLogic.seenKey).filter { !locallySeen.contains($0) }
        guard !keys.isEmpty else { return }
        locallySeen.formUnion(keys)
        Task { await ScheduleNative.service.markSeen(keys) }
    }

    private func open(_ item: NotificationItem, _ d: NotificationsData) {
        KitHaptics.select()
        let key = NotificationLogic.seenKey(item)
        // A double tap on the same row sends one write.
        if locallySeen.insert(key).inserted { Task { await ScheduleNative.service.markSeen([key]) } }
        guard let view = item.view, !view.isEmpty else { return }
        let target = model.resolve(view)
        dismiss()
        if target.tab != nil || target.menu != nil {
            // As the web bell does: the screen opens on the notification's own department and term.
            model.prepareWeb(WebHandoff.notifyFocus(item))
            model.open(view)
        } else { model.openWebBell() }
    }
}

struct NotificationRow: View {
    let item: NotificationItem
    let unread: Bool

    private var tint: Color {
        switch item.tone { case "alert": return KitTheme.danger; case "action": return KitTheme.warning; case "waiting": return KitTheme.info; default: return KitTheme.success }
    }
    private var symbol: String {
        switch item.tone { case "alert": return "exclamationmark.triangle.fill"; case "action": return "bolt.circle.fill"; case "waiting": return "hourglass.circle.fill"; default: return "checkmark.circle.fill" }
    }

    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            Image(systemName: symbol).font(.title3).foregroundStyle(tint)
            VStack(alignment: .leading, spacing: 3) {
                HStack(spacing: 6) {
                    Text(item.title).font(.subheadline.weight(unread ? .bold : .regular)).foregroundStyle(KitTheme.textPrimary)
                        .multilineTextAlignment(.leading)
                    if unread { Circle().fill(KitTheme.brand).frame(width: 7, height: 7).accessibilityHidden(true) }
                }
                if let d = item.detail, !d.isEmpty { Text(d).font(.caption).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.leading) }
                HStack(spacing: 6) {
                    let label = NotificationLogic.toneLabel(item.tone)
                    if !label.isEmpty { KitChip(text: label, tint: tint) }
                    // «قبل ٥ دقائق» refreshes itself while the sheet is open.
                    TimelineView(.periodic(from: .now, by: 60)) { context in
                        let when = NotificationLogic.relativeTime(item.at, now: context.date)
                        if !when.isEmpty { Text(when).font(.caption2.monospacedDigit()).foregroundStyle(KitTheme.textSecondary) }
                    }
                }
            }
            Spacer(minLength: 0)
            if let view = item.view, !view.isEmpty {
                Image(systemName: "chevron.forward").font(.caption).foregroundStyle(KitTheme.textSecondary)
                    .accessibilityHidden(true)
            }
        }
        .padding(.vertical, 4)
        .accessibilityElement(children: .combine)
        .accessibilityValue(unread ? "جديد" : "")
    }
}

// MARK: - البحث الشامل (native)

struct NativeSearchSheet: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var session = ScheduleNative.session
    @State private var query = ""
    @State private var results: SearchResults?
    @State private var searching = false
    @State private var failure: KitError?
    /// Set by a host that is not a sheet (the Mac shows this screen in its detail column): how to leave it.
    var close: (() -> Void)? = nil
    @Environment(\.dismiss) private var dismissSheet
    private func dismiss() { if let close { close() } else { dismissSheet() } }

    var body: some View {
        NavigationStack {
            Group {
                if !SearchLogic.isSearchable(query) {
                    KitEmptyView(symbol: "magnifyingglass", title: "ابحث في المقررات والأساتذة والقاعات والمواعيد",
                                 message: "اكتب حرفين على الأقل.")
                } else if let failure, results == nil {
                    KitErrorView(error: failure) { Task { await run(query) } }
                } else if let results {
                    if results.isEmpty && !searching {
                        KitEmptyView(symbol: "questionmark.circle", title: "لا نتائج لـ «\(query)»", message: "جرّب كلمة أقصر أو اسماً آخر.")
                    } else { list(results) }
                } else {
                    KitSkeletonList(rows: 3)
                }
            }
            .navigationTitle("بحث شامل")
            .navigationBarTitleDisplayModeInline()
            .kitSearchable(text: $query, always: true, prompt: "مقرر، أستاذ، قاعة…")
            .toolbar {
                ToolbarItem(placement: .cancellationAction) { Button("إغلاق") { dismiss() } }
                ToolbarItem(placement: .primaryAction) {
                    Button { dismiss(); model.openWebSearch() } label: { Image(systemName: "safari") }
                        .accessibilityLabel("افتح البحث في الويب (الأسئلة بالعربية والمفضلة)")
                }
            }
            .kitBackdrop()
        }
        .task(id: query) {
            guard SearchLogic.isSearchable(query) else { results = nil; failure = nil; return }
            try? await Task.sleep(nanoseconds: 300_000_000)   // wait for the typing to pause
            guard !Task.isCancelled else { return }
            await run(query)
        }
    }

    private func run(_ q: String) async {
        searching = true; defer { searching = false }
        do { let r = try await ScheduleNative.service.search(q); if q == query { results = r; failure = nil } }
        catch let e as KitError where e != .cancelled { if q == query { failure = e } }
        catch {}
    }

    private func list(_ r: SearchResults) -> some View {
        List {
            group("المواعيد", "calendar", r.schedules)
            group("المقررات", "books.vertical", r.courses)
            group("الأساتذة", "person.2", r.instructors)
            group("القاعات", "building.2", r.rooms)
        }
        .scrollContentBackground(.hidden)
    }

    @ViewBuilder
    private func group(_ title: String, _ symbol: String, _ hits: [SearchHit]) -> some View {
        if !hits.isEmpty {
            Section {
                ForEach(hits) { hit in
                    Button { open(hit) } label: {
                        HStack(spacing: 12) {
                            Image(systemName: symbol).foregroundStyle(KitTheme.accent).frame(width: 24)
                            VStack(alignment: .leading, spacing: 2) {
                                Text(hit.title).font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary).multilineTextAlignment(.leading)
                                if let s = hit.subtitle, !s.isEmpty { Text(s).font(.caption).foregroundStyle(KitTheme.textSecondary).multilineTextAlignment(.leading) }
                                if let m = hit.meta, !m.isEmpty { Text(m).font(.caption2).foregroundStyle(KitTheme.textSecondary) }
                            }
                            Spacer(minLength: 0)
                        }
                    }
                    .listRowBackground(KitTheme.surface)
                }
            } header: { Text(title) }
        }
    }

    /// A hit opens the web timetable with that text already in its quick search (or the web search, for roles without one).
    private func open(_ hit: SearchHit) {
        KitHaptics.select()
        let destination = SearchLogic.destination(kind: hit.kind)
        let target = model.resolve(destination)
        dismiss()
        if target.tab != nil || target.menu != nil {
            model.prepareWeb(WebHandoff.timetableSearch(hit.title))
            model.open(destination)
        } else { model.search(for: hit.title) }
    }
}
