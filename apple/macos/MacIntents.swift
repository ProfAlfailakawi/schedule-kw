import AppIntents
import AppKit
import SwiftUI

// MARK: - Siri, Shortcuts and Spotlight on the Mac
//
// The same three actions as the iPhone: today's timetable, the next lecture, and the schedule changes.
// The two «افتح» intents bring the window forward on that section; «المحاضرة التالية» answers silently
// with a line (no spoken dialog) from the same reading the menu-bar extra shows. Nothing is decided here.

/// The sidebar ids the intents open (the web's own menu ids, as on the iPhone).
enum IntentRoute {
    static let timetable = "schedules"
    static let changes = "scheduleChanges"
}

@MainActor
private enum MacIntentWindow {
    /// The app is already in front for a foreground intent; open the section once the shell knows the role.
    static func show(_ id: String) {
        NSApplication.shared.activate(ignoringOtherApps: true)
        if ShellModel.shared.signedIn { ShellModel.shared.open(id) }
    }
}

struct MacOpenTodayScheduleIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح جدول اليوم"
    static var description = IntentDescription("يفتح شاشة جدول اليوم في SCHEDULE.")
    @available(macOS, introduced: 13.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(macOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        await MacIntentWindow.show(IntentRoute.timetable)
        return .result()
    }
}

struct MacOpenScheduleChangesIntent: AppIntent {
    static var title: LocalizedStringResource = "افتح تغييرات الجدول"
    static var description = IntentDescription("تفتح شاشة تغييرات الجدول والموافقات إن كانت صفتك تتيحها.")
    @available(macOS, introduced: 13.0, deprecated: 26.0, message: "supportedModes")
    static var openAppWhenRun: Bool = true
    @available(macOS 26.0, *)
    static var supportedModes: IntentModes { .foreground(.immediate) }

    func perform() async throws -> some IntentResult {
        await MacIntentWindow.show(IntentRoute.changes)
        return .result()
    }
}

struct MacNextLectureIntent: AppIntent {
    static var title: LocalizedStringResource = "المحاضرة التالية"
    static var description = IntentDescription("المحاضرة الجارية أو التالية اليوم كما تعرضها SCHEDULE في شريط القوائم.")
    /// Names a course and a room: not answered while the Mac is locked.
    static var authenticationPolicy: IntentAuthenticationPolicy = .requiresAuthentication

    /// Silent: returns the line as a value; nothing is spoken.
    func perform() async throws -> some IntentResult & ReturnsValue<String> {
        let line: String = await MainActor.run {
            guard MacToday.shared.signedIn else { return "افتح SCHEDULE وادخل بحسابك أولاً." }
            return ""
        }
        if !line.isEmpty { return .result(value: line) }
        await MacToday.shared.load()
        let answer: String = await MainActor.run {
            let today = MacToday.shared
            guard let data = today.data else { return "تعذّرت قراءة اليوم الآن." }
            if data.weekend == true { return "عطلة نهاية الأسبوع." }
            return HomeLogic.nextSentence(today.rows, nowMinutes: TimetableLogic.kuwaitClock(Date()).minutes)
        }
        return .result(value: answer)
    }
}

struct MacScheduleShortcuts: AppShortcutsProvider {
    static var appShortcuts: [AppShortcut] {
        AppShortcut(intent: MacOpenTodayScheduleIntent(), phrases: [
            "Open today's timetable in \(.applicationName)",
            "Open my timetable in \(.applicationName)",
        ], shortTitle: "افتح جدول اليوم", systemImageName: "calendar")
        AppShortcut(intent: MacNextLectureIntent(), phrases: [
            "My next lecture in \(.applicationName)",
            "Next lecture in \(.applicationName)",
        ], shortTitle: "محاضرتي القادمة", systemImageName: "clock")
        AppShortcut(intent: MacOpenScheduleChangesIntent(), phrases: [
            "Open schedule changes in \(.applicationName)",
            "Open approvals in \(.applicationName)",
        ], shortTitle: "تغييرات الجدول", systemImageName: "arrow.triangle.2.circlepath")
    }
}
