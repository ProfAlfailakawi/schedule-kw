import XCTest
@testable import MomentsLogic
@testable import SharedLogic

// الجدول's Lock Screen cards (Live Activity phase 9): the rules, the words, the calm memory, and the scenarios of the plan's
// section 10 (a static card for two hours, offline, a relaunch, two moments at once, hide then a new event, two devices, the app
// fully closed). The real UserDefaults keys the app uses (`jadwal.live.calm.*`) are what the memory tests write and read.

final class JadwalMomentTests: XCTestCase {
    func testAudienceMatchesSharedContract() throws {
        let fixture = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent()
            .deletingLastPathComponent().appendingPathComponent("Fixtures/jadwal-audience-contract.tsv")
        let text = try String(contentsOf: fixture, encoding: .utf8)
        for line in text.split(separator: "\n") {
            let fields = line.split(separator: "\t").map(String.init)
            XCTAssertEqual(fields.count, 2)
            if fields.count == 2 {
                XCTAssertEqual(JadwalAudience.of(roleID: fields[0])?.rawValue ?? "none", fields[1])
            }
        }
    }

    /// 2026-12-12 10:00 in Kuwait.
    let now = Date(timeIntervalSince1970: Double(1_796_000_000 - (1_796_000_000 % 86_400) + 7 * 3600))
    var ymdToday: String { LiveDismissal.day(now) }
    func day(_ offset: Int) -> String {
        LiveDismissal.day(now.addingTimeInterval(Double(offset) * 86_400))
    }

    func row(_ status: String, deadline: Int? = nil, round: Int = 1, extensionAsked: Bool = false, additions: Int = 0, updated: TimeInterval? = nil) -> JadwalRow {
        JadwalRow(status: status, round: round, deadline: deadline.map(day), late: false, pendingAdditions: additions,
                  hasExtensionRequest: extensionAsked, updatedAt: updated.map { now.addingTimeInterval($0) })
    }
    func reading(_ role: String, _ rows: [JadwalRow], term: Int? = nil, late: Int = 0, english: Bool = false, readAt: Date? = nil) -> JadwalReading {
        JadwalReading(roleID: role, rows: rows, termDeadline: term.map(day), lateTotal: late, readAt: readAt ?? now, english: english)
    }
    func defaults(_ name: String = #function) -> UserDefaults {
        let d = UserDefaults(suiteName: "jadwal.tests.\(name)")!
        d.removePersistentDomain(forName: "jadwal.tests.\(name)")
        return d
    }
    func book(_ d: UserDefaults) -> JadwalCalmBook { JadwalCalmBook(store: LiveCalmStore(prefix: "jadwal.live", defaults: d)) }

    // MARK: Who gets cards

    func testProfessorsStudentsAdvisorsAndOthersGetNothing() {
        for role in ["professor", "student", "advisor", "viewer", "", "admin"] {
            XCTAssertNil(JadwalAudience.of(roleID: role), role)
            XCTAssertTrue(JadwalRules.moments(reading(role, [row("returned"), row("submitted", extensionAsked: true)], term: 1), now: now).isEmpty, role)
        }
        XCTAssertNil(JadwalAudience.of(roleID: nil))
        XCTAssertEqual(JadwalAudience.of(roleID: "committeeChair"), .maker)
        XCTAssertEqual(JadwalAudience.of(roleID: "standard"), .maker)
        XCTAssertEqual(JadwalAudience.of(roleID: "departmentHead"), .head)
        XCTAssertEqual(JadwalAudience.of(roleID: "registrarStaff"), .registrar)
        XCTAssertEqual(JadwalAudience.of(roleID: "viceDean"), .dean)
    }

    func testEachRoleSeesOnlyItsOwnKinds() {
        let rows = [row("returned", deadline: 2), row("committee", deadline: 2, updated: -3600), row("submitted", extensionAsked: true, updated: -7200)]
        for role in ["committeeChair", "standard", "departmentHead", "registrarHead", "collegeRegistrar", "registrarStaff", "registrarDean", "dean", "viceDean"] {
            let audience = JadwalAudience.of(roleID: role)!
            let kinds = Set(JadwalRules.moments(reading(role, rows, term: 2), now: now).map(\.kind))
            XCTAssertTrue(kinds.isSubset(of: Set(audience.kinds)), "\(role): \(kinds)")
        }
        // Extension requests: only the two roles that can grant one.
        let registrarKinds = { (role: String) in Set(JadwalRules.moments(self.reading(role, rows, term: 2), now: self.now).map(\.kind)) }
        XCTAssertTrue(registrarKinds("registrarHead").contains(.extensionRequests))
        XCTAssertTrue(registrarKinds("collegeRegistrar").contains(.extensionRequests))
        XCTAssertFalse(registrarKinds("registrarStaff").contains(.extensionRequests))
        XCTAssertFalse(registrarKinds("registrarDean").contains(.extensionRequests))
        // The dean follows delivery only; the maker never sees a queue.
        XCTAssertEqual(registrarKinds("dean"), [.delivery])
        XCTAssertFalse(registrarKinds("committeeChair").contains(.inbox))
    }

