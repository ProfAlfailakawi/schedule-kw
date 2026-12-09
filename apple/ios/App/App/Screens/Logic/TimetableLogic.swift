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

    /// The short text beside the Mac menu-bar icon: «حتى 11:45» while a lecture runs, its start time
    /// before the next one, nothing once the day is over (the icon stands alone).
    static func menuBarLine(_ rows: [DashboardData.TodayRow], nowMinutes: Int) -> String? {
        guard let row = current(rows, nowMinutes: nowMinutes) else { return nil }
        switch phase(start: row.startTime, end: row.endTime, nowMinutes: nowMinutes) {
        case .running: return "حتى \(row.endTime)"
        case .upcoming: return row.startTime
        case .done: return nil
        }
    }

    /// One line for Siri and Shortcuts on the Mac: the running or next lecture, its time and room.
    static func nextSentence(_ rows: [DashboardData.TodayRow], nowMinutes: Int) -> String {
        guard let row = current(rows, nowMinutes: nowMinutes) else {
            return rows.isEmpty ? "لا محاضرات اليوم." : "انتهت محاضرات اليوم."
        }
        let name = row.courseName ?? row.courseCode ?? "محاضرة"
        let room = row.roomLabel.isEmpty ? "" : "، \(row.roomLabel)"
        switch phase(start: row.startTime, end: row.endTime, nowMinutes: nowMinutes) {
        case .running(let left): return "الجارية الآن: \(name)\(room)، تنتهي بعد \(spoken(minutes: left))."
        case .upcoming(let left): return "التالية: \(name) الساعة \(row.startTime)\(room)، بعد \(spoken(minutes: left))."
        case .done: return "انتهت محاضرات اليوم."
        }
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

    // MARK: The web home's charts (Dashboard.tsx), read on Kuwait's clock

    /// The twelve teaching hours of the day strip: 08:00 … 19:00.
    static let dayHours = Array(8..<20)

    /// How many of the day's lectures touch each teaching hour (a lecture counts at least half an hour).
    static func hourLoad(_ rows: [DashboardData.TodayRow]) -> [(hour: Int, count: Int)] {
        dayHours.map { hour in
            let from = hour * 60, to = from + 60
            let count = rows.filter { r in
                let s = TimetableLogic.minutes(r.startTime)
                let e = max(s + 30, TimetableLogic.minutes(r.endTime))
                return s < to && e > from
            }.count
            return (hour, count)
        }
    }

    /// The hour column that is «now» (Kuwait minutes), or nil outside the teaching day.
    static func liveHour(nowMinutes: Int) -> Int? {
        guard nowMinutes >= 8 * 60, nowMinutes <= 20 * 60 else { return nil }
        let h = nowMinutes / 60
        return dayHours.contains(h) ? h : nil
    }

    /// «1س 20د» — the web's compact duration.
    static func compactDuration(minutes: Double) -> String {
        let total = max(0, Int(minutes.rounded()))
        let h = total / 60, m = total % 60
        var parts: [String] = []
        if h > 0 { parts.append("\(h)س") }
        if m > 0 || h == 0 { parts.append("\(m)د") }
        return parts.joined(separator: " ")
    }

    /// «الأربعاء 9 ديسمبر» — today's date in Kuwait, Arabic with Latin digits.
    static func dateLabel(_ date: Date = Date()) -> String {
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "ar_KW@numbers=latn")
        f.timeZone = TimeZoneKuwait.zone
        f.dateFormat = "EEEE d MMMM"
        return f.string(from: date)
    }

    /// A health factor's tone as the web colours it: under 30 is bad (a quiet occupancy is calm), 85 and over good.
    static func healthTone(_ value: Int, occupancy: Bool) -> String {
        if value < 30 { return occupancy ? "calm" : "bad" }
        return value >= 85 ? "good" : "mid"
    }

    /// A 0–100 reading, rounded and clamped (the web's `percent`).
    static func percent(_ v: Double?) -> Int? { v.map { min(100, max(0, Int($0.rounded()))) } }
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

