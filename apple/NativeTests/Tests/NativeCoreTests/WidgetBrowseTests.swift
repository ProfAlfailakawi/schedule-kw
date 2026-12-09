import XCTest
@testable import SharedLogic

/// The interactive widget's browsing, the intents' lectures and Siri's silent lines (all Kuwait time).
final class WidgetBrowseTests: XCTestCase {
    private var cal: Calendar = {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = ScheduleShared.kuwait
        return c
    }()

    /// Tuesday 2026-12-08 in Kuwait at hh:mm.
    private func at(_ h: Int, _ m: Int = 0) -> Date {
        cal.date(from: DateComponents(year: 2026, month: 12, day: 8, hour: h, minute: m))!
    }

    private func lecture(_ id: Int, _ h: Int, _ name: String, room: String = "") -> BriefLecture {
        BriefLecture(id: id, courseName: name, courseCode: "C\(id)", instructor: "", room: room,
                     start: at(h), end: at(h, 50))
    }

    private var day: Briefing {
        // Out of order on purpose: the widget numbers them by time.
        Briefing(updatedAt: at(7), termName: "", weekend: false,
                 lectures: [lecture(3, 12, "ثالثة"), lecture(1, 8, "أولى", room: "قاعة 12"), lecture(2, 10, "ثانية")],
                 conflicts: nil, readiness: nil, headline: nil)
    }

    func testKeyIsStableAndDistinguishesRepeatedIds() {
        let a = BriefLecture(id: 0, courseName: "x", courseCode: "", instructor: "", room: "", start: at(8), end: at(9))
        let b = BriefLecture(id: 0, courseName: "x", courseCode: "", instructor: "", room: "", start: at(10), end: at(11))
        XCTAssertNotEqual(a.key, b.key)
        XCTAssertEqual(a.key, BriefLecture(id: 0, courseName: "y", courseCode: "", instructor: "", room: "", start: at(8), end: at(9)).key)
    }

    func testShownFollowsTheClockWithoutAChoice() {
        let shown = day.shown(at: at(9), pin: nil)
        XCTAssertEqual(shown?.lecture.id, 2)
        XCTAssertEqual(shown?.index, 1)
        XCTAssertEqual(shown?.count, 3)
        XCTAssertEqual(shown?.phase, .upcoming)
        XCTAssertEqual(shown?.pinned, false)
        XCTAssertEqual(day.shown(at: at(8, 20), pin: nil)?.phase, .running)
        XCTAssertNil(day.shown(at: at(13), pin: nil), "the day is over")
    }

    func testStepBackAndForthThenBackToNowClearsTheChoice() {
        let now = at(9)
        let back = day.step(-1, at: now, pin: nil)
        XCTAssertNotNil(back)
        let shown = day.shown(at: now, pin: back)
        XCTAssertEqual(shown?.lecture.id, 1)
        XCTAssertEqual(shown?.phase, .done)
        XCTAssertEqual(shown?.pinned, true)
        XCTAssertFalse(shown!.hasPrevious)
        // Forward again lands on the clock's own lecture: the choice is dropped.
        XCTAssertNil(day.step(1, at: now, pin: back))
    }

    func testStepIsClampedToTheDay() {
        let now = at(9)
        let last = day.step(5, at: now, pin: nil)
        XCTAssertEqual(day.shown(at: now, pin: last)?.lecture.id, 3)
        XCTAssertFalse(day.shown(at: now, pin: last)!.hasNext)
        let first = day.step(-9, at: now, pin: nil)
        XCTAssertEqual(day.shown(at: now, pin: first)?.lecture.id, 1)
    }

    func testAfterTheLastLectureBackShowsTheLastOne() {
        let now = at(14)
        let pin = day.step(-1, at: now, pin: nil)
        XCTAssertEqual(day.shown(at: now, pin: pin)?.lecture.id, 3)
        XCTAssertEqual(day.shown(at: now, pin: pin)?.phase, .done)
    }

    func testChoiceFadesBackToNow() {
        let pin = day.step(1, at: at(9), pin: nil)!
        XCTAssertEqual(day.shown(at: at(9, 5), pin: pin)?.lecture.id, 3)
        XCTAssertEqual(day.shown(at: at(9, 11), pin: pin)?.lecture.id, 2, "after ten minutes the widget follows the clock again")
        XCTAssertEqual(pin.expires, at(9, 10))
    }

    func testPinnedLectureMissingFromANewReadingIsIgnored() {
        let stale = WidgetFocus(key: "999@0", setAt: at(9))
        XCTAssertEqual(day.shown(at: at(9, 1), pin: stale)?.lecture.id, 2)
        XCTAssertNil(day.pin(key: "999@0", at: at(9)))
    }

    func testTappingARowPinsItUnlessItIsTheClocksOwn() {
        let l3 = day.ordered[2]
        XCTAssertEqual(day.pin(key: l3.key, at: at(9))?.key, l3.key)
        XCTAssertNil(day.pin(key: day.ordered[1].key, at: at(9)))
    }

