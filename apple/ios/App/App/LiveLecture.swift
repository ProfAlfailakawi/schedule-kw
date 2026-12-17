import UIKit
import Security
#if canImport(ActivityKit)
import ActivityKit
#endif

/// The lecture card on the Lock Screen: which lecture it follows and what it says. Starting, updating, ending, orphan cleanup,
/// push tokens and retries are LiveActivityKit's. It shows only the course CODE and the room, and starts an hour before the
/// lecture (here, or from the server for a device that registered its plan). No audio, no speech.
@MainActor
final class LiveLecture {
    static let shared = LiveLecture()

    /// The card appears this long before a lecture starts.
    static let startsBefore: TimeInterval = 60 * 60

    private enum Key {
        static let swiped = "live.lecture.swipedKey"
    }
    private var defaults: UserDefaults { .standard }
    private var hostBox: AnyObject?
    private var startRemoved = false

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    private var host: LiveLectureHost {
        if let h = hostBox as? LiveLectureHost { return h }
        let h = LiveLectureHost()
        hostBox = h
        return h
    }
    #endif

    /// The page's own language (it posts it with every plan): the card speaks it, here and on the server.
    var english: Bool {
        get { UserDefaults.standard.bool(forKey: "live.lecture.english") }
        set { UserDefaults.standard.set(newValue, forKey: "live.lecture.english") }
    }

    var deviceID: String { LiveDevice.id }
    var deviceKey: String? { LiveDevice.key }

    func takeKey(_ key: String) {
        guard key.count >= 20, key.count <= 200 else { return }
        LiveDevice.store(key)
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        host.kit.refreshStartRegistration()
        #endif
        Companion.shared.syncLive()
    }

