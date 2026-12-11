import AppKit
import AuthenticationServices
import Combine
import SwiftUI
import WebKit

// MARK: - The window's one web view, and everything a desktop browser would do for the page
//
// Every screen that has no native form yet is the web app itself, inside the same window. A bare
// WKWebView is not a browser: without the delegate methods below, `confirm()` answers «no» without
// asking, file inputs do nothing, new windows vanish, downloads are dropped and `window.print()` is
// silent. This controller answers each of them the way the Mac does.

/// A window the page asked for (`window.open`, `target=_blank`): shown as a sheet over the main window.
struct MacPopup: Identifiable {
    let id = UUID()
    let webView: WKWebView
}

/// A short line under the toolbar: a download was saved, or could not be.
struct MacNotice: Identifiable, Equatable {
    let id = UUID()
    var text: String
    var file: URL?
    var failed = false
}

@MainActor
final class MacWebController: NSObject, ObservableObject {
    let webView: WKWebView

    @Published private(set) var isLoading = true
    @Published private(set) var progress: Double = 0
    @Published private(set) var canGoBack = false
    @Published private(set) var canGoForward = false
    /// The page itself could not be loaded (no network, server away).
    @Published private(set) var failure: KitError?
    @Published var popup: MacPopup?
    @Published var notice: MacNotice?

    /// The main page finished loading.
    var onFinish: (() -> Void)?

    private var observations: [NSKeyValueObservation] = []
    private var handoff: MacHandoffHandler?
    private var printHandler: PrintHandler?
    private var destinations: [ObjectIdentifier: URL] = [:]
    /// A page has been shown at least once since the last full failure.
    private var hasPage = false

    override init() {
        let configuration = WKWebViewConfiguration()
        #if DEBUG
        // Debug builds never resume a real account's session.
        configuration.websiteDataStore = .nonPersistent()
        #else
        configuration.websiteDataStore = .default()
        #endif
        // A new window only when the person asked for one (a click), never on a script's own initiative.
        configuration.preferences.javaScriptCanOpenWindowsAutomatically = false
        configuration.preferences.isElementFullscreenEnabled = true
        webView = WKWebView(frame: NSRect(x: 0, y: 0, width: 1024, height: 720), configuration: configuration)
        super.init()

        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.allowsMagnification = true
        // What shows behind the page while it bounces or loads: the app's own ground, in both appearances.
        webView.underPageBackgroundColor = NSColor(name: nil) { appearance in
            let dark = appearance.bestMatch(from: [.darkAqua, .aqua]) == .darkAqua
            return dark ? NSColor(srgbRed: 0x14 / 255, green: 0x15 / 255, blue: 0x13 / 255, alpha: 1)
                        : NSColor(srgbRed: 0xF2 / 255, green: 0xF3 / 255, blue: 0xEF / 255, alpha: 1)
        }

        installBridges()
        observations = [
            webView.observe(\.estimatedProgress, options: [.new]) { [weak self] view, _ in
                let value = view.estimatedProgress
                Task { @MainActor in self?.progress = value }
            },
            webView.observe(\.canGoBack, options: [.new]) { [weak self] view, _ in
                let value = view.canGoBack
                Task { @MainActor in self?.canGoBack = value }
            },
            webView.observe(\.canGoForward, options: [.new]) { [weak self] view, _ in
                let value = view.canGoForward
                Task { @MainActor in self?.canGoForward = value }
            },
            webView.observe(\.isLoading, options: [.new]) { [weak self] view, _ in
                let value = view.isLoading
                Task { @MainActor in self?.isLoading = value }
            }
        ]
        loadHome()
    }

    private func installBridges() {
        let controller = webView.configuration.userContentController
        // The web's own navigation, read and pressed (shared with the iOS shell).
        ShellScript.install(on: webView)
        // «ادخل بحسابك»: the page draws this button when it finds the handler, and the sign-in already
        // made in Safari is carried into this window (docs/NATIVE-APP-HANDOFF.md).
        let handoff = MacHandoffHandler(webView: webView)
        self.handoff = handoff
        controller.add(handoff, name: AppHandoffLogic.handlerName)
        // `window.print()` does nothing in a WKWebView on its own: hand it to the Mac's print panel.
        // Main frame only, and answered only for the main frame of this window's web view on the app's host.
        let printer = PrintHandler { [weak self] sender in
            guard let self, MacWebPolicy.acceptsMessage(isMainFrame: sender.isMainFrame, fromMainView: sender.view === self.webView,
                                                        scheme: sender.scheme, host: sender.host) else { return }
            self.printPage(self.webView)
        }
        printHandler = printer
        controller.add(printer, name: PrintHandler.name)
        let js = "window.print = function () { try { window.webkit.messageHandlers.\(PrintHandler.name).postMessage(1); } catch (e) {} };"
        controller.addUserScript(WKUserScript(source: js, injectionTime: .atDocumentStart, forMainFrameOnly: true))
    }