    // MARK: The deadline is a day

    func testInvalidDeadlineDatesNeverBecomeLiveCards() {
        XCTAssertNil(JadwalClock.dayStart("2026-02-29"))
        XCTAssertNil(JadwalClock.dayStart("2026-04-31"))
        XCTAssertNil(JadwalClock.dayStart("2026--12-12"))
        XCTAssertNil(JadwalClock.dayStart("2026-1-12"))
        XCTAssertNotNil(JadwalClock.dayStart("2028-02-29"))
        XCTAssertEqual(JadwalClock.dayStart("2026-12-12T10:00:00Z"), JadwalClock.dayStart("2026-12-12"))
    }

    func testDeadlineIsDayGranularAndPassesAtTheEndOfItsDay() {
        func moment(_ offset: Int, status: String = "drafting") -> JadwalMoment? {
            JadwalRules.moments(reading("committeeChair", [row(status, deadline: offset)]), now: now).first { $0.kind == .deadline }
        }
        XCTAssertEqual(moment(0)?.state.days, 0, "on the deadline day it is today, not past")
        XCTAssertEqual(moment(1)?.state.days, 1)
        XCTAssertEqual(moment(-1)?.state.days, -1)
        XCTAssertEqual(moment(0)?.candidate.endsAt, JadwalClock.endOfDay(ymdToday))
        XCTAssertEqual(moment(3)?.candidate.priority, .endsSoonest)
        XCTAssertEqual(moment(5)?.candidate.priority, .followOnly)
        XCTAssertNotNil(moment(7))
        XCTAssertNil(moment(8), "a deadline more than a week away is not a card")
        XCTAssertNotNil(moment(-3))
        XCTAssertNil(moment(-4), "a passed deadline does not hang for weeks")
        XCTAssertNil(moment(2, status: "submitted"), "a delivered schedule has no deadline card")
        XCTAssertNil(moment(2, status: "accepted"))
        XCTAssertNotNil(moment(2, status: "returned"))
    }

    func testDeadlineWordsNeverShowAClock() {
        for (days, ar, en) in [(0, "اليوم", "Today"), (1, "غداً", "Tomorrow"), (2, "يومان", "2 days"), (5, "5 أيام", "5 days"), (11, "11 يوماً", "11 days"), (-1, "انتهى الموعد", "Past due")] {
            XCTAssertEqual(JadwalWords.daysHero(days, english: false), ar)
            XCTAssertEqual(JadwalWords.daysHero(days, english: true), en)
        }
    }

    func testWaitIsSaidInWholeDaysOnly() {
        XCTAssertNil(JadwalWords.oldest(0, english: false))
        XCTAssertEqual(JadwalWords.oldest(1, english: false), "الأقدم منذ يوم")
        XCTAssertEqual(JadwalWords.oldest(2, english: false), "الأقدم منذ يومين")
        XCTAssertEqual(JadwalWords.oldest(4, english: false), "الأقدم منذ 4 أيام")
        XCTAssertEqual(JadwalWords.oldest(4, english: true), "Oldest 4 days")
        XCTAssertEqual(JadwalWords.deadlineIn(2, english: false), "الموعد بعد يومين")
        XCTAssertEqual(JadwalWords.deadlineIn(0, english: true), "Deadline today")
        let m = JadwalRules.moments(reading("registrarHead", [row("submitted", updated: -3600)]), now: now).first { $0.kind == .inbox }!
        XCTAssertNil(JadwalFace.summary(m.state, kind: .inbox, now: now, stale: false).footnote, "an hour's wait is not an hour-level number on a card")
    }

    // MARK: The path

    func testPathStationsFollowTheStatus() {
        func path(_ status: String) -> JadwalMoment? {
            JadwalRules.moments(reading("committeeChair", [row(status, updated: -3600)]), now: now).first { $0.kind == .path }
        }
        XCTAssertNil(path("drafting"), "nothing to show before the cycle starts")
        XCTAssertEqual(path("committee")?.state.station, 1)
        XCTAssertEqual(path("head")?.state.station, 2)
        XCTAssertEqual(path("submitted")?.state.station, 2)
        XCTAssertEqual(path("returned")?.state.outcome, "back")
        XCTAssertEqual(path("returned")?.candidate.priority, .needsYou)
        XCTAssertEqual(path("committee")?.candidate.priority, .followOnly)
    }

