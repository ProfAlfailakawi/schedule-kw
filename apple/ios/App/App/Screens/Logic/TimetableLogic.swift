import Foundation

// MARK: - Timetable maths (pure: no UI, no network; tested)

enum TimetableLogic {
    /// Sunday … Thursday, as the timetable's five columns.
    static let dayNames = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس"]

    /// "08:30" → 510. Anything unreadable is 0.
    static func minutes(_ hhmm: String) -> Int {
        let parts = hhmm.split(separator: ":")
        guard parts.count >= 2, let h = Int(parts[0].filter(\.isNumber)), let m = Int(parts[1].filter(\.isNumber)) else { return 0 }
        return h * 60 + m
    }

    static func clock(_ minutes: Int) -> String {
        String(format: "%02d:%02d", (minutes / 60) % 24, minutes % 60)
    }

    static func range(_ row: ScheduleRow) -> String { "\(row.start) – \(row.end)" }

    // MARK: Conflicts

    enum Conflict: String, Hashable { case instructor, room }

    /// Two appointments clash when they share a day and their times overlap (touching ends are fine).
    static func overlaps(_ a: ScheduleRow, _ b: ScheduleRow) -> Bool {
        guard a.id != b.id, !Set(a.days).isDisjoint(with: b.days) else { return false }
        return minutes(a.start) < minutes(b.end) && minutes(b.start) < minutes(a.end)
    }

    /// For each appointment that clashes: with what (the same instructor, the same room).
    static func conflicts(in rows: [ScheduleRow]) -> [Int: Set<Conflict>] {
        var result: [Int: Set<Conflict>] = [:]
        let ordered = rows.sorted { minutes($0.start) < minutes($1.start) }
        for i in ordered.indices {
            for j in ordered.indices where j > i {
                if minutes(ordered[j].start) >= minutes(ordered[i].end) { break }
                let a = ordered[i], b = ordered[j]
                guard overlaps(a, b) else { continue }
                if let x = a.AdInstructorId, x == b.AdInstructorId {
                    result[a.id, default: []].insert(.instructor); result[b.id, default: []].insert(.instructor)
                }
                if !a.roomKey.isEmpty, a.roomKey == b.roomKey {
                    result[a.id, default: []].insert(.room); result[b.id, default: []].insert(.room)
                }
            }
        }
        return result
    }

    // MARK: Filtering

    /// Normalises for a forgiving Arabic search: no diacritics, أإآ→ا, ى→ي, ة→ه, case-folded.
    static func fold(_ s: String) -> String {
        var t = s.applyingTransform(.stripDiacritics, reverse: false) ?? s
        t = t.replacingOccurrences(of: "\u{0640}", with: "")
        for (a, b) in [("أ", "ا"), ("إ", "ا"), ("آ", "ا"), ("ى", "ي"), ("ة", "ه")] { t = t.replacingOccurrences(of: a, with: b) }
        return t.lowercased().trimmingCharacters(in: .whitespacesAndNewlines)
    }

    static func filter(_ rows: [ScheduleRow], query: String, instructorId: Int?, day: Int?,
                       instructorName: (Int?) -> String, courseCode: (Int?) -> String) -> [ScheduleRow] {
        let q = fold(query)
        return rows.filter { row in
            if let instructorId, row.AdInstructorId != instructorId { return false }
            if let day, !row.days.contains(day) { return false }
            guard !q.isEmpty else { return true }
            let hay = [row.courseName ?? "", instructorName(row.AdInstructorId), courseCode(row.AdCourseId), row.sectionCode ?? "", row.roomLabel]
            return hay.contains { fold($0).contains(q) }
        }
    }

    // MARK: Grouping

    struct DayGroup: Identifiable { let day: Int; let rows: [ScheduleRow]; var id: Int { day } }

    /// A multi-day appointment appears under each of its days; days without any are left out.
    static func byDay(_ rows: [ScheduleRow]) -> [DayGroup] {
        (0..<5).compactMap { day in
            let list = rows.filter { $0.days.contains(day) }.sorted { (minutes($0.start), $0.id) < (minutes($1.start), $1.id) }
            return list.isEmpty ? nil : DayGroup(day: day, rows: list)
        }
    }

    struct RoomGroup: Identifiable {
        let key: String
        let label: String
        let rows: [ScheduleRow]
        /// Teaching minutes in the week (a lecture on two days counts twice).
        let weeklyMinutes: Int
        var id: String { key }
    }

