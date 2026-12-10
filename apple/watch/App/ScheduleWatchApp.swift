import SwiftUI

// MARK: - SCHEDULE on Apple Watch
//
// A companion of the iPhone app: today's lectures as the iPhone app last read them, the next one first.
// It has no sign-in of its own and no network calls; the iPhone hands it the day (WatchLink.swift there,
// WatchReceiver.swift here). See apple/watch/README.md.

@main
struct ScheduleWatchApp: App {
    init() {
        WatchReceiver.shared.activate()
    }

    var body: some Scene {
        WindowGroup {
            TodayView()
        }
        // The system wakes the app in the background when the iPhone sends something (a complication transfer).
        .backgroundTask(.watchConnectivity) {
            await WatchReceiver.shared.drain()
        }
    }
}
