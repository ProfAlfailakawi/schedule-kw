import UIKit
import SwiftUI
import Capacitor
import CoreSpotlight

/// Hands a validated Universal Link to the web view. A link that arrives before the
/// web view exists (cold launch) waits in `pending` until the view controller is ready.
enum AppLinkRouter {
    static var pending: URL?
    static var open: ((URL) -> Void)?

    static func route(_ url: URL) {
        if let open { open(url) } else { pending = url }
    }
}

class SceneDelegate: UIResponder, UIWindowSceneDelegate {
    var window: UIWindow?

    func scene(_ scene: UIScene, willConnectTo session: UISceneSession, options connectionOptions: UIScene.ConnectionOptions) {
        guard let windowScene = scene as? UIWindowScene else { return }

        window = UIWindow(windowScene: windowScene)
        // SwiftUI shell (tab bar / sidebar) around the single Capacitor web view.
        #if DEBUG
        // Debug-only: `-NativePreview <screen>` shows one native screen against a local demo server (see NativePreview.swift).
        if let screen = UserDefaults.standard.string(forKey: "NativePreview"), !screen.isEmpty {
            window?.rootViewController = UIHostingController(rootView: NativePreviewRoot(screen: screen))
        } else if UserDefaults.standard.bool(forKey: "NativeShellOff") {
            window?.rootViewController = MainViewController()
        } else {
            window?.rootViewController = ShellHostingController()
        }
        #else
        window?.rootViewController = ShellHostingController()
        #endif
        window?.makeKeyAndVisible()

        if let url = connectionOptions.userActivities.lazy.compactMap({ AppLinkLogic.destination(for: $0) }).first {
            AppLinkRouter.route(url)
        }
        // Cold start from a widget, Spotlight or a shortcut: the shell opens it once the page is signed in.
        for context in connectionOptions.urlContexts { _ = NativeEntry.open(context.url) }
        for activity in connectionOptions.userActivities { _ = NativeEntry.continueActivity(activity) }
        if let item = connectionOptions.shortcutItem { _ = NativeEntry.handle(shortcut: item) }

        SceneDelegateProxy.shared.scene(scene, willConnectTo: session, options: connectionOptions)
    }

    func windowScene(_ windowScene: UIWindowScene, performActionFor shortcutItem: UIApplicationShortcutItem, completionHandler: @escaping (Bool) -> Void) {
        completionHandler(NativeEntry.handle(shortcut: shortcutItem))
    }

    func scene(_ scene: UIScene, openURLContexts URLContexts: Set<UIOpenURLContext>) {
        // schedulekw://open/<screen> (widgets, Live Activity) is the shell's own; every other URL goes on as before.
        let others = URLContexts.filter { !NativeEntry.open($0.url) }
        if !others.isEmpty { SceneDelegateProxy.shared.scene(scene, openURLContexts: others) }
    }

    func scene(_ scene: UIScene, continue userActivity: NSUserActivity) {
        if NativeEntry.continueActivity(userActivity) { return }
        if let url = AppLinkLogic.destination(for: userActivity) { AppLinkRouter.route(url) }
        SceneDelegateProxy.shared.scene(scene, continue: userActivity)
    }

    func sceneDidBecomeActive(_ scene: UIScene) {
        Companion.shared.becameActive()
    }
}

/// Entries that belong to the native shell: widget and Live Activity links, Spotlight results.
enum NativeEntry {
    static let scheme = "schedulekw"
    static let shortcutType = "shell.open"

    /// A Home Screen quick action: opens its destination once the page is signed in (only the destination id is carried).
    @MainActor
    static func handle(shortcut: UIApplicationShortcutItem) -> Bool {
        guard shortcut.type == shortcutType, let id = shortcut.userInfo?["id"] as? String, !id.isEmpty else { return false }
        ShellModel.shared.open(id)
        return true
    }

    @MainActor
    static func open(_ url: URL) -> Bool {
        guard url.scheme == scheme else { return false }
        let id = url.pathComponents.dropFirst().first ?? url.host ?? ""
        if !id.isEmpty, id != "open" { ShellModel.shared.open(id) }
        return true
    }

    @MainActor
    static func continueActivity(_ activity: NSUserActivity) -> Bool {
        _ = ScheduleNative.session   // the app's address and name are set before a continued page is checked
        // A Spotlight result: «shell:<destination>» (the screens) or «<kind>:<id>» (a course or a room).
        if let id = KitSpotlight.routeID(from: activity) { ShellModel.shared.open(id); return true }
        if activity.activityType == CSSearchableItemActionType,
           let id = activity.userInfo?[CSSearchableItemActivityIdentifier] as? String {
            return SpotlightIndex.open(id)
        }
        // «افتح على الآيفون» from the Apple Watch: a short route name, opened as the web's own destination.
        if activity.activityType == WatchRoutes.activityType(bundleID: Bundle.main.bundleIdentifier ?? ""),
           let route = activity.userInfo?[WatchRoutes.routeKey] as? String {
            if let id = WatchRoutes.destination(for: route) { ShellModel.shared.open(id) }
            return true
        }
        // The page the person was on, continued from their other device (Handoff).
        return ShellContinuity.shared.continueActivity(activity)
    }
}