    static func byRoom(_ rows: [ScheduleRow]) -> [RoomGroup] {
        let withRoom = rows.filter { !$0.roomKey.isEmpty }
        return Dictionary(grouping: withRoom, by: { $0.roomKey }).map { key, list in
            let sorted = list.sorted { (minutes($0.start), $0.id) < (minutes($1.start), $1.id) }
            let weekly = list.reduce(0) { $0 + max(0, minutes($1.end) - minutes($1.start)) * $1.days.count }
            return RoomGroup(key: key, label: sorted.first?.roomLabel ?? key, rows: sorted, weeklyMinutes: weekly)
        }
        .sorted { $0.label.localizedStandardCompare($1.label) == .orderedAscending }
    }

    // MARK: Week grid

    struct Placed: Identifiable {
        let row: ScheduleRow
        let lane: Int
        let lanes: Int
        var id: Int { row.id }
    }

    /// Side-by-side lanes for one day's appointments, so overlapping ones do not hide each other.
    static func place(_ rows: [ScheduleRow]) -> [Placed] {
        let sorted = rows.sorted { (minutes($0.start), $0.id) < (minutes($1.start), $1.id) }
        var clusters: [[ScheduleRow]] = []
        var clusterEnd = -1
        for row in sorted {
            if minutes(row.start) >= clusterEnd || clusters.isEmpty { clusters.append([row]); clusterEnd = minutes(row.end) }
            else { clusters[clusters.count - 1].append(row); clusterEnd = max(clusterEnd, minutes(row.end)) }
        }
        var out: [Placed] = []
        for cluster in clusters {
            var laneEnds: [Int] = []
            var assigned: [(ScheduleRow, Int)] = []
            for row in cluster {
                if let lane = laneEnds.firstIndex(where: { $0 <= minutes(row.start) }) { laneEnds[lane] = minutes(row.end); assigned.append((row, lane)) }
                else { laneEnds.append(minutes(row.end)); assigned.append((row, laneEnds.count - 1)) }
            }
            out += assigned.map { Placed(row: $0.0, lane: $0.1, lanes: laneEnds.count) }
        }
        return out
    }

    /// Whole hours that frame the week grid (8–16 when empty).
    static func hourSpan(_ rows: [ScheduleRow]) -> ClosedRange<Int> {
        guard !rows.isEmpty else { return 8...16 }
        let lo = rows.map { minutes($0.start) }.min()! / 60
        let hi = (rows.map { minutes($0.end) }.max()! + 59) / 60
        return lo...max(hi, lo + 1)
    }

    // MARK: Kuwait clock

    static let kuwait = TimeZone(identifier: "Asia/Kuwait") ?? TimeZone(secondsFromGMT: 3 * 3600)!

    /// 0 = Sunday … 6 = Saturday, and minutes since midnight, in Kuwait.
    static func kuwaitClock(_ date: Date) -> (weekday: Int, minutes: Int) {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = kuwait
        let c = cal.dateComponents([.weekday, .hour, .minute], from: date)
        return (((c.weekday ?? 1) - 1), (c.hour ?? 0) * 60 + (c.minute ?? 0))
    }

    /// The calendar day in Kuwait as «yyyy-MM-dd»: what a day's reading (today's lectures) belongs to.
    static func kuwaitDay(_ date: Date) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = kuwait
        let c = cal.dateComponents([.year, .month, .day], from: date)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }

    /// Friday and Saturday are not teaching days.
    static func isWeekend(_ weekday: Int) -> Bool { weekday == 5 || weekday == 6 }
}

// MARK: - Home screen maths

enum HomeLogic {
    enum Phase: Equatable {
        case upcoming(minutesLeft: Int)
        case running(minutesLeft: Int)
        case done
    }

    static func phase(start: String, end: String, nowMinutes: Int) -> Phase {
        let s = TimetableLogic.minutes(start), e = TimetableLogic.minutes(end)
        if nowMinutes < s { return .upcoming(minutesLeft: s - nowMinutes) }
        if nowMinutes < e { return .running(minutesLeft: e - nowMinutes) }
        return .done
    }

    /// The lecture that is running, else the next one; nil when the day is over.
    static func current(_ rows: [DashboardData.TodayRow], nowMinutes: Int) -> DashboardData.TodayRow? {
        let sorted = rows.sorted { TimetableLogic.minutes($0.startTime) < TimetableLogic.minutes($1.startTime) }
        return sorted.first { TimetableLogic.minutes($0.endTime) > nowMinutes }
    }

    /// «بعد ساعة و٢٥ دقيقة» style, in Arabic.
    static func spoken(minutes m: Int) -> String {
        if m <= 0 { return "الآن" }
        if m < 60 { return m == 1 ? "دقيقة" : m == 2 ? "دقيقتان" : m <= 10 ? "\(m) دقائق" : "\(m) دقيقة" }
        let h = m / 60, r = m % 60
        let hours = h == 1 ? "ساعة" : h == 2 ? "ساعتان" : "\(h) ساعات"
        return r == 0 ? hours : "\(hours) و\(r) دقيقة"
    }

