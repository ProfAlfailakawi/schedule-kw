import Foundation

// MARK: - The week the widgets keep (POST /api/widget/snapshot, src/server/scheduleWidget.ts)
//
// Course codes, rooms, times and department names only: no person, no course name, no grade. The names a
// widget shows come from the briefing this phone already holds, matched by course code.

struct GlanceLecture: Codable, Equatable, Sendable {
    var id: Int
    var code: String
    var room: String
    /// Minutes after Kuwait midnight.
    var start: Int
    var end: Int
    var section: Int
}

struct GlanceSection: Codable, Equatable, Hashable, Sendable {
    var id: Int
    var name: String
}

struct ScheduleGlance: Codable, Equatable, Sendable {
    var english: Bool
    var sections: [GlanceSection]
    /// Sunday first, five teaching days.
    var days: [[GlanceLecture]]
}

enum ScheduleDay {
    /// Lectures are planned ahead, so a day-old reading is still the timetable; after that the widget says how old it is.
    static let oldAfter: TimeInterval = 24 * 60 * 60
    /// Two weeks without a reading: nothing of it is shown as the timetable any more.
    static let expiredAfter: TimeInterval = 14 * 24 * 60 * 60

    static var calendar: Calendar {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        return cal
    }

    /// Sunday = 0 … Saturday = 6.
    static func weekday(_ date: Date) -> Int { calendar.component(.weekday, from: date) - 1 }
    static func minutes(_ date: Date) -> Int {
        let c = calendar.dateComponents([.hour, .minute], from: date)
        return (c.hour ?? 0) * 60 + (c.minute ?? 0)
    }

    /// What a widget may say at `date`.
    struct Face: Equatable {
        /// Today's lectures, with the time of the reading they came from. Nil when signed out.
        var briefing: Briefing?
        /// Nothing here is known to be today's: say «آخر تحديث», never «لا محاضرات».
        var stale: Bool
        /// The reading is more than a day old.
        var old: Bool
        /// The app's own figures (readiness, conflicts) are over a day old and were dropped.
        var figuresAged = false
    }

    /// The newer of the app's own briefing (today only) and the server's week. Without a briefing there is no one
    /// signed in, whatever is left in the drawer. Readiness and conflicts come from the briefing alone, and only
    /// while it is under a day old: a newer week never makes them look newer.
    static func face(briefing: Briefing?, week: ScheduleGlance?, checkedAt: Date?, at date: Date, section: Int? = nil) -> Face {
        guard let briefing else { return Face(briefing: nil, stale: false, old: false) }
        let day = weekday(date)
        let useWeek = week != nil && checkedAt != nil
            && (section != nil || checkedAt! > briefing.updatedAt || !calendar.isDate(briefing.updatedAt, inSameDayAs: date))
        let readAt = useWeek ? checkedAt! : briefing.updatedAt
        let age = date.timeIntervalSince(readAt)
        var out = briefing.today(at: date)
        out.updatedAt = readAt
        let figuresAged = date.timeIntervalSince(briefing.updatedAt) >= oldAfter
        if figuresAged { out.conflicts = nil; out.readiness = nil; out.headline = nil }
        if age >= expiredAfter {
            out.lectures = []
            return Face(briefing: out, stale: true, old: true, figuresAged: figuresAged)
        }
        if useWeek, let week {
            out.lectures = lectures(week, day: day, on: date, names: names(briefing), section: section)
            out.weekend = day > 4
            return Face(briefing: out, stale: false, old: age >= oldAfter, figuresAged: figuresAged)
        }
        let sameDay = calendar.isDate(briefing.updatedAt, inSameDayAs: date)
        if !sameDay && day > 4 { out.weekend = true }
        return Face(briefing: out, stale: !sameDay && day <= 4, old: age >= oldAfter, figuresAged: figuresAged)
    }

    /// Course names this phone already holds, by code.
    static func names(_ briefing: Briefing?) -> [String: String] {
        Dictionary((briefing?.lectures ?? []).filter { !$0.courseCode.isEmpty }.map { ($0.courseCode, $0.courseName) },
                   uniquingKeysWith: { first, _ in first })
    }

    /// One weekday of the week as lectures on `date`'s calendar day.
    static func lectures(_ week: ScheduleGlance, day: Int, on date: Date, names: [String: String] = [:], section: Int? = nil) -> [BriefLecture] {
        guard week.days.indices.contains(day) else { return [] }
        let midnight = calendar.startOfDay(for: date)
        return week.days[day].filter { section == nil || $0.section == section }.map {
            BriefLecture(id: $0.id, courseName: names[$0.code] ?? "", courseCode: $0.code, instructor: "", room: $0.room,
                         start: midnight.addingTimeInterval(TimeInterval($0.start * 60)),
                         end: midnight.addingTimeInterval(TimeInterval($0.end * 60)))
        }.sorted { ($0.start, $0.id) < ($1.start, $1.id) }
    }

    /// The instants a day's timeline needs: every start and end, the needle's quarter hours while there is a day
    /// to move over, the age thresholds and the next midnight.
    static func moments(now: Date, lectures: [BriefLecture], updatedAt: Date?, needle: Bool) -> [Date] {
        var all = lectures.flatMap { [$0.start, $0.end] }
        if needle, let first = lectures.map(\.start).min(), let last = lectures.map(\.end).max() {
            var t = first.addingTimeInterval(-60 * 60)
            while t < last { all.append(t); t = t.addingTimeInterval(30 * 60) }
        }
        if let updatedAt { all += [updatedAt.addingTimeInterval(oldAfter), updatedAt.addingTimeInterval(expiredAfter)] }
        let midnight = calendar.nextDate(after: now, matching: DateComponents(hour: 0, minute: 5), matchingPolicy: .nextTime) ?? now.addingTimeInterval(6 * 3600)
        let later = Set(all.filter { $0 > now && $0 < midnight }).sorted().prefix(46)
        return [now] + later + [midnight]
    }

    /// Smart Stack: the half hour before a lecture, then while it runs.
    static func relevance(_ briefing: Briefing?, at date: Date) -> Float {
        guard let f = briefing?.focus(at: date) else { return 0 }
        if f.running { return 70 }
        return f.lecture.start.timeIntervalSince(date) <= 30 * 60 ? 100 : 10
    }
}
