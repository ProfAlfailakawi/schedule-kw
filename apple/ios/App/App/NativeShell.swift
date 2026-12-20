import SwiftUI
import UIKit
import WebKit
import TipKit
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Native shell (SwiftUI) around the existing web screens
//
// The app keeps ONE Capacitor web view (MainViewController): push, passkeys,
// print, downloads, Universal Links and the Duo geometry bridge all live on it
// and keep working unchanged. The SwiftUI shell only adds native chrome:
//   · compact width (iPhone, Duo closed): TabView with the system glass tab bar;
//   · regular width (iPad, Mac, Duo open):  NavigationSplitView with a sidebar.
// The single web view moves into whichever container is on screen.
//
// The shell never decides what a person may open. It reads the destinations the
// web app itself renders for the signed-in role (its bottom dock and its menu)
// and, when one is chosen, presses that same web control. Permissions, roles,
// routes and business rules stay in the web app and the server, untouched.

@MainActor
final class ShellModel: ObservableObject {
    static let shared = ShellModel()

    let bridge = MainViewController()

    @Published private(set) var dock: [ShellNavItem] = []
    @Published private(set) var groups: [ShellNavGroup] = []
    @Published private(set) var dockActive: String?
    @Published private(set) var menuActive: String?
    /// The web's notification bell: nil when the page has none, else its unread count.
    @Published private(set) var bell: Int?
    /// The web's smart guide button: nil when absent, true when it has something new.
    @Published private(set) var guide: Bool?

    /// Signed in = the web app shows its navigation. Before that the page is shown bare.
    var signedIn: Bool { !dock.isEmpty || !groups.isEmpty }

    /// Destinations for the iPhone tab bar: the web dock without its own «المزيد».
    var tabs: [ShellNavItem] { dock.filter { $0.id != ShellScript.moreID } }

    /// The destination open now (the menu's, else the dock's): the title Handoff carries.
    var active: String? { menuActive ?? dockActive }

    func label(for id: String) -> String {
        if id == ShellScript.fullMenuID { return "القائمة الكاملة" }
        return groups.lazy.flatMap(\.items).first { $0.id == id }?.label
            ?? dock.first { $0.id == id }?.label ?? "القرار الأكاديمي"
    }

    #if DEBUG
    func markPageReadyForPreview() { if ProcessInfo.processInfo.arguments.contains("-DuoRailPreview") { pageReady = true } }
    func seedDuoRailPreview() {
        guard ProcessInfo.processInfo.arguments.contains("-DuoRailPreview"), dock.isEmpty else { return }
        dock = [("dashboard", "الرئيسية"), ("schedules", "الجداول"), ("scheduleChanges", "التغييرات"), ("analytics", "المركز"), (ShellScript.moreID, "المزيد")]
            .map { ShellNavItem(id: $0.0, label: $0.1, badge: 0, active: $0.0 == "dashboard") }
        bell = 2
        guide = true
    }
    #endif

    var placement: ShellPlacement = .bare {
        didSet { if placement != oldValue { pushPlacement() } }
    }

    // MARK: Web → native

    /// The page has drawn its first screen (the launch screen steps aside).
    @Published var pageReady = false
    /// iPhone Duo closed: the system sets the tabs down the side (set by the web slot from the real tab bar).
    /// Web-first tab roots read it to keep the rail's top capsule there, and only there.
    @Published var tabsOnSide = false
    /// iPhone Duo open: the app draws its own rail (`DuoRailShell`), so no system tab bar is expected.
    @Published var customRail = false
    /// The Duo-closed rail bar is on screen above the selected web tab (set by `WebTabRail`).
    @Published private(set) var duoRailShown = false
    /// The web view is hosted by a top-level web tab's slot and is the page on screen (set by `WebSlotController`).
    @Published private(set) var webInRailedTab = false
    private var railApplied = false
    /// The single owner of `html[data-duo-rail]` (`TabsSide.railAttribute`); the slot's top edge follows it too.
    var duoRailActive: Bool { TabsSide.railAttribute(barShown: duoRailShown, webInRailedTab: webInRailedTab, signedIn: signedIn) }
    func setDuoRail(_ on: Bool) {
        if duoRailShown != on { duoRailShown = on }
        syncDuoRail()
    }
    func noteWebHost(railed: Bool) {
        if webInRailedTab != railed { webInRailedTab = railed }
        syncDuoRail()
    }
    /// The tabs went away (split, signed out): the hook never outlives them.
    func clearDuoRail() {
        if duoRailShown { duoRailShown = false }
        syncDuoRail()
    }
    /// Split shell (iPad, Duo open): the native sidebar, with its own «بحث شامل», is beside the page. The page then
    /// drops its top-bar magnifier (`html[data-split-sidebar]`, ShellCore), so search is drawn once; with the
    /// sidebar away (detail only) the page keeps it, since nothing native offers search on screen.
    private(set) var splitSidebarShown = false
    func setSplitSidebar(_ on: Bool) {
        guard on != splitSidebarShown else { return }
        splitSidebarShown = on
        run(Self.splitSidebarScript(on))
    }
    /// The split shell draws the page's title bar and commands itself (sidebar toolbar, or the title bar when the
    /// sidebar is away): the page drops its own header, bell and «؟» (`html[data-split-native]`, ShellCore).
    /// Set by the iPhone/iPad shell only: the Mac window keeps the page as it was.
    private var splitNative = false
    func setSplitNative(_ on: Bool) {
        guard on != splitNative else { return }
        splitNative = on
        run(Self.splitNativeScript(on))
    }
    static func splitNativeScript(_ on: Bool) -> String {
        on ? "document.documentElement.setAttribute('data-split-native','1')"
           : "document.documentElement.removeAttribute('data-split-native')"
    }
    /// The sidebar is away: a native screen's own navigation bar offers the way back (nil while it is on screen).
    @Published var showSidebar: (() -> Void)?
    static func splitSidebarScript(_ on: Bool) -> String {
        on ? "document.documentElement.setAttribute('data-split-sidebar','1')"
           : "document.documentElement.removeAttribute('data-split-sidebar')"
    }
    private func syncDuoRail() {
        let on = duoRailActive
        guard on != railApplied else { return }
        railApplied = on
        run(TabsSide.railScript(on))
    }
    /// Actions asked for before the web navigation existed (Siri, a widget, Spotlight on a cold start).
    private var pending: [() -> Void] = []
    private var savedDestinations: [String] = []

    /// A destination id from outside (a widget, Siri, a menu) as the tab or menu item it names.
    func resolve(_ id: String) -> (tab: String?, menu: String?) {
        if id == ShellScript.fullMenuID { return (nil, id) }
        let bare = id.hasPrefix("page.") ? String(id.dropFirst(5)) : id
        let tab = tabs.first { $0.id == id || $0.id == bare }?.id
        let menu = groups.lazy.flatMap(\.items).first { $0.id == id || $0.id == "page." + bare }?.id
        if tab == nil, menu == nil, Self.homeFallbacks.contains(bare) {
            // The card, widgets and Live Activity point at the timetable or the intelligence centre,
            // which several roles do not have (deans, registrars, department heads, advisors):
            // for them the same card belongs to the home screen, which every role has.
            return (tabs.first { $0.id == "dashboard" }?.id, nil)
        }
        return (tab, menu)
    }

    /// Destinations that only some roles have but that the card, the widgets and the Live Activity always name.
    private static let homeFallbacks: Set<String> = ["schedules", "intelligence"]

    /// The destinations were cleared with the previous account's data: store this role's again.
    func republishDestinations() {
        let list = tabs + groups.flatMap(\.items)
        if !list.isEmpty { Companion.shared.saveDestinations(list) }
    }

