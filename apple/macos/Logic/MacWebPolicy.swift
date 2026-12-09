import Foundation

// MARK: - What the Mac window lets its web view do (pure rules; tested in apple/NativeTests)
//
// The window shows schedule-kw.com and nothing else. These rules decide, for one navigation,
// whether it stays in the window, goes to the default browser, becomes a download, or is refused.
// They look at MAIN-FRAME navigations only: what a page embeds in a frame is the page's business
// (and the server's Content-Security-Policy), not an allowlist's.

enum MacWebPolicy {
    static let appHost = "schedule-kw.com"
    /// The exact hosts the site is served from. No other subdomain, no blanket Google or Firebase domains.
    static let appHosts: Set<String> = [appHost, "www." + appHost]

    static func isAppHost(_ host: String?) -> Bool {
        guard let host = host?.lowercased(), !host.isEmpty else { return false }
        return appHosts.contains(host)
    }

    /// A message from the page (print) is answered only from the main frame of the window's own web view,
    /// on the app's host over https: never from a frame inside the page, a popup or another origin.
    static func acceptsMessage(isMainFrame: Bool, fromMainView: Bool, scheme: String, host: String?) -> Bool {
        isMainFrame && fromMainView && scheme.lowercased() == "https" && isAppHost(host)
    }

    /// https on the app's host, without credentials in the address and on the default port.
    static func isAppURL(_ url: URL?) -> Bool {
        guard let url, url.scheme?.lowercased() == "https", isAppHost(url.host),
              url.user == nil, url.password == nil, url.port == nil || url.port == 443 else { return false }
        return true
    }

    enum Decision: Equatable {
        /// Load it in the window (or in the child window the page asked for).
        case allow
        /// Hand it to WebKit's download machinery (a save panel follows).
        case download
        /// Open it in the person's default browser, mail or phone app; the window stays where it is.
        case external
        case cancel
    }

    /// - Parameters:
    ///   - mainFrame: the navigation replaces the window's page. `false` for frames inside a page.
    ///   - newWindow: the page asked for a new window (`target=_blank`, `window.open`).
    ///   - wantsDownload: the link carries `download`, or WebKit already knows it is one.
    static func decide(url: URL?, mainFrame: Bool, newWindow: Bool = false, wantsDownload: Bool = false) -> Decision {
        guard let url, let scheme = url.scheme?.lowercased() else { return .cancel }
        // Files the page built itself (an export, a card image): they can only be saved, never navigated to.
        if scheme == "blob" || scheme == "data" {
            if wantsDownload { return .download }
            return mainFrame || newWindow ? .cancel : .allow
        }
        if !mainFrame && !newWindow { return .allow }
        switch scheme {
        case "about":
            // The empty window a page opens before writing into it (print previews).
            return url.absoluteString == "about:blank" || url.absoluteString == "about:srcdoc" ? .allow : .cancel
        case "https":
            if isAppURL(url) { return wantsDownload ? .download : .allow }
            return .external
        case "mailto", "tel", "sms", "facetime", "whatsapp":
            return .external
        default:
            // http, file, javascript, custom schemes: never.
            return .cancel
        }
    }

    /// A response the web view cannot show, or one the server marked as an attachment, is saved instead.
    static func isDownload(canShowMIMEType: Bool, contentDisposition: String?) -> Bool {
        if !canShowMIMEType { return true }
        guard let d = contentDisposition?.lowercased() else { return false }
        return d.trimmingCharacters(in: .whitespaces).hasPrefix("attachment")
    }

    /// A file name that is safe to offer in the save panel: no folders, no hidden files, never empty.
    static func safeFilename(_ suggested: String?) -> String {
        var name = (suggested ?? "").precomposedStringWithCanonicalMapping
        name = name.components(separatedBy: CharacterSet(charactersIn: "/\\:\u{0}")).last ?? ""
        name = name.components(separatedBy: .controlCharacters).joined()
        name = name.trimmingCharacters(in: .whitespacesAndNewlines)
        while name.hasPrefix(".") { name.removeFirst() }
        if name.isEmpty { return "schedule-download" }
        return String(name.prefix(180))
    }

    // MARK: schedulekw:// (widgets, Shortcuts, links between the apps)

    /// The destination a `schedulekw://<destination>` link names: one short route word, no query, no
    /// secret-looking text. `schedulekw://handoff` is the sign-in callback and is never a destination.
    static func deepLinkDestination(_ url: URL?) -> String? {
        guard let url, url.scheme?.lowercased() == "schedulekw",
              let c = URLComponents(url: url, resolvingAgainstBaseURL: false),
              c.query == nil, c.fragment == nil, c.user == nil, c.password == nil else { return nil }
        let parts = ([c.host ?? ""] + c.path.split(separator: "/").map(String.init)).filter { !$0.isEmpty }
        guard parts.count == 1, let id = parts.first, id.count <= 40, id.lowercased() != "handoff",
              id.range(of: #"^[A-Za-z][A-Za-z0-9.]*$"#, options: .regularExpression) != nil else { return nil }
        return id
    }

    // MARK: Theme

    /// The page keeps its theme choice in localStorage («تلقائي» / «فاتح» / «داكن»). The Mac's Settings
    /// write the same key, so the window chrome, the native screens and the page never disagree.
    /// The script answers `true` when the stored choice changed (the page is then reloaded to apply it).
    static func themeScript(_ mode: String) -> String {
        let value = mode == "light" || mode == "dark" ? mode : "auto"
        return "(function(){try{var k='schedule-theme-pref',c=localStorage.getItem(k)||'auto';if(c==='\(value)')return false;localStorage.setItem(k,'\(value)');return true}catch(e){return false}})()"
    }

    // MARK: Sidebar

    /// One row of the sidebar as the rules below see it.
    struct Row: Equatable { var id: String; var label: String }
    struct Group: Equatable { var title: String; var rows: [Row] }

    static func bare(_ id: String) -> String { id.hasPrefix("page.") ? String(id.dropFirst(5)) : id }

    /// The web menu's groups, preceded by the dock destinations the menu does not repeat (the web menu has
    /// no row for «الرئيسية»: its logo does that). «المزيد» is the web's own overflow button, never a row.
    static func sidebar(dock: [Row], menu: [Group], moreID: String = "__more", homeTitle: String = "اليوم") -> [Group] {
        let inMenu = Set(menu.flatMap(\.rows).map { bare($0.id) })
        let extra = dock.filter { $0.id != moreID && !inMenu.contains(bare($0.id)) }
        return (extra.isEmpty ? [] : [Group(title: homeTitle, rows: extra)]) + menu.filter { !$0.rows.isEmpty }
    }

    /// The sidebar row an id from outside names («schedules», «page.schedules»). Roles without a timetable
    /// or an intelligence centre are taken to the home screen, as on iPhone.
    static func resolve(_ id: String, in groups: [Group], homeFallbacks: Set<String> = ["schedules", "intelligence"]) -> String? {
        let rows = groups.flatMap(\.rows)
        let key = bare(id)
        if let exact = rows.first(where: { $0.id == id }) { return exact.id }
        if let same = rows.first(where: { bare($0.id) == key }) { return same.id }
        if homeFallbacks.contains(key) { return rows.first(where: { bare($0.id) == "dashboard" })?.id }
        return nil
    }
}