// MARK: - Which destinations are native (hybrid parity)

enum NativeRouting {
    /// The web destinations that open a native screen. Every other one is the web page inside the shell —
    /// «الجدول الدراسي» and «تغييرات الجدول» included: the web's workspace and review are far richer.
    ///
    /// Web-first (owner, Dec 9 2026: «كل الويب جميل … التطبيقات تلوث بصري»): every content screen is now the
    /// app's own web page inside the native chrome (tab bar, Duo rail, widgets, Siri, Live Activities).
    /// «الرئيسية» carries «سماء اليوم», the term film, the fingerprint and the live campus; «الفصول» and
    /// «الكليات» read the same on the web with its own toolbar and states. A destination returns here only
    /// when its native screen is shown, side by side, to be more beautiful than the web page.
    static let native: Set<String> = []

    /// The bare destination id when it has a native screen, else nil (the dock's id, or the menu's «page.» one).
    static func nativeDestination(_ id: String?) -> String? {
        guard let id else { return nil }
        let bare = id.hasPrefix("page.") ? String(id.dropFirst(5)) : id
        return native.contains(bare) ? bare : nil
    }
}

// MARK: - Terms (src/utils/termSequence.ts, the rules the web's «الفصول الدراسية» shows)
//
// Day maths in Kuwait: a term's window runs from its first day's midnight in Kuwait to the midnight after
// its last day, and «which term is due now» reads Kuwait's calendar month.

enum TermLogic {
    static let seasons = ["الأول", "الثاني", "الصيفي"]

    /// Latin digits for Arabic-Indic and Persian ones (the web's `toEnglishDigits`).
    static func latinDigits(_ s: String) -> String {
        String(s.unicodeScalars.map { u -> Character in
            switch u.value {
            case 0x0660...0x0669: return Character(String(u.value - 0x0660))
            case 0x06F0...0x06F9: return Character(String(u.value - 0x06F0))
            default: return Character(u)
            }
        })
    }

