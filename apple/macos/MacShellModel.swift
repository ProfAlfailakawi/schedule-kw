import AppKit
import SwiftUI
import WebKit

// MARK: - The Mac shell's state
//
// Same contract as the iOS shell (apple/ios/App/App/NativeShell.swift), so the native screens the two
// apps share (apple/ios/App/App/Screens) compile against either: the shell never decides what a person
// may open. It reads the destinations the web app itself renders for the signed-in role and, when one
// is chosen, presses that same web control. Roles, routes and rules stay in the web app and the server.

@MainActor
final class ShellModel: ObservableObject {
    static let shared = ShellModel()

    /// Sidebar rows that are the Mac's own, not the web's.
    static let searchID = "__search"
    static let bellID = "__bell"

    let web = MacWebController()

    @Published private(set) var dock: [ShellNavItem] = []
    @Published private(set) var groups: [ShellNavGroup] = []
    @Published private(set) var dockActive: String?
    @Published private(set) var menuActive: String?
    /// The web's notification bell: nil when the page has none, else its unread count.
    @Published private(set) var bell: Int?
    /// The web's smart guide button: nil when absent, true when it has something new.
    @Published private(set) var guide: Bool?
    /// The page has drawn its first screen (the launch curtain steps aside).
    @Published private(set) var pageReady = false

    /// The sidebar row that is open.
    @Published private(set) var selection: String?
    /// A destination with a native screen is being shown in its web form («افتح في الويب»).
    @Published private(set) var showsWebVersion = false
    /// Bumped by ⌘R: the native screen on show is rebuilt and reads again.
    @Published private(set) var refreshToken = 0
    /// Kept for the shared screens' contract (iOS presents these as sheets; the Mac shows them in the detail column).
    @Published var nativeSheet: NativeSheet?
    @Published var request: ShellRequest?

    @Published private(set) var theme: KitThemeMode = KitThemeMode.from(UserDefaults.standard.string(forKey: ShellModel.themeKey))

    private static let themeKey = "mac.theme"
    private static let lastKey = "mac.lastDestination"

    private var pending: [() -> Void] = []
    private var lastDestination: String?
    /// A row was just chosen: the page is on its way there, so its older «active» reports are not followed.
    private var awaiting: (id: String, until: Date)?

    private init() {
        web.onFinish = { [weak self] in self?.pageFinished() }
        applyAppearance()
    }

    // MARK: What the sidebar lists

    /// Signed in = the web app shows its navigation. Before that the page (its sign-in screen) is shown bare.
    var signedIn: Bool { !dock.isEmpty || !groups.isEmpty }
    var nativeReady: Bool { ScheduleNative.session.identity != nil }
    var tabs: [ShellNavItem] { dock.filter { $0.id != ShellScript.moreID } }

    var sidebarGroups: [ShellNavGroup] {
        let rows = MacWebPolicy.sidebar(
            dock: dock.map { .init(id: $0.id, label: $0.label) },
            menu: groups.map { .init(title: $0.title, rows: $0.items.map { .init(id: $0.id, label: $0.label) }) },
            moreID: ShellScript.moreID)
        let byID = Dictionary((dock + groups.flatMap(\.items)).map { ($0.id, $0) }, uniquingKeysWith: { a, _ in a })
        return rows.enumerated().map { index, group in
            ShellNavGroup(id: "g\(index)-\(group.title)", title: group.title, items: group.rows.compactMap { byID[$0.id] })
        }
    }

    private var policyGroups: [MacWebPolicy.Group] {
        sidebarGroups.map { .init(title: $0.title, rows: $0.items.map { .init(id: $0.id, label: $0.label) }) }
    }

    /// The first nine rows: ⌘1 … ⌘9.
    var shortcutRows: [ShellNavItem] { Array(sidebarGroups.flatMap(\.items).prefix(9)) }

    func label(for id: String?) -> String {
        switch id {
        case Self.searchID: return "بحث شامل"
        case Self.bellID: return "الإشعارات"
        default: break
        }
        guard let id else { return "القرار الأكاديمي" }
        return (dock + groups.flatMap(\.items)).first { $0.id == id }?.label ?? "القرار الأكاديمي"
    }

