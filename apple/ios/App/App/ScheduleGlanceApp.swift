import Foundation
import WebKit
import WidgetKit

/// The app's half of the widgets' reading: a key for this device while someone is signed in, gone when they leave.
@MainActor
enum ScheduleGlanceApp {
    private static let enrollment = GlanceEnrollment<ScheduleGlance>(source: .schedule, prefix: "schedule")

    /// `account` is "userId:role:seat" as the page says it; it stays on this phone.
    static func sync(account: String, demo: Bool) {
        guard !account.isEmpty, !demo, let web = ShellModel.shared.bridge.webView else {
            if demo { forget() }
            return
        }
        // A key that outlived a reinstall belongs to whoever was here before: it goes before anyone enrolls.
        if UserDefaults.standard.string(forKey: "schedule.glance.owner") == nil { GlanceSource<ScheduleGlance>.schedule.forget() }
        let host = GlanceSource<ScheduleGlance>.schedule.baseURL.host ?? ""
        web.configuration.websiteDataStore.httpCookieStore.getAllCookies { cookies in
            let header = cookies.filter { host == $0.domain || host.hasSuffix($0.domain.hasPrefix(".") ? $0.domain : "." + $0.domain) }
                .map { "\($0.name)=\($0.value)" }.joined(separator: "; ")
            guard !header.isEmpty else { return }
            var proof = ["deviceId": LiveDevice.id, "language": "ar"]
            if let token = GlanceSilent.deviceToken { proof["device"] = token }
            Task {
                if await enrollment.enroll(owner: account, proof: proof, headers: ["Cookie": header]) {
                    _ = await GlanceSource<ScheduleGlance>.schedule.refresh()
                    WidgetCenter.shared.reloadAllTimelines()
                }
            }
        }
    }

    static func forget() {
        Task {
            await enrollment.withdraw()
            WidgetCenter.shared.reloadAllTimelines()
        }
    }

    /// The server's silent refresh (iOS 17 to 25).
    static func refresh() async -> Bool {
        let answer = await GlanceSource<ScheduleGlance>.schedule.refresh()
        guard let answer, answer != .failed else { return false }
        WidgetCenter.shared.reloadAllTimelines()
        return true
    }
}