    /// What the split-view sidebar lists: the web menu's groups, preceded by the dock destinations the
    /// menu does not repeat. The web's menu has no link to the home screen (its logo does that), so
    /// without this the iPad, Mac and open iPhone Duo sidebar had no way back to «الرئيسية».
    var sidebarGroups: [ShellNavGroup] {
        let inMenu = Set(groups.flatMap(\.items).map { $0.id.hasPrefix("page.") ? String($0.id.dropFirst(5)) : $0.id })
        let extra = tabs.filter { !inMenu.contains($0.id) }
        guard !extra.isEmpty else { return groups }
        return [ShellNavGroup(id: "g-home", title: "الرئيسية", items: extra)] + groups
    }

    /// The sidebar row that is open now: a menu destination, else the dock destination only the sidebar's first group shows.
    var sidebarActive: String? {
        if let menuActive { return menuActive }
        guard let dockActive, sidebarGroups.first?.id == "g-home",
              sidebarGroups[0].items.contains(where: { $0.id == dockActive }) else { return nil }
        return dockActive
    }

    /// A sidebar row was chosen: press the web's own control for it.
    func openSidebar(_ id: String) {
        if id == ShellScript.fullMenuID { openFullMenu() }
        else if groups.lazy.flatMap(\.items).contains(where: { $0.id == id }) { openMenuItem(id) }
        else { openDock(id) }
    }

    func receive(_ body: Any) {
        guard let dict = body as? [String: Any] else { return }
        if let kind = dict["kind"] as? String {
            if kind == "ready" {
                if !pageReady { pageReady = true }
                // A loaded page starts without the hook: give it again, under the same rule.
                if duoRailActive { run(TabsSide.railScript(true)) }
                if splitSidebarShown { run(Self.splitSidebarScript(true)) }
                if splitNative { run(Self.splitNativeScript(true)) }
                // A page load can change who the (same) session cookie belongs to: the demo's role switcher
                // reloads the page. Ask the server again so the native screens never keep the previous role.
                Task { @MainActor in
                    await ScheduleNative.session.refreshIdentity()
                    await ScheduleNative.me.load(force: true)
                }
            } else {
                Companion.shared.receive(kind: kind, dict)
            }
            return
        }
        let wasSignedIn = signedIn
        ScheduleNative.attach(bridge.webView)
        defer {
            #if DEBUG
            ShellTour.startIfAsked()
            #endif
            if wasSignedIn && !signedIn { clearDuoRail() }  // signed out: the bare root never keeps the hook
            if !wasSignedIn && signedIn {
                pageReady = true
                brief()
                Companion.shared.signedIn()
                let queue = pending
                pending = []
                DispatchQueue.main.asyncAfter(deadline: .now() + 0.6) { queue.forEach { $0() } }
            }
        }
        func items(_ raw: Any?) -> [ShellNavItem] {
            (raw as? [[String: Any]] ?? []).compactMap { d in
                guard let id = d["id"] as? String, !id.isEmpty else { return nil }
                return ShellNavItem(id: id,
                                    label: (d["label"] as? String) ?? id,
                                    badge: (d["badge"] as? Int) ?? 0,
                                    active: (d["active"] as? Bool) ?? false)
            }
        }
        let newDock = items(dict["dock"])
        let newGroups: [ShellNavGroup] = (dict["groups"] as? [[String: Any]] ?? []).enumerated().compactMap { index, g in
            let list = items(g["items"])
            guard !list.isEmpty else { return nil }
            return ShellNavGroup(id: "g\(index)-\((g["title"] as? String) ?? "")",
                                 title: (g["title"] as? String) ?? "",
                                 items: list)
        }
        let b = (dict["bell"] as? Int).flatMap { $0 < 0 ? nil : $0 }
        if b != bell { bell = b }
        applyTheme(dict["themePref"] as? String)
        ShellContinuity.shared.pageChanged()
        ShellNotifications.shared.installIfNeeded()
        let g = (dict["guide"] as? Int).flatMap { $0 < 0 ? nil : $0 > 0 }
        if g != guide { guide = g }
        // The menu bar lists the destinations: rebuild it whenever they change.
        if newDock.map(\.id) != dock.map(\.id) || newGroups.map(\.id) != groups.map(\.id) {
            DispatchQueue.main.async { UIMenuSystem.main.setNeedsRebuild() }
        }
        #if DEBUG
        if ProcessInfo.processInfo.arguments.contains("-DuoRailPreview") { return }
        #endif
        if newDock != dock { dock = newDock }
        if newGroups != groups { groups = newGroups }
        if wasSignedIn && !signedIn { Companion.shared.maybeSignedOut() }
        if signedIn {
            // The Apple Watch shows «تغييرات الجدول» with the same count as the menu (none for a role without that screen).
            let changes = (newDock + newGroups.flatMap(\.items)).first { $0.id == "page.scheduleChanges" || $0.id == "scheduleChanges" }
            WatchLink.shared.changesBadge(changes?.badge)
            JadwalMoments.shared.changesBadge(changes?.badge)
            // The dot on «الجدول» is the hall swaps waiting (none for a role without that screen).
            let schedules = (newDock + newGroups.flatMap(\.items)).first { $0.id == "page.schedules" || $0.id == "schedules" }
            WatchLink.shared.swapsBadge(schedules?.badge)
        }
        let destinations = tabs + groups.flatMap(\.items)
        if destinations.map(\.id) != savedDestinations {
            savedDestinations = destinations.map(\.id)
            if !destinations.isEmpty { Companion.shared.saveDestinations(destinations) }
        }
        let da = newDock.first { $0.active && $0.id != ShellScript.moreID }?.id
        if da != dockActive { dockActive = da }
        let ma = newGroups.lazy.flatMap(\.items).first { $0.active }?.id
        if ma != menuActive { menuActive = ma }
    }

    /// The page's theme choice (account card): «تلقائي» follows the device, «فاتح»/«داكن» are fixed.
    /// The native sidebar and tab bar follow it so they never disagree with the page. Only an
    /// explicit choice overrides: under «تلقائي» the window stays unspecified, so the page's own
    /// prefers-color-scheme keeps tracking the device.
    private var appliedThemePref = "auto"
    private func applyTheme(_ pref: String?) {
        let p = pref ?? "auto"
        let style: UIUserInterfaceStyle = p == "light" ? .light : p == "dark" ? .dark : .unspecified
        let windows = bridge.viewIfLoaded?.window?.windowScene?.windows ?? []
        guard p != appliedThemePref || windows.contains(where: { $0.overrideUserInterfaceStyle != style }) else { return }
        appliedThemePref = p
        for w in windows { w.overrideUserInterfaceStyle = style }
    }

    // MARK: Native → web

