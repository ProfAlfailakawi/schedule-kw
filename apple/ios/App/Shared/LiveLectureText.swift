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
    /// Scheduled end of the preceding lecture, only for a short gap.
    var previousEnd: Date?

    enum Change: String, Codable { case room, cancelled }

    init(courseCode: String, room: String, start: Date, end: Date, after: Int, english: Bool = false, changed: Change? = nil, previousEnd: Date? = nil) {
        self.courseCode = courseCode
        self.room = room
        self.start = start
        self.end = end
        self.after = after
        self.english = english
        self.changed = changed
        self.previousEnd = previousEnd
    }

    func isBetweenLectures(at now: Date) -> Bool {
        guard changed != .cancelled, let previousEnd, previousEnd <= now, now < start,
              start.timeIntervalSince(previousEnd) > 0, start.timeIntervalSince(previousEnd) <= 30 * 60 else { return false }
        return true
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
            let heading = isBetweenLectures(at: now)
                ? (english ? "Between lectures" : "بين المحاضرتين")
                : (english ? "Next lecture" : "المحاضرة التالية")
            parts = [heading, code, place, moved,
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
    func liveState(after: Int, english: Bool = false, previousEnd: Date? = nil) -> LiveLectureState {
        LiveLectureState(courseCode: courseCode, room: room, start: start, end: end, after: after, english: english, previousEnd: previousEnd)
    }
}

extension Briefing {
    func liveState(for lecture: BriefLecture, english: Bool) -> LiveLectureState {
        let previous = lectures.filter { $0.end < lecture.start && $0.end > $0.start }.map(\.end).max()
        let shortGap = previous.flatMap { lecture.start.timeIntervalSince($0) <= 30 * 60 ? $0 : nil }
        return lecture.liveState(after: lectures.filter { $0.start > lecture.start }.count, english: english, previousEnd: shortGap)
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

/// What the app may do to the cards from the briefing it has stored. That briefing is read from disk at launch and can be
/// yesterday's, or hours old, while the server has since moved the card on (a changed room, a cancelled lecture, a card it started).
/// A reading from another Kuwait day (or none yet) leaves the cards alone; an old reading from today never rewrites a card the
/// server may have changed.
enum LiveSyncTrust {
    /// A reading this young is what the page just showed the person, so it may rewrite or end the card.
    static let freshFor: TimeInterval = 10 * 60
    /// A reading's time is the phone's own `Date()` when it was taken, not the page's clock. It can only be ahead of «now» if the phone's
    /// clock was set back since (or the stored time is bad): up to this far ahead counts as now.
    static let maxSkew: TimeInterval = 5 * 60

    /// The reading's time, never later than now. A time further ahead than `maxSkew` is a wrong clock or a bad payload: nil, and
    /// the reading is trusted for nothing.
    static func clamped(_ readAt: Date?, now: Date) -> Date? {
        guard let readAt else { return nil }
        if readAt > now.addingTimeInterval(maxSkew) { return nil }
        return min(readAt, now)
    }

    /// Only a reading taken on today's Kuwait day may start, end or rewrite anything.
    static func isToday(_ readAt: Date?, now: Date) -> Bool {
        guard let readAt = clamped(readAt, now: now) else { return false }
        return LiveDismissal.day(readAt) == LiveDismissal.day(now)
    }

    /// The reading is young enough to say «there is nothing to show» and end a card on it.
    static func isFresh(_ readAt: Date?, now: Date) -> Bool {
        guard let readAt = clamped(readAt, now: now) else { return false }
        return now.timeIntervalSince(readAt) <= freshFor
    }

    /// Rewrite the card that is already showing this lecture? Yes when the reading is fresh. An older reading only refreshes
    /// the card when it says what the card already says (the stale date and the count after it move on) and the card carries no
    /// «changed» notice; if the server changed the room or cancelled, the card keeps what the server said.
    static func mayRewrite(existing: LiveLectureState, derived: LiveLectureState, readAt: Date, now: Date) -> Bool {
        if isFresh(readAt, now: now) { return true }
        return existing.changed == nil && existing.courseCode == derived.courseCode && existing.room == derived.room
            && existing.start == derived.start && existing.end == derived.end
    }

    /// What a rewrite writes: the reading's state, with the server's «room changed» notice kept while it is the same lecture. A fresh
    /// reading shows the new room, but it does not know the person has not yet seen that the room changed. «Cancelled» is not kept:
    /// a lecture the reading still lists as going ahead was reinstated, and the card must not stay cancelled.
    static func rewritten(existing: LiveLectureState, derived: LiveLectureState) -> LiveLectureState {
        guard existing.changed == .room, derived.changed == nil, existing.courseCode == derived.courseCode,
              existing.start == derived.start, existing.end == derived.end else { return derived }
        var kept = derived
        kept.changed = existing.changed
        return kept
    }
}
