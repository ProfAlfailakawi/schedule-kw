import Foundation
#if canImport(ActivityKit) && os(iOS)
import ActivityKit
#endif

// MARK: - الجدول on the calm charter (Live Activity phase 9, plan section 6.2 and phase 8)
//
// Pure rules, shared by the app, the widget and the unit tests (Foundation and the kit's pure files only).
//
// Who gets cards: only roles that really use this app and have something to act on or follow in the approval cycle. Professors and
// students open links, not the app, so there is no card for them (owner answer, section 8.1). Administrators and the demo account
// get none. The cards are made by the app while it runs (no server part): see apple/LIVE_ACTIVITY.md for what that means.
//
//  - one card per person: the kit's `LivePriorityEngine` picks one moment, the rest are the «و N غيرها» chip;
//  - one more rule between the two kinds of card of this app: the lecture card outranks every moment, so a moment is never up
//    while a lecture card is;
//  - hide is remembered per event (the event key changes when something new happens); the third hide of a kind asks once;
//  - no sound at all: the app cannot make an alert while it is closed and one while it is open adds nothing, so there is no alert
//    switch and no quiet hours here (the ordinary notifications keep their own settings);
//  - words and counts only on the lock screen: no department, college, person, phone, address or amount.

// MARK: Kinds

enum JadwalKind: String, CaseIterable, Codable {
    case deadline, path, inbox, extensionRequests = "extension", delivery

    /// The static labels the kit's counters and hide memory are keyed by (see `LiveMetrics.cleanKind`).
    static let labels: Set<String> = Set(allCases.map(\.rawValue))
    /// The settings page's picture of this kind (a system symbol).
    var symbol: String {
        switch self {
        case .deadline: return "calendar.badge.clock"
        case .path: return "point.topleft.down.curvedto.point.bottomright.up"
        case .inbox: return "signature"
        case .extensionRequests: return "clock.arrow.circlepath"
        case .delivery: return "tray.and.arrow.down"
        }
    }

    /// The written order of the role's table inside one priority class (lower first).
    var rank: Int {
        switch self {
        case .path: return 0
        case .inbox: return 1
        case .extensionRequests: return 2
        case .deadline: return 3
        case .delivery: return 4
        }
    }
}

enum JadwalAudience: String, CaseIterable {
    case maker, head, registrar, registrarDean, dean

    /// nil: this role gets no card (professors and students never enter the app; advisors have nothing to follow here).
    static func of(roleID: String?) -> JadwalAudience? {
        switch roleID {
        case "committeeChair", "standard": return .maker
        case "departmentHead": return .head
        case "registrarHead", "collegeRegistrar", "registrarStaff": return .registrar
        case "registrarDean": return .registrarDean
        case "dean", "viceDean": return .dean
        default: return nil
        }
    }
    static func mayGrantExtension(roleID: String?) -> Bool { roleID == "registrarHead" || roleID == "collegeRegistrar" }

    /// The kinds this audience can ever see (the settings page lists exactly these).
    var kinds: [JadwalKind] {
        switch self {
        case .maker: return [.path, .deadline]
        case .head: return [.path, .inbox, .deadline]
        case .registrar: return [.inbox, .extensionRequests, .delivery]
        case .registrarDean, .dean: return [.delivery]
        }
    }
}

// MARK: Clock (Kuwait days: the deadline is a day, and it passes at the end of that day)

enum JadwalClock {
    static let zone = TimeZone(identifier: "Asia/Kuwait") ?? TimeZone(secondsFromGMT: 3 * 3600)!
    static var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = zone
        return c
    }
    /// A phone's clock may be a little ahead of the server's.
    static let maxSkew: TimeInterval = 5 * 60

    /// The start of the Kuwait day named `ymd` («2026-12-20», or an ISO time that starts with it).
    static func dayStart(_ ymd: String?) -> Date? {
        guard let ymd, ymd.count >= 10 else { return nil }
        let parts = ymd.prefix(10).split(separator: "-", omittingEmptySubsequences: false)
        guard parts.count == 3, parts[0].count == 4, parts[1].count == 2, parts[2].count == 2,
              let year = Int(parts[0]), let month = Int(parts[1]), let day = Int(parts[2]),
              year > 2000, (1...12).contains(month), (1...31).contains(day),
              let date = calendar.date(from: DateComponents(year: year, month: month, day: day))
        else { return nil }
        // Calendar can normalize impossible dates into the following month.
        let actual = calendar.dateComponents([.year, .month, .day], from: date)
        guard actual.year == year, actual.month == month, actual.day == day else { return nil }
        return date
    }
    static func endOfDay(_ ymd: String?) -> Date? { dayStart(ymd).flatMap { calendar.date(byAdding: .day, value: 1, to: $0) } }

    /// Whole Kuwait days from today to `ymd`: 0 today, 1 tomorrow, -1 yesterday (the deadline has passed).
    static func daysLeft(to ymd: String?, now: Date) -> Int? {
        guard let target = dayStart(ymd) else { return nil }
        let today = calendar.startOfDay(for: now)
        return calendar.dateComponents([.day], from: today, to: target).day
    }
    static func nextMidnight(after now: Date) -> Date {
        calendar.date(byAdding: .day, value: 1, to: calendar.startOfDay(for: now)) ?? now.addingTimeInterval(3600)
    }

    /// A reading time up to `maxSkew` ahead counts as now; one further ahead is a wrong clock or a bad payload: nil.
    static func clamp(_ date: Date?, now: Date) -> Date? {
        guard let date else { return nil }
        if date > now.addingTimeInterval(maxSkew) { return nil }
        return min(date, now)
    }
}