    func openDock(_ id: String) { switchPage("window.__nativeShell && window.__nativeShell.dock(\(Self.quote(id)))") }
    func openMenuItem(_ id: String) { switchPage("window.__nativeShell && window.__nativeShell.menu(\(Self.quote(id)))") }
    func openFullMenu() { switchPage("window.__nativeShell && window.__nativeShell.fullMenu()") }
    private func switchPage(_ js: String) {
        run(js)
        DuoTabLoading.shared.track(bridge.webView)
    }
    /// Search and the bell are native sheets once the native session knows the person; until then (or on
    /// a cold start before the cookies are shared) the web's own overlays answer, exactly as before.
    func openSearch() { if nativeReady { nativeSheet = .search } else { openWebSearch() } }
    func openWebSearch() { run("window.__nativeShell && window.__nativeShell.search()") }
    func brief() { run("window.__nativeShell && window.__nativeShell.brief()") }
    func openBell() { if nativeReady { nativeSheet = .notifications } else { openWebBell() } }
    func openWebBell() { run("window.__nativeShell && window.__nativeShell.bell()") }
    func openGuide() { run("window.__nativeShell && window.__nativeShell.guide()") }
    func collect() { run("window.__nativeShell && window.__nativeShell.collect()") }
    func search(for query: String) { whenSignedIn { self.run("window.__nativeShell && window.__nativeShell.searchFor(\(Self.quote(query)))") } }
    /// Leaves in the page what the next destination should open on (a department, a quick search):
    /// a script from `WebHandoff`, run before the destination is pressed.
    func prepareWeb(_ script: String?) { if let script { run(script) } }

    /// A native sheet over the shell (notifications, search).
    @Published var nativeSheet: NativeSheet?
    var nativeReady: Bool { ScheduleNative.session.identity != nil }

    /// A destination asked for from outside the app (widget, Siri, menu command, Spotlight).
    /// The shell selects it the same way a tap would.
    @Published var request: ShellRequest?
    /// «شاشة القفل» is the page on screen (pushed in «المزيد», or in the sidebar's detail column), so folding keeps it.
    @Published var lockPageOpen = false

    func open(_ id: String) {
        whenSignedIn { self.request = ShellRequest(id: id) }
    }

    func whenSignedIn(_ action: @escaping () -> Void) {
        if signedIn { action() } else { pending.append(action) }
    }

    func pushPlacement() {
        ShellScript.placement = placement
        run("window.__nativeShell && window.__nativeShell.place(\(Self.quote(placement.rawValue)))")
    }

    private func run(_ js: String) {
        bridge.webView?.evaluateJavaScript(js, completionHandler: nil)
    }

    private static func quote(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        let arr = String(decoding: data, as: UTF8.self)
        return String(arr.dropFirst().dropLast())
    }
}

// MARK: - The slot that hosts the single web view

/// A container that takes the shared web view when it appears on screen.
final class WebSlotController: UIViewController {
    var placement: ShellPlacement = .bare
    var railed = false
    /// iPhone tabs: the page ends above the glass tab bar, so no web control sits under it.
    var stopsAtBottomBar = false
    private var bottom: NSLayoutConstraint?
    private var bottomIsOverBar = false

    override func viewDidLoad() {
        super.viewDidLoad()
        view.backgroundColor = UIColor(named: "ShellBackground") ?? .systemBackground
    }

    override func viewWillAppear(_ animated: Bool) {
        super.viewWillAppear(animated)
        adopt()
    }

    override func viewDidAppear(_ animated: Bool) {
        super.viewDidAppear(animated)
        adopt()
    }

    override func viewDidLayoutSubviews() {
        super.viewDidLayoutSubviews()
        noteTabsSide()
        // Safety net: a slot that is on screen while the web view is nowhere takes it.
        let web = ShellModel.shared.bridge
        if view.window != nil, web.viewIfLoaded?.window == nil { adopt() }
        pinBottom()
        // A fold or a sidebar can change the page's width without a window transition reaching
        // this slot (half-open iPhone Duo kept a squeezed home page). Any real size change of
        // the web view tells the page to lay out again.
        if web.parent === self {
            let size = web.view.bounds.size
            if size.width > 0, size != lastWebSize {
                lastWebSize = size
                relayoutPage()
            }
        }
    }
    private var lastWebSize: CGSize = .zero

    /// Where the tabs are right now: down the side (iPhone Duo closed) only on positive evidence
    /// (`TabsSide.onSide`); no bar, a hidden one or one not laid out yet is not "side".
    private func noteTabsSide() {
        guard stopsAtBottomBar, view.window != nil, !ShellModel.shared.customRail else { return }
        var side = false
        if let bar = tabBarController?.tabBar {
            let frame = bar.convert(bar.bounds, to: view)
            side = TabsSide.onSide(visible: !bar.isHidden && bar.alpha > 0.01, inWindow: bar.window != nil,
                                   width: Double(frame.width), height: Double(frame.height))
        }
        if ShellModel.shared.tabsOnSide != side { DispatchQueue.main.async { ShellModel.shared.tabsOnSide = side } }
    }

    /// The page stops above the tab bar only while that bar runs along the bottom. When the
    /// system sets the tabs down the side (iPhone Duo closed), the page reaches the bottom edge.
    private var bottomOverBar: Bool {
        guard stopsAtBottomBar, let bar = tabBarController?.tabBar, !bar.isHidden, bar.window != nil else { return false }
        let frame = bar.convert(bar.bounds, to: view)
        return frame.width > frame.height && frame.minY > view.bounds.midY
    }

    private func pinBottom() {
        let web = ShellModel.shared.bridge
        guard web.parent === self, let current = bottom else { return }
        let overBar = bottomOverBar
        if overBar == bottomIsOverBar { return }
        current.isActive = false
        let b = web.view.bottomAnchor.constraint(equalTo: overBar ? view.safeAreaLayoutGuide.bottomAnchor : view.bottomAnchor)
        b.isActive = true
        bottom = b
        bottomIsOverBar = overBar
    }

    func adopt() {
        let model = ShellModel.shared
        let web = model.bridge
        model.placement = placement
        // Wherever the web view goes, the rail hook follows (cleared in «المزيد», split, bare, under a native screen).
        let railed = self.railed
        DispatchQueue.main.async { model.noteWebHost(railed: railed) }
        #if DEBUG
        NSLog("[NativeShell] adopt placement=%@ already=%d", placement.rawValue, web.parent === self ? 1 : 0)
        #endif
        guard web.parent !== self else { return }
        if web.parent != nil {
            web.willMove(toParent: nil)
            web.view.removeFromSuperview()
            web.removeFromParent()
        }
        addChild(web)
        web.view.translatesAutoresizingMaskIntoConstraints = false
        view.addSubview(web.view)
        let bottomAnchor = stopsAtBottomBar ? view.safeAreaLayoutGuide.bottomAnchor : view.bottomAnchor
        let b = web.view.bottomAnchor.constraint(equalTo: bottomAnchor)
        bottom = b
        bottomIsOverBar = stopsAtBottomBar
        NSLayoutConstraint.activate([
            // Inside the shell the page starts under the status bar, never behind it: the web
            // header has no safe-area padding of its own. Signed out, the page is shown as before.
            web.view.topAnchor.constraint(equalTo: placement == .bare ? view.topAnchor : view.safeAreaLayoutGuide.topAnchor),
            web.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            b
        ])
        web.didMove(toParent: self)
        relayoutPage()
    }

    override func viewWillTransition(to size: CGSize, with coordinator: UIViewControllerTransitionCoordinator) {
        super.viewWillTransition(to: size, with: coordinator)
        coordinator.animate(alongsideTransition: nil) { [weak self] _ in self?.relayoutPage() }
    }

    /// A page that measured itself while the web view was elsewhere (another slot, another
    /// screen of a foldable) can keep that layout: tell it, the way a window resize would.
    private func relayoutPage() {
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { [weak self] in
            guard let self, ShellModel.shared.bridge.parent === self else { return }
            guard let webView = ShellModel.shared.bridge.webView else { return }
            webView.setNeedsLayout()
            webView.layoutIfNeeded()
            webView.evaluateJavaScript("window.dispatchEvent(new Event('resize'))", completionHandler: nil)
        }
    }
}

struct WebSlot: UIViewControllerRepresentable {
    var placement: ShellPlacement
    var stopsAtBottomBar = false
    /// A top-level web tab's slot with the page on screen (the only place `data-duo-rail` may be set).
    var railed = false