    /// A number's direction against the previous term: nil when there is nothing to compare.
    static func delta(_ now: Int, _ before: Int?) -> Int? {
        guard let before, before > 0 else { return nil }
        return now - before
    }

    /// Peak room occupancy as a tone (a full house is a warning, not a celebration).
    static func occupancyTone(_ pct: Int) -> String { pct >= 90 ? "warning" : "ok" }
}

// MARK: - Changes (approvals) maths

enum ChangesLogic {
    /// Order the web inbox uses is the server's; these are the names and meaning of each state.
    static func statusLabel(_ status: String) -> String {
        switch status {
        case "submitted": return "عند التسجيل"
        case "returned": return "مُرجَع بملاحظات"
        case "accepted": return "معتمد"
        case "draft": return "لم يُسلَّم"
        default: return status
        }
    }

    enum Tone { case waiting, attention, done, neutral }
    static func tone(_ status: String) -> Tone {
        switch status {
        case "submitted": return .waiting
        case "returned": return .attention
        case "accepted": return .done
        default: return .neutral
        }
    }

    /// «متبقٍ ٣ أيام» / «انقضى الموعد».
    static func deadlineText(_ d: ApprovalDeadline?) -> String? {
        guard let d, let raw = d.effective else { return nil }
        let effective = "\u{2066}\(raw)\u{2069}"  // keep the ISO date left-to-right inside Arabic text
        guard let days = d.daysLeft else { return "موعد التسليم \(effective)" }
        if d.past == true || days < 0 { return "انقضى موعد التسليم \(effective)" }
        if days == 0 { return "آخر يوم للتسليم" }
        return "متبقٍ \(days) \(days <= 10 ? (days == 1 ? "يوم" : days == 2 ? "يومان" : "أيام") : "يوماً") — \(effective)"
    }

    /// The registrar's decision buttons, from the same rules the web screen uses.
    struct Decisions: Equatable { var canAccept: Bool; var canReturn: Bool; var reason: String? }

    static func decisions(me: ScheduleMe, detail: ApprovalDetail) -> Decisions {
        guard me.role?.canReview == true else { return Decisions(canAccept: false, canReturn: false, reason: nil) }
        if detail.lockReason != nil && detail.approval.status != "submitted" && detail.approval.status != "accepted" {
            return Decisions(canAccept: false, canReturn: false, reason: detail.lockReason)
        }
        let status = detail.approval.status
        let blocking = detail.blockingConflicts ?? 0
        let notes = detail.openRegistrarNotes ?? 0
        let acceptable = status == "submitted"
        let returnable = status == "submitted" || status == "accepted"
        return Decisions(
            canAccept: acceptable && blocking == 0,
            canReturn: returnable && notes > 0,
            reason: acceptable && blocking > 0 ? "فيه \(blocking) مانع اعتماد: أرجِعه للقسم لمعالجته."
                : (returnable && notes == 0 ? "لا ملاحظات مكتوبة بعد، فلا إرجاع." : nil))
    }

    /// What the decision sends back with it, so a stale view is refused by the server (R6).
    static func expectation(_ detail: ApprovalDetail) -> [String: Any] {
        var body: [String: Any] = ["expectedRound": detail.approval.currentRound, "expectedStatus": detail.approval.status]
        if let n = detail.rowCount { body["expectedRowCount"] = n }
        return body
    }

    /// The term the changes screen opens on: the newest one that has started and is not closed
    /// (the web's «الفصل الجاري»); else the newest of all.
    static func defaultTerm(_ terms: [ScheduleTerm], now: Date = Date()) -> ScheduleTerm? {
        let newest = terms.sorted { $0.AdTermId > $1.AdTermId }
        let today = isoDate(now)
        return newest.first { $0.AdTermClosed != true && ($0.AdTermStart ?? "9999") <= today } ?? newest.first
    }

    /// `yyyy-MM-dd` as the server wants it for a deadline or an extension.
    static func isoDate(_ date: Date) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZoneKuwait.zone; f.dateFormat = "yyyy-MM-dd"
        return f.string(from: date)
    }

    static func parseISODate(_ s: String?) -> Date? {
        guard let s, s.count >= 10 else { return nil }
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = TimeZoneKuwait.zone; f.dateFormat = "yyyy-MM-dd"
        return f.date(from: String(s.prefix(10)))
    }
}

enum TimeZoneKuwait { static let zone = TimeZone(identifier: "Asia/Kuwait") ?? TimeZone(secondsFromGMT: 3 * 3600)! }