// MARK: What the app read, and what the rules make of it

/// One department's file as the approvals inbox shows it, reduced to what the rules need (no names).
struct JadwalRow: Equatable {
    var status: String
    var round: Int = 0
    /// The effective submission deadline, `YYYY-MM-DD`.
    var deadline: String?
    var late = false
    var pendingAdditions = 0
    var hasExtensionRequest = false
    var updatedAt: Date?

    var isOpen: Bool { ["draft", "drafting", "committee", "head", "returned"].contains(status) }
    /// 0 committee, 1 head, 2 registrar, 3 accepted. nil: not started.
    var station: Int? {
        switch status {
        case "committee": return 1      // the committee signed: it is at the head
        case "head", "submitted": return 2
        case "accepted": return 3
        default: return nil
        }
    }
}

struct JadwalReading: Equatable {
    var roleID: String?
    var rows: [JadwalRow]
    /// The term's submission deadline, `YYYY-MM-DD`.
    var termDeadline: String?
    var lateTotal = 0
    /// When the app read it (never later than the phone's own now: see `JadwalClock.clamp`).
    var readAt: Date
    var english = false
    /// The role has the changes screen (`ScheduleMe.opensChanges`): the card's link goes there; else it only opens the app.
    var opensChanges = true
}

struct JadwalMomentState: Codable, Hashable {
    var english: Bool
    /// The event this card is about; a hide remembers it. A new event has a new key and shows again.
    var event: String
    /// `sign` or `review` for the inbox; `act` or `follow` for the delivery. Empty otherwise.
    var variant = ""
    var count = 0
    var total = 0
    var late = 0
    /// Deadline: whole Kuwait days left (negative: passed). `hasDays` false: unknown.
    var days = 0
    var hasDays = false
    /// Path: the current station (0 committee, 1 head, 2 registrar, 3 accepted) and `in`, `back` or `done`.
    var station = 0
    var outcome = "in"
    var since: Date?
    /// How many other moments there are (the chip).
    var others = 0
    var readAt: Date
    var isFinal = false
    /// Additive: nil (an older card) counts as true.
    var opensChanges: Bool?
}

struct JadwalMoment: Equatable {
    var kind: JadwalKind
    var candidate: LiveCandidate
    var state: JadwalMomentState
    /// After this the card is marked old (never shown as fresh).
    var staleAt: Date
    /// A final card (approved) stays this long, then goes.
    var finalAt: Date?
}

enum JadwalRules {
    static let nearDays = 3
    static let showDeadlineWithinDays = 7
    /// A deadline that passed unsubmitted still shows this many days, then the card goes (it must not hang for weeks).
    static let pastDeadlineDays = 3
    static let staleAfter: TimeInterval = 90 * 60
    static let approvedStays: TimeInterval = 10 * 60
    /// «في الطريق» is follow-only: it shows for this long after the file last moved, then goes (it is not a reason to keep a card up all term).
    static let inProgressWindow: TimeInterval = 6 * 3600
    static let heat = LiveHeatPolicy(warmAfter: 24 * 3600, hotAfter: 3 * 24 * 3600)
    static let stations = ["اللجنة", "رئيس القسم", "التسجيل", "الاعتماد"]
    static let stationsEnglish = ["Committee", "Head", "Registrar", "Approved"]

    private static func epoch(_ d: Date?) -> String { d.map { String(Int($0.timeIntervalSince1970)) } ?? "x" }

    static func staleAt(readAt: Date, now: Date, extra: Date? = nil) -> Date {
        var at = min(readAt.addingTimeInterval(staleAfter), JadwalClock.nextMidnight(after: readAt))
        if let extra, extra > readAt { at = min(at, extra) }
        return at
    }