    func makeUIViewController(context: Context) -> WebSlotController {
        let c = WebSlotController()
        c.placement = placement
        c.stopsAtBottomBar = stopsAtBottomBar
        c.railed = railed
        return c
    }

    func updateUIViewController(_ c: WebSlotController, context: Context) {
        if c.railed != railed {
            c.railed = railed
            if ShellModel.shared.bridge.parent === c {
                let on = railed
                DispatchQueue.main.async { ShellModel.shared.noteWebHost(railed: on) }
            }
        }
        if c.placement != placement || c.stopsAtBottomBar != stopsAtBottomBar {
            c.placement = placement
            c.stopsAtBottomBar = stopsAtBottomBar
            if c.view.window != nil {
                // Re-pin with the new placement.
                let web = ShellModel.shared.bridge
                if web.parent === c {
                    web.willMove(toParent: nil); web.view.removeFromSuperview(); web.removeFromParent()
                }
                c.adopt()
            }
        }
    }
}

// MARK: - SwiftUI root

struct ShellRoot: View {
    @ObservedObject var model: ShellModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    @State private var curtain = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Group {
                if !model.signedIn {
                    WebSlot(placement: .bare).ignoresSafeArea()
                } else if sizeClass == .regular && UIDevice.current.userInterfaceIdiom != .phone {
                    SplitShell(model: model)
                } else {
                    TabsShell(model: model, railMode: sizeClass == .regular)
                        .onDisappear { model.clearDuoRail() }
                }
            }
            if curtain {
                LaunchCurtain()
                    .transition(reduceMotion ? .opacity
                                : .asymmetric(insertion: .identity,
                                              removal: .opacity.combined(with: .scale(scale: 1.04))))
                    .zIndex(1)
            }
        }
        .onReceive(model.$pageReady) { ready in if ready { lift(after: 0.35) } }
        #if DEBUG
        .onAppear { model.seedDuoRailPreview(); model.markPageReadyForPreview() }
        #endif
        .onAppear { lift(after: 15) }   // never hold the page hostage
        .sheet(item: $model.nativeSheet) { sheet in
            Group {
                switch sheet {
                case .notifications: NativeNotificationsSheet(model: model)
                case .search: NativeSearchSheet(model: model)
                }
            }
            .tint(Color("ShellAccent"))
            .environment(\.layoutDirection, .rightToLeft)
            .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
        }
        .tint(Color("ShellAccent"))
        .duoTypeCap()
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
    }

    private func lift(after delay: Double) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            guard curtain else { return }
            // Reduce Motion: a plain short fade, no spring and no scale.
            withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .spring(response: 0.6, dampingFraction: 0.9)) { curtain = false }
        }
    }
}

private func selectionHaptic() {
    UISelectionFeedbackGenerator().selectionChanged()
}

/// The web slot's safe-area edges. While the Duo-closed rail bar is shown the page never runs under the top edge,
/// so it starts below the bar (`TabsSide.ignoresTop`); otherwise the slot keeps the edges it asked for.
struct WebSlotEdges: ViewModifier {
    let edges: Edge.Set
    @ObservedObject private var shell = ShellModel.shared
    func body(content: Content) -> some View {
        var e = edges
        if !shell.customRail, !TabsSide.ignoresTop(requested: e.contains(.top), railShown: shell.duoRailActive) { e.remove(.top) }
        return content.ignoresSafeArea(edges: e)
    }
}

/// iPhone (and Duo closed): the system tab bar.
/// Web-first tab roots (owner, Dec 9 2026): the page fills the tab. On iPhone Duo closed (tabs down the side) the rail's
/// top capsule stays, exactly where a native screen's toolbar used to put it; everywhere else the bar stays hidden, so
/// nothing native sits over the page and there is no second header.
struct WebTabRail<Buttons: View>: ViewModifier {
    let active: Bool
    /// Read again on every change of the shell: the bar shows only when at least one button will be drawn,
    /// so a person with nothing for the capsule (no search, the bell already a tab) gets no empty band.
    let hasButtons: @MainActor () -> Bool
    let buttons: () -> Buttons
    @ObservedObject private var shell = ShellModel.shared
    init(active: Bool = true, hasButtons: @escaping @MainActor () -> Bool = { true }, @ViewBuilder buttons: @escaping () -> Buttons) {
        self.active = active; self.hasButtons = hasButtons; self.buttons = buttons
    }

    func body(content: Content) -> some View {
        if active && !shell.customRail {
            let show = shell.tabsOnSide && hasButtons()
            NavigationStack {
                content
                    .toolbar {
                        if show { ToolbarItemGroup(placement: .primaryAction) { buttons() } }
                    }
                    .toolbar(show ? .visible : .hidden, for: .navigationBar)
                    .toolbarBackground(.hidden, for: .navigationBar)
            }
            .onAppear { shell.setDuoRail(show) }
            .onChange(of: show) { on in shell.setDuoRail(on) }
        } else {
            content
                .onAppear { if !shell.customRail { shell.setDuoRail(false) } }
        }
    }
}

struct TabsShell: View {
    @ObservedObject var model: ShellModel
    /// iPhone Duo open: the same rail as closed, drawn by the app (rules v1.1).
    var railMode = false
    @State private var selection = "dashboard"
    @State private var morePath: [String] = []

    var body: some View {
        Group { if railMode { railBody } else { tabView } }
        .onDisappear { if railMode { model.customRail = false; model.clearDuoRail() } }
        .onChange(of: railMode) { on in model.customRail = on; if on { model.setDuoRail(true) } else { model.clearDuoRail() } }
        .onAppear {
            model.customRail = railMode
            if railMode { model.setDuoRail(true) }
            // Folded while «شاشة القفل» was on screen: it stays on screen.
            if model.lockPageOpen {
                selection = ShellScript.moreID
                morePath = [LockScreenPlace.id]
                return
            }
            follow(model.dockActive)
        }
        .onChange(of: morePath) { if !$0.contains(LockScreenPlace.id) { model.lockPageOpen = false } }
        .onReceive(model.$dockActive) { follow($0) }
        .onReceive(model.$request) { r in
            guard let r else { return }
            model.lockPageOpen = false
            let target = model.resolve(r.id)
            if let tab = target.tab {
                if selection == tab { model.openDock(tab) } else { choose(tab) }
            } else if let menu = target.menu {
                selection = ShellScript.moreID
                morePath = [menu]
            }
        }
    }

    private var railTabs: [DuoRailTab] {
        model.tabs.map { DuoRailTab(id: $0.id, symbol: ShellSymbols.symbol(for: $0.id), label: $0.label, badge: $0.badge) }
            + [DuoRailTab(id: ShellScript.moreID, symbol: ShellSymbols.symbol(for: ShellScript.moreID), label: "المزيد")]
    }

    private var railBody: some View {
        DuoRailShell(tabs: railTabs, selection: selection, select: { choose($0) }) {
            // One page on screen: the app has a single web view that moves into the slot being shown.
            if selection == ShellScript.moreID {
                MoreView(model: model, path: $morePath)
            } else {
                TabContent(model: model, id: selection).id(selection)
            }
        } commands: {
            ScheduleRailButtons(model: model)
        }
    }

    private var tabView: some View {
        TabView(selection: Binding(get: { selection }, set: choose)) {
            ForEach(model.tabs) { item in
                TabContent(model: model, id: item.id)
                    .tabItem { Label(item.label, systemImage: ShellSymbols.symbol(for: item.id)) }
                    .tag(item.id)
                    .badge(item.badge)
            }
            MoreView(model: model, path: $morePath)
                .tabItem { Label("المزيد", systemImage: ShellSymbols.symbol(for: ShellScript.moreID)) }
                .tag(ShellScript.moreID)
        }
    }

