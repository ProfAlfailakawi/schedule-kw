import Foundation
import SwiftUI
import WatchConnectivity
import WatchKit
import WidgetKit

// MARK: - What arrives from the iPhone
//
// Three paths carry the same snapshot: the application context (the latest state), a complication
// transfer (when what the face shows has changed) and the answer to the app's own request when it opens.
// Whatever the path, the newest snapshot is kept in the keychain the complications read, and the
// complications are reloaded when what they show has changed. The watch makes no network calls.

/// Keeps what arrives, from any queue: the newest wins.
enum WatchInbox {
    private static let lock = NSLock()

    /// Keeps `new` when it is newer than the kept snapshot. Returns whether it was kept, and what was kept before.
    static func absorb(_ new: WatchSnapshot) -> (kept: Bool, before: WatchSnapshot?) {
        lock.lock()
        defer { lock.unlock() }
        let before = WatchVault.read()
        guard new.isNewer(than: before), WatchVault.write(new) else { return (false, before) }
        if !new.sameContent(as: before) {
            WidgetCenter.shared.reloadAllTimelines()
            WidgetCenter.shared.invalidateRelevance(ofKind: WatchKinds.day)
        }
        return (true, before)
    }
}

@MainActor
final class WatchReceiver: NSObject, ObservableObject {
    static let shared = WatchReceiver()

    /// The newest snapshot (nil until the first one arrives).
    @Published private(set) var snapshot: WatchSnapshot?
    private var lastAsked: Date = .distantPast

    private override init() {
        snapshot = WatchVault.read()
        super.init()
        #if DEBUG
        // `-WatchSample YES`: a demo day for reviewing the screens and complications on a simulator.
        if UserDefaults.standard.bool(forKey: "WatchSample") {
            let demo = WatchSnapshot.demo(at: Date(), text: .current)
            _ = WatchInbox.absorb(demo)
            snapshot = demo
        }
        #endif
    }

    private var session: WCSession? { WCSession.isSupported() ? WCSession.default : nil }

    func activate() {
        guard let s = session, s.delegate == nil else { return }
        s.delegate = self
        s.activate()
    }

    /// The app is on screen: ask the iPhone for its reading of the day (at most once a minute). The answer is
    /// the iPhone app's stored reading; it is what fills a watch that missed an update, or was just installed.
    func ask() {
        guard let s = session, s.activationState == .activated, s.isReachable,
              Date().timeIntervalSince(lastAsked) > 60 else { return }
        lastAsked = Date()
        s.sendMessage([WatchSnapshot.requestKey: 1], replyHandler: { reply in
            WatchReceiver.receive(reply)
        }, errorHandler: { error in
            NSLog("[Watch] no answer from the iPhone: %@", String(describing: error))
        })
    }

    fileprivate func askIfOnScreen() {
        if WKApplication.shared().applicationState == .active { ask() }
    }

    /// The system woke the app for data from the iPhone: stay until all of it has arrived (ten seconds at most).
    func drain() async {
        activate()
        guard let s = session else { return }
        var tries = 0
        while tries < 50, s.activationState != .activated || s.hasContentPending {
            try? await Task.sleep(nanoseconds: 200_000_000)
            tries += 1
        }
    }

    fileprivate func show(_ new: WatchSnapshot, before: WatchSnapshot?) {
        snapshot = new
        // One light tap when a new day, or a change in it, arrives while the app is on screen. Nothing else makes a sound or a tap.
        if !new.sameContent(as: before), WKApplication.shared().applicationState == .active {
            WKInterfaceDevice.current().play(.click)
        }
    }

    /// Any payload from the iPhone, on WatchConnectivity's own queue.
    nonisolated static func receive(_ payload: [String: Any]) {
        guard let new = WatchSnapshot.from(payload: payload) else { return }
        let result = WatchInbox.absorb(new)
        guard result.kept else { return }
        Task { @MainActor in WatchReceiver.shared.show(new, before: result.before) }
    }
}

extension WatchReceiver: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        WatchReceiver.receive(session.receivedApplicationContext)
        Task { @MainActor in WatchReceiver.shared.askIfOnScreen() }
    }

    nonisolated func session(_ session: WCSession, didReceiveApplicationContext applicationContext: [String: Any]) {
        WatchReceiver.receive(applicationContext)
    }

    /// Complication transfers arrive here.
    nonisolated func session(_ session: WCSession, didReceiveUserInfo userInfo: [String: Any]) {
        WatchReceiver.receive(userInfo)
    }
}