    func testApprovedLingersTenMinutesThenGoes() {
        let fresh = JadwalRules.moments(reading("committeeChair", [row("accepted", updated: -120)]), now: now).first { $0.kind == .path }
        XCTAssertEqual(fresh?.state.outcome, "done")
        XCTAssertEqual(fresh?.state.isFinal, true)
        XCTAssertNotNil(fresh?.finalAt)
        let old = JadwalRules.moments(reading("committeeChair", [row("accepted", updated: -11 * 60)]), now: now).first { $0.kind == .path }
        XCTAssertNil(old, "approved long ago is not news")
        let noTime = JadwalRules.moments(reading("committeeChair", [row("accepted")]), now: now).first { $0.kind == .path }
        XCTAssertNil(noTime, "an approved file with no time cannot be a recent event")
    }

    // MARK: The queue and the other counts

    func testInboxHeatWarmsByTheDay() {
        let r = reading("registrarHead", [row("submitted", updated: -3600), row("submitted", updated: -4 * 86_400), row("committee")])
        let m = JadwalRules.moments(r, now: now).first { $0.kind == .inbox }!
        XCTAssertEqual(m.state.count, 2)
        XCTAssertEqual(m.state.variant, "review")
        let summary = JadwalFace.summary(m.state, kind: .inbox, now: now, stale: false)
        XCTAssertEqual(summary.progress.heat, .hot, "a four day wait is hot")
        XCTAssertEqual(summary.hero, "2")
        let head = JadwalRules.moments(reading("departmentHead", [row("committee", updated: -3600), row("head", additions: 2)]), now: now).first { $0.kind == .inbox }!
        XCTAssertEqual(head.state.count, 2)
        XCTAssertEqual(head.state.variant, "sign")
    }

    func testDeliveryCountsWhoHandedIn() {
        let rows = [row("submitted"), row("accepted"), row("drafting"), row("committee")]
        let m = JadwalRules.moments(reading("registrarDean", rows, term: 2, late: 1), now: now).first { $0.kind == .delivery }!
        XCTAssertEqual(m.state.count, 2)
        XCTAssertEqual(m.state.total, 4)
        XCTAssertEqual(m.candidate.priority, .followOnly)
        XCTAssertEqual(JadwalRules.moments(reading("registrarHead", rows, term: 2), now: now).first { $0.kind == .delivery }?.candidate.priority, .endsSoonest)
        XCTAssertNil(JadwalRules.moments(reading("registrarHead", rows, term: 20), now: now).first { $0.kind == .delivery }, "far from the deadline")
        XCTAssertNil(JadwalRules.moments(reading("registrarHead", [row("submitted")], term: 2), now: now).first { $0.kind == .delivery }, "everybody delivered")
    }

    // MARK: Section 10 scenarios

    func testStaticCardForTwoHoursIsMarkedOldAndNeverFrozenAsFresh() {
        let r = reading("committeeChair", [row("drafting", deadline: 2)])
        let m = JadwalRules.moments(r, now: now).first { $0.kind == .deadline }!
        XCTAssertLessThanOrEqual(m.staleAt.timeIntervalSince(now), JadwalRules.staleAfter)
        let later = now.addingTimeInterval(2 * 3600)
        XCTAssertGreaterThan(later, m.staleAt)
        for english in [false, true] {
            var s = m.state; s.english = english
            let old = JadwalFace.summary(s, kind: .deadline, now: later, stale: true)
            XCTAssertTrue(old.isOld); XCTAssertEqual(old.tone, .muted); XCTAssertEqual(old.compactValue, "–"); XCTAssertNil(old.compactGlyph)
            XCTAssertEqual(old.footnote, JadwalWords.old(english))
            XCTAssertFalse(JadwalFace.hasClock(old))
        }
        // The same for every kind.
        for kind in JadwalKind.allCases {
            var s = m.state; s.count = 3; s.total = 5; s.station = 1; s.since = now
            let old = JadwalFace.summary(s, kind: kind, now: later, stale: true)
            XCTAssertTrue(old.isOld, "\(kind)"); XCTAssertEqual(old.compactValue, "–", "\(kind)")
        }
        // The card never outlives the Kuwait day by its stale date: the day count would be wrong.
        XCTAssertLessThanOrEqual(m.staleAt, JadwalClock.nextMidnight(after: now))
    }