    /// The two four-digit years of «YYYY/YYYY» (ASCII digits only, as the web's `\d`).
    private static func years(_ name: String) -> (Int, Int)? {
        guard let r = name.range(of: #"([0-9]{4})\s*/\s*([0-9]{4})"#, options: .regularExpression) else { return nil }
        let parts = name[r].components(separatedBy: "/").map { $0.trimmingCharacters(in: .whitespaces) }
        guard parts.count == 2, let a = Int(parts[0]), let b = Int(parts[1]) else { return nil }
        return (a, b)
    }

    static func season(of name: String?) -> String? {
        let text = name ?? ""
        return seasons.first { text.contains($0) }
    }

    /// الأول → الثاني → الصيفي → الأول of the next year; "" when the name does not parse (a wrong guess is worse).
    static func suggestNextName(_ latest: String?) -> String {
        let name = (latest ?? "").trimmingCharacters(in: .whitespacesAndNewlines)
        guard let s = season(of: name), let index = seasons.firstIndex(of: s), let y = years(name) else { return "" }
        var (from, to) = y
        var next = index + 1
        if next >= seasons.count { next = 0; from += 1; to += 1 }
        return "الفصل \(seasons[next]) \(from)/\(to)"
    }

    /// Loose equality for term names (ignores spacing).
    static func sameName(_ a: String?, _ b: String?) -> Bool {
        let norm: (String?) -> String = { ($0 ?? "").components(separatedBy: .whitespacesAndNewlines).joined() }
        return !norm(a).isEmpty && norm(a) == norm(b)
    }

    /// Chronological rank; higher is newer.
    static func chronology(_ t: ScheduleTerm) -> Int {
        let name = t.AdTermName ?? ""
        let latin = latinDigits(name)
        let season = name.contains("الصيفي") ? 2 : name.contains("الثاني") ? 1 : 0
        if let r = latin.range(of: #"[0-9]{4}\s*[/\\\-–—]\s*[0-9]{2,4}"#, options: .regularExpression),
           let y = Int(latin[r].prefix(4)) { return y * 10 + season }
        return t.AdTermId
    }

    static func sortedNewest(_ terms: [ScheduleTerm]) -> [ScheduleTerm] {
        terms.sorted { a, b in
            let ca = chronology(a), cb = chronology(b)
            return ca != cb ? ca > cb : a.AdTermId > b.AdTermId
        }
    }

    // Calendar dates without a zone: computed on UTC days, written yyyy-MM-dd.
    private static let utc: Calendar = { var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!; return c }()
    private static func ymd(_ d: Date) -> String {
        let c = utc.dateComponents([.year, .month, .day], from: d)
        return String(format: "%04d-%02d-%02d", c.year ?? 0, c.month ?? 0, c.day ?? 0)
    }
    private static func utcDate(_ s: String) -> Date? {
        guard s.range(of: #"^[0-9]{4}-[0-9]{2}-[0-9]{2}$"#, options: .regularExpression) != nil else { return nil }
        let p = s.split(separator: "-").compactMap { Int($0) }
        return utc.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    /// The Sunday nearest a date (Wednesday and before go back, Thursday and after go forward).
    static func sundayNearest(year: Int, month: Int, day: Int) -> String {
        guard let at = utc.date(from: DateComponents(year: year, month: month, day: day)) else { return "" }
        let dow = utc.component(.weekday, from: at) - 1
        let shift = dow <= 3 ? -dow : 7 - dow
        return ymd(utc.date(byAdding: .day, value: shift, to: at) ?? at)
    }

    /// The last day of teaching: the Thursday of the last week of a term that starts on a Sunday.
    static func endDate(start: String, weeks: Int) -> String? {
        guard let s = utcDate(start) else { return nil }
        return ymd(utc.date(byAdding: .day, value: (max(1, weeks) - 1) * 7 + 4, to: s) ?? s)
    }

    /// The usual calendar of a term from its name alone (الأول/الثاني 14 weeks, الصيفي 7).
    static func defaultDates(_ name: String?) -> (start: String, weeks: Int, end: String)? {
        guard let s = season(of: name), let y1 = years(name ?? "")?.0 else { return nil }
        let shape: (month: Int, day: Int, weeks: Int, offset: Int) =
            s == "الأول" ? (9, 13, 14, 0) : s == "الثاني" ? (1, 31, 14, 1) : (6, 13, 7, 1)
        let start = sundayNearest(year: y1 + shape.offset, month: shape.month, day: shape.day)
        guard let end = endDate(start: start, weeks: shape.weeks) else { return nil }
        return (start, shape.weeks, end)
    }

    /// The term the server's automatic task creates now (Kuwait's month): from October الثاني Y/Y+1,
    /// January–March الصيفي (Y−1)/Y, from April الأول Y/Y+1.
    static func autoTermDueName(now: Date = Date()) -> String {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZoneKuwait.zone
        let c = cal.dateComponents([.year, .month], from: now)
        let year = c.year ?? 2000, month = c.month ?? 1
        if month >= 10 { return "الفصل الثاني \(year)/\(year + 1)" }
        if month <= 3 { return "الفصل الصيفي \(year - 1)/\(year)" }
        return "الفصل الأول \(year)/\(year + 1)"
    }

    struct Window: Equatable { let from: Date; let to: Date; let declared: Bool }

    private static func kuwaitMidnight(_ ymdString: String) -> Date? {
        guard utcDate(ymdString) != nil else { return nil }
        let p = ymdString.split(separator: "-").compactMap { Int($0) }
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZoneKuwait.zone
        return cal.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    /// What the coordinator entered (start + weeks) first, then the usual calendar, then nothing.
    static func window(_ t: ScheduleTerm) -> Window? {
        func make(_ start: String, _ weeks: Int, _ declared: Bool) -> Window? {
            guard let end = endDate(start: start, weeks: weeks), let from = kuwaitMidnight(start), let last = kuwaitMidnight(end) else { return nil }
            return Window(from: from, to: last.addingTimeInterval(86_400), declared: declared)
        }
        let start = t.AdTermStart ?? "", weeks = t.AdTermWeeks ?? 0
        if weeks > 0, utcDate(start) != nil { return make(start, weeks, true) }
        if let d = defaultDates(t.AdTermName) { return make(d.start, d.weeks, false) }
        return nil
    }

    static func hasEnded(_ t: ScheduleTerm, now: Date = Date()) -> Bool { window(t).map { now >= $0.to } ?? false }
    static func isRunning(_ t: ScheduleTerm, now: Date = Date()) -> Bool { window(t).map { now >= $0.from && now < $0.to } ?? false }

    /// The operational «current» term — the web's `currentTermId`, rule for rule.
    static func currentTermId(_ terms: [ScheduleTerm], now: Date = Date()) -> Int {
        let ordered = sortedNewest(terms)
        let declaredOpen = ordered.filter { $0.AdTermClosed == false }
        if let running = declaredOpen.first(where: { isRunning($0, now: now) }) { return running.AdTermId }
        if let oldest = declaredOpen.sorted(by: { a, b in
            let ca = chronology(a), cb = chronology(b)
            return ca != cb ? ca < cb : a.AdTermId < b.AdTermId
        }).first { return oldest.AdTermId }
        let ascending = Array(ordered.reversed())
        let lastClosed = ascending.lastIndex { $0.AdTermClosed == true } ?? -1
        let pool = ascending[(lastClosed + 1)...].filter { $0.AdTermClosed != true }
        if let started = pool.reversed().first(where: { window($0).map { $0.from <= now } ?? false }) { return started.AdTermId }
        let next = lastClosed >= 0 ? pool.first : pool.last
        return next?.AdTermId ?? 0
    }

    enum Status: String { case closed, current, ended, open }

    static func status(_ t: ScheduleTerm, in terms: [ScheduleTerm], now: Date = Date()) -> Status {
        if t.AdTermClosed == true { return .closed }
        if t.AdTermId == currentTermId(terms, now: now) { return .current }
        if hasEnded(t, now: now) { return .ended }
        return .open
    }

    static func pill(_ s: Status) -> String {
        switch s { case .closed, .ended: return "منتهٍ"; case .current: return "جارٍ"; case .open: return "غير منتهٍ" }
    }

    static func line(_ s: Status) -> String {
        switch s {
        case .closed: return "فصل منتهٍ · للقراءة والتقارير"
        case .current: return "الفصل الجاري · مرجع الجداول"
        case .ended: return "انقضى تاريخ نهايته · منتهٍ تلقائياً"
        case .open: return "فصل غير منتهٍ · جاهز للتخطيط"
        }
    }

    /// The calendar a term reads: what was entered, else the usual one (flagged as a guess).
    static func calendar(_ t: ScheduleTerm) -> (start: String, end: String, weeks: Int, guess: Bool)? {
        if let s = t.AdTermStart, let w = t.AdTermWeeks, w > 0, let e = endDate(start: s, weeks: w) { return (s, e, w, false) }
        if let d = defaultDates(t.AdTermName) { return (d.start, d.end, d.weeks, true) }
        return nil
    }
}

// MARK: - A term being created or edited (what the native editor sends: the web's rule)

struct TermDraft: Identifiable {
    let id: Int?
    var name = ""
    var hasStart = false
    var start = Date()
    var weeks = 14
    /// Whether a length is sent at all. Only the stepper or the usual calendar of a parsed name sets it, so a
    /// new term with an unparsed name, or a saved term with a start but no weeks, never gets an invented 14.
    var hasWeeks = false
    var closed = false
    /// The name was proposed after this term («اقتُرح تلقائياً بعد …»); nil when typed or edited.
    var suggestedAfter: String?
    /// The dates follow the name until the person touches them (الصيفي takes 7 weeks, not 14).
    var datesTouched = false

    init() { id = nil }
    /// A new term: the next one in sequence after the newest, with the usual calendar — the web's one-click case.
    init(suggestedAfter newest: ScheduleTerm?) {
        id = nil
        let suggestion = TermLogic.suggestNextName(newest?.AdTermName)
        name = suggestion
        if !suggestion.isEmpty { suggestedAfter = newest?.AdTermName }
        applyDefaultDates()
    }
    init(_ t: ScheduleTerm) {
        id = t.id; name = t.name; closed = t.AdTermClosed == true
        if let d = ChangesLogic.parseISODate(t.AdTermStart) { hasStart = true; start = d }
        hasWeeks = (t.AdTermWeeks ?? 0) > 0
        weeks = t.AdTermWeeks ?? 14
        datesTouched = true
    }

    mutating func applyDefaultDates() {
        guard let d = TermLogic.defaultDates(name), let date = ChangesLogic.parseISODate(d.start) else { return }
        hasStart = true; start = date; weeks = d.weeks; hasWeeks = true
    }

    /// «ينتهي التدريس يوم …» — the last Thursday, from the start and the weeks.
    var endLine: String {
        guard hasStart else { return "بدون تاريخ بداية، التقويم المُشترَك يقدّر الفصل — ويعلن ذلك للمشترك." }
        guard hasWeeks, let end = TermLogic.endDate(start: ChangesLogic.isoDate(start), weeks: weeks) else {
            return "حدّد عدد الأسابيع ليُحسب آخر يوم في الفصل."
        }
        return "ينتهي التدريس يوم \u{2066}\(end)\u{2069} — التقويم المُشترَك يبدأ وينتهي بهذين التاريخين بالضبط."
    }

    var body: [String: Any] {
        var b: [String: Any] = ["AdTermName": name.trimmingCharacters(in: .whitespacesAndNewlines)]
        if hasWeeks { b["AdTermWeeks"] = weeks }
        if hasStart { b["AdTermStart"] = ChangesLogic.isoDate(start) }
        // Creating a future term never announces it as ended; editing writes the state explicitly.
        if id != nil || closed { b["AdTermClosed"] = closed }
        return b
    }
}


/// iPhone Duo closed: the system sets the tab bar down the side, and the selected web tab then shows its
/// top capsule (`WebTabRail` in NativeShell.swift). Only positive evidence counts: a bar that is shown,
/// in a window, with a real size, and taller than it is wide. A hidden, detached, zero-sized or wide bar
/// is never "on the side", so an unknown state keeps the ordinary iPhone page (no extra band).
enum TabsSide {
    static func onSide(visible: Bool, inWindow: Bool, width: Double, height: Double) -> Bool {
        visible && inWindow && width > 0 && height > 0 && height > width
    }

    /// While the rail bar is shown the web view starts below it, never under it: a transparent bar still takes
    /// every tap across its frame. Hidden bar = the slot keeps the edges it asked for (unchanged).
    static func ignoresTop(requested: Bool, railShown: Bool) -> Bool { requested && !railShown }

    /// The one rule for `html[data-duo-rail]`: set only while the rail bar is shown, the web view sits in a
    /// top-level web tab (not «المزيد», split, the bare signed-out root or a native screen's web layer), and the
    /// person is signed in. Anything else clears it.
    static func railAttribute(barShown: Bool, webInRailedTab: Bool, signedIn: Bool) -> Bool {
        barShown && webInRailedTab && signedIn
    }

    /// The page's own hook (`html[data-duo-rail="1"]`): its CSS drops the Duo top-safe padding under it,
    /// so the gap below the bar is not doubled.
    static func railScript(_ shown: Bool) -> String {
        shown ? "document.documentElement.setAttribute('data-duo-rail','1')"
              : "document.documentElement.removeAttribute('data-duo-rail')"
    }
}
