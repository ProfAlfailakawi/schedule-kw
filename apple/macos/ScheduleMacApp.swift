import AppKit
import SwiftUI
import WebKit

@MainActor
final class ScheduleWebModel: NSObject, ObservableObject, WKNavigationDelegate, WKUIDelegate {
    static let homeURL = URL(string: "https://schedule-kw.com")!

    @Published private(set) var isLoading = true
    @Published private(set) var canGoBack = false
    @Published private(set) var canGoForward = false
    @Published private(set) var failed = false
    @Published var showsNativeSchedule = false

    let webView: WKWebView

    override init() {
        let configuration = WKWebViewConfiguration()
        #if DEBUG
        configuration.websiteDataStore = .nonPersistent()
        #else
        configuration.websiteDataStore = .default()
        #endif
        webView = WKWebView(frame: .zero, configuration: configuration)
        super.init()
        webView.navigationDelegate = self
        webView.uiDelegate = self
        webView.allowsBackForwardNavigationGestures = true
        webView.setValue(false, forKey: "drawsBackground")
        loadHome()
    }

    func loadHome() {
        failed = false
        webView.load(URLRequest(url: Self.homeURL))
    }

    func reload() { webView.reload() }
    func back() { if webView.canGoBack { webView.goBack() } }
    func forward() { if webView.canGoForward { webView.goForward() } }

    func openDeepLink(_ url: URL) {
        guard url.scheme == "schedulekw" else { return }
        let destination = url.pathComponents.dropFirst().first ?? ""
        if destination == "schedules" {
            showsNativeSchedule = true
        } else {
            showsNativeSchedule = false
            loadHome()
        }
    }

    func continueActivity(_ activity: NSUserActivity) {
        guard activity.activityType == "com.dralfailakawi.schedule.browsing",
              let safeURL = safeHandoffURL(activity.webpageURL) else { return }
        showsNativeSchedule = false
        webView.load(URLRequest(url: safeURL))
    }

    func webView(_ webView: WKWebView, didStartProvisionalNavigation navigation: WKNavigation!) {
        isLoading = true
        failed = false
        updateHistory()
    }

    func webView(_ webView: WKWebView, didFinish navigation: WKNavigation!) {
        isLoading = false
        failed = false
        updateHistory()
    }

    func webView(_ webView: WKWebView, didFailProvisionalNavigation navigation: WKNavigation!, withError error: Error) {
        isLoading = false
        failed = true
        updateHistory()
    }

    func webView(_ webView: WKWebView, didFail navigation: WKNavigation!, withError error: Error) {
        isLoading = false
        failed = true
        updateHistory()
    }

    func webView(_ webView: WKWebView, decidePolicyFor action: WKNavigationAction, decisionHandler: @escaping (WKNavigationActionPolicy) -> Void) {
        guard let url = action.request.url else { decisionHandler(.cancel); return }
        if action.targetFrame == nil, url.scheme == "https", Self.isInAppHost(url.host) {
            webView.load(action.request)
            decisionHandler(.cancel)
            return
        }
        if url.scheme == "https", Self.isInAppHost(url.host) {
            decisionHandler(.allow)
            return
        }
        if url.scheme == "mailto" || url.scheme == "tel" {
            NSWorkspace.shared.open(url)
        } else if url.scheme == "https" {
            NSWorkspace.shared.open(url)
        }
        decisionHandler(.cancel)
    }

    func webView(_ webView: WKWebView, createWebViewWith configuration: WKWebViewConfiguration, for action: WKNavigationAction, windowFeatures: WKWindowFeatures) -> WKWebView? {
        nil
    }

    private func updateHistory() {
        canGoBack = webView.canGoBack
        canGoForward = webView.canGoForward
    }

    private static func isInAppHost(_ host: String?) -> Bool {
        guard let host = host?.lowercased() else { return false }
        return host == "schedule-kw.com"
            || host.hasSuffix(".schedule-kw.com")
    }

    private func safeHandoffURL(_ url: URL?) -> URL? {
        guard let url, var components = URLComponents(url: url, resolvingAgainstBaseURL: false),
              components.scheme == "https", components.host == Self.homeURL.host,
              components.user == nil, components.password == nil, components.query == nil else { return nil }
        let blocked = ["token", "secret", "password", "/share/", "/s/", "/board"]
        guard !blocked.contains(where: { components.path.localizedCaseInsensitiveContains($0) }) else { return nil }
        if let fragment = components.fragment {
            guard fragment.count <= 80,
                  fragment.range(of: #"^[A-Za-z0-9/_.\-]+$"#, options: .regularExpression) != nil,
                  !blocked.contains(where: { fragment.localizedCaseInsensitiveContains($0) }) else { return nil }
        }
        components.port = nil
        return components.url
    }
}

@main
struct ScheduleMacApp: App {
    @StateObject private var browser = ScheduleWebModel()

