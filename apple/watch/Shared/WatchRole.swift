import Foundation

// MARK: - Roles on the wrist: who the person is, what the iPhone may say about it, and how it crosses
//
// The kit's snapshot is generic (a day of timed items). SCHEDULE adds to it, without touching the kit:
//
//  • the person's ROLE, from the account the iPhone app already reads (the same ten roles the web has);
//  • a handful of FACTS about that role's work (the days left to deliver the schedule, where the approval
//    stands, how many files wait for a signature, «سلّم 14 من 22», «مقبول 8 من 12»), reduced to counts,
//    words and dates by the iPhone from the approvals inbox it already reads. No department, college,
//    person, phone, address or amount ever goes into one;
//  • the first lecture of TOMORROW (a time, never a name or a hall), for every role.
//
// The facts ride in `WatchSnapshot.items` as marker items (`source == "wr"`) that sit at the beginning of
// time (1970), so they are never "today": the kit's focus, timeline, relevance and complication rules see
// only real lectures. The watch reads them back with `snapshot.extras`.
//
// ROOMS: the owner's rule is that a professor-type role never sees a room on the wrist. The iPhone builds
// every snapshot through `WatchRoleBuilder.snapshot`, which blanks every hall unless the role is on the
// short list of staff roles that really use this app (`WatchRoles.roomRoleIDs`). It is a list of who MAY,
// not of who may not: an unknown, missing or new role gets no room.

// MARK: Pages

enum WatchPage: Hashable {
    case role, today, tomorrow

    /// The page to show: the chosen one, unless it is the role page and the role has gone (an account switch).
    static func selection(_ chosen: WatchPage?, hasRole: Bool) -> WatchPage {
        guard let chosen else { return hasRole ? .role : .today }
        return chosen == .role && !hasRole ? .today : chosen
    }
}

// MARK: Roles

enum WatchRole: String, Codable, CaseIterable, Equatable {
    /// رئيس لجنة الجدول (and the plain user, who has the same screens).
    case chair
    /// رئيس القسم.
    case head
    /// المسجّل العام، رئيس تسجيل الكلية، موظف التسجيل.
    case registrar
    /// العميد، وكيله، عميد القبول والتسجيل.
    case dean
    /// مرشد القسم.
    case advisor
}

enum WatchRoles {
    /// The web's role id to what the wrist shows first. nil: a role with no pages of its own (the plain lecture day).
    static func role(forRoleID id: String?) -> WatchRole? {
        switch id {
        case "committeeChair", "standard": return .chair
        case "departmentHead": return .head
        case "registrarHead", "collegeRegistrar", "registrarStaff": return .registrar
        case "dean", "viceDean", "registrarDean": return .dean
        case "advisor": return .advisor
        default: return nil
        }
    }

    /// Every role id that may be shown a hall: the eight staff roles named by the owner. Nothing else: the advisor
    /// (arguably professor-type), the plain user (could be anyone) and the administrator see lectures without a hall.
    static let roomRoleIDs: Set<String> = [
        "dean", "viceDean", "registrarDean", "registrarHead", "collegeRegistrar", "registrarStaff",
        "departmentHead", "committeeChair",
    ]

    /// Whether this role may be sent a room. Fails closed: an unknown role, or none, is no.
    static func mayShowRoom(roleID: String?) -> Bool {
        guard let roleID else { return false }
        return roomRoleIDs.contains(roleID)
    }

    /// The two roles that can grant an extension of the delivery date.
    static func mayGrantExtension(roleID: String?) -> Bool { roleID == "registrarHead" || roleID == "collegeRegistrar" }

    /// The role inside the page's own account key (`<user id>:<role>:<seat>`); nil when it is not there.
    static func roleID(fromAccount account: String) -> String? {
        let parts = account.split(separator: ":", maxSplits: 2, omittingEmptySubsequences: false)
        guard parts.count >= 2 else { return nil }
        let id = String(parts[1]).trimmingCharacters(in: .whitespaces)
        return id.isEmpty ? nil : id
    }
}

// MARK: What the iPhone reads about the role's work (reduced; no names)

/// One department's file as the approvals inbox shows it, reduced to what the wrist's numbers need.
struct WatchRoleRow: Codable, Equatable {
    var status: String
    var round: Int = 0
    /// The effective delivery date, `YYYY-MM-DD`.
    var deadline: String?
    var late = false
    var pendingAdditions = 0
    var hasExtensionRequest = false
    var updatedAt: Date?