    private func choose(_ new: String) {
        if new == selection {
            if new == ShellScript.moreID { morePath = [] }   // re-tap: back to the list
            return
        }
        selection = new
        model.lockPageOpen = false
        selectionHaptic()
        if new == ShellScript.moreID { morePath = [] } else { model.openDock(new) }
    }

    /// The page moved on its own (a card, a link): the tab follows, without navigating again.
    private func follow(_ active: String?) {
        guard let active, selection != ShellScript.moreID, active != selection,
              model.tabs.contains(where: { $0.id == active }) else { return }
        selection = active
    }
}

/// One tab: the native screen when there is one for this destination, else the web page, as before.
struct TabContent: View {
    @ObservedObject var model: ShellModel
    let id: String
    var body: some View {
        if let kind = NativeScreenKind.kind(for: id) {
            NativeHost(placement: .tabs, stopsAtBottomBar: true) { openWeb in
                NativeScreens.view(kind, model: model, openWeb: openWeb)
            }
        } else {
            WebSlot(placement: .tabs, stopsAtBottomBar: true, railed: true)
                .modifier(WebSlotEdges(edges: [.top, .bottom]))
                .duoTabLoading()
                .modifier(WebTabRail { ScheduleRailButtons(model: model) })
        }
    }
}

/// The rail capsule's buttons for a web tab root, in the native toolbar's order: search, «؟», the bell.
struct ScheduleRailButtons: View {
    @ObservedObject var model: ShellModel
    var body: some View {
        Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
            .accessibilityLabel("بحث شامل")
        if let fresh = model.guide {
            Button { UISelectionFeedbackGenerator().selectionChanged(); model.openGuide() } label: {
                Image(systemName: "questionmark.circle")
                    .overlay(alignment: .topTrailing) {
                        if fresh { Circle().fill(Brand.gold).frame(width: 7, height: 7).offset(x: 2, y: -2) }
                    }
            }
            .accessibilityLabel("المرشد الذكي")
        }
        if let count = model.bell {
            // A plain symbol, never the numbered BellGlyph: a label with text in it is laid out by the system as an
            // item of its own, so once the unread count arrived the bell left the capsule for the top of the page
            // (owner's Duo recording, Dec 18 2026). The red dot of bell.badge says "new"; the count is read aloud.
            Button { UISelectionFeedbackGenerator().selectionChanged(); model.openBell() } label: { RailBellGlyph(unread: count > 0) }
                .accessibilityLabel(count > 0 ? "الإشعارات، \(count) جديدة" : "الإشعارات")
        }
    }
}

/// The bell in the Duo rail's top capsule: a symbol only, so it always stays with search and «؟».
struct RailBellGlyph: View {
    let unread: Bool
    var body: some View {
        Image(systemName: unread ? "bell.badge" : "bell")
            .symbolRenderingMode(unread ? .palette : .monochrome)
            .foregroundStyle(Brand.warning, Color.accentColor)
    }
}

/// «المزيد»: every destination of the web menu as a native list.
struct MoreView: View {
    @ObservedObject var model: ShellModel
    @Binding var path: [String]

    var body: some View {
        NavigationStack(path: $path) {
            List {
                // The first-use hint is an ordinary row at the top of this list: it never covers a page,
                // a bar, a button or the tab bar.
                AppQuickAccessTipRow()
                TodaySection(model: model)
                ForEach(model.groups) { group in
                    Section(group.title) {
                        ForEach(group.items) { item in
                            NavigationLink(value: item.id) { ShellRow(item: item) }
                        }
                    }
                }
                Section {
                    NavigationLink(value: ShellScript.fullMenuID) {
                        HStack(spacing: 12) {
                            IconTile(symbol: ShellSymbols.symbol(for: ShellScript.fullMenuID), neutral: true)
                            Text("القائمة الكاملة والحساب")
                        }
                    }
                } footer: {
                    Text("تبديل الصفة، البيئة التجريبية، الحساب وتسجيل الخروج — كما في قائمة الموقع.")
                }
                if #available(iOS 16.2, *) {
                    Section { NavigationLink(value: LockScreenPlace.id) { LockScreenRow() } }
                }
            }
            .navigationTitle("المزيد")
            // Shown once (MaxDisplayCount 1), and done for good once the list has been seen. onAppear also
            // covers an app that reopens with «المزيد» already selected, where no tab change fires.
            .onAppear { AppQuickAccessTipRow.markSeen() }
            .onDisappear { AppQuickAccessTipRow.done() }
            .navigationDestination(for: String.self) { id in
                if id == LockScreenPlace.id, #available(iOS 16.2, *) {
                    LockScreenSettingsView()
                        // The same top capsule as every page opened from here (Duo closed).
                        .toolbar { ToolbarItemGroup(placement: .primaryAction) { ScheduleRailButtons(model: model) } }
                        .onAppear { model.lockPageOpen = true }
                } else if let kind = NativeScreenKind.kind(for: id) {
                    NativeHost(placement: .stack, stopsAtBottomBar: true) { openWeb in
                        NativeScreens.view(kind, model: model, openWeb: openWeb, embedded: true)
                    }
                    .onAppear { selectionHaptic(); model.openMenuItem(id) }   // the web underneath follows, so «افتح في الويب» lands on it
                    .id(id)
                } else {
                WebSlot(placement: .stack, stopsAtBottomBar: true)
                    .ignoresSafeArea(edges: [.top, .bottom])
                    .duoTabLoading()
                    .navigationTitle(model.label(for: id))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItemGroup(placement: .primaryAction) {
                            Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                                .accessibilityLabel("بحث شامل")
                            if let fresh = model.guide {
                                Button { selectionHaptic(); model.openGuide() } label: {
                                    Image(systemName: "questionmark.circle")
                                        .overlay(alignment: .topTrailing) {
                                            if fresh { Circle().fill(Brand.gold).frame(width: 7, height: 7).offset(x: 2, y: -2) }
                                        }
                                }
                                .accessibilityLabel("المرشد الذكي")
                            }
                            if let count = model.bell {
                                Button { selectionHaptic(); model.openBell() } label: { BellGlyph(count: count) }
                                    .accessibilityLabel(count > 0 ? "الإشعارات، \(count) جديدة" : "الإشعارات")
                            }
                        }
                    }
                    .onAppear {
                        selectionHaptic()
                        if id == ShellScript.fullMenuID { model.openFullMenu() } else { model.openMenuItem(id) }
                    }
                    // A new screen asked for while another is pushed is a new view, so it opens too.
                    .id(id)
                }
            }
        }
    }
}

struct ShellRow: View {
    let item: ShellNavItem
    var body: some View {
        HStack(spacing: 12) {
            IconTile(symbol: ShellSymbols.symbol(for: item.id))
            Text(item.label)
            Spacer(minLength: 8)
            if item.badge > 0 {
                Text(item.badge > 99 ? "99+" : "\(item.badge)")
                    .font(.caption.weight(.semibold).monospacedDigit())
                    .padding(.horizontal, 7).padding(.vertical, 2)
                    .background(Capsule().fill(Color.accentColor))
                    .foregroundStyle(.white)
                    .accessibilityLabel("\(item.badge) بانتظارك")
            }
        }
    }
}