    /// From `didFinishLaunching`: cleans up after a forced quit, and receives tokens of cards the server started.
    func start() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        host.kit.start()
        // Switched off stays off: nothing of an earlier run stays up, and no push-to-start token is left at the server.
        if !Companion.lectureCardOn {
            host.kit.endAll()
            startRemoved = true
            host.kit.removeStartRegistration(extra: ["deviceId": deviceID])
        }
        #endif
    }

    /// The briefing is today's rows as the page read them. `preview` (debug only) ignores the one-hour window.
    func sync(briefing: Briefing?, enabled: Bool, preview: Bool = false) {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        let kit = host.kit
        guard enabled, kit.enabled else {
            kit.endAll()
            // Said once, not at every briefing: the server stops opening cards on this device.
            if !startRemoved { startRemoved = true; kit.removeStartRegistration(extra: ["deviceId": deviceID]) }
            return
        }
        startRemoved = false
        let now = Date()
        // «إخفاء لليوم»: nothing returns to the Lock Screen until the next Kuwait day. «سحب» hides that one lecture only.
        let hiddenToday = LiveDismissal.isHidden(storedDay: defaults.string(forKey: LiveDismissal.key), at: now)
        // A reading from another Kuwait day, or none yet (the stored one is read at launch before the page speaks): the cards on the
        // Lock Screen may be ones the server started or moved on, so this run neither ends nor rewrites them. «إخفاء لليوم» still ends them.
        if !hiddenToday, !LiveSyncTrust.isToday(briefing?.updatedAt, now: now) {
            kit.refreshStartRegistration()
            return
        }
        var desired: (lecture: BriefLecture, running: Bool)?
        if !hiddenToday, let b = briefing, let f = b.focus(at: now), f.running || f.lecture.start.timeIntervalSince(now) <= Self.startsBefore || preview,
           !LiveHide.isHidden(key: f.lecture.key, stored: defaults.string(forKey: Key.swiped)) {
            desired = f
        }
        let plan = LiveReconcile.plan(kit.cards(), desired: desired?.lecture.key)
        for id in plan.forget { kit.unregister(id) }
        // Ending a card on «nothing to show» needs a reading that is young: an old one may not know what the server moved on.
        // «إخفاء لليوم» is the person's own word and always ends.
        let mayEnd = hiddenToday || LiveSyncTrust.isFresh(briefing?.updatedAt, now: now)
        if mayEnd {
            for id in plan.end { kit.end(kit.activity(id)) }
        }
        if let desired, let b = briefing {
            let l = desired.lecture
            let state = b.liveState(for: l, english: english)
            // The card turns from «upcoming» to «running» by its own dates; stale at the start so the view re-reads them, at the end so a finished card never shows 0:00.
            let content = ActivityContent(state: state, staleDate: desired.running ? l.end : l.start, relevanceScore: desired.running ? 100 : 50)
            if let current = kit.activity(plan.keep) {
                // An old reading never overwrites what the server already said on this card (room changed, cancelled).
                if LiveSyncTrust.mayRewrite(existing: current.content.state, derived: state, readAt: b.updatedAt, now: now) {
                    kit.update(current, content: ActivityContent(state: LiveSyncTrust.rewritten(existing: current.content.state, derived: state),
                                                                 staleDate: content.staleDate, relevanceScore: content.relevanceScore))
                }
            } else if mayEnd || plan.end.isEmpty {
                // With the other-key card left up (an old reading could not end it), no second lecture card starts: never two at once offline.
                kit.request(NextLectureAttributes(lecture: l.key), content: content)
            }
        }
        kit.refreshStartRegistration()
        #endif
    }

    /// The signed-out person, or the feature switched off: every card goes now and its token with it.
    func endAll() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        host.kit.endAll()
        #endif
    }

    /// Another person, or nobody: nothing of the last person stays on the Lock Screen or at the server.
    func forget() {
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        host.kit.endAll()
        host.kit.removeStartRegistration(extra: ["deviceId": deviceID])
        #endif
        defaults.removeObject(forKey: Key.swiped)
        LiveDevice.clearKey()
        // The page must ask for a new key at its next plan.
        ShellModel.shared.bridge.webView?.evaluateJavaScript("if(window.__MHLive)window.__MHLive.hasKey=false;", completionHandler: nil)
    }

    /// The card's «إخفاء لليوم»: ends the cards on this device, unregisters their tokens, and tells the server to open no card today.
    /// Waits for the unregistrations, since the app may be running only for this button.
    func hideToday() async {
        defaults.set(LiveDismissal.day(Date()), forKey: LiveDismissal.key)
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *) else { return }
        let kit = host.kit
        var waits: [Task<Void, Never>] = []
        for card in kit.activities { if let wait = kit.end(card) { waits.append(wait) } }
        if let key = deviceKey {
            await kit.outbox.enqueue("/api/live-lecture/pause", ["deviceId": deviceID, "deviceKey": key, "day": LiveDismissal.day(Date())])
            await kit.outbox.flush()
        }
        for wait in waits { await wait.value }
        #endif
    }

    fileprivate func swiped(_ key: String) {
        defaults.set(key, forKey: Key.swiped)
        #if canImport(ActivityKit)
        guard #available(iOS 16.2, *), let deviceKey else { return }
        let body = ["deviceId": deviceID, "deviceKey": deviceKey, "key": key]
        Task { [kit = host.kit] in
            await kit.outbox.enqueue("/api/live-lecture/dismissed", body)
            await kit.outbox.flush()
        }
        #endif
    }

    #if canImport(ActivityKit)
    @available(iOS 16.2, *)
    fileprivate func registrationBody(_ activity: Activity<NextLectureAttributes>, token: String) -> [String: String]? {
        // A card the server started just before the switch went off: it goes, and its token is not registered.
        guard Companion.lectureCardOn else {
            Task { @MainActor in self.host.kit.end(activity) }
            return nil
        }
        guard let deviceKey else { return nil }
        return ["activityId": activity.id, "token": token, "key": activity.attributes.lecture,
                "endSec": String(Int(activity.content.state.end.timeIntervalSince1970)),
                "language": english ? "en" : "ar", "deviceId": deviceID, "deviceKey": deviceKey]
    }

    @available(iOS 16.2, *)
    fileprivate func startBody(token: String) -> [String: String]? {
        guard Companion.lectureCardOn, let deviceKey else { return nil }
        return ["token": token, "deviceId": deviceID, "deviceKey": deviceKey, "language": english ? "en" : "ar",
                "os": String(ProcessInfo.processInfo.operatingSystemVersion.majorVersion)]
    }
    #endif
}