    var isOpen: Bool { ["draft", "drafting", "committee", "head", "returned"].contains(status) }
    var isDelivered: Bool { status == "submitted" || status == "accepted" }
    /// 0 committee, 1 head, 2 registrar, 3 approved. nil: not started.
    var station: Int? {
        switch status {
        case "committee": return 1
        case "head", "submitted": return 2
        case "accepted": return 3
        default: return nil
        }
    }
}

struct WatchRoleReading: Codable, Equatable {
    var rows: [WatchRoleRow]
    /// The term's delivery date, `YYYY-MM-DD`.
    var termDeadline: String?
    var lateTotal = 0
    var readAt: Date
}

/// The first lecture of the next day, as the home screen's own reading says it (a time, no name, no hall).
struct WatchTomorrow: Codable, Equatable {
    enum Kind: String, Codable { case first, none, weekend }
    var kind: Kind
    var first: Date?
}

// MARK: What the watch reads back

struct WatchExtras: Equatable {
    enum Outcome: String, Equatable { case idle, inProgress = "in", back, done }

    struct Track: Equatable {
        /// 0 committee, 1 head, 2 registrar, 3 approved.
        var station: Int
        var outcome: Outcome
        /// The event this state is (`ret:2`, `acc:2`): a tap is made once for it.
        var event: String
        /// When the file last moved (the iPhone's reading of the server's own time).
        var since: Date?
    }

    enum Tomorrow: Equatable {
        case first(Date)
        case none
        case weekend
    }

    var role: WatchRole?
    /// When the iPhone read the role's numbers (not when it read the lectures).
    var roleRead: Date?
    /// How many lectures the day really has (the snapshot's own total counts the facts too once it has crossed).
    var lectureTotal: Int?
    /// The start of the Kuwait day the schedule is due.
    var deadlineDay: Date?
    var track: Track?
    /// Head: files waiting for the signature (the committee signed), additions waiting to be confirmed, and files in all.
    var toSign: Int?
    var additions: Int?
    var waiting: Int?
    var signEvent = ""
    var signSince: Date?
    /// Chair: requests to swap halls waiting for a decision (the menu's own dot on «الجدول»).
    var swaps: Int?
    /// Registrar and deans.
    var delivered: Int?
    var total: Int?
    var late: Int?
    var extensions: Int?
    var toReview: Int?
    var accepted: Int?
    var tomorrow: Tomorrow?

    static let empty = WatchExtras()

    /// The role has numbers of its own to show (the iPhone has read them).
    var hasRoleNumbers: Bool { role != nil && roleRead != nil }
}

// MARK: The wire: marker items

enum WatchFactKey: String {
    case role, read, lectures, deadline, track, toSign, additions, waiting, swaps
    case delivered, total, late, extensions, toReview, accepted, tomorrow
}

extension WatchSnapshot {
    /// The marker source of the role facts.
    static let factSource = "wr"
    private static let markerStart = Date(timeIntervalSince1970: 0)
    private static let markerEnd = Date(timeIntervalSince1970: 1)

    static func fact(_ key: WatchFactKey, count: Int = 0, state: String = "", event: String = "", stamp: Int = 0) -> WatchItem {
        WatchItem(id: "wr.\(key.rawValue)", source: factSource, title: event, code: key.rawValue,
                  place: stamp > 0 ? String(stamp) : "", start: markerStart, end: markerEnd, state: state, count: count)
    }

    /// The day's real lectures: everything that is not a marker.
    var lectureItems: [WatchItem] { items.filter { $0.source != Self.factSource } }

    /// How many lectures the day has in all (the kit's `total` also counts the markers after a round trip).
    var lectureTotal: Int { extras.lectureTotal ?? total }

    /// The facts the iPhone put in, read back.
    var extras: WatchExtras {
        var by: [String: WatchItem] = [:]
        for i in items where i.source == Self.factSource { by[i.code] = i }
        func count(_ k: WatchFactKey) -> Int? { by[k.rawValue]?.count }
        func date(_ i: WatchItem?) -> Date? { Int(i?.place ?? "").map { Date(timeIntervalSince1970: TimeInterval($0)) } }
        var x = WatchExtras()
        x.role = by[WatchFactKey.role.rawValue].flatMap { WatchRole(rawValue: $0.state) }
        x.roleRead = by[WatchFactKey.read.rawValue].flatMap { $0.count > 0 ? Date(timeIntervalSince1970: TimeInterval($0.count)) : nil }
        x.lectureTotal = count(.lectures)
        if let d = by[WatchFactKey.deadline.rawValue], d.count > 0 { x.deadlineDay = Date(timeIntervalSince1970: TimeInterval(d.count)) }
        if let t = by[WatchFactKey.track.rawValue] {
            x.track = .init(station: min(max(t.count, 0), 3), outcome: WatchExtras.Outcome(rawValue: t.state) ?? .idle, event: t.title, since: date(t))
        }
        x.toSign = count(.toSign)
        x.additions = count(.additions)
        if let w = by[WatchFactKey.waiting.rawValue] { x.waiting = w.count; x.signEvent = w.title; x.signSince = date(w) }
        x.swaps = count(.swaps)
        x.delivered = count(.delivered)
        x.total = count(.total)
        x.late = count(.late)
        x.extensions = count(.extensions)
        x.toReview = count(.toReview)
        x.accepted = count(.accepted)
        if let t = by[WatchFactKey.tomorrow.rawValue] {
            switch t.state {
            case "first": if t.count > 0 { x.tomorrow = .first(Date(timeIntervalSince1970: TimeInterval(t.count))) }
            case "none": x.tomorrow = WatchExtras.Tomorrow.none
            case "weekend": x.tomorrow = .weekend
            default: break
            }
        }
        return x
    }
}