/// iPad, Mac and Duo open: a sidebar with every destination.
struct SplitShell: View {
    @ObservedObject var model: ShellModel
    @State private var visibility: NavigationSplitViewVisibility = .all
    @State private var nativeShowsWeb = false
    @State private var hingeSidebarWidth: CGFloat?
    @State private var width: CGFloat = 0
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    /// Too narrow for the sidebar and the page side by side (an iPad in portrait, a
    /// narrow Stage Manager window): the sidebar slides over the page, so it gives the
    /// page back once a destination is chosen. A hinge always keeps both columns.
    /// 900: an 11" iPad in portrait (834) slides the sidebar over; an iPhone Duo opened
    /// flat (951) keeps both columns, as it does half open.
    private var overlaysPage: Bool { Self.overlays(width: width, hinge: hingeSidebarWidth) }
    private static func overlays(width: CGFloat, hinge: CGFloat?) -> Bool { width > 0 && width < 900 && hinge == nil }

    var body: some View {
        NavigationSplitView(columnVisibility: $visibility) {
            List(selection: Binding(get: { model.lockPageOpen ? LockScreenPlace.id : model.sidebarActive }, set: choose)) {
                TodaySection(model: model)
                ForEach(model.sidebarGroups) { group in
                    Section(group.title) {
                        ForEach(group.items) { item in ShellRow(item: item).tag(Optional(item.id)) }
                    }
                }
                Section {
                    HStack(spacing: 12) {
                        IconTile(symbol: ShellSymbols.symbol(for: ShellScript.fullMenuID), neutral: true)
                        Text("القائمة الكاملة والحساب")
                    }
                    .tag(Optional(ShellScript.fullMenuID))
                }
                if #available(iOS 16.2, *) {
                    Section { LockScreenRow().tag(Optional(LockScreenPlace.id)) }
                }
            }
            .navigationTitle("القرار الأكاديمي")
            // While the sidebar is on screen it owns the page's commands (search, «؟», the bell).
            .toolbar {
                ToolbarItemGroup(placement: .primaryAction) { ScheduleRailButtons(model: model) }
            }
            .navigationSplitViewColumnWidth(min: 240, ideal: hingeSidebarWidth ?? 300, max: max(360, hingeSidebarWidth ?? 0))
        } detail: {
            // Top and bottom only: the sidebar floats over the detail column and reports itself
            // as a side safe area, so the page must stop at it rather than run underneath.
            Group {
                if model.lockPageOpen, #available(iOS 16.2, *) {
                    NavigationStack { LockScreenSettingsView() }
                } else {
                    splitDetail
                }
            }
                .toolbar(.hidden, for: .navigationBar)
                // The page has no menu of its own here, and the bar that would carry the
                // system sidebar button is hidden: whenever the sidebar is away, this title bar
                // (never anything floating over the page) brings it back and carries the commands.
                // A native screen has its own navigation bar, which takes the button instead.
                .duoMenuBar(shown: visibility == .detailOnly && !nativeScreenOnTop && !model.lockPageOpen,
                            title: model.label(for: model.sidebarActive ?? model.dockActive ?? ""),
                            open: revealSidebar) {
                    HStack(spacing: 8) { ScheduleRailButtons(model: model) }
                }
        }
        // Side by side, never over the page: an overlaid sidebar hides the page's title and
        // first column (seen in a 1025-point Mac window).
        .navigationSplitViewStyle(.balanced)
        .onChange(of: visibility) { v in
            NSLog("[NativeShell] sidebar visibility=%@ width=%.0f", String(describing: v), width)
            model.setSplitSidebar(v != .detailOnly)
            model.showSidebar = v == .detailOnly ? { revealSidebar() } : nil
        }
        .onAppear {
            model.setSplitNative(true)
            model.setSplitSidebar(visibility != .detailOnly)
            model.showSidebar = visibility == .detailOnly ? { revealSidebar() } : nil
        }
        .onDisappear {
            model.setSplitNative(false)
            model.setSplitSidebar(false)
            model.showSidebar = nil
        }
        .background(HingeReader(sidebarWidth: $hingeSidebarWidth))
        .background(GeometryReader { g in
            Color.clear
                .onAppear {
                    width = g.size.width
                    if overlaysPage { visibility = .detailOnly }
                    // A split view ignores a visibility set before its first layout: say it again once laid out.
                    DispatchQueue.main.asyncAfter(deadline: .now() + 0.35) {
                        if overlaysPage { visibility = .detailOnly }
                    }
                }
                // Decide from the new values themselves: the state just written is not read back
                // until the next update, so a fold to flat would still see the old width or hinge.
                .onChange(of: g.size.width) { w in
                    width = w
                    visibility = Self.overlays(width: w, hinge: hingeSidebarWidth) ? .detailOnly : .all
                }
                .onChange(of: hingeSidebarWidth) { h in
                    visibility = Self.overlays(width: g.size.width, hinge: h) ? .detailOnly : .all
                }
        })
        .onReceive(model.$request) { r in
            guard let r else { return }
            model.lockPageOpen = false
            let target = model.resolve(r.id)
            if let menu = target.menu { choose(menu) } else if let tab = target.tab { choose(tab) }
        }
        .onChange(of: model.sidebarActive) { _ in model.lockPageOpen = false }
    }

    private func revealSidebar() {
        selectionHaptic()
        withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .all }
    }

    /// A native screen (with its own navigation bar) is what the detail column shows, not its web layer.
    private var nativeScreenOnTop: Bool {
        NativeScreenKind.kind(for: model.sidebarActive ?? model.dockActive) != nil && !nativeShowsWeb
    }

    /// The detail column: the native screen for the open destination, else the web page.
    /// A calm change between screens: a soft fade, none when Reduce Motion is on.
    @ViewBuilder private var splitDetail: some View {
        Group {
            if let kind = NativeScreenKind.kind(for: model.sidebarActive ?? model.dockActive) {
                NativeHost(placement: .split, ignoredEdges: .vertical, onWeb: { nativeShowsWeb = $0 }) { openWeb in
                    NativeScreens.view(kind, model: model, openWeb: openWeb)
                }
                .id(kind)
                .transition(KitMotion.page(reduce: reduceMotion))
            } else {
                WebSlot(placement: .split).ignoresSafeArea(edges: .vertical)
                    .duoTabLoading()
                    .transition(KitMotion.page(reduce: reduceMotion))
            }
        }
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: model.sidebarActive ?? model.dockActive)
    }

    private func choose(_ id: String?) {
        guard let id else { return }
        if id == LockScreenPlace.id {
            selectionHaptic()
            model.lockPageOpen = true
            if overlaysPage { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .detailOnly } }
            return
        }
        let wasLockPage = model.lockPageOpen
        model.lockPageOpen = false
        guard wasLockPage || id != model.sidebarActive else { return }
        selectionHaptic()
        model.openSidebar(id)
        if overlaysPage { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .detailOnly } }
    }
}

/// iPhone Duo open: when the screen reports a vertical division (the hinge), the
/// sidebar ends exactly at it, so the hinge falls between the two columns and
/// never across a control. Verified against the iOS 27.2 SDK: UIView.reservedRegions(kind: .division).
struct HingeReader: UIViewRepresentable {
    @Binding var sidebarWidth: CGFloat?

    func makeUIView(context: Context) -> Probe { Probe { sidebarWidth = $0 } }
    func updateUIView(_ uiView: Probe, context: Context) {}

    final class Probe: UIView {
        let report: (CGFloat?) -> Void
        private var lastValue: CGFloat?? = .none
        init(report: @escaping (CGFloat?) -> Void) {
            self.report = report
            super.init(frame: .zero)
            isUserInteractionEnabled = false
        }
        required init?(coder: NSCoder) { fatalError() }