    /// Every moment the person has right now, one candidate per kind. Pure: `now` is given.
    static func moments(_ r: JadwalReading, now: Date) -> [JadwalMoment] {
        guard let audience = JadwalAudience.of(roleID: r.roleID) else { return [] }
        let readAt = JadwalClock.clamp(r.readAt, now: now) ?? now
        var out: [JadwalMoment] = []
        func base(_ event: String) -> JadwalMomentState { JadwalMomentState(english: r.english, event: event, readAt: readAt, opensChanges: r.opensChanges ? nil : false) }
        func add(_ kind: JadwalKind, _ priority: LivePriorityClass, endsAt: Date? = nil, _ state: JadwalMomentState,
                 staleExtra: Date? = nil, finalAt: Date? = nil) {
            let c = LiveCandidate(key: kind.rawValue, kind: kind.rawValue, priority: priority, endsAt: endsAt, rank: kind.rank,
                                  tiebreak: state.event, eventKey: state.event)
            out.append(JadwalMoment(kind: kind, candidate: c, state: state, staleAt: staleAt(readAt: readAt, now: now, extra: staleExtra), finalAt: finalAt))
        }

        // The deadline: only for the people who deliver the schedule, only for a department that has not delivered.
        if audience == .maker || audience == .head {
            let open = r.rows.filter(\.isOpen)
            let dated = open.compactMap { row -> (String, Int)? in
                guard let ymd = row.deadline ?? r.termDeadline, let d = JadwalClock.daysLeft(to: ymd, now: now) else { return nil }
                return (String(ymd.prefix(10)), d)
            }
            if let (ymd, days) = dated.min(by: { $0.1 < $1.1 }),
               days <= showDeadlineWithinDays, days >= -pastDeadlineDays {
                var s = base("dl:\(ymd):\(days < 0 ? "p" : (days <= nearDays ? "n" : "f"))")
                s.days = days; s.hasDays = true
                add(.deadline, days <= nearDays ? .endsSoonest : .followOnly, endsAt: JadwalClock.endOfDay(ymd), s)
            }
        }

        // The path: where the department's file is. It starts once the cycle has (a file nobody started has no path to show).
        if audience == .maker || audience == .head {
            if let row = r.rows.filter({ $0.status == "returned" }).max(by: { ($0.updatedAt ?? .distantPast) < ($1.updatedAt ?? .distantPast) }) {
                var s = base("p:returned:\(row.round)")
                s.station = 0; s.outcome = "back"
                add(.path, .needsYou, s)
            } else if let row = r.rows.filter({ row in
                ["committee", "head", "submitted"].contains(row.status)
                    && JadwalClock.clamp(row.updatedAt, now: now).map({ now.timeIntervalSince($0) < inProgressWindow }) == true
            }).min(by: { ($0.station ?? 9) < ($1.station ?? 9) }) {
                var s = base("p:\(row.status):\(row.round)")
                s.station = row.station ?? 1; s.outcome = "in"
                add(.path, .followOnly, s)
            } else if !r.rows.isEmpty, r.rows.allSatisfy({ $0.status == "accepted" }),
                      let at = r.rows.compactMap(\.updatedAt).max().flatMap({ JadwalClock.clamp($0, now: now) }),
                      now.timeIntervalSince(at) < approvedStays {
                var s = base("p:accepted:\(r.rows.map(\.round).max() ?? 0)")
                s.station = 3; s.outcome = "done"; s.isFinal = true
                add(.path, .followOnly, s, finalAt: at)
            }
        }

        // What waits for the person: the head's signatures, the registrar's reviews.
        if audience == .head || audience == .registrar {
            let waiting = audience == .head ? r.rows.filter { $0.status == "committee" || $0.pendingAdditions > 0 }
                                            : r.rows.filter { $0.status == "submitted" }
            if !waiting.isEmpty {
                let newest = waiting.compactMap(\.updatedAt).max()
                var s = base("in:" + (newest == nil ? "n\(waiting.count)" : epoch(newest)))
                s.variant = audience == .head ? "sign" : "review"
                s.count = waiting.count
                s.since = waiting.compactMap { JadwalClock.clamp($0.updatedAt, now: now) }.min()
                let change = s.since.flatMap { LiveQueue(count: 1, oldestSince: $0, policy: heat).nextHeatChange(now: now) }
                add(.inbox, .needsYou, s, staleExtra: change)
            }
        }

        // Extension requests: the people who can grant one.
        if audience == .registrar, JadwalAudience.mayGrantExtension(roleID: r.roleID) {
            let asking = r.rows.filter(\.hasExtensionRequest)
            if !asking.isEmpty {
                let newest = asking.compactMap(\.updatedAt).max()
                var s = base("ex:" + (newest == nil ? "n\(asking.count)" : epoch(newest)))
                s.count = asking.count
                s.since = asking.compactMap { JadwalClock.clamp($0.updatedAt, now: now) }.min()
                let change = s.since.flatMap { LiveQueue(count: 1, oldestSince: $0, policy: heat).nextHeatChange(now: now) }
                add(.extensionRequests, .needsYou, s, staleExtra: change)
            }
        }

        // Delivery: who has handed in, as the term's deadline comes (registrars act on it, the deans follow it).
        if audience == .registrar || audience == .registrarDean || audience == .dean,
           let ymd = r.termDeadline, let days = JadwalClock.daysLeft(to: ymd, now: now), !r.rows.isEmpty {
            let delivered = r.rows.filter { $0.status == "submitted" || $0.status == "accepted" }.count
            if delivered < r.rows.count, days <= showDeadlineWithinDays, days >= -pastDeadlineDays {
                var s = base("dv:\(String(ymd.prefix(10)))")
                s.variant = audience == .registrar ? "act" : "follow"
                s.count = delivered; s.total = r.rows.count; s.late = r.lateTotal
                s.days = days; s.hasDays = true
                add(.delivery, audience == .registrar ? .endsSoonest : .followOnly, endsAt: JadwalClock.endOfDay(ymd), s)
            }
        }
        return out
    }