#if canImport(ActivityKit)
/// This app's side of LiveActivityKit: the lecture's key and the bodies its server takes.
@available(iOS 16.2, *)
@MainActor
final class LiveLectureHost: LiveHost {
    typealias Attributes = NextLectureAttributes

    private(set) lazy var kit = LiveCoordinator(
        host: self,
        paths: LivePaths(register: "/api/live-lecture/card", unregister: "/api/live-lecture/card/remove",
                         registerStart: "/api/live-lecture/start-token", removeStart: "/api/live-lecture/start-token/remove",
                         prefix: "live.lecture"),
        transport: LiveTransport(baseURL: KitConfig.current.baseURL))

    func liveKey(_ attributes: NextLectureAttributes) -> String { attributes.lecture }

    func registration(_ activity: Activity<NextLectureAttributes>, token: String) -> [String: String]? {
        LiveLecture.shared.registrationBody(activity, token: token)
    }

    func startRegistration(token: String) -> [String: String]? { LiveLecture.shared.startBody(token: token) }

    func dismissedByPerson(key: String) { LiveLecture.shared.swiped(key) }
}
#endif

/// This install's identity at the server: a random id, and the key the server gave it at its first plan. Plain functions
/// over UserDefaults and the keychain (thread-safe), so the page's start-up script can read them from any context.
enum LiveDevice {
    private static let idKey = "live.lecture.deviceId"
    private static let account = "live-lecture-device-key"

    /// A random id for this install: the server follows one card per device.
    static var id: String {
        if let id = UserDefaults.standard.string(forKey: idKey) { return id }
        let id = UUID().uuidString
        UserDefaults.standard.set(id, forKey: idKey)
        return id
    }

    /// The key authenticates the card's token registrations (the web session is closed after 15 idle minutes, and a push
    /// can launch the app with no page at all). Kept in the keychain.
    static var key: String? { read(account) }

    /// What the page needs before it first asks the server: this install's id, and whether it already holds a key.
    static var pageSeed: String {
        "window.__MHLive={deviceId:\(json(id)),hasKey:\(key == nil ? "false" : "true")};"
    }

    static func store(_ key: String) { write(key, account) }
    static func clearKey() { SecItemDelete(query(account) as CFDictionary) }

    private static func json(_ value: String) -> String {
        guard let data = try? JSONSerialization.data(withJSONObject: [value]), let text = String(data: data, encoding: .utf8) else { return "\"\"" }
        return String(text.dropFirst().dropLast())
    }

    private static func query(_ account: String) -> [String: Any] {
        [kSecClass as String: kSecClassGenericPassword, kSecAttrService as String: "com.dralfailakawi.schedule.live", kSecAttrAccount as String: account]
    }

    private static func read(_ account: String) -> String? {
        var q = query(account)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess, let data = out as? Data else { return nil }
        return String(data: data, encoding: .utf8)
    }

    private static func write(_ value: String, _ account: String) {
        let data = Data(value.utf8)
        if SecItemUpdate(query(account) as CFDictionary, [kSecValueData as String: data] as CFDictionary) == errSecItemNotFound {
            var add = query(account)
            add[kSecValueData as String] = data
            // A push can start the app before the first unlock after a restart: the key must be readable then.
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(add as CFDictionary, nil)
        }
    }
}