    var body: some Scene {
        WindowGroup {
            ScheduleMacWindow(browser: browser)
                .frame(minWidth: 960, minHeight: 640)
                .background(Color(nsColor: .windowBackgroundColor))
                .onOpenURL { browser.openDeepLink($0) }
                .onContinueUserActivity("com.dralfailakawi.schedule.browsing") { browser.continueActivity($0) }
        }
        .defaultSize(width: 1320, height: 860)
        .commands {
            CommandMenu("التنقّل") {
                Button("الرئيسية") { browser.loadHome() }
                    .keyboardShortcut("0", modifiers: .command)
                Button("السابق") { browser.back() }
                    .keyboardShortcut("[", modifiers: .command)
                Button("التالي") { browser.forward() }
                    .keyboardShortcut("]", modifiers: .command)
                Divider()
                Button("إعادة التحميل") { browser.reload() }
                    .keyboardShortcut("r", modifiers: .command)
            }
        }
    }
}

private struct ScheduleMacWindow: View {
    @ObservedObject var browser: ScheduleWebModel
    @StateObject private var schedule: MacScheduleWorkspaceModel
    private let green = Color(red: 0.12, green: 0.34, blue: 0.29)

    init(browser: ScheduleWebModel) {
        self.browser = browser
        _schedule = StateObject(wrappedValue: MacScheduleWorkspaceModel(webView: browser.webView))
    }

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 12) {
                Image(systemName: "calendar.badge.clock")
                    .font(.system(size: 19, weight: .semibold))
                    .foregroundStyle(green)
                    .frame(width: 40, height: 40)
                    .background(green.opacity(0.10), in: RoundedRectangle(cornerRadius: 12, style: .continuous))

                VStack(alignment: .leading, spacing: 2) {
                    Text("القرار الأكاديمي")
                        .font(.system(size: 14, weight: .semibold))
                    Text("SCHEDULE")
                        .font(.system(size: 10, weight: .medium, design: .rounded))
                        .tracking(1.2)
                        .foregroundStyle(.secondary)
                }

                Spacer(minLength: 24)

                Button {
                    browser.showsNativeSchedule = false
                } label: {
                    Label("الموقع", systemImage: "globe")
                }
                .buttonStyle(.bordered)
                .background(!browser.showsNativeSchedule ? green.opacity(0.10) : .clear, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                .tint(green)

                Button {
                    browser.showsNativeSchedule = true
                    Task { await schedule.refresh() }
                } label: {
                    Label("جدولي", systemImage: "calendar.day.timeline.left")
                }
                .buttonStyle(.bordered)
                .background(browser.showsNativeSchedule ? green.opacity(0.10) : .clear, in: RoundedRectangle(cornerRadius: 8, style: .continuous))
                .tint(green)

                if browser.isLoading && !browser.showsNativeSchedule {
                    ProgressView().controlSize(.small).accessibilityLabel("جارٍ تحميل الجدول")
                }

                Button {
                    if browser.showsNativeSchedule { Task { await schedule.refresh() } }
                    else { browser.back() }
                } label: { Image(systemName: browser.showsNativeSchedule ? "arrow.clockwise" : "chevron.right") }
                    .disabled(!browser.showsNativeSchedule && !browser.canGoBack)
                    .help("السابق")
                Button(action: browser.forward) { Image(systemName: "chevron.left") }
                    .disabled(!browser.canGoForward)
                    .help("التالي")
                Button(action: browser.reload) { Image(systemName: "arrow.clockwise") }
                    .help("إعادة التحميل")
                Button {
                    browser.showsNativeSchedule = false
                    browser.loadHome()
                } label: { Image(systemName: "house") }
                    .help("الرئيسية")
            }
            .buttonStyle(.bordered)
            .controlSize(.regular)
            .padding(.horizontal, 22)
            .padding(.vertical, 14)
            .background(.regularMaterial)

            Rectangle().fill(green.opacity(0.16)).frame(height: 1)

            ZStack {
                if browser.showsNativeSchedule {
                    MacScheduleDataView(model: schedule)
                } else {
                    ScheduleWebView(webView: browser.webView)
                        .opacity(browser.failed ? 0 : 1)
                }

                if browser.failed && !browser.showsNativeSchedule {
                    VStack(spacing: 14) {
                        Image(systemName: "wifi.exclamationmark")
                            .font(.system(size: 34, weight: .medium))
                            .foregroundStyle(green)
                        Text("تعذّر الاتصال")
                            .font(.system(size: 20, weight: .semibold))
                        Text("تحقق من اتصال الإنترنت ثم حاول مرة أخرى.")
                            .foregroundStyle(.secondary)
                        Button("إعادة المحاولة", action: browser.loadHome)
                            .buttonStyle(.borderedProminent)
                            .tint(green)
                    }
                    .frame(maxWidth: .infinity, maxHeight: .infinity)
                    .background(Color(nsColor: .windowBackgroundColor))
                }
            }
        }
        .environment(\.layoutDirection, .rightToLeft)
    }
}

private struct ScheduleWebView: NSViewRepresentable {
    let webView: WKWebView
    func makeNSView(context: Context) -> WKWebView { webView }
    func updateNSView(_ nsView: WKWebView, context: Context) {}
}