    /// The one pick, honouring what the person hid, stopped or switched off.
    static func pick(_ moments: [JadwalMoment], hide: LiveHideMemory, settings: LiveCalmSettings) -> LivePick {
        LivePriorityEngine.pick(moments.map(\.candidate), hide: hide, settings: settings)
    }
}

// MARK: What to do with the cards that exist (pure: the app does what this says)

struct JadwalPlan: Equatable {
    /// The live card to update in place; nil: start one when `moment` is set.
    var keep: String?
    var end: [String] = []
    var forget: [String] = []
    /// What the card should say. nil: no card.
    var moment: JadwalMoment?
}

/// Who may read, and whether a slow answer still belongs to the person who asked. Pure, so the tests can fake the app.
struct JadwalRefreshGate {
    var signedIn: Bool
    var enabled: Bool
    var refreshing: Bool
    var lastRefresh: Date
    func allows(now: Date, force: Bool) -> Bool {
        guard signedIn, enabled, !refreshing else { return false }
        return now.timeIntervalSince(lastRefresh) >= (force ? 60 : 10 * 60)
    }
}

/// Bumped when the person signs out: an answer that started before then is dropped, whatever it says.
struct JadwalGeneration: Equatable {
    private(set) var value = 0
    mutating func forget() { value += 1 }
    func isCurrent(_ token: Int) -> Bool { token == value }
}

/// The one question waits for the app to be in front: a hide from the Lock Screen asks at the next time it is.
enum JadwalAskGate {
    static func mayAsk(pending: String?, appActive: Bool) -> Bool { pending != nil && appActive }
}

/// Puts the one «stop this card?» question when the app is in front. `present` shows it and answers true (stop), false (keep) or nil
/// (it went away with no button: the app left the front, the screen changed). Nothing answered means nothing is lost: the question
/// stays pending for the next time the app is in front.
enum JadwalQuestion {
    @MainActor
    static func run(book: JadwalCalmBook, appActive: () -> Bool, present: (JadwalKind) async -> Bool?) async -> Bool? {
        guard let raw = book.askPending, let kind = JadwalKind(rawValue: raw), JadwalAskGate.mayAsk(pending: raw, appActive: appActive()) else { return nil }
        book.askPending = nil   // while it is up, a second call finds nothing to ask
        guard let stop = await present(kind) else { book.askPending = raw; return nil }
        book.answer(kind: kind, stop: stop)
        return stop
    }
}

enum JadwalSync {
    /// A reading older than the one already applied is ignored: a slow answer must not overwrite a fresher one.
    static func accepts(readAt: Date, lastApplied: Date?) -> Bool { lastApplied.map { readAt >= $0 } ?? true }

    /// A reading may start or move a card only while it is younger than the stale window (and its clock is believable).
    static func isUsable(_ reading: JadwalReading, now: Date) -> Bool {
        guard let at = JadwalClock.clamp(reading.readAt, now: now) else { return false }
        return now.timeIntervalSince(at) < JadwalRules.staleAfter
    }