    // MARK: Driving the page

    func loadHome() { load(ScheduleNative.baseURL) }

    func load(_ url: URL) {
        failure = nil
        webView.load(URLRequest(url: url))
    }

    func reload() {
        if failure != nil || webView.url == nil { loadHome() } else { webView.reload() }
    }

    func back() { if webView.canGoBack { webView.goBack() } }
    func forward() { if webView.canGoForward { webView.goForward() } }

    /// The page on show (or the child window in front of it), on paper or as a PDF.
    func printPage(_ view: WKWebView? = nil) {
        let target = view ?? popup?.webView ?? webView
        guard let window = target.window else { return }
        let info = (NSPrintInfo.shared.copy() as? NSPrintInfo) ?? NSPrintInfo()
        info.horizontalPagination = .fit
        info.verticalPagination = .automatic
        info.isHorizontallyCentered = true
        info.isVerticallyCentered = false
        let operation = target.printOperation(with: info)
        operation.showsPrintPanel = true
        operation.showsProgressPanel = true
        // Without a frame the operation prints an empty sheet.
        operation.view?.frame = target.bounds
        operation.runModal(for: window, delegate: nil, didRun: nil, contextInfo: nil)
    }

    func openInBrowser() {
        guard let url = webView.url, MacWebPolicy.isAppURL(url) else { return }
        NSWorkspace.shared.open(url)
    }

    func closePopup() { popup = nil }

    private func window(for view: WKWebView) -> NSWindow? { view.window ?? webView.window ?? NSApp.keyWindow }

    /// The person's real home (inside the sandbox `NSHomeDirectory()` is the app's container).
    private static var downloadsFolder: URL? {
        guard let entry = getpwuid(getuid()), let dir = entry.pointee.pw_dir else { return nil }
        return URL(fileURLWithPath: String(cString: dir), isDirectory: true).appendingPathComponent("Downloads", isDirectory: true)
    }
}

// MARK: - Navigation: what stays in the window, what leaves it, what is saved

extension MacWebController: WKNavigationDelegate {
    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        let url = action.request.url
        let decision = MacWebPolicy.decide(url: url,
                                           mainFrame: action.targetFrame?.isMainFrame ?? false,
                                           newWindow: action.targetFrame == nil,
                                           wantsDownload: action.shouldPerformDownload)
        switch decision {
        case .allow: decisionHandler(.allow)
        case .download: decisionHandler(.download)
        case .external:
            if let url { NSWorkspace.shared.open(url) }
            decisionHandler(.cancel)
        case .cancel: decisionHandler(.cancel)
        }
    }

    func webView(_ webView: WKWebView, decidePolicyFor response: WKNavigationResponse, decisionHandler: @escaping (WKNavigationResponsePolicy) -> Void) {
        let disposition = (response.response as? HTTPURLResponse)?.value(forHTTPHeaderField: "Content-Disposition")
        decisionHandler(MacWebPolicy.isDownload(canShowMIMEType: response.canShowMIMEType, contentDisposition: disposition) ? .download : .allow)
    }

    func webView(_ webView: WKWebView, navigationAction: WKNavigationAction, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, navigationResponse: WKNavigationResponse, didBecome download: WKDownload) {
        download.delegate = self
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        if webView === self.webView { failure = nil }
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        guard webView === self.webView else { return }
        failure = nil
        onFinish?()
    }

    func webView(_ webView: WKWebView, didCommit navigation: WKNavigation!) {
        if webView === self.webView { hasPage = true }
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        guard webView === self.webView else { return }
        let ns = error as NSError
        // A navigation the page itself replaced, or one that became a download: nothing failed.
        if ns.domain == NSURLErrorDomain && ns.code == NSURLErrorCancelled { return }
        if ns.domain == "WebKitErrorDomain" && (ns.code == 102 || ns.code == 204) { return }
        let reason = KitAPI.classify(error)
        // A page that never arrived is an error screen; a step that failed inside a loaded page leaves the page as it is.
        if hasPage { notice = MacNotice(text: reason.message, failed: true) } else { failure = reason }
    }

    func webViewWebContentProcessDidTerminate(_ webView: WKWebView) {
        // The page's process was reclaimed (memory pressure): bring the page back rather than leave a blank sheet.
        if webView === self.webView { hasPage = false; reload() }
    }
}

// MARK: - Dialogs, file pickers, child windows, microphone

extension MacWebController: WKUIDelegate {
    func webView(_ webView: WKWebView, runJavaScriptAlertPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping () -> Void) {
        let alert = dialog(message)
        alert.addButton(withTitle: "موافق")
        present(alert, over: webView) { _ in completionHandler() }
    }

