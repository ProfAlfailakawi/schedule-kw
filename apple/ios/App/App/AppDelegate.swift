import UIKit
import TipKit
import Capacitor

@UIApplicationMain
class AppDelegate: UIResponder, UIApplicationDelegate {

    var window: UIWindow?

    func application(_ application: UIApplication, didFinishLaunchingWithOptions launchOptions: [UIApplication.LaunchOptionsKey: Any]?) -> Bool {
        if #available(iOS 17.0, *) { try? Tips.configure() }
        // Override point for customization after application launch.
        ShellNotifications.registerCategories()
        // The Apple Watch companion, at every launch: the app may have been started in the background only to answer it.
        WatchLink.shared.activate()
        // The lecture card: clears cards left by a forced quit and receives the tokens of cards the server starts.
        LiveLecture.shared.start()
        // The approval and deadline cards: clears duplicates left by a forced quit, and steps aside for a lecture card.
        JadwalMoments.shared.start()
        return true
    }

    // إشعارات النظام (APNs): نمرّر توكن الجهاز إلى إضافة Capacitor Push
    // ليصل إلى الصفحة عبر حدث "registration".
    func application(_ application: UIApplication,
                     didRegisterForRemoteNotificationsWithDeviceToken deviceToken: Data) {
        GlanceSilent.received(deviceToken: deviceToken)
        NotificationCenter.default.post(name: .capacitorDidRegisterForRemoteNotifications,
                                        object: deviceToken)
    }

    func application(_ application: UIApplication,
                     didFailToRegisterForRemoteNotificationsWithError error: Error) {
        NotificationCenter.default.post(name: .capacitorDidFailToRegisterForRemoteNotifications,
                                        object: error)
    }

    // The widgets' silent refresh (iOS 17 to 25): no text, only «ask again».
    func application(_ application: UIApplication, didReceiveRemoteNotification userInfo: [AnyHashable: Any],
                     fetchCompletionHandler completionHandler: @escaping (UIBackgroundFetchResult) -> Void) {
        guard GlanceSilent.isRefresh(userInfo) else { completionHandler(.noData); return }
        Task { completionHandler(await ScheduleGlanceApp.refresh() ? .newData : .noData) }
    }

    func applicationWillResignActive(_ application: UIApplication) {
        // Sent when the application is about to move from active to inactive state. This can occur for certain types of temporary interruptions (such as an incoming phone call or SMS message) or when the user quits the application and it begins the transition to the background state.
        // Use this method to pause ongoing tasks, disable timers, and invalidate graphics rendering callbacks. Games should use this method to pause the game.
    }

    func applicationDidEnterBackground(_ application: UIApplication) {
        // Use this method to release shared resources, save user data, invalidate timers, and store enough application state information to restore your application to its current state in case it is terminated later.
        // If your application supports background execution, this method is called instead of applicationWillTerminate: when the user quits.
    }

    func applicationWillEnterForeground(_ application: UIApplication) {
        // Called as part of the transition from the background to the active state; here you can undo many of the changes made on entering the background.
    }

    func applicationDidBecomeActive(_ application: UIApplication) {
        // Restart any tasks that were paused (or not yet started) while the application was inactive. If the application was previously in the background, optionally refresh the user interface.
    }

    func applicationWillTerminate(_ application: UIApplication) {
        // Called when the application is about to terminate. Save data if appropriate. See also applicationDidEnterBackground:.
    }

    // Menu bar on the Mac and the ⌘ shortcut list on iPad: see ShellMenu.
    override func buildMenu(with builder: UIMenuBuilder) {
        super.buildMenu(with: builder)
        ShellMenu.build(builder)
    }

    @objc func shellOpen(_ sender: UICommand) {
        guard let id = sender.propertyList as? String else { return }
        ShellModel.shared.open(id)
    }

    @objc func shellSearch(_ sender: UICommand) { ShellModel.shared.whenSignedIn { ShellModel.shared.openSearch() } }
    @objc func shellBell(_ sender: UICommand) { ShellModel.shared.openBell() }

    func application(_ application: UIApplication,
                     configurationForConnecting connectingSceneSession: UISceneSession,
                     options: UIScene.ConnectionOptions) -> UISceneConfiguration {
        let config = UISceneConfiguration(name: "Default Configuration",
                                          sessionRole: connectingSceneSession.role)
        config.delegateClass = SceneDelegate.self
        return config
    }
}