    /// `reading` is nil when nothing trustworthy was read (offline, signed out, a failed request): then nothing starts, updates or
    /// ends, except that a live lecture card always makes the moment cards leave (one card per person).
    static func plan(reading: JadwalReading?, cards: [LiveCard], lectureCardLive: Bool, hide: LiveHideMemory,
                     settings: LiveCalmSettings, now: Date) -> JadwalPlan {
        if lectureCardLive {
            return JadwalPlan(keep: nil, end: cards.filter { $0.phase.isLive }.map(\.id), forget: cards.filter { !$0.phase.isLive }.map(\.id), moment: nil)
        }
        guard let reading else { return JadwalPlan(forget: cards.filter { !$0.phase.isLive }.map(\.id)) }
        // A cached reading that is already past its own stale window is history: it never starts a card (it would be born old), and
        // it changes none. A real read replaces it.
        if !isUsable(reading, now: now) { return JadwalPlan(forget: cards.filter { !$0.phase.isLive }.map(\.id)) }
        let moments = JadwalRules.moments(reading, now: now)
        let pick = JadwalRules.pick(moments, hide: hide, settings: settings)
        let lp = LiveReconcile.plan(cards, picking: pick)
        var moment = moments.first { $0.candidate.key == pick.primary?.key }
        moment?.state.others = pick.othersCount
        return JadwalPlan(keep: lp.keep, end: lp.end, forget: lp.forget, moment: moment)
    }
}

// MARK: Words (every string on the lock screen is here; the list is in apple/LIVE_ACTIVITY.md)

enum JadwalWords {
    static func pick(_ en: Bool, _ ar: String, _ e: String) -> String { en ? e : ar }

    static func stations(english: Bool) -> [String] { english ? JadwalRules.stationsEnglish : JadwalRules.stations }
    static func old(_ en: Bool) -> String { pick(en, "آخر تحديث قديم، افتح التطبيق", "Last update is old, open the app") }
    static func oldShort(_ en: Bool) -> String { pick(en, "قديم", "Old") }
    static func open(_ en: Bool) -> String { pick(en, "افتح", "Open") }
    static func hide(_ en: Bool) -> String { pick(en, "أخفِ", "Hide") }
    static func more(_ en: Bool, _ n: Int) -> String? { n > 0 ? (en ? "+\(n) more" : "و\(n) غيرها") : nil }

    /// «اليوم» / «غداً» / «يومان» / «5 أيام» / «12 يوماً» / «انتهى الموعد». Latin digits.
    static func daysHero(_ days: Int, english en: Bool) -> String {
        if days < 0 { return pick(en, "انتهى الموعد", "Past due") }
        if days == 0 { return pick(en, "اليوم", "Today") }
        if days == 1 { return pick(en, "غداً", "Tomorrow") }
        if en { return "\(days) days" }
        if days == 2 { return "يومان" }
        return days <= 10 ? "\(days) أيام" : "\(days) يوماً"
    }
    /// «الموعد بعد يومين» / «Deadline in 2 days»: a plain day count, never an hour or a clock.
    static func deadlineIn(_ days: Int, english en: Bool) -> String {
        if en { return days == 0 ? "Deadline today" : (days == 1 ? "Deadline tomorrow" : "Deadline in \(days) days") }
        if days == 0 { return "الموعد اليوم" }
        if days == 1 { return "الموعد غداً" }
        return days == 2 ? "الموعد بعد يومين" : (days <= 10 ? "الموعد بعد \(days) أيام" : "الموعد بعد \(days) يوماً")
    }
    /// «الأقدم منذ 4 أيام»: whole days only (under a day there is nothing to say).
    static func oldest(_ days: Int, english en: Bool) -> String? {
        guard days >= 1 else { return nil }
        if en { return days == 1 ? "Oldest 1 day" : "Oldest \(days) days" }
        if days == 1 { return "الأقدم منذ يوم" }
        return days == 2 ? "الأقدم منذ يومين" : (days <= 10 ? "الأقدم منذ \(days) أيام" : "الأقدم منذ \(days) يوماً")
    }
    static func deadlineTitle(_ en: Bool) -> String { pick(en, "موعد تسليم الجدول", "Schedule deadline") }
    static func notDelivered(_ en: Bool) -> String { pick(en, "لم يُسلَّم بعد", "Not delivered yet") }
    static func near(_ en: Bool) -> String { pick(en, "قريب", "Near") }
    static func late(_ en: Bool) -> String { pick(en, "متأخر", "Late") }
    static func lateCount(_ en: Bool, _ n: Int) -> String { en ? "\(n) late" : "\(n) متأخرة" }
    static func inboxTitle(_ en: Bool, variant: String) -> String {
        variant == "sign" ? pick(en, "بانتظار توقيعك", "Waiting for your signature") : pick(en, "بانتظار مراجعتك", "Waiting for your review")
    }
    static func extensionTitle(_ en: Bool) -> String { pick(en, "طلبات تمديد بانتظارك", "Extension requests waiting") }
    static func deliveryTitle(_ en: Bool) -> String { pick(en, "أقسام سلّمت جدولها", "Departments delivered") }
    static func of(_ en: Bool, _ a: Int, _ b: Int) -> String { en ? "\(a) of \(b)" : "\(a) من \(b)" }
}