// MARK: Building the snapshot on the iPhone

enum WatchRoleBuilder {
    static let zone = TimeZone(identifier: "Asia/Kuwait") ?? TimeZone(secondsFromGMT: 3 * 3600)!

    static var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = zone
        return c
    }

    /// The whole snapshot the iPhone sends: the day's lectures (halls only for a role that may have them),
    /// the kit's own fields, and the role's facts.
    static func snapshot(readAt: Date, sentAt: Date, zone: TimeZone, term: String, weekend: Bool, lectures: [WatchItem],
                         roleID: String?, rolePages: Bool = true, badge: Int?, changed: Set<String>, dropped: Int,
                         reading: WatchRoleReading?, swaps: Int?, tomorrow: WatchTomorrow?, now: Date) -> WatchSnapshot {
        let rooms = WatchRoles.mayShowRoom(roleID: roleID)
        let day = lectures.map { item -> WatchItem in
            var i = item
            if !rooms { i.place = "" }
            return i
        }
        var s = WatchSnapshot.make(readAt: readAt, sentAt: sentAt, zone: zone, term: term, weekend: weekend, all: day,
                                   badge: badge, changed: changed, dropped: dropped)
        // The same rule once more on what is about to leave, whatever came in.
        if !rooms { s.items = s.items.map { i in var c = i; c.place = ""; return c } }
        s.items += facts(roleID: rolePages ? roleID : nil, reading: reading, badge: badge, swaps: swaps, tomorrow: tomorrow,
                         lectureTotal: s.total, now: now)
        // After a round trip the kit counts every item in `total`; sending that number already keeps both ends equal.
        s.total = max(s.total, s.items.count)
        return s
    }

    // MARK: Facts

    static func facts(roleID: String?, reading: WatchRoleReading?, badge: Int?, swaps: Int?, tomorrow: WatchTomorrow?,
                      lectureTotal: Int, now: Date) -> [WatchItem] {
        var out: [WatchItem] = []
        func add(_ k: WatchFactKey, count: Int = 0, state: String = "", event: String = "", stamp: Int = 0) {
            out.append(WatchSnapshot.fact(k, count: count, state: state, event: event, stamp: stamp))
        }
        add(.lectures, count: lectureTotal)
        if let t = tomorrow {
            switch t.kind {
            case .first:
                if let d = t.first { add(.tomorrow, count: epoch(d), state: "first") }
            case .none: add(.tomorrow, state: "none")
            case .weekend: add(.tomorrow, state: "weekend")
            }
        }
        guard let role = WatchRoles.role(forRoleID: roleID) else { return out }
        add(.role, state: role.rawValue)
        guard let reading, role != .advisor else { return out }
        add(.read, count: epoch(reading.readAt))
        let rows = reading.rows
        switch role {
        case .chair:
            if let day = deadlineDay(rows: rows, termDeadline: reading.termDeadline, now: now) { add(.deadline, count: epoch(day)) }
            let t = track(rows: rows, now: now)
            add(.track, count: t.station, state: t.outcome.rawValue, event: t.event, stamp: t.since.map(epoch) ?? 0)
            if let swaps { add(.swaps, count: max(swaps, 0)) }
        case .head:
            let sign = rows.filter { $0.status == "committee" }
            let adds = rows.reduce(0) { $0 + max($1.pendingAdditions, 0) }
            let files = rows.filter { $0.status == "committee" || $0.pendingAdditions > 0 }
            add(.toSign, count: sign.count)
            add(.additions, count: adds)
            let newest = files.compactMap(\.updatedAt).max()
            add(.waiting, count: files.count, event: files.isEmpty ? "" : "sign:" + (newest.map { String(epoch($0)) } ?? "n\(files.count)"),
                stamp: newest.map(epoch) ?? 0)
        case .registrar:
            add(.delivered, count: rows.filter(\.isDelivered).count)
            add(.total, count: rows.count)
            add(.late, count: lateCount(rows, reading.lateTotal))
            add(.toReview, count: rows.filter { $0.status == "submitted" }.count)
            if WatchRoles.mayGrantExtension(roleID: roleID) { add(.extensions, count: rows.filter(\.hasExtensionRequest).count) }
        case .dean:
            add(.accepted, count: rows.filter { $0.status == "accepted" }.count)
            add(.total, count: rows.count)
            add(.late, count: lateCount(rows, reading.lateTotal))
        case .advisor:
            break
        }
        return out
    }

    private static func lateCount(_ rows: [WatchRoleRow], _ total: Int) -> Int {
        let byRows = rows.filter(\.late).count
        return byRows > 0 ? byRows : max(total, 0)
    }

    static func epoch(_ d: Date) -> Int { max(Int(d.timeIntervalSince1970), 1) }

    // MARK: Deadline (Kuwait days: it passes at the end of that day)

    static func dayStart(_ ymd: String?) -> Date? {
        guard let ymd, ymd.count >= 10 else { return nil }
        let p = ymd.prefix(10).split(separator: "-").compactMap { Int($0) }
        guard p.count == 3, (1...12).contains(p[1]), (1...31).contains(p[2]), p[0] > 2000 else { return nil }
        return calendar.date(from: DateComponents(year: p[0], month: p[1], day: p[2]))
    }

    /// A delivery date that passed more than this many days ago is not shown any more.
    static let pastDeadlineDays = 3

    /// The nearest delivery date among the files still being worked on (the start of that Kuwait day).
    static func deadlineDay(rows: [WatchRoleRow], termDeadline: String?, now: Date) -> Date? {
        let open = rows.filter(\.isOpen)
        let days = open.compactMap { dayStart($0.deadline ?? termDeadline) }.sorted()
        guard let first = days.first else { return nil }
        let left = daysLeft(to: first, now: now)
        return left >= -pastDeadlineDays ? first : nil
    }

    /// Whole Kuwait days from `now`'s day to the day starting at `dayStart`: 0 today, 1 tomorrow, -1 yesterday.
    static func daysLeft(to dayStart: Date, now: Date) -> Int {
        let cal = calendar
        return cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: dayStart)).day ?? 0
    }

    // MARK: The approval track

    /// Where the department's file stands: sent back first, else the least advanced file being processed, else approved.
    static func track(rows: [WatchRoleRow], now: Date) -> (station: Int, outcome: WatchExtras.Outcome, event: String, since: Date?) {
        if let row = rows.filter({ $0.status == "returned" }).max(by: { ($0.updatedAt ?? .distantPast) < ($1.updatedAt ?? .distantPast) }) {
            return (0, .back, "ret:\(row.round)", clamp(row.updatedAt, now: now))
        }
        let moving = rows.filter { ["committee", "head", "submitted"].contains($0.status) }
        if let row = moving.min(by: { ($0.station ?? 9) < ($1.station ?? 9) }) {
            return (row.station ?? 1, .inProgress, "in:\(row.status):\(row.round)", clamp(row.updatedAt, now: now))
        }
        if !rows.isEmpty, rows.allSatisfy({ $0.status == "accepted" }) {
            let at = rows.compactMap(\.updatedAt).max()
            return (3, .done, "acc:\(rows.map(\.round).max() ?? 0)", clamp(at, now: now))
        }
        return (0, .idle, "", nil)
    }

    /// A time a little ahead of the phone's clock counts as now; one further ahead is a wrong clock: nil.
    static func clamp(_ date: Date?, now: Date) -> Date? {
        guard let date else { return nil }
        if date > now.addingTimeInterval(5 * 60) { return nil }
        return min(date, now)
    }
}

// MARK: Opening the iPhone on the right screen (Handoff from the watch)

enum WatchRoutes {
    /// The same strings as the kit's `WatchHandoff` (a test holds them equal); the iPhone does not build the kit's pattern file.
    static let routeKey = "route"
    static func activityType(bundleID: String) -> String { "\(bundleID).watch.open" }

    /// The route names the watch offers, and the web's own destination ids the iPhone opens for them.
    static func destination(for route: String?) -> String? {
        switch route {
        case "changes": return "page.scheduleChanges"
        case "schedules": return "page.schedules"
        default: return nil
        }
    }
}