        override func layoutSubviews() {
            super.layoutSubviews()
            var width: CGFloat?
            if #available(iOS 27.1, *) {
                let bounds: CGRect = self.bounds
                var best: CGRect?
                for region in reservedRegions(kind: .division) where region.isActive {
                    let r: CGRect = region.frame.intersection(bounds)
                    guard r.height > r.width, r.width > 0 else { continue }
                    if best == nil || r.height > best!.height { best = r }
                }
                if let d = best {
                    // RTL: the sidebar sits on the right of the hinge.
                    let rtl: Bool = effectiveUserInterfaceLayoutDirection == .rightToLeft
                    let w: CGFloat = rtl ? bounds.maxX - d.maxX : d.minX
                    if w >= 200 { width = w }
                }
            }
            if case .some(let previous) = lastValue, previous == width { return }
            lastValue = .some(width)
            DispatchQueue.main.async { [report] in report(width) }
        }
    }
}

/// One quiet tile per destination: brand green for every screen (color carries meaning elsewhere),
/// neutral grey for the account row.
struct IconTile: View {
    let symbol: String
    var neutral = false
    @ScaledMetric(relativeTo: .body) private var side: CGFloat = 29
    var body: some View {
        Image(systemName: symbol)
            .font(.system(size: side * 0.5, weight: .semibold))
            .foregroundStyle(.white)
            .frame(width: side, height: side)
            .background(
                RoundedRectangle(cornerRadius: side * 0.26, style: .continuous)
                    .fill((neutral ? Color.gray : Color("ShellAccent")).gradient)
            )
            .accessibilityHidden(true)
    }
}

/// The native «اليوم» card above the destinations, from the home screen's last reading.
struct TodaySection: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var companion = Companion.shared

    var body: some View {
        if let b = companion.briefing {
            Section {
                TimelineView(.periodic(from: .now, by: 30)) { context in
                    Button {
                        selectionHaptic()
                        model.open("schedules")
                    } label: {
                        TodayCard(briefing: b, now: context.date)
                    }
                    .buttonStyle(PressScale())
                }
                .listRowInsets(EdgeInsets(top: 4, leading: 0, bottom: 4, trailing: 0))
                .listRowBackground(Color.clear)
            }
            .transition(.opacity.combined(with: .move(edge: .top)))
        }
    }
}

/// A soft press: the card sinks a little under the finger.
struct PressScale: ButtonStyle {
    func makeBody(configuration: Configuration) -> some View {
        configuration.label
            .scaleEffect(configuration.isPressed ? 0.97 : 1)
            .animation(.spring(response: 0.3, dampingFraction: 0.7), value: configuration.isPressed)
    }
}

/// The one row that opens «شاشة القفل», in «المزيد» (pushed) and in the sidebar (detail column).
struct LockScreenRow: View {
    var body: some View {
        HStack(spacing: 12) {
            IconTile(symbol: "lock.iphone")
            Text(LiveLecture.shared.english ? "Lock Screen" : "شاشة القفل")
        }
    }
}

enum LockScreenPlace {
    static let id = "__lock"
}

#if DEBUG
/// Debug-only page tour for visual review (launch with `-ShellTour YES`): opens every
/// destination the role has, waits for the page to settle, then writes `tour/ready`
/// in the app's Documents and waits for the reviewer's `tour/next` before moving on.
/// Not compiled into release builds.
@MainActor
enum ShellTour {
    static var running = false

    static func startIfAsked() {
        guard UserDefaults.standard.bool(forKey: "ShellTour"), !running else { return }
        running = true
        Task { await run() }
    }

    private static var dir: URL {
        let d = FileManager.default.urls(for: .documentDirectory, in: .userDomainMask)[0].appendingPathComponent("tour")
        try? FileManager.default.createDirectory(at: d, withIntermediateDirectories: true)
        return d
    }

    private static func js(_ code: String) async -> Any? {
        guard let web = ShellModel.shared.bridge.webView else { return nil }
        return try? await web.evaluateJavaScript(code)
    }

    private static func pause(_ s: Double) async { try? await Task.sleep(nanoseconds: UInt64(s * 1_000_000_000)) }

    private static func settle() async {
        await pause(2.0)
        for _ in 0..<40 {
            if let d = await js("window.__nativeShell && window.__nativeShell.settled()") as? [String: Any],
               let quiet = d["quiet"] as? Double, quiet > 1500, (d["busy"] as? Bool) != true { break }
            await pause(0.5)
        }
        await pause(0.8)
    }

    private static func handshake(_ name: String) async {
        let ready = dir.appendingPathComponent("ready"), next = dir.appendingPathComponent("next")
        try? FileManager.default.removeItem(at: next)
        try? name.write(to: ready, atomically: true, encoding: .utf8)
        NSLog("[ShellTour] ready %@", name)
        for _ in 0..<600 {   // up to 5 minutes for the reviewer
            if FileManager.default.fileExists(atPath: next.path) { break }
            await pause(0.5)
        }
        try? FileManager.default.removeItem(at: next)
        try? FileManager.default.removeItem(at: ready)
    }

    private static let deep = UserDefaults.standard.bool(forKey: "ShellTourDeep")

    private static let scrollJS = """
    (function(i){var el=document.scrollingElement;var m=document.querySelector('.app-main');
    if(m&&m.scrollHeight>m.clientHeight+20&&/(auto|scroll)/.test(getComputedStyle(m).overflowY))el=m;
    var before=el.scrollTop;el.scrollTo({top:i*el.clientHeight*0.85,behavior:'instant'});return Math.round(el.scrollTop-before);})
    """

    private static let tabsJS = """
    (function(){return [].filter.call(document.querySelectorAll('.app-main [role=tab]'),function(x){return x.offsetParent!==null})
    .map(function(x){return (x.getAttribute('aria-label')||x.textContent||'').trim().replace(/\\s+/g,' ').slice(0,30)})})()
    """

    /// Wait until the page itself says the destination is the open one.
    private static func waitActive(_ id: String) async {
        let model = ShellModel.shared
        let bare = id.hasPrefix("page.") ? String(id.dropFirst(5)) : id
        for _ in 0..<40 {
            if model.dockActive == bare || model.menuActive == id || model.menuActive == "page." + bare { break }
            await pause(0.5)
        }
    }

    /// The page, then two screens further down, then each of its own tabs.
    private static func capture(_ base: String) async {
        await handshake(base)
        guard deep else { return }
        for i in 1...3 {
            let moved = await js("\(scrollJS)(\(i))") as? Double ?? 0
            if moved < 40 { break }
            await pause(1.2)
            await handshake("\(base)-s\(i)")
        }
        _ = await js("\(scrollJS)(0)")
        let labels = await js(tabsJS) as? [String] ?? []
        for (j, label) in labels.enumerated().prefix(8) where j > 0 {
            _ = await js("(function(){var t=[].filter.call(document.querySelectorAll('.app-main [role=tab]'),function(x){return x.offsetParent!==null});if(t[\(j)])t[\(j)].click();})()")
            await settle()
            let safe = label.replacingOccurrences(of: "/", with: "-")
            await handshake("\(base)-t\(j)-\(safe)")
        }
        if labels.count > 1 {
            _ = await js("(function(){var t=[].filter.call(document.querySelectorAll('.app-main [role=tab]'),function(x){return x.offsetParent!==null});if(t[0])t[0].click();})()")
            await pause(1)
        }
    }

