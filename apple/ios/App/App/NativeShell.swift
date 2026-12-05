import SwiftUI
import UIKit
import WebKit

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

struct ShellNavItem: Identifiable, Hashable {
    let id: String
    let label: String
    let badge: Int
    let active: Bool
}

struct ShellNavGroup: Identifiable, Hashable {
    let id: String
    let title: String
    let items: [ShellNavItem]
}

/// Where the web view currently sits; the page's stylesheet hides the web
/// controls the native chrome replaces in that position.
enum ShellPlacement: String {
    case bare = ""        // signed out / loading: the page as it is today
    case tabs             // root of an iPhone tab
    case stack            // pushed from «المزيد», under a native navigation bar
    case split            // detail column of the split view
}

@MainActor
final class ShellModel: ObservableObject {
    static let shared = ShellModel()

    let bridge = MainViewController()

    @Published private(set) var dock: [ShellNavItem] = []
    @Published private(set) var groups: [ShellNavGroup] = []
    @Published private(set) var dockActive: String?
    @Published private(set) var menuActive: String?

    /// Signed in = the web app shows its navigation. Before that the page is shown bare.
    var signedIn: Bool { !dock.isEmpty || !groups.isEmpty }

    /// Destinations for the iPhone tab bar: the web dock without its own «المزيد».
    var tabs: [ShellNavItem] { dock.filter { $0.id != ShellScript.moreID } }

    func label(for id: String) -> String {
        if id == ShellScript.fullMenuID { return "القائمة الكاملة" }
        return groups.lazy.flatMap(\.items).first { $0.id == id }?.label
            ?? dock.first { $0.id == id }?.label ?? "SCHEDULE"
    }

    var placement: ShellPlacement = .bare {
        didSet { if placement != oldValue { pushPlacement() } }
    }

    // MARK: Web → native

    func receive(_ body: Any) {
        guard let dict = body as? [String: Any] else { return }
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
        if newDock != dock { dock = newDock }
        if newGroups != groups { groups = newGroups }
        let da = newDock.first { $0.active && $0.id != ShellScript.moreID }?.id
        if da != dockActive { dockActive = da }
        let ma = newGroups.lazy.flatMap(\.items).first { $0.active }?.id
        if ma != menuActive { menuActive = ma }
    }

    // MARK: Native → web

    func openDock(_ id: String) { run("window.__nativeShell && window.__nativeShell.dock(\(Self.quote(id)))") }
    func openMenuItem(_ id: String) { run("window.__nativeShell && window.__nativeShell.menu(\(Self.quote(id)))") }
    func openFullMenu() { run("window.__nativeShell && window.__nativeShell.fullMenu()") }
    func openSearch() { run("window.__nativeShell && window.__nativeShell.search()") }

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

// MARK: - The page script (read the web's own navigation; press its own controls)

enum ShellScript {
    static let handlerName = "nativeShell"
    static let moreID = "__more"
    static let fullMenuID = "__fullMenu"
    /// Read at document start so a reload keeps the right chrome hidden.
    static var placement: ShellPlacement = .bare
    private static var handler: Handler?

    static func install(on webView: WKWebView) {
        let controller = webView.configuration.userContentController
        controller.removeScriptMessageHandler(forName: handlerName)
        let h = Handler()
        handler = h
        controller.add(h, name: handlerName)
        let js = source.replacingOccurrences(of: "__PLACEMENT__", with: placement.rawValue)
        controller.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        // The first document may already be loading: run once now as well (idempotent).
        webView.evaluateJavaScript(js, completionHandler: nil)
    }

    private final class Handler: NSObject, WKScriptMessageHandler {
        func userContentController(_ c: WKUserContentController, didReceive message: WKScriptMessage) {
            guard message.frameInfo.isMainFrame else { return }
            let body = message.body
            Task { @MainActor in ShellModel.shared.receive(body) }
        }
    }