    func testOfflineOrFailedReadChangesNothing() {
        let live = [LiveCard(id: "a", key: "deadline", phase: .active)]
        let plan = JadwalSync.plan(reading: nil, cards: live, lectureCardLive: false, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertNil(plan.moment); XCTAssertNil(plan.keep); XCTAssertTrue(plan.end.isEmpty, "a failed read must not end a card")
        let ended = [LiveCard(id: "z", key: "path", phase: .ended)]
        XCTAssertEqual(JadwalSync.plan(reading: nil, cards: ended, lectureCardLive: false, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now).forget, ["z"])
    }

    func testAppFullyClosedLeavesTheCardOldNotFresh() {
        // Nothing runs while the app is closed: the only thing that changes is the clock. The card, read hours later with the system's
        // stale flag, is old; and a reading from hours ago is never applied as if it were new.
        let m = JadwalRules.moments(reading("departmentHead", [row("committee", updated: -3600)], english: true), now: now).first { $0.kind == .inbox }!
        let hoursLater = now.addingTimeInterval(5 * 3600)
        let face = JadwalFace.summary(m.state, kind: .inbox, now: hoursLater, stale: true)
        XCTAssertTrue(face.isOld)
        XCTAssertNotEqual(face.footnote, "Oldest 1 h")
        XCTAssertTrue(JadwalSync.accepts(readAt: hoursLater, lastApplied: now))
        XCTAssertFalse(JadwalSync.accepts(readAt: now, lastApplied: hoursLater), "a slow, older answer must not overwrite a fresher one")
    }

    func testRelaunchFromMemoryKeepsHiddenEventsAndTheLiveCard() {
        let d = defaults()
        let first = book(d)
        let r = reading("committeeChair", [row("returned", round: 1)])
        let m = JadwalRules.moments(r, now: now).first { $0.kind == .path }!
        first.seen(kind: .path, event: m.state.event)
        XCTAssertEqual(first.hide(kind: .path, event: nil, now: now), .hidden)
        // A new book over the same defaults is a relaunch.
        let relaunched = book(d)
        XCTAssertEqual(relaunched.lastEvent(.path), m.state.event)
        XCTAssertTrue(relaunched.hideMemory.isHidden(eventKey: m.state.event, kind: "path"))
        let hidden = JadwalSync.plan(reading: r, cards: [], lectureCardLive: false, hide: relaunched.hideMemory, settings: relaunched.settings, now: now)
        XCTAssertNil(hidden.moment, "a hidden event does not come back at relaunch")
        // A card that survived the relaunch is kept, not duplicated.
        let shown = JadwalSync.plan(reading: r, cards: [LiveCard(id: "x", key: "path", phase: .active)], lectureCardLive: false,
                                    hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertEqual(shown.keep, "x"); XCTAssertTrue(shown.end.isEmpty)
        XCTAssertEqual(LiveReconcile.atLaunch([LiveCard(id: "1", key: "path", phase: .active), LiveCard(id: "2", key: "path", phase: .stale)]).end, ["2"])
    }

    func testTwoMomentsAtOnceOneCardAndAChip() {
        // The deadline ends soonest; the returned file needs the person. One card, the other is «و1 غيرها».
        let r = reading("committeeChair", [row("returned", deadline: 1)])
        let live = [LiveCard(id: "p", key: "path", phase: .active)]
        let plan = JadwalSync.plan(reading: r, cards: live, lectureCardLive: false, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertEqual(plan.moment?.kind, .deadline)
        XCTAssertEqual(plan.moment?.state.others, 1)
        XCTAssertEqual(plan.end, ["p"], "the other kind's card leaves: one card per person")
        XCTAssertNil(plan.keep)
        let chip = JadwalFace.summary(plan.moment!.state, kind: .deadline, now: now, stale: false).chip
        XCTAssertEqual(chip, "و1 غيرها")
        var en = plan.moment!.state; en.english = true
        XCTAssertEqual(JadwalFace.summary(en, kind: .deadline, now: now, stale: false).chip, "+1 more")
        // Input order never changes the answer.
        let a = JadwalRules.moments(r, now: now), b = Array(a.reversed())
        XCTAssertEqual(JadwalRules.pick(a, hide: LiveHideMemory(), settings: LiveCalmSettings()), JadwalRules.pick(b, hide: LiveHideMemory(), settings: LiveCalmSettings()))
    }

    func testHideThenNewEventShowsAgainAndTheThirdHideAsksOnce() {
        let d = defaults()
        let b = book(d)
        func moment(round: Int) -> JadwalMoment { JadwalRules.moments(reading("committeeChair", [row("returned", round: round)]), now: now).first { $0.kind == .path }! }
        var outcomes: [LiveHideOutcome] = []
        for round in 1...3 {
            let m = moment(round: round)
            XCTAssertNotNil(JadwalRules.pick([m], hide: b.hideMemory, settings: b.settings).primary, "a new event (round \(round)) shows")
            b.seen(kind: .path, event: m.state.event)
            outcomes.append(b.hide(kind: .path, event: m.state.event, now: now))
            XCTAssertNil(JadwalRules.pick([m], hide: b.hideMemory, settings: b.settings).primary, "hidden stays hidden")
        }
        XCTAssertEqual(outcomes, [.hidden, .hidden, .askToStop(kind: "path")])
        XCTAssertEqual(b.askPending, "path")
        XCTAssertEqual(b.hide(kind: .path, event: moment(round: 3).state.event, now: now), .alreadyHidden, "the same event is not counted twice")
        // «Stop» switches the kind off, visibly (the settings page reads OFF) and for good until the person turns it on.
        b.answer(kind: .path, stop: true)
        XCTAssertNil(b.askPending)
        XCTAssertFalse(b.settings.cardAllowed(kind: "path"))
        XCTAssertNil(JadwalRules.pick([moment(round: 9)], hide: b.hideMemory, settings: b.settings).primary)
        // An edit that does not touch that switch leaves the stop standing.
        var edited = b.settings; edited.setCard("deadline", on: false)
        let seen = ["path": true, "deadline": true]   // the page was opened before the «stop»
        let stored = b.saveEdit(edited, seen: seen)
        XCTAssertEqual(stored["path"], false, "the stop stands")
        XCTAssertEqual(stored["deadline"], false)
        // Turning that switch on is the way back, and takes the stop back too.
        var back = b.settings; back.setCard("path", on: true)
        XCTAssertEqual(b.saveEdit(back, seen: stored)["path"], true)
        XCTAssertFalse(b.hideMemory.stopped.contains("path"))
        XCTAssertNotNil(JadwalRules.pick([moment(round: 10)], hide: b.hideMemory, settings: b.settings).primary)
    }

    func testTwoDevicesKeepTheirOwnHides() {
        let a = book(defaults("A")), b = book(defaults("B"))
        let r = reading("departmentHead", [row("committee", updated: -3600)])
        let m = JadwalRules.moments(r, now: now).first { $0.kind == .inbox }!
        XCTAssertEqual(JadwalRules.pick(JadwalRules.moments(r, now: now), hide: a.hideMemory, settings: a.settings),
                       JadwalRules.pick(JadwalRules.moments(r, now: now), hide: b.hideMemory, settings: b.settings), "the same reading, the same pick")
        _ = a.hide(kind: .inbox, event: m.state.event, now: now)
        XCTAssertNil(JadwalRules.pick([m], hide: a.hideMemory, settings: a.settings).primary)
        XCTAssertNotNil(JadwalRules.pick([m], hide: b.hideMemory, settings: b.settings).primary, "a hide on one phone is not a hide on the other (no server)")
    }

    func testALectureCardOutranksEveryMoment() {
        let r = reading("committeeChair", [row("returned", deadline: 1)])
        let live = [LiveCard(id: "d", key: "deadline", phase: .active), LiveCard(id: "e", key: "path", phase: .ended)]
        let plan = JadwalSync.plan(reading: r, cards: live, lectureCardLive: true, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertNil(plan.moment); XCTAssertEqual(plan.end, ["d"]); XCTAssertEqual(plan.forget, ["e"])
        let none = JadwalSync.plan(reading: nil, cards: live, lectureCardLive: true, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertEqual(none.end, ["d"], "even with no reading")
    }

    func testSwitchedOffKindNeverShowsAndNothingElseIsSwitched() {
        var settings = LiveCalmSettings(); settings.setCard("deadline", on: false)
        let r = reading("committeeChair", [row("returned", deadline: 1)])
        let plan = JadwalSync.plan(reading: r, cards: [], lectureCardLive: false, hide: LiveHideMemory(), settings: settings, now: now)
        XCTAssertEqual(plan.moment?.kind, .path)
        XCTAssertEqual(plan.moment?.state.others, 0, "a switched-off kind is not a «+1»")
    }

    func testForgettingThePersonClearsTheirChoices() {
        let d = defaults()
        let b = book(d)
        _ = b.hide(kind: .deadline, event: "dl:x:n", now: now)
        var s = b.settings; s.setCard("path", on: false); b.settings = s
        b.record(.tapped, kind: .inbox)
        b.forgetPerson()
        XCTAssertFalse(b.hideMemory.isHidden(eventKey: "dl:x:n", kind: "deadline"))
        XCTAssertTrue(b.settings.cardAllowed(kind: "path"))
        XCTAssertNil(b.lastEvent(.deadline))
        XCTAssertEqual(b.metrics.kinds["inbox"]?.tapped, 1, "counters hold no person and stay")
    }

    // MARK: Clock skew

    func testClockSkewIsClamped() {
        XCTAssertEqual(JadwalClock.clamp(now.addingTimeInterval(120), now: now), now)
        XCTAssertNil(JadwalClock.clamp(now.addingTimeInterval(20 * 60), now: now))
        XCTAssertEqual(JadwalClock.clamp(now.addingTimeInterval(-60), now: now), now.addingTimeInterval(-60))
        XCTAssertEqual(LiveSyncTrust.clamped(now.addingTimeInterval(60), now: now), now)
        XCTAssertNil(LiveSyncTrust.clamped(now.addingTimeInterval(3600), now: now))
        // A reading from the future is trusted for nothing.
        let future = reading("committeeChair", [row("returned")], readAt: now.addingTimeInterval(3 * 3600))
        let m = JadwalRules.moments(future, now: now).first
        XCTAssertEqual(m?.state.readAt, now, "a reading time ahead of the clock counts as now")
    }

    // MARK: LiveSyncTrust nits

    func testSyncTrustGatesEndingOnAgeAndClock() {
        XCTAssertTrue(LiveSyncTrust.isFresh(now.addingTimeInterval(-9 * 60), now: now))
        XCTAssertFalse(LiveSyncTrust.isFresh(now.addingTimeInterval(-11 * 60), now: now))
        XCTAssertTrue(LiveSyncTrust.isFresh(now.addingTimeInterval(2 * 60), now: now), "a clock a little ahead is fine")
        XCTAssertFalse(LiveSyncTrust.isFresh(now.addingTimeInterval(30 * 60), now: now), "a clock far ahead is not trusted")
        XCTAssertFalse(LiveSyncTrust.isFresh(nil, now: now))
        XCTAssertFalse(LiveSyncTrust.isToday(now.addingTimeInterval(30 * 86_400), now: now))
    }

    func testAFreshRewriteKeepsTheServersChangedNotice() {
        let start = now.addingTimeInterval(1800), end = now.addingTimeInterval(5400)
        let onCard = LiveLectureState(courseCode: "CS101", room: "B2", start: start, end: end, after: 0, english: false, changed: .room)
        let derived = LiveLectureState(courseCode: "CS101", room: "B2", start: start, end: end, after: 1, english: false)
        XCTAssertTrue(LiveSyncTrust.mayRewrite(existing: onCard, derived: derived, readAt: now.addingTimeInterval(-60), now: now))
        let written = LiveSyncTrust.rewritten(existing: onCard, derived: derived)
        XCTAssertEqual(written.changed, .room, "the person has not yet seen that the room changed")
        XCTAssertEqual(written.after, 1, "the rest follows the reading")
        let other = LiveLectureState(courseCode: "CS202", room: "B2", start: start, end: end, after: 0)
        XCTAssertNil(LiveSyncTrust.rewritten(existing: onCard, derived: other).changed, "another lecture does not inherit it")
        XCTAssertFalse(LiveSyncTrust.mayRewrite(existing: onCard, derived: derived, readAt: now.addingTimeInterval(-3600), now: now), "an old reading never rewrites a changed card")
    }

    // MARK: Every string on the lock screen

    func testEveryLockScreenStringIsPlainWordsAndCounts() {
        var states: [(JadwalKind, JadwalMomentState)] = []
        for role in ["committeeChair", "departmentHead", "registrarHead", "registrarDean"] {
            for english in [false, true] {
                let r = reading(role, [row("returned", deadline: 1, round: 2, extensionAsked: true, updated: -90_000), row("committee", updated: -3600), row("submitted", updated: -4 * 86_400), row("accepted", updated: -60)], term: 1, late: 2, english: english)
                for m in JadwalRules.moments(r, now: now) { states.append((m.kind, m.state)) }
            }
        }
        XCTAssertGreaterThan(states.count, 10)
        var kinds = Set<JadwalKind>()
        for (kind, state) in states {
            kinds.insert(kind)
            for stale in [false, true] {
                var s = state; s.others = 2
                let summary = JadwalFace.summary(s, kind: kind, now: now, stale: stale)
                let all = [summary.hero, summary.title ?? "", summary.footnote ?? "", summary.compactValue, summary.chip ?? "", summary.stateWord ?? "", summary.spoken(english: s.english)]
                XCTAssertFalse(summary.hero.isEmpty, "\(kind)")
                XCTAssertFalse(JadwalFace.hasClock(summary), "\(kind): \(all)")
                let text = all.joined(separator: " | ")
                for secret in ["@", "KD", "د.ك", "KWD", "http", "جامعة", "كلية", "قسم "] { XCTAssertFalse(text.contains(secret), "\(kind) \(secret): \(text)") }
                // One language per card: Arabic cards hold no Latin words, English cards no Arabic letters.
                let latinWord = text.range(of: "[A-Za-z]{2,}", options: .regularExpression) != nil
                let arabic = text.range(of: "[\\u{0600}-\\u{06FF}]", options: .regularExpression) != nil
                if s.english { XCTAssertFalse(arabic, "\(kind): \(text)") } else { XCTAssertFalse(latinWord, "\(kind): \(text)") }
                // Arabic-Indic digits never appear (Latin digits in both languages).
                XCTAssertNil(text.range(of: "[\\u{0660}-\\u{0669}]", options: .regularExpression), text)
            }
        }
        XCTAssertEqual(kinds, Set(JadwalKind.allCases), "the audit covered every kind")
    }

    func testKindsAreRegisteredStaticLabels() {
        for kind in JadwalKind.allCases { XCTAssertEqual(LiveMetrics.cleanKind(kind.rawValue), kind.rawValue) }
        XCTAssertEqual(JadwalKind.labels, ["deadline", "path", "inbox", "extension", "delivery"])
        var m = LiveMetrics()
        XCTAssertTrue(m.record(.shown, kind: "inbox", allowed: JadwalKind.labels))
        XCTAssertFalse(m.record(.shown, kind: "someone", allowed: JadwalKind.labels))
    }

    func testStateIsAdditiveJSON() throws {
        let s = JadwalMomentState(english: true, event: "p:returned:1", readAt: now)
        let data = try JSONEncoder().encode(s)
        XCTAssertEqual(try JSONDecoder().decode(JadwalMomentState.self, from: data), s)
    }

    // MARK: Review round: the question, the first read, sign-out, windows

    @MainActor
    func testTheQuestionWaitsForTheAppAndIsNeverLost() async {
        let b = book(defaults())
        b.askPending = "path"
        var shown = 0
        // The third hide came from the Lock Screen: the app is not in front, so nothing is asked and nothing is lost.
        var active = false
        let none = await JadwalQuestion.run(book: b, appActive: { active }) { _ in shown += 1; return true }
        XCTAssertNil(none); XCTAssertEqual(shown, 0); XCTAssertEqual(b.askPending, "path")
        // Inactive then active (the app comes to the front): now it is asked, once.
        active = true
        let answer = await JadwalQuestion.run(book: b, appActive: { active }) { _ in shown += 1; return nil }
        XCTAssertNil(answer, "an alert that went away with no button answers nothing")
        XCTAssertEqual(shown, 1); XCTAssertEqual(b.askPending, "path", "still pending for the next time")
        let stop = await JadwalQuestion.run(book: b, appActive: { active }) { _ in shown += 1; return true }
        XCTAssertEqual(stop, true); XCTAssertEqual(shown, 2)
        XCTAssertNil(b.askPending)
        XCTAssertFalse(b.settings.cardAllowed(kind: "path"))
        let again = await JadwalQuestion.run(book: b, appActive: { active }) { _ in shown += 1; return true }
        XCTAssertNil(again); XCTAssertEqual(shown, 2, "asked once")
    }

    func testKeepAnswerKeepsTheKindOn() async {
        let b = book(defaults())
        b.askPending = "inbox"
        let keep = await JadwalQuestion.run(book: b, appActive: { true }) { _ in false }
        XCTAssertEqual(keep, false)
        XCTAssertTrue(b.settings.cardAllowed(kind: "inbox"))
        XCTAssertNil(b.askPending)
    }

    func testTheFirstReadHappensOnColdLaunchOrSignIn() {
        // Nothing read yet (a cold launch): the first, unforced read is allowed at once, signed in and in front.
        var gate = JadwalRefreshGate(signedIn: true, enabled: true, refreshing: false, lastRefresh: .distantPast)
        XCTAssertTrue(gate.allows(now: now, force: false))
        gate.signedIn = false
        XCTAssertFalse(gate.allows(now: now, force: false), "not before sign-in")
        gate.signedIn = true; gate.refreshing = true
        XCTAssertFalse(gate.allows(now: now, force: true), "one read at a time")
        gate.refreshing = false; gate.lastRefresh = now.addingTimeInterval(-120)
        XCTAssertFalse(gate.allows(now: now, force: false), "ten minutes apart")
        XCTAssertTrue(gate.allows(now: now, force: true), "a forced one a minute apart")
        gate.enabled = false
        XCTAssertFalse(gate.allows(now: now, force: true), "switched off")
    }

    func testAnAnswerThatStartedBeforeSignOutIsDropped() {
        var g = JadwalGeneration()
        let token = g.value
        XCTAssertTrue(g.isCurrent(token))
        g.forget()
        XCTAssertFalse(g.isCurrent(token), "the previous person's read never applies")
        XCTAssertTrue(g.isCurrent(g.value))
    }

    func testInProgressShowsOnlyAfterAFreshMove() {
        func path(_ updated: TimeInterval?) -> JadwalMoment? {
            JadwalRules.moments(reading("departmentHead", [row("head", updated: updated)]), now: now).first { $0.kind == .path }
        }
        XCTAssertNotNil(path(-3600))
        XCTAssertNotNil(path(-5 * 3600))
        XCTAssertNil(path(-7 * 3600), "a file that has sat for hours is not news")
        XCTAssertNil(path(nil), "no move time, no card")
        XCTAssertNil(path(30 * 86_400), "a wrong clock is trusted for nothing")
        let back = JadwalRules.moments(reading("departmentHead", [row("returned", updated: -30 * 3600)]), now: now).first { $0.kind == .path }
        XCTAssertNotNil(back, "a returned file still needs the person, however old")
    }

    func testAnOldCachedReadingNeverStartsACard() {
        let r = reading("committeeChair", [row("returned", deadline: 1)], readAt: now.addingTimeInterval(-3 * 3600))
        let plan = JadwalSync.plan(reading: r, cards: [], lectureCardLive: false, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now)
        XCTAssertNil(plan.moment, "born stale: not started")
        let fresh = reading("committeeChair", [row("returned", deadline: 1)], readAt: now.addingTimeInterval(-60))
        XCTAssertNotNil(JadwalSync.plan(reading: fresh, cards: [], lectureCardLive: false, hide: LiveHideMemory(), settings: LiveCalmSettings(), now: now).moment)
    }

    func testReinstatedLectureIsNotKeptCancelled() {
        let start = now.addingTimeInterval(1800), end = now.addingTimeInterval(5400)
        let cancelled = LiveLectureState(courseCode: "CS101", room: "B2", start: start, end: end, after: 0, english: false, changed: .cancelled)
        let derived = LiveLectureState(courseCode: "CS101", room: "B2", start: start, end: end, after: 0, english: false)
        XCTAssertNil(LiveSyncTrust.rewritten(existing: cancelled, derived: derived).changed)
    }

    func testCardLinkKnowsWhetherTheRoleHasTheChangesScreen() {
        let on = JadwalRules.moments(reading("committeeChair", [row("returned")]), now: now).first!.state
        XCTAssertNil(on.opensChanges)
        var r = reading("standard", [row("returned")]); r.opensChanges = false
        XCTAssertEqual(JadwalRules.moments(r, now: now).first!.state.opensChanges, false)
        let old = try! JSONDecoder().decode(JadwalMomentState.self, from: try! JSONEncoder().encode(on))
        XCTAssertNil(old.opensChanges, "an older card has no such field")
    }
}

final class LockScreenMainSwitchTests: XCTestCase {
    func testMainSwitchOffOutlivesAChangeOfPersonAndKeepsTheChoicesUnderneath() {
        let defaults = UserDefaults(suiteName: "lock-page-\(UUID().uuidString)")!
        let book = JadwalCalmBook(store: LiveCalmStore(prefix: "t", defaults: defaults))
        var settings = LiveCalmSettings()
        settings.setCard("path", on: false)
        settings.allOff = true
        book.saveEdit(settings, seen: ["path": true])
        XCTAssertTrue(book.settings.allOff)
        XCTAssertEqual(book.settings.disabledCards, ["path"], "the main switch is not an edit of every card")
        var back = book.settings
        back.allOff = false
        book.saveEdit(back, seen: ["path": false])
        XCTAssertTrue(book.settings.cardAllowed(kind: "inbox"))
        XCTAssertFalse(book.settings.cardAllowed(kind: "path"))
        book.saveEdit(settings, seen: ["path": false])
        book.forgetPerson()
        XCTAssertTrue(book.settings.allOff)
    }

    func testEveryKindOffBecomesTheMainSwitchOff() {
        var settings = LiveCalmSettings()
        settings.setCard(LockScreenPageRules.lecture, on: false)
        XCTAssertTrue(LockScreenPageRules.normalised(settings, kinds: [LockScreenPageRules.lecture]).allOff)
        XCTAssertFalse(LockScreenPageRules.normalised(settings, kinds: [LockScreenPageRules.lecture, "path"]).allOff)
    }
}