    func testEmptyDayHasNothingToStep() {
        let empty = Briefing(updatedAt: at(7), termName: "", weekend: true, lectures: [], conflicts: nil, readiness: nil, headline: nil)
        XCTAssertNil(empty.step(1, at: at(9), pin: nil))
        XCTAssertNil(empty.shown(at: at(9), pin: nil))
    }

    func testFocusRoundTripsThroughJSON() throws {
        let f = WidgetFocus(key: "2@123", setAt: Date(timeIntervalSince1970: 1_000))
        let e = JSONEncoder(); e.dateEncodingStrategy = .secondsSince1970
        let d = JSONDecoder(); d.dateDecodingStrategy = .secondsSince1970
        XCTAssertEqual(try d.decode(WidgetFocus.self, from: e.encode(f)), f)
    }

    // MARK: Siri / Shortcuts lines (returned as values, never spoken)

    func testNextLine() {
        XCTAssertEqual(BriefingText.next(nil, at: at(9)), BriefingText.signedOut)
        XCTAssertEqual(BriefingText.next(day, at: at(8, 10)), "الجارية الآن أولى في قاعة 12، حتى 08:50.")
        XCTAssertEqual(BriefingText.next(day, at: at(9)), "التالية ثانية، اليوم 10:00.")
        XCTAssertEqual(BriefingText.next(day, at: at(13)), "لا محاضرات باقية اليوم.")
        var weekend = day; weekend.lectures = []; weekend.weekend = true
        XCTAssertEqual(BriefingText.next(weekend, at: at(9)), "عطلة نهاية الأسبوع، لا محاضرات اليوم.")
    }

    func testDayLine() {
        XCTAssertEqual(BriefingText.day(day, at: at(9)), "3 محاضرات اليوم، باقٍ منها محاضرتان.")
        XCTAssertEqual(BriefingText.day(day, at: at(13)), "3 محاضرات اليوم، وانتهت كلها.")
        var none = day; none.lectures = []
        XCTAssertEqual(BriefingText.day(none, at: at(9)), "لا محاضرات اليوم.")
    }

    func testOrderedIsByTime() {
        XCTAssertEqual(day.ordered.map(\.id), [1, 2, 3])
    }

    // MARK: A snapshot from another day is never «اليوم»

    /// Thursday 2026-12-03 at hh:mm, Kuwait.
    private func thursday(_ h: Int, _ m: Int = 0) -> Date {
        cal.date(from: DateComponents(year: 2026, month: 12, day: 3, hour: h, minute: m))!
    }

    private var thursdaySnapshot: Briefing {
        Briefing(updatedAt: thursday(7), termName: "", weekend: false,
                 lectures: [BriefLecture(id: 1, courseName: "خميس", courseCode: "", instructor: "", room: "",
                                         start: thursday(8), end: thursday(9))],
                 conflicts: nil, readiness: nil, headline: nil)
    }

    func testTodayKeepsOnlyTheSameKuwaitDay() {
        XCTAssertEqual(day.today(at: at(9)).lectures.count, 3)
        // Asked on Sunday (and on the Tuesday above): Thursday's lectures are gone.
        let sunday = cal.date(from: DateComponents(year: 2026, month: 12, day: 6, hour: 9))!
        XCTAssertTrue(thursdaySnapshot.today(at: sunday).lectures.isEmpty)
        XCTAssertTrue(thursdaySnapshot.today(at: at(9)).lectures.isEmpty)
    }

    func testTodayUsesKuwaitMidnightNotUTC() {
        // 01:30 Friday in Kuwait is still Thursday 22:30 UTC: the Thursday lecture is not today any more.
        let fridayEarly = cal.date(from: DateComponents(year: 2026, month: 12, day: 4, hour: 1, minute: 30))!
        XCTAssertTrue(thursdaySnapshot.today(at: fridayEarly).lectures.isEmpty)
        XCTAssertEqual(thursdaySnapshot.today(at: thursday(23, 59)).lectures.count, 1)
    }

    func testStaleWeekendFlagIsDropped() {
        var friday = thursdaySnapshot
        friday.lectures = []; friday.weekend = true
        XCTAssertFalse(friday.today(at: at(9)).weekend)
        XCTAssertTrue(friday.today(at: thursday(10)).weekend)
    }

    func testDayLineOnAStaleSnapshotIsAnEmptyDay() {
        XCTAssertEqual(BriefingText.day(thursdaySnapshot, at: at(9)), "لا محاضرات اليوم.")
        XCTAssertEqual(BriefingText.day(thursdaySnapshot, at: thursday(10)), "محاضرة واحدة اليوم، وانتهت كلها.")
    }

    func testStaleSnapshotHasNothingToBrowse() {
        let stale = thursdaySnapshot.today(at: at(9))
        XCTAssertNil(stale.shown(at: at(9), pin: nil))
        XCTAssertNil(stale.step(-1, at: at(9), pin: nil))
        XCTAssertNil(stale.pin(key: thursdaySnapshot.lectures[0].key, at: at(9)))
    }
}