    func webView(_ webView: WKWebView, runJavaScriptConfirmPanelWithMessage message: String, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (Bool) -> Void) {
        let alert = dialog(message)
        alert.addButton(withTitle: "موافق")
        alert.addButton(withTitle: "إلغاء")
        present(alert, over: webView) { completionHandler($0 == .alertFirstButtonReturn) }
    }

    func webView(_ webView: WKWebView, runJavaScriptTextInputPanelWithPrompt prompt: String, defaultText: String?, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping (String?) -> Void) {
        let alert = dialog(prompt)
        let field = NSTextField(frame: NSRect(x: 0, y: 0, width: 320, height: 24))
        field.stringValue = defaultText ?? ""
        field.alignment = .right
        field.baseWritingDirection = .rightToLeft
        alert.accessoryView = field
        alert.addButton(withTitle: "موافق")
        alert.addButton(withTitle: "إلغاء")
        alert.window.initialFirstResponder = field
        present(alert, over: webView) { completionHandler($0 == .alertFirstButtonReturn ? field.stringValue : nil) }
    }

    func webView(_ webView: WKWebView, runOpenPanelWith parameters: WKOpenPanelParameters, initiatedByFrame frame: WKFrameInfo, completionHandler: @escaping ([URL]?) -> Void) {
        let panel = NSOpenPanel()
        panel.canChooseFiles = true
        panel.canChooseDirectories = parameters.allowsDirectories
        panel.allowsMultipleSelection = parameters.allowsMultipleSelection
        panel.prompt = "اختيار"
        if let window = window(for: webView) {
            panel.beginSheetModal(for: window) { completionHandler($0 == .OK ? panel.urls : nil) }
        } else {
            completionHandler(panel.runModal() == .OK ? panel.urls : nil)
        }
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        // The navigation policy above already let this one through (the app's own pages, or the empty
        // window a page writes a preview into); anything else went to the default browser.
        let child = WKWebView(frame: NSRect(x: 0, y: 0, width: 960, height: 720), configuration: configuration)
        child.navigationDelegate = self
        child.uiDelegate = self
        child.allowsMagnification = true
        popup = MacPopup(webView: child)
        return child
    }

    func webViewDidClose(_ webView: WKWebView) {
        if popup?.webView === webView { popup = nil }
    }

    /// The page's dictation button: the app's own pages may ask for the microphone (macOS then asks the
    /// person, once). The camera is never used by the site, so it is never offered.
    func webView(_ webView: WKWebView, requestMediaCapturePermissionFor origin: WKSecurityOrigin, initiatedByFrame frame: WKFrameInfo, type: WKMediaCaptureType, decisionHandler: @escaping (WKPermissionDecision) -> Void) {
        let own = origin.protocol == "https" && MacWebPolicy.isAppHost(origin.host) && frame.isMainFrame
        decisionHandler(own && type == .microphone ? .grant : .deny)
    }

    private func dialog(_ message: String) -> NSAlert {
        let alert = NSAlert()
        alert.alertStyle = .informational
        alert.messageText = "القرار الأكاديمي"
        alert.informativeText = String(message.prefix(1200))
        return alert
    }

    private func present(_ alert: NSAlert, over view: WKWebView, completion: @escaping (NSApplication.ModalResponse) -> Void) {
        if let window = window(for: view) {
            alert.beginSheetModal(for: window, completionHandler: completion)
        } else {
            completion(alert.runModal())
        }
    }
}

// MARK: - Downloads: a save panel, then the file where the person put it

extension MacWebController: WKDownloadDelegate {
    func download(_ download: WKDownload, decideDestinationUsing response: URLResponse, suggestedFilename: String, completionHandler: @escaping (URL?) -> Void) {
        let panel = NSSavePanel()
        panel.nameFieldStringValue = MacWebPolicy.safeFilename(suggestedFilename)
        panel.directoryURL = Self.downloadsFolder
        panel.canCreateDirectories = true
        panel.prompt = "حفظ"
        let key = ObjectIdentifier(download)
        let finish: (NSApplication.ModalResponse) -> Void = { [weak self] answer in
            guard answer == .OK, let url = panel.url else { completionHandler(nil); return }
            // The panel already asked about replacing; WebKit refuses to write over an existing file.
            try? FileManager.default.removeItem(at: url)
            self?.destinations[key] = url
            completionHandler(url)
        }
        if let view = download.webView, let window = window(for: view) {
            panel.beginSheetModal(for: window, completionHandler: finish)
        } else {
            finish(panel.runModal())
        }
    }

    func downloadDidFinish(_ download: WKDownload) {
        guard let url = destinations.removeValue(forKey: ObjectIdentifier(download)) else { return }
        notice = MacNotice(text: "حُفظ «\(url.lastPathComponent)»", file: url)
    }