    /// The native screen for the open row, unless its web form was asked for.
    var nativeKind: NativeScreenKind? {
        guard signedIn, !showsWebVersion else { return nil }
        return NativeScreenKind.kind(for: selection)
    }
    /// The open row has a native screen at all (so the toolbar can offer both forms).
    var hasNativeForm: Bool { signedIn && NativeScreenKind.kind(for: selection) != nil }
    var isPanel: Bool { selection == Self.searchID || selection == Self.bellID }
    /// The web page is what the detail column shows now.
    var webIsShown: Bool { !signedIn || (!isPanel && nativeKind == nil) }

    // MARK: Choosing

    /// A sidebar row, a menu command or a keyboard shortcut.
    func select(_ id: String?) {
        guard let id else { return }
        if id == selection {
            if showsWebVersion { showsWebVersion = false }
            return
        }
        showsWebVersion = false
        selection = id
        guard id != Self.searchID, id != Self.bellID else { return }
        lastDestination = id
        UserDefaults.standard.set(id, forKey: Self.lastKey)
        awaiting = (id, Date().addingTimeInterval(2.5))
        pressWeb(id)
    }

    /// Leave search or notifications: back to where the person was.
    func closePanel() {
        guard isPanel else { return }
        selection = lastDestination ?? sidebarGroups.first?.items.first?.id
    }

    func showWebVersion(_ on: Bool) {
        guard hasNativeForm, on != showsWebVersion else { return }
        showsWebVersion = on
        if on, let id = selection { pressWeb(id) }
        // Back from the web: the person or role may have changed there (sign-in, sign-out, demo role switch).
        if !on { Task { await self.syncSession() } }
    }

    func refresh() {
        if webIsShown { web.reload() } else { refreshToken += 1 }
        Task { await MacToday.shared.load(force: true) }
    }

    private func pressWeb(_ id: String) {
        if groups.lazy.flatMap(\.items).contains(where: { $0.id == id }) { openMenuItem(id) } else { openDock(id) }
    }

    // MARK: The shared screens' contract

    /// A destination id from outside (a link, a search hit, a notification) as the row it names.
    func resolve(_ id: String) -> (tab: String?, menu: String?) {
        guard let row = MacWebPolicy.resolve(id, in: policyGroups) else { return (nil, nil) }
        return groups.lazy.flatMap(\.items).contains(where: { $0.id == row }) ? (nil, row) : (row, nil)
    }

    func open(_ id: String) {
        whenSignedIn {
            let target = self.resolve(id)
            if let row = target.menu ?? target.tab { self.select(row) }
        }
    }

    func whenSignedIn(_ action: @escaping () -> Void) {
        if signedIn { action() } else { pending.append(action) }
    }

    func openSearch() { if signedIn, nativeReady { select(Self.searchID) } else { openWebSearch() } }
    func openBell() { if signedIn, nativeReady { select(Self.bellID) } else { openWebBell() } }
    func openWebSearch() { revealWeb(); run("window.__nativeShell && window.__nativeShell.search()") }
    func openWebBell() { revealWeb(); run("window.__nativeShell && window.__nativeShell.bell()") }
    func openGuide() { revealWeb(); run("window.__nativeShell && window.__nativeShell.guide()") }
    func openFullMenu() { revealWeb(); run("window.__nativeShell && window.__nativeShell.fullMenu()") }
    func search(for query: String) {
        whenSignedIn { self.revealWeb(); self.run("window.__nativeShell && window.__nativeShell.searchFor(\(Self.quote(query)))") }
    }

    /// Leaves in the page what the next destination should open on (a department, a quick search):
    /// a script from `WebHandoff`, run before the destination is pressed.
    func prepareWeb(_ script: String?) { if let script { run(script) } }

    func openDock(_ id: String) { run("window.__nativeShell && window.__nativeShell.dock(\(Self.quote(id)))") }
    func openMenuItem(_ id: String) { run("window.__nativeShell && window.__nativeShell.menu(\(Self.quote(id)))") }

    /// The web's own overlays (its search, its bell, its guide, its account menu) live in the page: show the page.
    private func revealWeb() {
        if isPanel { closePanel() }
        if hasNativeForm { showsWebVersion = true }
    }

