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
