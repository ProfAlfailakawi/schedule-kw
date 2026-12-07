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

struct ShellRequest: Equatable {
    let id: String
    let at = Date()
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
            ?? dock.first { $0.id == id }?.label ?? "SCHEDULE"
    }

    var placement: ShellPlacement = .bare {
        didSet { if placement != oldValue { pushPlacement() } }
    }

    // MARK: Web → native

    /// The page has drawn its first screen (the launch screen steps aside).
    @Published var pageReady = false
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
        if newDock != dock { dock = newDock }
        if newGroups != groups { groups = newGroups }
        if wasSignedIn && !signedIn { Companion.shared.maybeSignedOut() }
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

    func openDock(_ id: String) { run("window.__nativeShell && window.__nativeShell.dock(\(Self.quote(id)))") }
    func openMenuItem(_ id: String) { run("window.__nativeShell && window.__nativeShell.menu(\(Self.quote(id)))") }
    func openFullMenu() { run("window.__nativeShell && window.__nativeShell.fullMenu()") }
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

    /// A native sheet over the shell (notifications, search).
    @Published var nativeSheet: NativeSheet?
    var nativeReady: Bool { ScheduleNative.session.identity != nil }

    /// A destination asked for from outside the app (widget, Siri, menu command, Spotlight).
    /// The shell selects it the same way a tap would.
    @Published var request: ShellRequest?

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
        'html[data-native-shell="stack"] .notify-bell{visibility:hidden!important}',
        'html[data-native-shell="stack"] .smart-guide-fab{visibility:hidden!important}',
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
        var bellEl = document.querySelector('.notify-bell');
        var bell = bellEl ? (num(bellEl.textContent) || 0) : -1;
        var guideEl = document.querySelector('.smart-guide-fab');
        var guide = guideEl ? (guideEl.querySelector('.smart-guide-fab-new, .smart-guide-fab-pulse') ? 1 : 0) : -1;
        var themePref = 'auto';
        try { var tp = localStorage.getItem('schedule-theme-pref'); if (tp === 'light' || tp === 'dark') themePref = tp; } catch (e) {}
        return { dock: dock, groups: groups, bell: bell, guide: guide, themePref: themePref };
      }
      var last = '', timer = 0, lastMutation = Date.now();
      function send() {
        timer = 0;
        var json = JSON.stringify(read());
        if (json === last) return;
        last = json;
        try { MH.nativeShell.postMessage(JSON.parse(json)); } catch (e) {}
      }
      function schedule() { if (!timer) timer = setTimeout(function () { send(); postSignals(); }, 120); }
      function post(msg) { try { MH.nativeShell.postMessage(msg); } catch (e) {} }
      // ── Readings for the widgets: what the home screen itself shows (read-only) ──
      function num(t) { var m = String(t || '').match(/\d+/); return m ? parseInt(m[0], 10) : null; }
      function signals() {
        var out = { seen: false, conflicts: null, readiness: null, headline: null };
        var head = document.getElementById('dashboard-primary-decision');
        if (head) { out.seen = true; out.headline = head.textContent.trim(); }
        var strip = document.querySelector('.deck-signals');
        if (strip) {
          out.seen = true;
          var managed = false;
          strip.querySelectorAll('article').forEach(function (a) {
            var label = ((a.querySelector(':scope > span') || {}).textContent || '').trim();
            if (/الجاهزية/.test(label)) managed = true;
            if (a.getAttribute('aria-busy') === 'true') return;
            var value = num((a.querySelector(':scope > b, .signal-ring-row') || {}).textContent);
            if (value === null) return;
            if (/تعارض/.test(label)) out.conflicts = value;
            if (/الجاهزية/.test(label)) out.readiness = value;
          });
          // The conflict tile only appears when there is one; for a role that sees readiness, absence means none.
          if (managed && out.conflicts === null) out.conflicts = 0;
        }
        return out;
      }
      var lastSignals = '';
      function postSignals() {
        var s = signals();
        if (!s.seen) return;
        var key = JSON.stringify(s);
        if (key === lastSignals) return;
        lastSignals = key;
        post({ kind: 'signals', signals: s });
      }
      var briefBusy = false;
      function brief() {
        if (briefBusy || !document.querySelector('.mobile-bottom-dock, #app-sidebar .side-nav')) return;
        briefBusy = true;
        // Who this reading belongs to: another person (or another role of the demo) signing in on the
        // same device must not inherit the last one's readings, search index or destinations.
        var who = fetch('/api/auth/me', { credentials: 'include', cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (m) {
            var u = (m && m.user) || {};
            var role = (m && m.demo && m.demo.activeRole) || (m && m.role && m.role.id) || u.Role || '';
            return u.SystemUserId ? [u.SystemUserId, role, u.SeatName || ''].join(':') : '';
          })
          .catch(function () { return ''; });
        fetch('/api/dashboard', { credentials: 'include', cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (d) { return who.then(function (account) { return d ? { d: d, account: account } : null; }); })
          .then(function (pair) {
            briefBusy = false;
            if (!pair) return;
            var d = pair.d;
            var today = (Array.isArray(d.today) ? d.today : []).map(function (r) {
              return { id: Number(r.id) || 0, courseName: r.courseName || '', courseCode: r.courseCode || '',
                       instructor: r.instructorName || '', room: [r.roomCode, r.roomHall].filter(Boolean).join(' · '),
                       start: String(r.startTime || ''), end: String(r.endTime || '') };
            });
            post({ kind: 'briefing', account: pair.account, term: (d.home && d.home.defaultTermName) || d.latestTermName || '',
                   weekend: !!d.weekend, empty: !!(d.home && d.home.empty), today: today, signals: signals() });
          })
          .catch(function () { briefBusy = false; });
      }
      // ── Search index for Siri and Spotlight: the same lists the screens read, same session ──
      function collect() {
        function get(u) {
          return fetch(u, { credentials: 'include' }).then(function (r) { return r.ok ? r.json() : null; }).catch(function () { return null; });
        }
        function list(x, key) {
          if (Array.isArray(x)) return x;
          if (x && key && Array.isArray(x[key])) return x[key];
          return [];
        }
        Promise.all([get('/api/courses'), get('/api/instructors'), get('/api/location-registry')]).then(function (res) {
          var seen = {};
          function uniq(kind, id) { var k = kind + ':' + id; if (seen[k]) return false; seen[k] = 1; return true; }
          var courses = list(res[0]).filter(function (c) { return c && c.AdCourseId && uniq('c', c.AdCourseId); }).slice(0, 4000).map(function (c) {
            return { id: String(c.AdCourseId), title: String(c.CourseName || c.CourseCode || ''), subtitle: String(c.CourseCode || '') };
          });
          var instructors = list(res[1]).filter(function (p) { return p && p.AdInstructorId && uniq('i', p.AdInstructorId); }).slice(0, 4000).map(function (p) {
            return { id: String(p.AdInstructorId), title: String(p.AdInstructorName || ''), subtitle: '' };
          });
          var rooms = list(res[2], 'rooms').filter(function (r) { return r && r.id && r.active !== false && uniq('r', r.id); }).slice(0, 4000).map(function (r) {
            var bits = [];
            if (r.roomType) bits.push(String(r.roomType));
            if (r.capacity) bits.push(String(r.capacity) + ' مقعداً');
            return { id: String(r.id), title: String(r.canonicalCode || ''), subtitle: bits.join(' · ') };
          });
          post({ kind: 'index', courses: courses.filter(function (x) { return x.title; }),
                 instructors: instructors.filter(function (x) { return x.title; }),
                 rooms: rooms.filter(function (x) { return x.title; }) });
        });
      }
      // ── Search with a term (Siri, Spotlight): open the web's own search and type it ──
      function searchFor(q) {
        window.__nativeShell.search();
        var tries = 0;
        (function fill() {
          var input = document.querySelector('[role="dialog"] input[type="text"], [role="dialog"] input[type="search"], [role="dialog"] input:not([type])');
          if (!input) { if (++tries < 40) setTimeout(fill, 75); return; }
          var setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
          setter.call(input, q);
          input.dispatchEvent(new Event('input', { bubbles: true }));
          input.focus();
        })();
      }
      // ── First paint: the native launch screen steps aside only when the page has drawn ──
      function watchReady() {
        var tries = 0;
        (function look() {
          var root = document.getElementById('root');
          if (root && root.firstElementChild && !document.querySelector('#root > .app-boot, #root > [data-boot]')) {
            requestAnimationFrame(function () { requestAnimationFrame(function () { post({ kind: 'ready' }); }); });
            return;
          }
          if (++tries < 300) setTimeout(look, 100); else post({ kind: 'ready' });
        })();
      }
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
        refresh: function () { last = ''; lastSignals = ''; schedule(); },
        bell: function () { var b = document.querySelector('.notify-bell'); if (b) b.click(); },
        guide: function () { var g = document.querySelector('.smart-guide-fab'); if (g) g.click(); },
        brief: brief,
        settled: function () {
          var busy = document.querySelector('[aria-busy="true"], .button-spinner, [class*="skeleton"]');
          return { quiet: Date.now() - lastMutation, busy: !!busy, title: document.title };
        },
        demo: function () {
          var b = Array.prototype.find.call(document.querySelectorAll('button.demo-entry-link'), function (x) { return /تجربة/.test(x.textContent); });
          if (b) { b.click(); return true; }
          return false;
        },
        collect: collect,
        searchFor: searchFor
      };
      function CSS_ESC(s) { return (window.CSS && CSS.escape) ? CSS.escape(String(s)) : String(s).replace(/"/g, '\\"'); }
      function start() {
        ensureStyle();
        place('__PLACEMENT__');
        new MutationObserver(function () { lastMutation = Date.now(); schedule(); }).observe(document.body || root, {
          subtree: true, childList: true, attributes: true,
          attributeFilter: ['class', 'aria-current', 'data-guide-dock', 'data-guide-target', 'aria-label']
        });
        schedule();
        watchReady();
        setTimeout(brief, 1500);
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

    @State private var curtain = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            Group {
                if !model.signedIn {
                    WebSlot(placement: .bare).ignoresSafeArea()
                } else if sizeClass == .regular {
                    SplitShell(model: model)
                } else {
                    TabsShell(model: model)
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

/// iPhone (and Duo closed): the system tab bar.
struct TabsShell: View {
    @ObservedObject var model: ShellModel
    @State private var selection = "dashboard"
    @State private var morePath: [String] = []

    var body: some View {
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
        .onAppear { follow(model.dockActive) }
        .onReceive(model.$dockActive) { follow($0) }
        .onReceive(model.$request) { r in
            guard let r else { return }
            let target = model.resolve(r.id)
            if let tab = target.tab {
                if selection == tab { model.openDock(tab) } else { choose(tab) }
            } else if let menu = target.menu {
                selection = ShellScript.moreID
                morePath = [menu]
            }
        }
        .modifier(AppQuickAccessTipModifier())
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
            WebSlot(placement: .tabs, stopsAtBottomBar: true)
                .ignoresSafeArea(edges: [.top, .bottom])
        }
    }
}

/// «المزيد»: every destination of the web menu as a native list.
struct MoreView: View {
    @ObservedObject var model: ShellModel
    @Binding var path: [String]

    var body: some View {
        NavigationStack(path: $path) {
            List {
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
                LiveToggleSection()
            }
            .navigationTitle("المزيد")
            .navigationDestination(for: String.self) { id in
                if let kind = NativeScreenKind.kind(for: id) {
                    NativeHost(placement: .stack, stopsAtBottomBar: true) { openWeb in
                        NativeScreens.view(kind, model: model, openWeb: openWeb, embedded: true)
                    }
                    .onAppear { selectionHaptic(); model.openMenuItem(id) }   // the web underneath follows, so «افتح في الويب» lands on it
                    .id(id)
                } else {
                WebSlot(placement: .stack, stopsAtBottomBar: true)
                    .ignoresSafeArea(edges: [.top, .bottom])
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

/// Brings the sidebar back when it has slid away. Glass, like the system chrome.
struct SidebarButton: View {
    let action: () -> Void
    var body: some View {
        Button(action: { selectionHaptic(); action() }) {
            Image(systemName: "sidebar.right")
                .font(.system(size: 18, weight: .semibold))
                .frame(width: 48, height: 48)
        }
        .buttonStyle(.plain)
        .foregroundStyle(Color("ShellAccent"))
        .modifier(GlassCircle())
        .shadow(color: .black.opacity(0.12), radius: 10, y: 4)
        .accessibilityLabel("القائمة")
        .accessibilityHint("يُظهر الشريط الجانبي بكل الصفحات")
    }
}

private struct GlassCircle: ViewModifier {
    func body(content: Content) -> some View {
        if #available(iOS 26.0, *) {
            content.glassEffect(.regular.interactive(), in: .circle)
        } else {
            content.background(.regularMaterial, in: Circle())
        }
    }
}

/// iPad, Mac and Duo open: a sidebar with every destination.
struct SplitShell: View {
    @ObservedObject var model: ShellModel
    @State private var visibility: NavigationSplitViewVisibility = .all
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
            List(selection: Binding(get: { model.sidebarActive }, set: choose)) {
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
                LiveToggleSection()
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
            // Top and bottom only: the sidebar floats over the detail column and reports itself
            // as a side safe area, so the page must stop at it rather than run underneath.
            splitDetail
                .toolbar(.hidden, for: .navigationBar)
                // The page has no menu of its own here, and the bar that would carry the
                // system sidebar button is hidden: whenever the sidebar is away, this button
                // brings it back, so every destination stays one tap away. Bottom centre, because
                // the page keeps its own floating tool rail in the bottom corner (seen on the
                // timetable page on an open iPhone Duo).
                .overlay(alignment: .bottom) {
                    if visibility == .detailOnly {
                        SidebarButton { withAnimation(reduceMotion ? nil : .easeInOut(duration: 0.25)) { visibility = .all } }
                            .padding(16)
                            .transition(.scale.combined(with: .opacity))
                    }
                }
        }
        // Side by side, never over the page: an overlaid sidebar hides the page's title and
        // first column (seen in a 1025-point Mac window).
        .navigationSplitViewStyle(.balanced)
        .onChange(of: visibility) { v in NSLog("[NativeShell] sidebar visibility=%@ width=%.0f", String(describing: v), width) }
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
            let target = model.resolve(r.id)
            if let menu = target.menu { choose(menu) } else if let tab = target.tab { choose(tab) }
        }
    }

    /// The detail column: the native screen for the open destination, else the web page.
    /// A calm change between screens: a soft fade, none when Reduce Motion is on.
    @ViewBuilder private var splitDetail: some View {
        Group {
            if let kind = NativeScreenKind.kind(for: model.sidebarActive ?? model.dockActive) {
                NativeHost(placement: .split, ignoredEdges: .vertical) { openWeb in
                    NativeScreens.view(kind, model: model, openWeb: openWeb)
                }
                .id(kind)
                .transition(KitMotion.page(reduce: reduceMotion))
            } else {
                WebSlot(placement: .split).ignoresSafeArea(edges: .vertical)
                    .transition(KitMotion.page(reduce: reduceMotion))
            }
        }
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: model.sidebarActive ?? model.dockActive)
    }

    private func choose(_ id: String?) {
        guard let id, id != model.sidebarActive else { return }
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

/// The native bell under the navigation bar, with the web's own unread count.
struct BellGlyph: View {
    let count: Int
    var body: some View {
        Image(systemName: count > 0 ? "bell.badge" : "bell")
            .symbolRenderingMode(count > 0 ? .palette : .monochrome)
            .foregroundStyle(Brand.warning, Color.accentColor)
            .overlay(alignment: .topLeading) {
                if count > 0 {
                    Text(count > 99 ? "99+" : "\(count)")
                        .font(.system(size: 10, weight: .bold).monospacedDigit())
                        .foregroundStyle(.white)
                        .padding(.horizontal, 4).padding(.vertical, 1)
                        .background(Capsule().fill(Brand.warning))
                        .offset(x: -9, y: -8)
                        .contentTransition(.numericText())
                }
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

struct LiveToggleSection: View {
    @ObservedObject private var companion = Companion.shared
    var body: some View {
        if LiveSupport.available {
            Section {
                Toggle(isOn: $companion.liveEnabled) {
                    HStack(spacing: 12) {
                        IconTile(symbol: "lock.iphone")
                        Text("المحاضرة التالية على شاشة القفل")
                    }
                }
                .onChange(of: companion.liveEnabled) { _ in selectionHaptic() }
            } footer: {
                Text("تظهر قبل بدئها بثلاث ساعات، مع عدٍّ تنازلي في Dynamic Island، وتختفي بانتهائها.")
            }
        }
    }
}

enum LiveSupport {
    static var available: Bool {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *) { return ActivityAuthorizationInfo().areActivitiesEnabled }
        #endif
        return false
    }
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

@available(iOS 17.0, *)
private struct AppQuickAccessTip: Tip {
    var title: Text { Text("أقسام إضافية") }
    var message: Text? { Text("جدولك الدراسي والقاعات والخطة في تبويبات التطبيق.") }
    var image: Image? { Image(systemName: "ellipsis.circle") }
}

private struct AppQuickAccessTipModifier: ViewModifier {
    @ViewBuilder
    func body(content: Content) -> some View {
        if #available(iOS 17.0, *) {
            content.popoverTip(AppQuickAccessTip(), arrowEdge: .bottom)
        } else {
            content
        }
    }
}
