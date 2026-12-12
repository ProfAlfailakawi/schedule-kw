import SwiftUI
import WatchKit

// MARK: - What the watch app does when something arrives or a moment comes
//
// The rules are in `WatchEvents` (pure, tested). This file only plays them, once each, through the kit's one function
// (`WatchKitHaptic.fire`: once per event id, never in quiet hours), and asks the system to wake the app for the next call.
//
// What the system allows: a tap needs the app to be running. With the app on screen it always works. In the background the
// app only runs when the system lets it (a background refresh it was asked for, or data from the iPhone), for a few seconds and a
// few times an hour, and whether a tap from there is felt is the system's to decide. So the call before a lecture is made on
// time when the app is open, and as close to its moment as the system allows otherwise; it never repeats (see `WatchEventMemory`).

@MainActor
final class WatchRuntime: ObservableObject {
    static let shared = WatchRuntime()

    /// Bumped each time the Action button (or a shortcut) asks for the next lecture.
    @Published private(set) var nextRequest = 0

    private static let memoryKey = "watch.events.seen"
    /// The background refresh's own name (the app's appRefresh task).
    static let wakeID = "call"

    private init() {}

    private var minutes: Int { WatchCalls.valid(UserDefaults.standard.integer(forKey: WatchCalls.defaultsKey)) }

    func showNextLecture() { nextRequest += 1 }

    /// A snapshot arrived, the app came to the front, or the clock reached a call: make the taps that are due, then plan the next wake.
    func arrived(_ snapshot: WatchSnapshot?, onScreen: Bool, now: Date = Date()) {
        let events = WatchEvents.due(snapshot, now: now, callMinutes: minutes)
        if !events.isEmpty {
            var memory = Self.loadMemory()
            let fresh = memory.take(events, at: now)
            Self.save(memory)
            for e in fresh where e.timed || !onScreen {
                WatchKitHaptic.fire(e.kind, eventID: e.id, at: now, zone: snapshot?.timeZone ?? .current)
            }
        }
        reschedule(snapshot, now: now)
    }

    /// Asks the system to wake the app at the next call's moment.
    func reschedule(_ snapshot: WatchSnapshot?, now: Date = Date()) {
        guard let at = WatchCalls.nextWake(snapshot, now: now, minutes: minutes) else { return }
        WKApplication.shared().scheduleBackgroundRefresh(withPreferredDate: at, userInfo: Self.wakeID as NSString) { _ in }
    }

    /// The system woke the app for the call (a background refresh): the kept snapshot is enough, nothing is fetched.
    func woke() {
        arrived(WatchVault.read(), onScreen: WKApplication.shared().applicationState == .active)
    }

    private static func loadMemory() -> WatchEventMemory {
        UserDefaults.standard.data(forKey: memoryKey).flatMap { try? JSONDecoder().decode(WatchEventMemory.self, from: $0) } ?? WatchEventMemory()
    }

    private static func save(_ memory: WatchEventMemory) {
        if let data = try? JSONEncoder().encode(memory) { UserDefaults.standard.set(data, forKey: memoryKey) }
    }
}
