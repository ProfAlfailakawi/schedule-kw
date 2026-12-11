import Foundation
#if canImport(ActivityKit) && os(iOS)
import ActivityKit
#endif

// MARK: - The lecture card on the Lock Screen: what it carries and what it says
//
// The same state is built here (from the briefing) and by the server (apple/NativeTests/Fixtures/live-lecture-contract.json
// is written by the server's test and decoded by a Swift test, so a field changed on one side breaks the other's test).
//
// Privacy: only the course CODE and the room are shown, both marked sensitive in the views. No course name, no
// instructor, no term, no grade: the card says where to go and when, nothing about the academic record.

struct LiveLectureState: Codable, Hashable {
    var courseCode: String
    var room: String
    var start: Date
    var end: Date
    /// How many lectures come after this one today.
    var after: Int
    var english: Bool
    /// What the server noticed since the person last looked.
    var changed: Change?

    enum Change: String, Codable { case room, cancelled }

    init(courseCode: String, room: String, start: Date, end: Date, after: Int, english: Bool = false, changed: Change? = nil) {
        self.courseCode = courseCode
        self.room = room
        self.start = start
        self.end = end
        self.after = after
        self.english = english
        self.changed = changed
    }
}

extension LiveLectureState {
    enum Mode: Equatable { case upcoming, running, ended, cancelled }

    /// By the two dates, so the card turns from «upcoming» to «running» and then «ended» by itself, without the app or a push.
    func mode(at now: Date) -> Mode {
        if changed == .cancelled { return .cancelled }
        if now >= end { return .ended }
        return now >= start ? .running : .upcoming
    }

    /// Minutes left in a running lecture, or until an upcoming one starts (rounded up, never below 1 while it counts).
    func minutes(at now: Date) -> Int {
        switch mode(at: now) {
        case .upcoming: return max(1, Int((start.timeIntervalSince(now) / 60).rounded(.up)))
        case .running: return max(1, Int((end.timeIntervalSince(now) / 60).rounded(.up)))
        default: return 0
        }
    }

    /// 0...1 through a running lecture.
    func progress(at now: Date) -> Double {
        let span = end.timeIntervalSince(start)
        guard span > 0 else { return 0 }
        return min(1, max(0, now.timeIntervalSince(start) / span))
    }

    /// The whole card as one sentence for VoiceOver, in the card's own language. Latin digits, no names.
    func spoken(at now: Date = Date()) -> String {
        let place = room.isEmpty ? "" : (english ? "room \(room)" : "القاعة \(room)")
        let code = courseCode.isEmpty ? "" : courseCode
        let moved = changed == .room ? (english ? "The room changed" : "تغيّرت القاعة") : ""
        let clock = { (d: Date) in ArabicText.clock(d) }
        var parts: [String] = []
        switch mode(at: now) {
        case .cancelled:
            parts = [english ? "Lecture cancelled" : "أُلغيت المحاضرة", code]
        case .ended:
            parts = [english ? "Lecture ended" : "انتهت المحاضرة", code]
        case .running:
            let left = minutes(at: now)
            parts = [english ? "Running now" : "جارية الآن", code, place, moved,
                     english ? "\(left) minutes left, until \(clock(end))" : "باقي \(left) دقيقة، حتى \(clock(end))"]
        case .upcoming:
            let left = minutes(at: now)
            parts = [english ? "Next lecture" : "المحاضرة التالية", code, place, moved,
                     english ? "starts in \(left) minutes, at \(clock(start))" : "تبدأ بعد \(left) دقيقة، الساعة \(clock(start))"]
        }
        if after > 0, mode(at: now) != .cancelled {
            parts.append(english ? "\(after) more today" : "وبعدها \(ArabicText.lectures(after)) اليوم")
        }
        let kept = parts.map { $0.trimmingCharacters(in: .whitespaces) }.filter { !$0.isEmpty }
        return kept.joined(separator: english ? ". " : "، ")
    }
}

extension BriefLecture {
    /// What the Lock Screen card carries for this lecture: the code and the room, nothing else.
    func liveState(after: Int, english: Bool = false) -> LiveLectureState {
        LiveLectureState(courseCode: courseCode, room: room, start: start, end: end, after: after, english: english)
    }
}

#if canImport(ActivityKit) && os(iOS)
@available(iOS 16.1, *)
struct NextLectureAttributes: ActivityAttributes {
    typealias ContentState = LiveLectureState
    /// The lecture's key (`BriefLecture.key`): one card per lecture, and what the server follows.
    var lecture: String
}
#endif