    func download(_ download: WKDownload, didFailWithError error: Error, resumeData: Data?) {
        // Nothing was chosen in the save panel: the person changed their mind, nothing failed.
        guard destinations.removeValue(forKey: ObjectIdentifier(download)) != nil else { return }
        notice = MacNotice(text: "تعذّر حفظ الملف. \(KitAPI.classify(error).message)", failed: true)
    }
}

// MARK: - window.print()

private final class PrintHandler: NSObject, WKScriptMessageHandler {
    static let name = "nativePrint"
    struct Sender { let view: WKWebView?; let isMainFrame: Bool; let scheme: String; let host: String }
    private let action: @MainActor (Sender) -> Void
    init(action: @escaping @MainActor (Sender) -> Void) { self.action = action }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        let origin = message.frameInfo.securityOrigin
        let sender = Sender(view: message.webView, isMainFrame: message.frameInfo.isMainFrame, scheme: origin.protocol, host: origin.host)
        Task { @MainActor in action(sender) }
    }
}

// MARK: - «ادخل بحسابك»: the sign-in already made in Safari, carried into this window

/// Receives `webkit.messageHandlers.appHandoff.postMessage({challenge})` from the app's own sign-in page,
/// runs the Safari-cookie-sharing `ASWebAuthenticationSession` and reports the result back to the page as an
/// `app-handoff` event. The page itself exchanges the one-time code for a session (PKCE): no credential and
/// no session token ever passes through native code. Same rules as the iOS app (AppHandoffLogic.swift).
final class MacHandoffHandler: NSObject, WKScriptMessageHandler, ASWebAuthenticationPresentationContextProviding {
    private weak var webView: WKWebView?
    private var session: ASWebAuthenticationSession?

    init(webView: WKWebView) {
        self.webView = webView
        super.init()
    }

    func userContentController(_ userContentController: WKUserContentController, didReceive message: WKScriptMessage) {
        guard message.name == AppHandoffLogic.handlerName,
              message.frameInfo.isMainFrame,
              message.webView === webView,
              message.frameInfo.securityOrigin.protocol == "https",
              message.frameInfo.securityOrigin.host == AppHandoffLogic.allowedHost,
              let challenge = AppHandoffLogic.validChallenge(from: message.body),
              let url = AppHandoffLogic.startURL(challenge: challenge) else { return }
        DispatchQueue.main.async { [weak self] in self?.start(url) }
    }

    private func start(_ url: URL) {
        guard session == nil else { return }   // one at a time
        let session = ASWebAuthenticationSession(url: url, callbackURLScheme: AppHandoffLogic.callbackScheme) { [weak self] callbackURL, error in
            DispatchQueue.main.async {
                guard let self else { return }
                self.session = nil
                self.report(AppHandoffLogic.outcome(callbackURL: callbackURL, error: error))
            }
        }
        session.prefersEphemeralWebBrowserSession = false   // share the default browser's cookies
        session.presentationContextProvider = self
        self.session = session
        if !session.start() {
            self.session = nil
            report(.error("failed"))
        }
    }

    private func report(_ outcome: AppHandoffLogic.Outcome) {
        webView?.evaluateJavaScript(AppHandoffLogic.script(for: outcome), completionHandler: nil)
    }

    func presentationAnchor(for session: ASWebAuthenticationSession) -> ASPresentationAnchor {
        webView?.window ?? NSApplication.shared.keyWindow ?? ASPresentationAnchor()
    }
}

// MARK: - SwiftUI hosts

/// The one web view, placed in the window. It is created once and never rebuilt, so its page, its
/// session and its scroll position survive every change of the layout around it.
struct MacWebView: NSViewRepresentable {
    let webView: WKWebView
    /// Hidden while a native screen stands in the page's place: a hidden view takes no clicks and no scrolling.
    var visible = true

    func makeNSView(context: Context) -> NSView {
        let host = NSView()
        attach(to: host)
        host.isHidden = !visible
        return host
    }

    func updateNSView(_ host: NSView, context: Context) {
        if webView.superview !== host { attach(to: host) }
        if host.isHidden == visible { host.isHidden = !visible }
    }

    private func attach(to host: NSView) {
        webView.removeFromSuperview()
        webView.translatesAutoresizingMaskIntoConstraints = false
        host.addSubview(webView)
        NSLayoutConstraint.activate([
            webView.leadingAnchor.constraint(equalTo: host.leadingAnchor),
            webView.trailingAnchor.constraint(equalTo: host.trailingAnchor),
            webView.topAnchor.constraint(equalTo: host.topAnchor),
            webView.bottomAnchor.constraint(equalTo: host.bottomAnchor)
        ])
    }
}
