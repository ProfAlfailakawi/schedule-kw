import Foundation
#if canImport(WidgetKit)
import WidgetKit
import SwiftUI
#endif

extension GlanceSource where Reading == ScheduleGlance {
    /// The one source the app and its widgets share: the same keychain group as the briefing, no App Group.
    static var schedule: GlanceSource<ScheduleGlance> {
        GlanceSource(vault: GlanceVault(service: "com.dralfailakawi.schedule.glance", accessGroup: ScheduleShared.accessGroup),
                     baseURL: URL(string: "https://schedule-kw.com")!, path: "/api/widget")
    }
}

/// One request for all of a device's widgets: the system rebuilds their timelines together, so an answer under two
/// minutes old serves the others. A push arrives later than that and asks again.
actor ScheduleRefresh {
    static let shared = ScheduleRefresh()
    static let reuse: TimeInterval = 2 * 60
    /// The next ordinary reading. Lectures are kept on the phone and changes are pushed, so seldom is enough.
    static func next(now: Date, failed: Bool) -> Date { now.addingTimeInterval(failed ? 60 * 60 : 6 * 60 * 60) }

    private var last: (key: String, at: Date, answer: GlanceAnswer<ScheduleGlance>)?
    private var running: Task<GlanceAnswer<ScheduleGlance>?, Never>?

    func refresh() async -> GlanceAnswer<ScheduleGlance>? {
        if let running { return await running.value }
        let source = GlanceSource<ScheduleGlance>.schedule
        guard let key = source.vault.text(.key) else { return nil }
        if let last, last.key == key, Date().timeIntervalSince(last.at) < Self.reuse { return last.answer }
        let task = Task { await source.refresh() }
        running = task
        let answer = await task.value
        running = nil
        if let answer { last = (key, Date(), answer) }
        return answer
    }
}

#if canImport(WidgetKit)
/// iOS 26 and later: the system hands the widgets their own push token; the next reading carries it to the server.
@available(iOS 26.0, *)
struct ScheduleWidgetPush: WidgetPushHandler {
    func pushTokenDidChange(_ pushInfo: WidgetPushInfo, widgets: [WidgetInfo]) {
        GlancePush.changed(pushInfo, source: GlanceSource<ScheduleGlance>.schedule)
    }
}

extension WidgetConfiguration {
    func schedulePush() -> some WidgetConfiguration {
        if #available(iOS 26.0, *) { return pushHandler(ScheduleWidgetPush.self) }
        return self
    }
}
#endif