    // MARK: Links from outside

    func openDeepLink(_ url: URL) {
        guard let id = MacWebPolicy.deepLinkDestination(url) else { return }
        open(id)
    }

    /// Handoff from the iPhone or iPad: the same page, in this window.
    func continueActivity(_ activity: NSUserActivity) {
        let bundle = Bundle.main.bundleIdentifier ?? "com.dralfailakawi.schedule"
        guard let url = KitContinuity.incoming(activity, bundleID: bundle, base: ScheduleNative.baseURL),
              MacWebPolicy.isAppURL(url) else { return }
        if isPanel { closePanel() }
        showsWebVersion = hasNativeForm
        web.load(url)
    }

    // MARK: Web → native

    func receive(_ body: Any) {
        guard let dict = body as? [String: Any] else { return }
        if let kind = dict["kind"] as? String {
            if kind == "ready" {
                if !pageReady { pageReady = true }
                // A page load can change who the (same) session cookie belongs to (the demo's role switcher
                // reloads the page): ask the server again so the native screens never keep the previous role.
                Task { await self.syncSession() }
            }
            return
        }
        ScheduleNative.attach(web.webView)
        if let pref = dict["themePref"] as? String { reconcileTheme(pagePref: pref) }
        // A page that is loading again (⌘R, a theme change, the demo's role switch) has no navigation for a
        // moment. That is not a sign-out: the sidebar keeps its sections unless the page still has none shortly after.
        let empty = (dict["dock"] as? [Any] ?? []).isEmpty && (dict["groups"] as? [Any] ?? []).isEmpty
        signOutCheck?.cancel()
        signOutCheck = nil
        if signedIn && empty {
            let check = DispatchWorkItem { [weak self] in self?.apply(dict) }
            signOutCheck = check
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.6, execute: check)
            return
        }
        apply(dict)
    }

    private var signOutCheck: DispatchWorkItem?

    private func apply(_ dict: [String: Any]) {
        signOutCheck = nil
        let wasSignedIn = signedIn

        func items(_ raw: Any?) -> [ShellNavItem] {
            (raw as? [[String: Any]] ?? []).compactMap { d in
                guard let id = d["id"] as? String, !id.isEmpty else { return nil }
                return ShellNavItem(id: id, label: (d["label"] as? String) ?? id,
                                    badge: (d["badge"] as? Int) ?? 0, active: (d["active"] as? Bool) ?? false)
            }
        }
        let newDock = items(dict["dock"])
        let newGroups: [ShellNavGroup] = (dict["groups"] as? [[String: Any]] ?? []).enumerated().compactMap { index, g in
            let list = items(g["items"])
            guard !list.isEmpty else { return nil }
            return ShellNavGroup(id: "g\(index)-\((g["title"] as? String) ?? "")", title: (g["title"] as? String) ?? "", items: list)
        }
        let b = (dict["bell"] as? Int).flatMap { $0 < 0 ? nil : $0 }
        if b != bell { bell = b }
        let g = (dict["guide"] as? Int).flatMap { $0 < 0 ? nil : $0 > 0 }
        if g != guide { guide = g }
        if newDock != dock { dock = newDock }
        if newGroups != groups { groups = newGroups }
        let da = newDock.first { $0.active && $0.id != ShellScript.moreID }?.id
        if da != dockActive { dockActive = da }
        let ma = newGroups.lazy.flatMap(\.items).first { $0.active }?.id
        if ma != menuActive { menuActive = ma }

        if !wasSignedIn && signedIn { becameSignedIn() }
        else if wasSignedIn && !signedIn { becameSignedOut() }
        else if signedIn { follow() }
    }

    private func becameSignedIn() {
        pageReady = true
        setPlacement(.split)
        let rows = Set(sidebarGroups.flatMap(\.items).map(\.id))
        let saved = UserDefaults.standard.string(forKey: Self.lastKey)
        let webActive = menuActive ?? dockActive
        if let saved, rows.contains(saved), saved != webActive {
            select(saved)
        } else {
            selection = webActive.flatMap { rows.contains($0) ? $0 : nil } ?? sidebarGroups.first?.items.first?.id
            lastDestination = selection
        }
        Task {
            await self.syncSession()
            await MacToday.shared.load(force: true)
        }
        let queue = pending
        pending = []
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { queue.forEach { $0() } }
    }

    private func becameSignedOut() {
        setPlacement(.bare)
        selection = nil
        showsWebVersion = false
        awaiting = nil
        Task {
            await ScheduleNative.session.pullFromWeb()
            await ScheduleNative.session.refreshIdentity()
            await MacToday.shared.load(force: true)
        }
    }

    /// The page moved on its own (a card, a link, its own menu): the sidebar follows, without navigating again.
    private func follow() {
        let rows = Set(sidebarGroups.flatMap(\.items).map(\.id))
        let active = [menuActive, dockActive].compactMap { $0 }.first { rows.contains($0) }
        if let waiting = awaiting {
            if active == waiting.id || Date() > waiting.until { awaiting = nil } else { return }
        }
        if selection == nil || !(isPanel || rows.contains(selection ?? "")) {
            selection = active ?? sidebarGroups.first?.items.first?.id
            lastDestination = selection
            return
        }
        guard webIsShown, let active, active != selection else { return }
        selection = active
        lastDestination = active
        UserDefaults.standard.set(active, forKey: Self.lastKey)
    }

    private func syncSession() async {
        await ScheduleNative.session.pullFromWeb()
        await ScheduleNative.session.refreshIdentity()
        await ScheduleNative.me.load(force: true)
    }

    private func pageFinished() {
        // On a wide window the page opens its own navigation rail; the Mac sidebar already lists it.
        guard signedIn else { return }
        run("(function(){var s=document.getElementById('app-sidebar');if(s&&s.classList.contains('open')){var b=s.querySelector('.sidebar-close');if(b)b.click();}})()")
    }

    private func setPlacement(_ placement: ShellPlacement) {
        guard ShellScript.placement != placement else { return }
        ShellScript.placement = placement
        run("window.__nativeShell && window.__nativeShell.place(\(Self.quote(placement.rawValue)))")
        if placement == .split { pageFinished() }
    }

    // MARK: Theme (auto + the person's choice)

    /// Settings → المظهر. The page keeps the same choice, so it is written there too.
    func setTheme(_ mode: KitThemeMode) {
        guard mode != theme else { return }
        theme = mode
        UserDefaults.standard.set(mode.rawValue, forKey: Self.themeKey)
        applyAppearance()
        lastPagePref = mode.rawValue
        pushThemeToPage()
    }

    /// The first time the page says what it holds, the Mac's setting is written into it (a fresh web store
    /// knows nothing yet). After that a change on the page's side is the person using the page's own theme
    /// button, and the Mac's setting follows it.
    private var lastPagePref: String?
    private func reconcileTheme(pagePref: String) {
        defer { lastPagePref = pagePref }
        guard let previous = lastPagePref else {
            if KitThemeMode.from(pagePref) != theme { pushThemeToPage() }
            return
        }
        if pagePref != previous { adoptTheme(KitThemeMode.from(pagePref)) }
    }

    private func pushThemeToPage() {
        web.webView.evaluateJavaScript(MacWebPolicy.themeScript(theme.rawValue)) { [weak self] changed, _ in
            // The page reads its choice when it starts: load it again so it draws in the chosen theme.
            if (changed as? Bool) == true { self?.web.reload() }
        }
    }

    private func adoptTheme(_ mode: KitThemeMode) {
        guard mode != theme else { return }
        theme = mode
        UserDefaults.standard.set(mode.rawValue, forKey: Self.themeKey)
        applyAppearance()
    }

    private func applyAppearance() {
        let appearance: NSAppearance?
        switch theme {
        case .auto: appearance = nil
        case .light: appearance = NSAppearance(named: .aqua)
        case .dark: appearance = NSAppearance(named: .darkAqua)
        }
        // `NSApp` does not exist yet while the shared model is first built from `App.init`.
        DispatchQueue.main.async { NSApplication.shared.appearance = appearance }
    }

    // MARK: Plumbing

    private func run(_ js: String) { web.webView.evaluateJavaScript(js, completionHandler: nil) }

    private static func quote(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        return String(String(decoding: data, as: UTF8.self).dropFirst().dropLast())
    }
}
