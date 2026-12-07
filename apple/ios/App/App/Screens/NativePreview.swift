import SwiftUI

#if DEBUG
// MARK: - Debug-only: one native screen on its own, against a local demo server
//
// Launch with:  -NativePreview home|timetable|changes|terms|colleges|notifications|search
//               -KitBaseURL http://localhost:<port>   (localhost only)
//               -PreviewRole <demo role>              (optional: dean, registrarHead, departmentHead …)
// The app signs in to the demo sandbox itself (`POST /api/auth/demo`): no real account, no real data.
// Not compiled into release builds.

struct NativePreviewRoot: View {
    let screen: String
    @State private var ready = false
    @State private var failure: String?

    var body: some View {
        Group {
            if ready { content }
            else if let failure { Text(failure).padding() }
            else { ProgressView() }
        }
        .tint(Color("ShellAccent"))
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
        .task { await signIn() }
    }

    @ViewBuilder private var content: some View {
        let model = ShellModel.shared
        switch screen {
        case "notifications": NativeNotificationsSheet(model: model)
        case "search": NativeSearchSheet(model: model)
        default:
            if let kind = NativeScreenKind(rawValue: screen) { NativeScreens.view(kind, model: model, openWeb: {}) }
            else { Text("unknown screen \(screen)") }
        }
    }

    private func signIn() async {
        let session = ScheduleNative.session
        do {
            try await session.api.sendIgnoringBody("POST", "/api/auth/demo", json: [:])
            if let role = UserDefaults.standard.string(forKey: "PreviewRole"), !role.isEmpty {
                try await session.api.sendIgnoringBody("POST", "/api/demo/role", json: ["role": role])
            }
            await session.refreshIdentity()
            await ScheduleNative.me.load(force: true)
            ready = true
        } catch { failure = "sign-in failed: \(error)" }
    }
}
#endif
