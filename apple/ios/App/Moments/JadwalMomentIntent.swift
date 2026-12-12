import Foundation
#if os(iOS) && canImport(AppIntents)
import AppIntents

// «أخفِ» on a moment card (iOS 17). Compiled into the app and the widget extension: the card names it, and the app runs it.
// Runs in the app's process (a Live Activity intent). It ends that kind's card and remembers the event as hidden; the schedule,
// the approvals and the person's switches are untouched.

@available(iOS 17.0, *)
struct HideJadwalMomentIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "إخفاء بطاقة من شاشة القفل"
    static var description = IntentDescription("يُخفي بطاقة الموافقات أو المواعيد هذه من شاشة القفل. لا يغيّر شيئاً في الجدول.")
    static var isDiscoverable = false

    @Parameter(title: "النوع") var kind: String

    init() { kind = "" }
    init(kind: String) { self.kind = kind }

    func perform() async throws -> some IntentResult {
        #if !SCHEDULE_WIDGETS_EXTENSION
        if #available(iOS 16.2, *) { await JadwalMoments.shared.hide(label: kind) }
        #endif
        return .result()
    }
}
#endif