// MARK: The card as one summary (every surface is drawn from this)

enum JadwalFace {
    /// `stale`: the system says the content is old (past `staleAt`). An old card never shows its number as current.
    static func summary(_ s: JadwalMomentState, kind: JadwalKind, now: Date, stale: Bool) -> LivePatternSummary {
        let en = s.english
        var out: LivePatternSummary
        switch kind {
        case .path:
            let outcome: LiveApprovalPath.Outcome = s.outcome == "back" ? .returned : (s.outcome == "done" ? .approved : .inProgress)
            out = LiveApprovalPath(stations: JadwalWords.stations(english: en), current: s.station, outcome: outcome).summary(now: now, english: en)
        case .inbox, .extensionRequests:
            // The kit's queue, heat by day (a day's wait is warm, three days is hot), with this app's words.
            out = LiveQueue(count: s.count, oldestSince: s.since, policy: JadwalRules.heat, staleDate: stale ? .distantPast : nil).summary(now: now, english: en)
            out.title = kind == .inbox ? JadwalWords.inboxTitle(en, variant: s.variant) : JadwalWords.extensionTitle(en)
            // The kit words a wait in minutes and hours; here only whole days are said (an hour-level number would be frozen).
            if !stale { out.footnote = s.since.flatMap { JadwalWords.oldest(Int(max(0, now.timeIntervalSince($0)) / 86_400), english: en) } }
        case .deadline:
            let days = s.hasDays ? s.days : 0
            let tone: LiveTone = days < 0 || days <= 1 ? .urgent : (days <= JadwalRules.nearDays ? .attention : .calm)
            let draining = LiveShapeMath.clamp01(Double(max(days, 0)) / Double(JadwalRules.showDeadlineWithinDays))
            out = LivePatternSummary(pattern: .deadline, hero: JadwalWords.daysHero(days, english: en), title: JadwalWords.deadlineTitle(en),
                                     footnote: JadwalWords.notDelivered(en), compactValue: days >= 2 ? "\(days)" : "",
                                     compactGlyph: days >= 2 ? nil : (days < 0 ? "exclamationmark" : "clock"), tone: tone,
                                     progress: LiveProgressData(fraction: draining),
                                     stateWord: days < 0 ? JadwalWords.late(en) : (days <= JadwalRules.nearDays ? JadwalWords.near(en) : nil))
        case .delivery:
            let fraction = s.total > 0 ? Double(s.count) / Double(s.total) : nil
            out = LivePatternSummary(pattern: .sharedCard, hero: JadwalWords.of(en, s.count, s.total), title: JadwalWords.deliveryTitle(en),
                                     footnote: s.late > 0 ? JadwalWords.lateCount(en, s.late) : (s.hasDays && s.days >= 0 ? JadwalWords.deadlineIn(s.days, english: en) : nil),
                                     compactValue: "\(s.count)/\(s.total)", tone: s.late > 0 || (s.hasDays && s.days < 0) ? .attention : .calm,
                                     progress: LiveProgressData(fraction: fraction),
                                     stateWord: s.hasDays && s.days < 0 ? JadwalWords.late(en) : nil)
        }
        if stale {
            out.isOld = true
            out.tone = .muted
            out.footnote = JadwalWords.old(en)
            out.stateWord = nil
            // One old value is a dash, never a number that looks current.
            out.compactValue = "–"
            out.compactGlyph = nil
            out.progress.active = false
        }
        out.chip = JadwalWords.more(en, s.others)
        return out
    }

    /// Never a clock: nothing here counts seconds, so nothing can read 0:00.
    static func hasClock(_ summary: LivePatternSummary) -> Bool {
        [summary.hero, summary.title ?? "", summary.footnote ?? "", summary.compactValue, summary.chip ?? ""].contains {
            $0.range(of: "(^|[^0-9])0:00", options: .regularExpression) != nil
        }
    }
}

/// The lecture card as a kind on the page (it is not a `JadwalKind`: its choice is stored by `Companion`).
enum LockScreenPageRules {
    static let lecture = "lecture"

