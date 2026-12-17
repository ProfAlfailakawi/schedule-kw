import SwiftUI
import WebKit

// MARK: - The parts of the native shell that every Apple platform shares
//
// What the web navigation looks like to native code, the page script that reads it and presses the
// web's own controls, and the small glyphs built from it. No UIKit here: the iOS shell
// (NativeShell.swift) and the Mac app (apple/macos) both compile this file.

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
        #if os(iOS)
        // This install's id for the lecture card's plan, before the page's own script reads it.
        controller.addUserScript(WKUserScript(source: LiveDevice.pageSeed, injectionTime: .atDocumentStart, forMainFrameOnly: true))
        #endif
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
        // `:not(#_)` outranks the page's own Duo layouts (some are `!important` with long selectors),
        // which otherwise brought the web dock back on an opened iPhone Duo.
        'html[data-native-shell] .mobile-bottom-dock:not(#_){display:none!important}',
        'html[data-native-shell] .sidebar-launcher:not(#_){display:none!important}',
        'html[data-native-shell] .app-main{padding-bottom:calc(24px + env(safe-area-inset-bottom))!important}',
        'html[data-native-shell="stack"] .mobile-topbar:not(#_){display:none!important}',
        'html[data-native-shell="stack"] .notify-bell:not(#_){visibility:hidden!important}',
        'html[data-native-shell="stack"] .smart-guide-fab:not(#_){visibility:hidden!important}',
        // iPhone Duo closed: the rail's top capsule owns search, «؟» and the bell (html[data-duo-rail], TabsSide),
        // so the page drops its own copies: one control, one place. The web bell and guide stay in the DOM
        // (hidden, still clickable by the bridge) so the capsule keeps their unread count and hint dot.
        'html[data-duo-rail] .mobile-topbar button[aria-haspopup="dialog"]{display:none!important}',
        // The menu is the rail's «المزيد» tab; hidden, not removed, so the header title stays centred.
        'html[data-duo-rail] .mobile-topbar button[aria-controls="app-sidebar"]{visibility:hidden!important}',
        'html[data-duo-rail] .notify-bell:not(#_){visibility:hidden!important}',
        'html[data-duo-rail] .smart-guide-fab:not(#_){visibility:hidden!important}',
        'html[data-native-shell="split"][data-split-sidebar] .mobile-topbar button[aria-haspopup="dialog"]{display:none!important}',
        'html[data-native-shell="split"] .sidebar:not(.open){display:none!important}',
        'html[data-native-shell="split"] .app-main{margin-inline-start:0!important}',
        // iPad and iPhone Duo open: the shell draws the header and its commands (sidebar toolbar or title bar).
        // The web bell and «؟» stay in the DOM, still pressed by the native buttons and read for their badges.
        'html[data-split-native] .mobile-topbar:not(#_){display:none!important}',
        'html[data-split-native] .notify-bell:not(#_){visibility:hidden!important}',
        'html[data-split-native] .smart-guide-fab:not(#_){visibility:hidden!important}',
        // The room the page's two-pane layouts kept for that header closes up.
        '@media screen and (orientation:landscape) and (min-width:860px) and (max-width:1000px) and (min-height:500px) and (max-height:760px){',
        'html[data-split-native] #root .content-frame>:is(.content-stack,.changes-screen,.about-editorial):not(.schedule-page,.schedule-editor,.dashboard-page,[role="dialog"])>:is(:first-child:not(.sr-only),.sr-only+*):not(#_){margin-top:12px!important}',
        'html[data-split-native] #root .content-stack.schedule-page>.page-heading:not(#_){margin-top:12px!important}',
        'html[data-split-native] body:has(#root .content-frame>:is(.pr-page,.sm-page)) #root .content-frame:not(#_){padding-top:12px!important}',
        '}',
        // Without the header, the heading the Duo upright layout pinned beside the clock goes back into the page.
        'html[data-split-native] #root .content-stack.schedule-page>.page-heading:not(#_){position:static!important;height:auto!important}',
        // One title per page (ق10). Under a native title (pushed from «المزيد»), under the web header that already
        // names it (iPhone tabs), or under the split title bar, the page's own large heading is read, not drawn.
        'html[data-native-shell="stack"] .academic-console>h1.sr-only:not(#_),',
        'html[data-split-native]:not([data-split-sidebar]) .academic-console>h1.sr-only:not(#_),',
        'html[data-split-native]:not([data-split-sidebar]):has(.mobile-topbar .mobile-screen-title) .app-main .page-heading h1:not(#_){position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}',
        '@media screen and (max-width:600px){html[data-native-shell="tabs"]:has(.mobile-topbar .mobile-screen-title) .academic-console>h1.sr-only:not(#_){position:absolute!important;width:1px!important;height:1px!important;margin:-1px!important;padding:0!important;overflow:hidden!important;clip-path:inset(50%)!important;white-space:nowrap!important}}'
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
      var briefBusy = false, isDemo = false;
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
            // The demo has no real schedule to follow: it never registers a lecture plan.
            isDemo = !!(m && m.demo);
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
            // Tomorrow's first lecture as the same answer says it: a time only (the Apple Watch's «غداً» page), no name, no hall.
            var tomorrow = null;
            if (d.tomorrow && typeof d.tomorrow === 'object') {
              tomorrow = { weekend: !!d.tomorrow.weekend, count: Number(d.tomorrow.count) || 0,
                           first: d.tomorrow.first ? String(d.tomorrow.first.startTime || '') : '' };
            }
            post({ kind: 'briefing', account: pair.account, term: (d.home && d.home.defaultTermName) || d.latestTermName || '',
                   weekend: !!d.weekend, empty: !!(d.home && d.home.empty), today: today, tomorrow: tomorrow, signals: signals(), demo: isDemo });
            livePlan(d, today);
          })
          .catch(function () { briefBusy = false; });
      }
      // ── The lecture card's plan: today's rows the home screen just showed, sent to the server with the page's own session.
      // The server follows those same rows (room, time, removal) and opens the card an hour before, even with the app closed.
      // Only row numbers leave the page: no names. Nothing for the demo, nor for a reader whose list is the whole university.
      var lastPlan = '';
      function livePlan(d, today) {
        var L = window.__MHLive;
        if (!L || !L.deviceId || isDemo || !today.length || today.length > 40) return;
        var termId = Number(d.latestTermId || (d.home && d.home.termId) || 0);
        if (!termId) return;
        var rows = today.map(function (r) { return r.id; }).filter(function (id) { return id > 0; });
        var english = /^en/i.test(document.documentElement.lang || '');
        var sig = termId + ':' + rows.join(',') + ':' + (L.hasKey ? 1 : 0) + ':' + (english ? 'en' : 'ar');
        if (!rows.length || sig === lastPlan) return;
        lastPlan = sig;
        fetch('/api/live-lecture/plan', { method: 'POST', credentials: 'include', headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ deviceId: L.deviceId, termId: termId, rows: rows, language: english ? 'en' : 'ar', rotate: !L.hasKey }) })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) {
            if (j) post({ kind: 'liveLang', english: english });
            if (j && j.key) { L.hasKey = true; post({ kind: 'liveKey', key: j.key }); }
            if (!j) lastPlan = '';
          })
          .catch(function () { lastPlan = ''; });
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

// MARK: - Icons for the web's destinations (visual only; unknown ones get a neutral glyph)

enum ShellSymbols {
    static func symbol(for id: String) -> String {
        let key = id.hasPrefix("page.") ? String(id.dropFirst(5)) : id
        // «الاستعلامات» is a page, not global search: the web dock draws it as FileSearch, so the tab uses the
        // document glyph and the plain magnifier stays unique to «بحث شامل» in the rail capsule.
        if key.hasPrefix("search") { return "doc.text.magnifyingglass" }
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