    // CSS: only hides web controls the native chrome now provides, and only
    // while the page is inside the native shell (html[data-native-shell]).
    private static let source = #"""
    (function () {
      if (window.__nativeShell) return;
      var MH = window.webkit && window.webkit.messageHandlers;
      if (!MH || !MH.nativeShell) return;
      var root = document.documentElement;
      var STYLE = [
        'html[data-native-shell] .mobile-bottom-dock{display:none!important}',
        'html[data-native-shell] .sidebar-launcher{display:none!important}',
        'html[data-native-shell] .app-main{padding-bottom:calc(24px + env(safe-area-inset-bottom))!important}',
        'html[data-native-shell="stack"] .mobile-topbar{display:none!important}',
        'html[data-native-shell="split"] .sidebar:not(.open){display:none!important}',
        'html[data-native-shell="split"] .app-main{margin-inline-start:0!important}'
      ].join('\n');
      function ensureStyle() {
        if (document.getElementById('native-shell-style')) return;
        var s = document.createElement('style');
        s.id = 'native-shell-style';
        s.textContent = STYLE;
        (document.head || root).appendChild(s);
      }
      function place(p) {
        if (p) root.setAttribute('data-native-shell', p); else root.removeAttribute('data-native-shell');
        schedule();
      }
      function text(el) { return (el && (el.getAttribute('aria-label') || el.textContent) || '').trim(); }
      function badgeOf(el) {
        var b = el && el.querySelector('.side-nav-badge b, .mobile-dock-badge, .badge');
        var n = b ? parseInt(String(b.textContent).replace(/[^0-9]/g, ''), 10) : 0;
        return isNaN(n) ? 0 : n;
      }
      function read() {
        var dock = [];
        var bar = document.querySelector('.mobile-bottom-dock');
        if (bar) {
          bar.querySelectorAll('.mobile-dock-link').forEach(function (el) {
            var more = el.classList.contains('mobile-dock-more');
            var label = more ? 'المزيد' : text(el);
            dock.push({ id: more ? '__more' : (el.getAttribute('data-guide-dock') || label), label: label,
                        active: !more && (el.classList.contains('active') || el.getAttribute('aria-current') === 'page'),
                        badge: badgeOf(el) });
          });
        }
        var groups = [];
        var nav = document.querySelector('#app-sidebar .side-nav');
        if (nav) {
          var byKey = {};
          nav.querySelectorAll('.side-nav-link').forEach(function (el) {
            var id = el.getAttribute('data-guide-target');
            if (!id) return;
            var section = el.closest('.nav-section');
            var title = '';
            if (section) {
              var t = section.querySelector(':scope > .nav-section-title span:not(.nav-section-icon)');
              title = t ? t.textContent.trim() : (section.getAttribute('aria-label') || '');
            }
            if (title === 'التنقل الأساسي') title = 'العمل اليومي';
            if (!byKey[title]) { byKey[title] = { title: title, items: [] }; groups.push(byKey[title]); }
            byKey[title].items.push({ id: id, label: text(el), active: el.getAttribute('aria-current') === 'page', badge: badgeOf(el) });
          });
        }
        return { dock: dock, groups: groups };
      }
      var last = '', timer = 0;
      function send() {
        timer = 0;
        var json = JSON.stringify(read());
        if (json === last) return;
        last = json;
        try { MH.nativeShell.postMessage(JSON.parse(json)); } catch (e) {}
      }
      function schedule() { if (!timer) timer = setTimeout(send, 120); }
      function press(el) {
        if (!el) return false;
        var inert = el.closest('[inert]');
        if (inert) inert.inert = false;
        el.click();
        if (inert) setTimeout(function () { if (!inert.closest('.nav-section[data-open="true"]')) inert.inert = true; }, 0);
        schedule();
        return true;
      }
      function sidebarOpen() {
        var s = document.getElementById('app-sidebar');
        return !!(s && s.classList.contains('open'));
      }
      function closeSidebar() {
        if (!sidebarOpen()) return;
        press(document.querySelector('#app-sidebar .sidebar-close'));
      }
      window.__nativeShell = {
        place: place,
        dock: function (id) {
          closeSidebar();
          press(document.querySelector('.mobile-bottom-dock .mobile-dock-link[data-guide-dock="' + CSS_ESC(id) + '"]'))
            || press(document.querySelector('#app-sidebar .side-nav-link[data-guide-target="page.' + CSS_ESC(id) + '"]'));
        },
        menu: function (id) {
          press(document.querySelector('#app-sidebar .side-nav-link[data-guide-target="' + CSS_ESC(id) + '"]'));
          setTimeout(closeSidebar, 60);
        },
        fullMenu: function () {
          if (sidebarOpen()) return;
          press(document.querySelector('.mobile-bottom-dock .mobile-dock-more'))
            || press(document.querySelector('.sidebar-launcher'))
            || press(document.querySelector('.mobile-topbar button[aria-controls="app-sidebar"]'));
        },
        search: function () {
          press(document.querySelector('.mobile-topbar button[aria-haspopup="dialog"]'))
            || press(document.querySelector('#app-sidebar .command-search'));
        },
        refresh: function () { last = ''; schedule(); }
      };
      function CSS_ESC(s) { return (window.CSS && CSS.escape) ? CSS.escape(String(s)) : String(s).replace(/"/g, '\\"'); }
      function start() {
        ensureStyle();
        place('__PLACEMENT__');
        new MutationObserver(schedule).observe(document.body || root, {
          subtree: true, childList: true, attributes: true,
          attributeFilter: ['class', 'aria-current', 'data-guide-dock', 'data-guide-target', 'aria-label']
        });
        schedule();
      }
      if (document.body) start(); else document.addEventListener('DOMContentLoaded', start);
    })();
    """#
}

// MARK: - The slot that hosts the single web view

/// A container that takes the shared web view when it appears on screen.
final class WebSlotController: UIViewController {
    var placement: ShellPlacement = .bare
    /// iPhone tabs: the page ends above the glass tab bar, so no web control sits under it.
    var stopsAtBottomBar = false
    private var bottom: NSLayoutConstraint?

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
        // Safety net: a slot that is on screen while the web view is nowhere takes it.
        let web = ShellModel.shared.bridge
        if view.window != nil, web.viewIfLoaded?.window == nil { adopt() }
    }

    func adopt() {
        let model = ShellModel.shared
        let web = model.bridge
        model.placement = placement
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
        NSLayoutConstraint.activate([
            web.view.topAnchor.constraint(equalTo: placement == .stack ? view.safeAreaLayoutGuide.topAnchor : view.topAnchor),
            web.view.leadingAnchor.constraint(equalTo: view.leadingAnchor),
            web.view.trailingAnchor.constraint(equalTo: view.trailingAnchor),
            b
        ])
        web.didMove(toParent: self)
    }
}

struct WebSlot: UIViewControllerRepresentable {
    var placement: ShellPlacement
    var stopsAtBottomBar = false

    func makeUIViewController(context: Context) -> WebSlotController {
        let c = WebSlotController()
        c.placement = placement
        c.stopsAtBottomBar = stopsAtBottomBar
        return c
    }

    func updateUIViewController(_ c: WebSlotController, context: Context) {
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

// MARK: - Icons for the web's destinations (visual only; unknown ones get a neutral glyph)

enum ShellSymbols {
    static func symbol(for id: String) -> String {
        let key = id.hasPrefix("page.") ? String(id.dropFirst(5)) : id
        if key.hasPrefix("search") { return "magnifyingglass" }
        if key.hasPrefix("report") { return "doc.text.magnifyingglass" }
        switch key {
        case "dashboard": return "house"
        case "schedules": return "calendar"
        case "intelligence": return "sparkles"
        case "timeMachine": return "clock.arrow.circlepath"
        case "scheduleChanges": return "arrow.left.arrow.right"
        case "instructorRequests": return "envelope"
        case "studentRegistration": return "checklist"
        case "simulation": return "dot.radiowaves.left.and.right"
        case "planReview": return "list.bullet.clipboard"
        case "audience": return "chart.line.uptrend.xyaxis"
        case "ads": return "megaphone"
        case "users": return "slider.horizontal.3"
        case "terms", "colleges", "sections", "instructors", "courses": return "books.vertical"
        case "departmentSchedule": return "tablecells"
        case "termFilm": return "film"
        case "deptFingerprint": return "touchid"
        case "dayScreen": return "tv"
        case ShellScript.moreID: return "ellipsis.circle"
        case ShellScript.fullMenuID: return "person.crop.circle"
        default: return "square.grid.2x2"
        }
    }
}

// MARK: - SwiftUI root

struct ShellRoot: View {
    @ObservedObject var model: ShellModel
    @Environment(\.horizontalSizeClass) private var sizeClass

    var body: some View {
        Group {
            if !model.signedIn {
                WebSlot(placement: .bare).ignoresSafeArea()
            } else if sizeClass == .regular {
                SplitShell(model: model)
            } else {
                TabsShell(model: model)
            }
        }
        .tint(Color("ShellAccent"))
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar"))
    }
}

private func selectionHaptic() {
    UISelectionFeedbackGenerator().selectionChanged()
}

/// iPhone (and Duo closed): the system tab bar.
struct TabsShell: View {
    @ObservedObject var model: ShellModel
    @State private var selection = "dashboard"
    @State private var morePath: [String] = []

    var body: some View {
        TabView(selection: Binding(get: { selection }, set: choose)) {
            ForEach(model.tabs) { item in
                WebSlot(placement: .tabs, stopsAtBottomBar: true)
                    .ignoresSafeArea(edges: .top)
                    .tabItem { Label(item.label, systemImage: ShellSymbols.symbol(for: item.id)) }
                    .tag(item.id)
                    .badge(item.badge)
            }
            MoreView(model: model, path: $morePath)
                .tabItem { Label("المزيد", systemImage: ShellSymbols.symbol(for: ShellScript.moreID)) }
                .tag(ShellScript.moreID)
        }
        .onAppear { follow(model.dockActive) }
        .onReceive(model.$dockActive) { follow($0) }
    }

    private func choose(_ new: String) {
        if new == selection {
            if new == ShellScript.moreID { morePath = [] }   // re-tap: back to the list
            return
        }
        selection = new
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

/// «المزيد»: every destination of the web menu as a native list.
struct MoreView: View {
    @ObservedObject var model: ShellModel
    @Binding var path: [String]

    var body: some View {
        NavigationStack(path: $path) {
            List {
                ForEach(model.groups) { group in
                    Section(group.title) {
                        ForEach(group.items) { item in
                            NavigationLink(value: item.id) { ShellRow(item: item) }
                        }
                    }
                }
                Section {
                    NavigationLink(value: ShellScript.fullMenuID) {
                        Label("القائمة الكاملة والحساب", systemImage: ShellSymbols.symbol(for: ShellScript.fullMenuID))
                    }
                } footer: {
                    Text("تبديل الصفة، البيئة التجريبية، الحساب وتسجيل الخروج — كما في قائمة الموقع.")
                }
            }
            .navigationTitle("المزيد")
            .navigationDestination(for: String.self) { id in
                WebSlot(placement: .stack, stopsAtBottomBar: true)
                    .ignoresSafeArea(edges: .top)
                    .navigationTitle(model.label(for: id))
                    .navigationBarTitleDisplayMode(.inline)
                    .toolbar {
                        ToolbarItem(placement: .primaryAction) {
                            Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                                .accessibilityLabel("بحث شامل")
                        }
                    }
                    .onAppear {
                        selectionHaptic()
                        if id == ShellScript.fullMenuID { model.openFullMenu() } else { model.openMenuItem(id) }
                    }
            }
        }
    }
}

struct ShellRow: View {
    let item: ShellNavItem
    var body: some View {
        HStack {
            Label(item.label, systemImage: ShellSymbols.symbol(for: item.id))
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
    @State private var hingeSidebarWidth: CGFloat?

    var body: some View {
        NavigationSplitView(columnVisibility: $visibility) {
            List(selection: Binding(get: { model.menuActive }, set: choose)) {
                ForEach(model.groups) { group in
                    Section(group.title) {
                        ForEach(group.items) { item in ShellRow(item: item).tag(Optional(item.id)) }
                    }
                }
                Section {
                    Label("القائمة الكاملة والحساب", systemImage: ShellSymbols.symbol(for: ShellScript.fullMenuID))
                        .tag(Optional(ShellScript.fullMenuID))
                }
            }
            .navigationTitle("SCHEDULE")
            .toolbar {
                ToolbarItem(placement: .primaryAction) {
                    Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                        .accessibilityLabel("بحث شامل")
                }
            }
            .navigationSplitViewColumnWidth(min: 240, ideal: hingeSidebarWidth ?? 300, max: max(360, hingeSidebarWidth ?? 0))
        } detail: {
            WebSlot(placement: .split)
                .ignoresSafeArea()
                .toolbar(.hidden, for: .navigationBar)
        }
        .background(HingeReader(sidebarWidth: $hingeSidebarWidth))
    }

    private func choose(_ id: String?) {
        guard let id, id != model.menuActive else { return }
        selectionHaptic()
        if id == ShellScript.fullMenuID { model.openFullMenu() } else { model.openMenuItem(id) }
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

/// Root view controller for the scene.
final class ShellHostingController: UIHostingController<ShellRoot> {
    init() {
        super.init(rootView: ShellRoot(model: ShellModel.shared))
    }
    @MainActor required dynamic init?(coder: NSCoder) { fatalError() }

    override func viewDidLoad() {
        super.viewDidLoad()
        view.semanticContentAttribute = .forceRightToLeft
        view.backgroundColor = UIColor(named: "ShellBackground") ?? .systemBackground
    }
}
