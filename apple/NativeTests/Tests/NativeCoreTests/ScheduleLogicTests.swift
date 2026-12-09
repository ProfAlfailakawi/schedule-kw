import XCTest
@testable import ScheduleLogic

final class ScheduleLogicTests: XCTestCase {

    /// The Duo rail shows only on positive evidence that the tabs run down the side.
    func testTabsSideNeedsPositiveEvidence() {
        XCTAssertTrue(TabsSide.onSide(visible: true, inWindow: true, width: 80, height: 620))
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 390, height: 83), "bottom bar")
        XCTAssertFalse(TabsSide.onSide(visible: false, inWindow: true, width: 80, height: 620), "hidden bar")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: false, width: 80, height: 620), "bar not in a window")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 0, height: 0), "not laid out yet")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 0, height: 620), "zero width")
        XCTAssertFalse(TabsSide.onSide(visible: true, inWindow: true, width: 90, height: 90), "square: no evidence")
    }

    /// Rail shown: the page sits below the bar and is told so; rail hidden: nothing changes.
    func testDuoRailInsetsThePageAndMarksIt() {
        XCTAssertFalse(TabsSide.ignoresTop(requested: true, railShown: true), "never under the bar")
        XCTAssertTrue(TabsSide.ignoresTop(requested: true, railShown: false), "hidden bar: unchanged")
        XCTAssertFalse(TabsSide.ignoresTop(requested: false, railShown: false))
        XCTAssertEqual(TabsSide.railScript(true), "document.documentElement.setAttribute('data-duo-rail','1')")
        XCTAssertEqual(TabsSide.railScript(false), "document.documentElement.removeAttribute('data-duo-rail')")
    }

    /// `data-duo-rail` has one owner: bar shown + web view in a top-level web tab + signed in, nothing less.
    func testDuoRailAttributeHasOneRule() {
        XCTAssertTrue(TabsSide.railAttribute(barShown: true, webInRailedTab: true, signedIn: true))
        XCTAssertFalse(TabsSide.railAttribute(barShown: false, webInRailedTab: true, signedIn: true), "bar hidden")
        XCTAssertFalse(TabsSide.railAttribute(barShown: true, webInRailedTab: false, signedIn: true), "«المزيد», split, bare or a native screen")
        XCTAssertFalse(TabsSide.railAttribute(barShown: true, webInRailedTab: true, signedIn: false), "signed out")
    }

    private func dec<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
        try JSONDecoder().decode(type, from: Data(json.utf8))
    }

    func testMinutesAndClock() {
        XCTAssertEqual(TimetableLogic.minutes("08:30"), 510)
        XCTAssertEqual(TimetableLogic.minutes("bad"), 0)
        XCTAssertEqual(TimetableLogic.clock(510), "08:30")
    }

    func testConflictsInstructorAndRoomButNotTouchingEnds() {
        let a = ScheduleRow(id: 1, instructorId: 7, days: [0], start: "08:00", end: "09:30", roomCode: "A1")
        let b = ScheduleRow(id: 2, instructorId: 7, days: [0], start: "09:00", end: "10:00", roomCode: "B2")
        let c = ScheduleRow(id: 3, instructorId: 9, days: [0], start: "09:30", end: "10:30", roomCode: "A1")
        let d = ScheduleRow(id: 4, instructorId: 7, days: [1], start: "08:00", end: "09:30", roomCode: "A1")
        let r = TimetableLogic.conflicts(in: [a, b, c, d])
        XCTAssertEqual(r[1], [.instructor])
        XCTAssertEqual(r[2], [.instructor])
        XCTAssertNil(r[3], "touching ends are not a clash")
        XCTAssertNil(r[4], "another day is not a clash")
    }

    func testArabicFolding() {
        XCTAssertEqual(TimetableLogic.fold("أحمد"), TimetableLogic.fold("احمد"))
        XCTAssertEqual(TimetableLogic.fold("مدرسة"), TimetableLogic.fold("مدرسه"))
        XCTAssertEqual(TimetableLogic.fold("على"), TimetableLogic.fold("علي"))
    }

    func testKuwaitClockIsUTCPlusThree() {
        // 2026-12-06 (Sunday) 21:30 UTC is Monday 00:30 in Kuwait.
        var c = DateComponents(); c.year = 2026; c.month = 12; c.day = 6; c.hour = 21; c.minute = 30
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(secondsFromGMT: 0)!
        let k = TimetableLogic.kuwaitClock(cal.date(from: c)!)
        XCTAssertEqual(k.minutes, 30)
    }

    func testKuwaitDayTurnsAtKuwaitMidnight() {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(secondsFromGMT: 0)!
        func utc(_ d: Int, _ h: Int, _ m: Int) -> Date {
            var c = DateComponents(); c.year = 2026; c.month = 12; c.day = d; c.hour = h; c.minute = m
            return cal.date(from: c)!
        }
        // 20:59 UTC is still 23:59 on the 6th in Kuwait; 21:00 UTC is already the 7th.
        XCTAssertEqual(TimetableLogic.kuwaitDay(utc(6, 20, 59)), "2026-12-06")
        XCTAssertEqual(TimetableLogic.kuwaitDay(utc(6, 21, 0)), "2026-12-07")
        XCTAssertNotEqual(TimetableLogic.kuwaitDay(utc(6, 20, 59)), TimetableLogic.kuwaitDay(utc(6, 21, 0)))
    }

    func testHomePhaseAndSpoken() {
        XCTAssertEqual(HomeLogic.phase(start: "10:00", end: "11:00", nowMinutes: 590), .upcoming(minutesLeft: 10))
        XCTAssertEqual(HomeLogic.phase(start: "10:00", end: "11:00", nowMinutes: 630), .running(minutesLeft: 30))
        XCTAssertEqual(HomeLogic.phase(start: "10:00", end: "11:00", nowMinutes: 700), .done)
        XCTAssertEqual(HomeLogic.spoken(minutes: 85), "ساعة و25 دقيقة")
        XCTAssertEqual(HomeLogic.spoken(minutes: 0), "الآن")
        XCTAssertNil(HomeLogic.delta(5, nil))
        XCTAssertEqual(HomeLogic.delta(8, 5), 3)
        XCTAssertEqual(HomeLogic.occupancyTone(95), "warning")
    }

    func testDefaultTermPrefersOpenStartedTerm() throws {
        let terms = try dec([ScheduleTerm].self, """
        [{"AdTermId":1,"AdTermName":"أول","AdTermStart":"2026-09-01","AdTermClosed":false},
         {"AdTermId":2,"AdTermName":"ثان","AdTermStart":"2027-02-01","AdTermClosed":false},
         {"AdTermId":0,"AdTermName":"قديم","AdTermStart":"2025-01-01","AdTermClosed":true}]
        """)
        let now = ChangesLogic.parseISODate("2026-12-06")!
        XCTAssertEqual(ChangesLogic.defaultTerm(terms, now: now)?.AdTermId, 1)
        XCTAssertEqual(ChangesLogic.isoDate(now), "2026-12-06")
        XCTAssertNil(ChangesLogic.parseISODate("x"))
    }

    func testNotificationSeenKeyStripsPlanningPrefix() throws {
        let a = try dec(NotificationItem.self, #"{"id":"term-2:request:abc","tone":"action","title":"t","termId":2}"#)
        let b = try dec(NotificationItem.self, #"{"id":"request:abc","tone":"action","title":"t","termId":2}"#)
        XCTAssertEqual(NotificationLogic.seenKey(a), "2:request:abc")
        XCTAssertEqual(NotificationLogic.seenKey(a), NotificationLogic.seenKey(b))
        XCTAssertEqual(NotificationLogic.unreadCount([a, b], seen: ["2:request:abc"]), 0)
    }

    func testNotificationsDecodeLeniently() throws {
        let n = try dec(NotificationsData.self, #"{"termName":"x","items":[{"id":"a","tone":"alert","title":"عنوان","detail":"d","view":"simulation","termId":1}],"extra":1}"#)
        XCTAssertEqual(n.items.count, 1)
        XCTAssertEqual(NotificationLogic.sorted(n.items).first?.id, "a")
        let empty = try dec(NotificationsData.self, "{}")
        XCTAssertTrue(empty.items.isEmpty)
    }

    func testSearchMinimumLength() {
        XCTAssertFalse(SearchLogic.isSearchable("a "))
        XCTAssertTrue(SearchLogic.isSearchable("اح"))
    }

    func testWorkspaceDecodesServerShape() throws {
        let w = try dec(ScheduleWorkspace.self, """
        {"context":{"collegeId":1,"sectionId":1,"termId":2},
         "colleges":[{"AdCollegeId":1,"AdCollegeCode":"01","AdCollegeName":"التربية"}],
         "sections":[{"AdSectionId":1,"AdCollegeId":1,"AdSectionCode":"09","AdSectionName":"قسم"}],
         "terms":[{"AdTermId":2,"AdTermName":"ثان"}],
         "rows":[{"id":"5","AdCourseName":"مقرر","SCode":"01","AdInstructorId":3,"fsunday":1,"fthursday":true,"fstarttime":"08:00","fendtime":"09:30","AdRoomCode":"R1"}],
         "instructors":[],"courses":[]}
        """)
        XCTAssertEqual(w.rows.first?.id, 5)
        XCTAssertEqual(w.rows.first?.days, [0, 4])
        XCTAssertEqual(w.rows.first?.courseName, "مقرر")
        XCTAssertEqual(TimetableLogic.byDay(w.rows).count >= 1, true)
    }

    func testRowSurvivesCacheRoundTrip() throws {
        let r = ScheduleRow(id: 9, courseName: "م", days: [2], start: "10:00", end: "11:00", roomCode: "X")
        let back = try JSONDecoder().decode(ScheduleRow.self, from: JSONEncoder().encode(r))
        XCTAssertEqual(back, r)
    }

    func testInboxTotalsDefaultToZero() throws {
        let i = try dec(ApprovalInbox.self, #"{"rows":[]}"#)
        XCTAssertEqual(i.totals?.waiting ?? 0, 0)
    }
}