    /// Every kind off one by one is the same as the main switch off: say it that way, and keep nothing switched off behind it,
    /// so switching on again brings the cards back.
    static func normalised(_ settings: LiveCalmSettings, kinds: [String]) -> LiveCalmSettings {
        guard !settings.allOff, !kinds.isEmpty, kinds.allSatisfy({ settings.disabledCards.contains($0) }) else { return settings }
        var out = settings
        out.disabledCards.subtract(kinds)
        out.allOff = true
        return out
    }
}

// MARK: What the phone remembers (pure, so it is tested: relaunch, hide, the one question, the counters)

/// The calm charter's memory for this app's kinds: the person's switches, the hidden events, the counters, the event last shown
/// per kind, and one question waiting to be asked. Small JSON in UserDefaults through the kit's `LiveCalmStore`; a new
/// `JadwalCalmBook` over the same defaults is a relaunch. One writer, on the main actor (the app's controller).
struct JadwalCalmBook {
    let store: LiveCalmStore
    init(store: LiveCalmStore) { self.store = store }

    var settings: LiveCalmSettings {
        get { store.load("settings", default: LiveCalmSettings()) }
        nonmutating set { store.save(newValue, "settings") }
    }
    var hideMemory: LiveHideMemory {
        get { store.load("hide", default: LiveHideMemory()) }
        nonmutating set { store.save(newValue, "hide") }
    }
    var metrics: LiveMetrics {
        get { store.load("metrics", default: LiveMetrics()) }
        nonmutating set { store.save(newValue, "metrics") }
    }
    private func name(_ n: String) -> String { "\(store.prefix).calm.\(n)" }

    /// The kind waiting to be asked about («stop this card?»), if any.
    var askPending: String? {
        get { store.defaults.string(forKey: name("askPending")) }
        nonmutating set {
            if let newValue { store.defaults.set(newValue, forKey: name("askPending")) } else { store.defaults.removeObject(forKey: name("askPending")) }
        }
    }
    /// The event last shown for a kind (a hide that arrives without the card, a swipe, names this one).
    func lastEvent(_ kind: JadwalKind) -> String? { store.defaults.string(forKey: name("event.\(kind.rawValue)")) }
    /// The last event already counted as shown.
    private func counted(_ kind: JadwalKind) -> String? { store.defaults.string(forKey: name("counted.\(kind.rawValue)")) }

    func record(_ event: LiveMetrics.Event, kind: JadwalKind) {
        var m = metrics
        m.record(event, kind: kind.rawValue, allowed: JadwalKind.labels)
        metrics = m
    }

    /// The card is on the Lock Screen for this event: counted once per event, remembered.
    func seen(kind: JadwalKind, event: String) {
        store.defaults.set(event, forKey: name("event.\(kind.rawValue)"))
        guard counted(kind) != event else { return }
        store.defaults.set(event, forKey: name("counted.\(kind.rawValue)"))
        record(.shown, kind: kind)
    }

    /// «أخفِ» or a swipe. `event` nil: the event last shown. The third hide of a kind arms the one question.
    @discardableResult
    func hide(kind: JadwalKind, event: String?, now: Date = Date()) -> LiveHideOutcome {
        guard let event = event ?? lastEvent(kind) else { return .ignored }
        var memory = hideMemory
        let outcome = memory.hide(eventKey: event, kind: kind.rawValue, now: now)
        hideMemory = memory
        guard outcome != .alreadyHidden, outcome != .ignored else { return outcome }
        record(.hidden, kind: kind)
        if case .askToStop = outcome { askPending = kind.rawValue }
        return outcome
    }

    /// The answer to the one question. «Stop» also switches the kind off on the settings page, so the page never shows a card as
    /// on that is not coming back; the page is the visible way back.
    func answer(kind: JadwalKind, stop: Bool) {
        askPending = nil
        var memory = hideMemory
        memory.answerStop(kind: kind.rawValue, stop: stop)
        hideMemory = memory
        if stop {
            var s = settings
            s.setCard(kind.rawValue, on: false)
            settings = s
        }
    }

    /// The settings page saved an edit. `seen`: each card switch as the page last showed it. An edit that did not touch a switch
    /// leaves the stored one alone, so a «stop» answered meanwhile stands; only a switch going off to on takes a «stop» back.
    /// Returns the switches as now stored.
    @discardableResult
    func saveEdit(_ edited: LiveCalmSettings, seen: [String: Bool]) -> [String: Bool] {
        var next = edited
        let before = settings
        func on(_ s: LiveCalmSettings, _ k: String) -> Bool { !s.disabledCards.contains(k) }
        var now: [String: Bool] = [:]
        for kind in JadwalKind.allCases {
            let k = kind.rawValue
            if on(edited, k) == (seen[k] ?? on(before, k)) { next.setCard(k, on: on(before, k)) }
            now[k] = on(next, k)
        }
        settings = next
        for kind in JadwalKind.allCases where !before.cardAllowed(kind: kind.rawValue) && next.cardAllowed(kind: kind.rawValue) { turnedOn(kind) }
        return now
    }

