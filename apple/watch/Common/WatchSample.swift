import Foundation

// MARK: - The gallery's sample day

extension WatchSnapshot {
    /// What the widget gallery shows before the watch has a day of its own: one lecture now, one after it.
    static func sample(at now: Date, text: WatchText) -> WatchSnapshot {
        let zone = TimeZone(identifier: "Asia/Kuwait") ?? .current
        let start = now.addingTimeInterval(25 * 60)
        let items = [
            WatchItem(id: "sample-1", source: "sample-1", title: text.arabic ? "مبادئ البرمجة" : "Programming Basics",
                      code: "CS 101", place: text.arabic ? "قاعة 204" : "Room 204", start: start, end: start.addingTimeInterval(75 * 60)),
            WatchItem(id: "sample-2", source: "sample-2", title: text.arabic ? "الرياضيات المتقطعة" : "Discrete Mathematics",
                      code: "MATH 210", place: text.arabic ? "قاعة 112" : "Room 112",
                      start: start.addingTimeInterval(105 * 60), end: start.addingTimeInterval(180 * 60)),
        ]
        return .make(readAt: now, sentAt: now, zone: zone, term: "", weekend: false, all: items, badge: nil)
    }
}

#if DEBUG
extension WatchSnapshot {
    /// Debug only (launch the watch app with `-WatchSample YES`): a full day for reviewing the screens and the
    /// complications on a simulator without a signed-in iPhone. One lecture over, one soon, two later, two changes.
    static func demo(at now: Date, text: WatchText) -> WatchSnapshot {
        let zone = TimeZone(identifier: "Asia/Kuwait") ?? .current
        let soon = now.addingTimeInterval(25 * 60)
        func lecture(_ n: Int, _ ar: String, _ en: String, _ code: String, _ hall: String, _ start: Date, _ minutes: Double) -> WatchItem {
            WatchItem(id: "demo-\(n)", source: "demo-\(n)", title: text.arabic ? ar : en, code: code,
                      place: text.arabic ? "قاعة \(hall)" : "Room \(hall)", start: start, end: start.addingTimeInterval(minutes * 60))
        }
        let items = [
            lecture(1, "مقدمة في الحوسبة", "Introduction to Computing", "CS 100", "118", soon.addingTimeInterval(-150 * 60), 75),
            lecture(2, "مبادئ البرمجة", "Programming Basics", "CS 101", "204", soon, 75),
            lecture(3, "الرياضيات المتقطعة", "Discrete Mathematics", "MATH 210", "112", soon.addingTimeInterval(105 * 60), 75),
            lecture(4, "قواعد البيانات", "Databases", "IS 230", "301", soon.addingTimeInterval(210 * 60), 75),
        ]
        return .make(readAt: now.addingTimeInterval(-12 * 60), sentAt: now, zone: zone, term: "", weekend: false, all: items,
                     badge: 2, changed: ["demo-3"])
    }
}
#endif
