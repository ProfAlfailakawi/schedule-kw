import AppIntents

// MARK: - The Action button: open the next lecture
//
// A shortcut action the person can give to the Apple Watch Ultra's Action button (Settings, Action Button, Shortcut). It opens the app on
// today's page, where the lecture running now or the next one is first. It says nothing aloud and returns no dialog.

struct OpenNextLectureIntent: AppIntent {
    static let title: LocalizedStringResource = "OpenNextLecture"
    static let description = IntentDescription("OpenNextLectureDescription")
    static let openAppWhenRun = true

    @MainActor
    func perform() async throws -> some IntentResult {
        WatchRuntime.shared.showNextLecture()
        return .result()
    }
}

/// Offers the intent to the system on its own (phase 10), so the person finds it under the Action button and Siri without
/// building a shortcut first.
struct ScheduleWatchShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: OpenNextLectureIntent(), phrases: ["افتح المحاضرة القادمة في \(.applicationName)", "Open the next lecture in \(.applicationName)"],
                    shortTitle: "OpenNextLecture", systemImageName: "calendar")
    }
}
