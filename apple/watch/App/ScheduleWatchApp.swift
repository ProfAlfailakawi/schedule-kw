import SwiftUI

// MARK: - SCHEDULE on Apple Watch
//
// A companion of the iPhone app: today's lectures as the iPhone app last read them, the next one first.
// It has no sign-in of its own and no network calls; the iPhone hands it the day (WatchLink.swift there,
// the kit's WatchReceiver). See apple/watch/README.md.

@main
struct ScheduleWatchApp: App {
    init() {
        WatchKitConfig.relevanceKinds = [WatchKinds.day]
        #if DEBUG
        // `-WatchSample YES`: a demo day for reviewing the screens and complications on a simulator.
        WatchKitConfig.debugSeed = {
            UserDefaults.standard.bool(forKey: "WatchSample") ? WatchSnapshot.demo(at: Date(), text: .current) : nil
        }
        #endif
        WatchReceiver.shared.activate()
    }

    var body: some Scene {
        WindowGroup {
            TodayView()
        }
        // The system wakes the app in the background when the iPhone sends something (a complication transfer).
        .backgroundTask(.watchConnectivity) {
            await WatchReceiver.shared.drain()
            await WatchRuntime.shared.woke()
        }
        // The call before a lecture: the system wakes the app at (about) the moment it asked for.
        .backgroundTask(.appRefresh(WatchRuntime.wakeID)) {
            await WatchRuntime.shared.woke()
        }
    }
}
