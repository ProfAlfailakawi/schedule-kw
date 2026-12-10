import Foundation
import WatchConnectivity

// MARK: - The Apple Watch: the same reading of the day the widgets show
//
// What crosses: a `WatchSnapshot` built from the stored briefing (today's lectures: course, code, hall and
// times; no instructor, no account, no cookie, no token) and the «تغييرات الجدول» count the menu shows.
// How it crosses:
//   • the application context: the latest state, kept by the system and handed to the watch app when it
//     next runs (only the newest one is ever delivered);
//   • a complication transfer, only when what the watch's complications would show right now has changed
//     (the first reading of the day, a lecture that moved): it wakes the watch app in the background so
//     the face moves without opening anything. The system allows a limited number of these a day;
//   • an answer to the watch app's own request when it opens, built from the same stored reading.
// The watch makes no network calls. See apple/watch/README.md.

@MainActor
final class WatchLink: NSObject {
    static let shared = WatchLink()

    private static let ledgerKey = "watchChangeLedger"
    private static let badgeKey = "watchChangesBadge"
    /// Set only by `signedOut()` (from `Companion.forget()`), cleared by the next stored reading.
    private static let forgottenKey = "watchAccountForgotten"

    /// What changed in today's lectures between the readings of the day (moved, added, removed).
    private var ledger: WatchChangeLedger
    /// The «تغييرات الجدول» count from the menu; nil when this role has no such screen.
    private var badge: Int?
    private var pending: DispatchWorkItem?

    private override init() {
        let defaults = UserDefaults.standard
        ledger = defaults.data(forKey: Self.ledgerKey).flatMap { try? JSONDecoder().decode(WatchChangeLedger.self, from: $0) }
            ?? WatchChangeLedger()
        badge = defaults.object(forKey: Self.badgeKey) as? Int
        super.init()
    }

    private var session: WCSession? { WCSession.isSupported() ? WCSession.default : nil }

    /// At launch, before anything else: the app may have been started in the background only to answer the watch.
    func activate() {
        guard let s = session, s.delegate == nil else { return }
        s.delegate = self
        s.activate()
    }

    // MARK: What the app tells it

    /// The companion stored a new reading of the day.
    func briefingStored(_ b: Briefing) {
        UserDefaults.standard.removeObject(forKey: Self.forgottenKey)
        ledger.absorb(Self.items(of: b), day: WatchSnapshot.dayKey(b.updatedAt, zone: ScheduleShared.kuwait))
        if let data = try? JSONEncoder().encode(ledger) { UserDefaults.standard.set(data, forKey: Self.ledgerKey) }
        schedulePush()
    }

    /// The menu's «تغييرات الجدول» count (nil: no such screen for this role).
    func changesBadge(_ n: Int?) {
        guard n != badge else { return }
        badge = n
        if let n { UserDefaults.standard.set(n, forKey: Self.badgeKey) } else { UserDefaults.standard.removeObject(forKey: Self.badgeKey) }
        schedulePush()
    }

    /// Signed out, or another account: nothing of the last person stays on the watch either.
    func signedOut() {
        ledger = WatchChangeLedger()
        badge = nil
        UserDefaults.standard.removeObject(forKey: Self.ledgerKey)
        UserDefaults.standard.removeObject(forKey: Self.badgeKey)
        UserDefaults.standard.set(true, forKey: Self.forgottenKey)
        schedulePush()
    }

    // MARK: Building the snapshot

    private static func items(of b: Briefing) -> [WatchItem] {
        b.lectures.map { l in
            WatchItem(id: l.key, source: l.id != 0 ? String(l.id) : l.key, title: l.courseName, code: l.courseCode,
                      place: l.room, start: l.start, end: l.end)
        }
    }

    /// The snapshot for `now`, or nil when there is nothing to say: no reading that can be opened (before the
    /// first unlock after a restart, the keychain is closed) and the app did not forget the account. Only
    /// `Companion.forget()` (through `signedOut()`) makes the watch show «sign in».
    func snapshot(at now: Date) -> WatchSnapshot? {
        let zone = ScheduleShared.kuwait
        let reading = Companion.shared.briefing.map { b -> WatchSnapshot in
            let all = Self.items(of: b)
            let sameDay = ledger.day == WatchSnapshot.dayKey(b.updatedAt, zone: zone)
            return .make(readAt: b.updatedAt, sentAt: now, zone: zone, term: b.termName, weekend: b.weekend, all: all,
                         badge: badge, changed: sameDay ? ledger.changedIDs(in: all) : [], dropped: sameDay ? ledger.dropped.count : 0)
        }
        return WatchSnapshot.outgoing(reading: reading, forgotten: UserDefaults.standard.bool(forKey: Self.forgottenKey),
                                      at: now, zone: zone)
    }

    // MARK: Sending

    /// Several changes in a row (an account switch is a sign-out and a reading) leave as one.
    private func schedulePush() {
        pending?.cancel()
        let work = DispatchWorkItem { [weak self] in self?.push() }
        pending = work
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.5, execute: work)
    }

    private func push() {
        guard let s = session, s.activationState == .activated, s.isPaired, s.isWatchAppInstalled else { return }
        let now = Date()
        guard let next = snapshot(at: now) else { return }   // nothing readable: the watch keeps what it has
        let last = WatchSnapshot.from(payload: s.applicationContext)
        // Nothing new: the same lectures, read earlier the same day. A fresher «last update» is still sent every quarter hour.
        if let last, next.sameContent(as: last), next.readAt.timeIntervalSince(last.readAt) < 15 * 60 { return }
        guard let payload = next.payload else { return }
        do {
            try s.updateApplicationContext(payload)
        } catch {
            NSLog("[Watch] context not sent: %@", String(describing: error))
        }
        if s.isComplicationEnabled, s.remainingComplicationUserInfoTransfers > 0,
           WatchSnapshot.focusChanged(from: last, to: next, at: now) {
            s.transferCurrentComplicationUserInfo(payload)
        }
    }
}

extension WatchLink: WCSessionDelegate {
    nonisolated func session(_ session: WCSession, activationDidCompleteWith activationState: WCSessionActivationState, error: Error?) {
        guard activationState == .activated else { return }
        Task { @MainActor in WatchLink.shared.schedulePush() }
    }

    nonisolated func sessionDidBecomeInactive(_ session: WCSession) {}

    /// Another watch was paired: start again with it.
    nonisolated func sessionDidDeactivate(_ session: WCSession) { session.activate() }

    /// The watch app was installed (or removed), or a complication was put on the face.
    nonisolated func sessionWatchStateDidChange(_ session: WCSession) {
        Task { @MainActor in WatchLink.shared.schedulePush() }
    }

    /// The watch app opened and asks for the day: the answer is the stored reading, never a network call.
    nonisolated func session(_ session: WCSession, didReceiveMessage message: [String: Any],
                             replyHandler: @escaping ([String: Any]) -> Void) {
        guard message[WatchSnapshot.requestKey] != nil else { replyHandler([:]); return }
        Task { @MainActor in
            replyHandler(WatchLink.shared.snapshot(at: Date())?.payload ?? [:])   // empty: no snapshot
        }
    }
}