    /// Another person on this phone (or nobody): the last person's switches, hidden events and questions go. The counters hold no
    /// person (static labels and counts) and stay.
    func forgetPerson() {
        // The main switch is the device's: off stays off for whoever signs in next.
        let off = settings.allOff
        store.remove("settings")
        if off { var s = LiveCalmSettings(); s.allOff = true; settings = s }
        store.remove("hide")
        store.defaults.removeObject(forKey: name("askPending"))
        for kind in JadwalKind.allCases {
            store.defaults.removeObject(forKey: name("event.\(kind.rawValue)"))
            store.defaults.removeObject(forKey: name("counted.\(kind.rawValue)"))
        }
    }

    /// The settings page turned a kind back on: a «stop» once answered is taken back too.
    func turnedOn(_ kind: JadwalKind) {
        var s = settings
        if !s.cardAllowed(kind: kind.rawValue) { s.setCard(kind.rawValue, on: true); settings = s }
        var memory = hideMemory
        guard memory.stopped.contains(kind.rawValue) else { return }
        memory.resume(kind: kind.rawValue)
        hideMemory = memory
    }
}

enum JadwalCardWords {
    static func stopQuestion(english en: Bool) -> (text: String, stop: String, keep: String) {
        (JadwalWords.pick(en, "أخفيت هذا النوع من البطاقات أكثر من مرة. هل نوقفه؟", "You have hidden this kind of card a few times. Turn it off?"),
         JadwalWords.pick(en, "أوقفه", "Turn off"), JadwalWords.pick(en, "أبقِه", "Keep it"))
    }
    static func title(_ k: JadwalKind, english en: Bool, audience: JadwalAudience?) -> String {
        switch k {
        case .deadline: return JadwalWords.pick(en, "موعد تسليم الجدول", "Schedule deadline")
        case .path: return JadwalWords.pick(en, "مسار الاعتماد", "Approval path")
        case .inbox:
            return audience == .head ? JadwalWords.pick(en, "بانتظار توقيعك", "Waiting for your signature") : JadwalWords.pick(en, "بانتظار مراجعتك", "Waiting for your review")
        case .extensionRequests: return JadwalWords.pick(en, "طلبات التمديد", "Extension requests")
        case .delivery: return JadwalWords.pick(en, "تسليم الأقسام", "Department delivery")
        }
    }
    static func detail(_ k: JadwalKind, english en: Bool, audience: JadwalAudience?) -> String {
        switch k {
        case .deadline: return JadwalWords.pick(en, "تظهر في آخر أسبوع قبل الموعد، وتختفي بعد التسليم.", "Appears in the last week before the deadline, and goes once delivered.")
        case .path: return JadwalWords.pick(en, "أين وصل جدول القسم: اللجنة، رئيس القسم، التسجيل، الاعتماد.", "Where the department's schedule is: committee, head, registrar, approved.")
        case .inbox:
            return audience == .head ? JadwalWords.pick(en, "عدد الجداول التي تنتظر توقيعك.", "How many schedules wait for your signature.")
                                     : JadwalWords.pick(en, "عدد الجداول المسلّمة التي تنتظر مراجعتك.", "How many delivered schedules wait for your review.")
        case .extensionRequests: return JadwalWords.pick(en, "عدد الأقسام التي طلبت تمديد الموعد.", "How many departments asked for more time.")
        case .delivery: return JadwalWords.pick(en, "كم قسماً سلّم جدوله مع اقتراب الموعد.", "How many departments delivered as the deadline comes.")
        }
    }
    static func cardsFooter(english en: Bool) -> String {
        JadwalWords.pick(en, "تتحدّث البطاقة حين تفتح التطبيق، وتُعلَّم «قديمة» إن مضى وقت دون تحديث. بلا صوت، وبلا أسماء على شاشة القفل.",
                         "A card updates when you open the app, and is marked old if time passes without an update. No sound, and no names on the Lock Screen.")
    }
}

#if canImport(ActivityKit) && os(iOS)
@available(iOS 16.1, *)
struct JadwalMomentAttributes: ActivityAttributes {
    typealias ContentState = JadwalMomentState
    /// The kind (`JadwalKind.rawValue`): one card per kind, and the kit's one-card-per-key rule keeps it.
    var kind: String
}
#endif