    private static func run() async {
        let model = ShellModel.shared
        // Sign in to the demo environment if the page is on its sign-in screen.
        for _ in 0..<120 where !model.signedIn {
            _ = await js("window.__nativeShell && window.__nativeShell.demo()")
            await pause(1)
        }
        guard model.signedIn else { return }
        await settle()
        // The web's first-run introduction covers every page on a fresh device: skip it with
        // its own «تخطّي» button, as a person would.
        for _ in 0..<3 {
            let skipped = await js("""
            (() => { const b = [...document.querySelectorAll('button, a')].find(x => x.offsetParent && /^\\s*تخط(ّ)?ي\\s*$/.test(x.textContent || ''));
                     if (b) { b.click(); return true } return false })()
            """) as? Bool ?? false
            if !skipped { break }
            await pause(1)
        }
        await settle()
        await capture("00-home")
        let tabs = model.tabs
        var seen = Set<String>()
        var n = 1
        for item in tabs {
            seen.insert(item.id)
            model.open(item.id)
            await waitActive(item.id)
            await settle()
            await capture(String(format: "%02d-tab-%@", n, item.id)); n += 1
        }
        for item in model.groups.flatMap(\.items) {
            let bare = item.id.hasPrefix("page.") ? String(item.id.dropFirst(5)) : item.id
            if seen.contains(bare) && model.tabs.isEmpty == false { continue }
            seen.insert(bare)
            model.open(item.id)
            await waitActive(item.id)
            await settle()
            await capture(String(format: "%02d-menu-%@", n, item.id)); n += 1
        }
        model.open(ShellScript.fullMenuID)
        await settle()
        await handshake(String(format: "%02d-fullmenu", n))
        try? "done".write(to: dir.appendingPathComponent("done"), atomically: true, encoding: .utf8)
        NSLog("[ShellTour] done")
    }
}
#endif

/// Root view controller for the scene.
final class ShellHostingController: UIHostingController<ShellRoot> {
    init() {
        super.init(rootView: ShellRoot(model: ShellModel.shared))
        // The page handles the keyboard itself, as it did before the shell: SwiftUI's own
        // keyboard avoidance left WebKit drawing only part of the login page.
        if #available(iOS 16.4, *) { safeAreaRegions = .container }
    }
    @MainActor required dynamic init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.semanticContentAttribute = .forceRightToLeft
        view.backgroundColor = UIColor(named: "ShellBackground") ?? .systemBackground
    }

    // iPad keyboards and the Mac menu bar: ⌘F for search, ⌘1…⌘9 for the main destinations.
    override var keyCommands: [UIKeyCommand]? {
        let model = ShellModel.shared
        guard model.signedIn else { return nil }
        var list = [UIKeyCommand(title: "بحث شامل", action: #selector(searchKey), input: "f", modifierFlags: .command)]
        let destinations = model.tabs.isEmpty ? Array(model.groups.flatMap(\.items)) : model.tabs
        for (i, item) in destinations.prefix(9).enumerated() {
            list.append(UIKeyCommand(title: item.label, action: #selector(destinationKey(_:)),
                                     input: "\(i + 1)", modifierFlags: .command, propertyList: item.id))
        }
        return list
    }

    @objc private func searchKey() { ShellModel.shared.openSearch() }

    @objc private func destinationKey(_ command: UIKeyCommand) {
        if let id = command.propertyList as? String { ShellModel.shared.open(id) }
    }
}


// MARK: - Menu bar (Mac) and keyboard shortcuts (iPad, Mac)

/// «انتقال» in the Mac menu bar, also listed when ⌘ is held on an iPad keyboard. Built from
/// the destinations the signed-in role actually has, rebuilt whenever they change.
@MainActor
enum ShellMenu {
    static let identifier = UIMenu.Identifier("com.dralfailakawi.schedule.go")

    static func build(_ builder: UIMenuBuilder) {
        let model = ShellModel.shared
        guard builder.system == .main, model.signedIn else { return }

        let tabs: [UIMenuElement] = model.tabs.prefix(9).enumerated().map { i, item in
            UIKeyCommand(title: item.label, image: UIImage(systemName: ShellSymbols.symbol(for: item.id)),
                         action: #selector(AppDelegate.shellOpen(_:)), input: "\(i + 1)",
                         modifierFlags: .command, propertyList: item.id)
        }
        var tools: [UIMenuElement] = [
            UIKeyCommand(title: "بحث شامل", image: UIImage(systemName: "magnifyingglass"),
                         action: #selector(AppDelegate.shellSearch(_:)), input: "k", modifierFlags: .command)
            // ⌃⌘S is the system's own Show/Hide Sidebar (View menu); repeating it makes UIKit
            // reject this whole menu, so the sidebar keeps the system command.
        ]
        if model.bell != nil {
            tools.insert(UIKeyCommand(title: "الإشعارات", image: UIImage(systemName: "bell"),
                                      action: #selector(AppDelegate.shellBell(_:)), input: "n",
                                      modifierFlags: [.command, .shift]), at: 1)
        }
        // Every other destination, grouped as in the sidebar: nothing is out of reach from the menu bar.
        // UIKit drops a menu that lists one action with the same value twice: a destination
        // already under ⌘1–⌘9 is not repeated here.
        let shortcutIDs = Set(model.tabs.prefix(9).map(\.id))
        var seen = shortcutIDs
        let groups: [UIMenuElement] = model.groups.compactMap { g in
            let items = g.items.filter { seen.insert($0.id).inserted }.map { item in
                UICommand(title: item.label, image: UIImage(systemName: ShellSymbols.symbol(for: item.id)),
                          action: #selector(AppDelegate.shellOpen(_:)), propertyList: item.id)
            }
            return items.isEmpty ? nil : UIMenu(title: g.title, children: items)
        }
        let menu = UIMenu(title: "انتقال", identifier: identifier, children: [
            UIMenu(options: .displayInline, children: tabs),
            UIMenu(options: .displayInline, children: tools),
            UIMenu(title: "كل الشاشات", children: groups)
        ])
        builder.remove(menu: identifier)
        builder.insertSibling(menu, afterMenu: .view)
    }
}

// MARK: - First-use hint for «المزيد»
//
// The hint is an inline row at the top of «المزيد»: it never covers a page, a bar, a button or the tab bar,
// and — not being a presentation — can never stand in the way of a `.sheet`. It is shown once
// (`MaxDisplayCount(1)`), and is retired for good when closed, tapped, or once the list has been seen.

@available(iOS 17.0, *)
private struct AppQuickAccessTip: Tip {
    var title: Text { Text("أقسام إضافية") }
    var message: Text? { Text("هنا بقية الشاشات والحساب.") }
    var image: Image? { Image(systemName: "ellipsis.circle") }
    var options: [TipOption] { [Tips.MaxDisplayCount(1)] }
}

struct AppQuickAccessTipRow: View {
    private static let seenKey = "AppQuickAccessTipSeen"

    var body: some View {
        if #available(iOS 17.0, *) {
            TipView(AppQuickAccessTip())
                .onTapGesture { Self.done() }
                .listRowInsets(EdgeInsets(top: 4, leading: 8, bottom: 4, trailing: 8))
                .listRowBackground(Color.clear)
        }
    }

    /// The list is on screen. If it was already seen in an earlier run (the app reopened with «المزيد»
    /// selected), the hint is finished now; otherwise this first showing is its one display.
    static func markSeen() {
        if UserDefaults.standard.bool(forKey: seenKey) { done() }
        UserDefaults.standard.set(true, forKey: seenKey)
    }

    /// Closed, tapped or seen: never show it again.
    static func done() {
        if #available(iOS 17.0, *) { AppQuickAccessTip().invalidate(reason: .actionPerformed) }
    }
}
