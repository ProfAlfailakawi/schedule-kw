import XCTest
@testable import SharedLogic

/// The week the widgets keep, merged with the briefing this phone holds (Shared/ScheduleGlance.swift).
final class ScheduleGlanceTests: XCTestCase {
    /// Sunday 2026-12-06, 07:00 Kuwait.
    private let sunday = Date(timeIntervalSince1970: 1_796_529_600)

    private func briefing(at date: Date, lectures: [BriefLecture] = []) -> Briefing {
        Briefing(updatedAt: date, termName: "", weekend: false, lectures: lectures, conflicts: 2, readiness: 80, headline: "x")
    }
    private func lecture(_ date: Date) -> BriefLecture {
        BriefLecture(id: 1, courseName: "تصميم التعليم", courseCode: "EDT 210", instructor: "د. فلان", room: "A",
                     start: date.addingTimeInterval(2 * 3600), end: date.addingTimeInterval(3 * 3600))
    }
    private var week: ScheduleGlance {
        let l = GlanceLecture(id: 1, code: "EDT 210", room: "B12", start: 540, end: 630, section: 100)
        let other = GlanceLecture(id: 2, code: "MATH 1", room: "C", start: 660, end: 720, section: 200)
        return ScheduleGlance(english: false, sections: [GlanceSection(id: 100, name: "أ"), GlanceSection(id: 200, name: "ب")],
                              days: [[l, other], [other], [], [], []])
    }

    func testSignedOutShowsNothingEvenWithAWeekLeftBehind() {
        XCTAssertNil(ScheduleDay.face(briefing: nil, week: week, checkedAt: sunday, at: sunday).briefing)
    }

    func testTheNewerReadingDecidesAndNamesComeFromThePhone() {
        let face = ScheduleDay.face(briefing: briefing(at: sunday, lectures: [lecture(sunday)]), week: week, checkedAt: sunday.addingTimeInterval(60), at: sunday)
        XCTAssertEqual(face.briefing?.lectures.map(\.room), ["B12", "C"])
        XCTAssertEqual(face.briefing?.lectures.first?.courseName, "تصميم التعليم")
        XCTAssertEqual(face.briefing?.lectures.map(\.instructor), ["", ""])
        let older = ScheduleDay.face(briefing: briefing(at: sunday, lectures: [lecture(sunday)]), week: week, checkedAt: sunday.addingTimeInterval(-60), at: sunday)
        XCTAssertEqual(older.briefing?.lectures.map(\.room), ["A"])
    }

    func testAFreshWeekNeverMakesDayOldFiguresLookNew() {
        let later = sunday.addingTimeInterval(26 * 3600)
        let face = ScheduleDay.face(briefing: briefing(at: sunday), week: week, checkedAt: later, at: later)
        XCTAssertEqual(face.briefing?.lectures.map(\.room), ["C"])
        XCTAssertNil(face.briefing?.readiness)
        XCTAssertNil(face.briefing?.conflicts)
        XCTAssertNil(face.briefing?.headline)
        XCTAssertTrue(face.figuresAged)
        XCTAssertFalse(face.stale)
    }

    func testAnOldWeekStaysOldBesideANewerBriefing() {
        let later = sunday.addingTimeInterval(3 * 24 * 3600)
        let face = ScheduleDay.face(briefing: briefing(at: later), week: week, checkedAt: sunday, at: later, section: 100)
        XCTAssertEqual(face.briefing?.updatedAt, sunday)
        XCTAssertTrue(face.old)
    }

    func testWithoutAWeekAnotherDayIsStaleNotEmpty() {
        let monday = sunday.addingTimeInterval(24 * 3600)
        let face = ScheduleDay.face(briefing: briefing(at: sunday, lectures: [lecture(sunday)]), week: nil, checkedAt: nil, at: monday)
        XCTAssertTrue(face.stale)
        XCTAssertEqual(face.briefing?.lectures.count, 0)
        let friday = sunday.addingTimeInterval(5 * 24 * 3600)
        XCTAssertFalse(ScheduleDay.face(briefing: briefing(at: sunday), week: nil, checkedAt: nil, at: friday).stale)
    }

    func testTwoWeeksWithoutAReadingHidesTheTimetable() {
        let late = sunday.addingTimeInterval(14 * 24 * 3600)
        let face = ScheduleDay.face(briefing: briefing(at: sunday), week: week, checkedAt: sunday, at: late)
        XCTAssertTrue(face.stale)
        XCTAssertEqual(face.briefing?.lectures.count, 0)
    }

    func testAChosenDepartment() {
        let face = ScheduleDay.face(briefing: briefing(at: sunday.addingTimeInterval(60)), week: week, checkedAt: sunday, at: sunday, section: 200)
        XCTAssertEqual(face.briefing?.lectures.map(\.room), ["C"])
    }

    func testTimelineAndRelevance() {
        let l = lecture(sunday)
        let dates = ScheduleDay.moments(now: sunday, lectures: [l], updatedAt: sunday, needle: true)
        XCTAssertEqual(dates.first, sunday)
        XCTAssertTrue(dates.contains(l.start) && dates.contains(l.end))
        XCTAssertEqual(dates, dates.sorted())
        XCTAssertLessThanOrEqual(dates.count, 48)
        let b = briefing(at: sunday, lectures: [l])
        XCTAssertEqual(ScheduleDay.relevance(b, at: l.start.addingTimeInterval(-20 * 60)), 100)
        XCTAssertEqual(ScheduleDay.relevance(b, at: l.start), 70)
        XCTAssertEqual(ScheduleDay.relevance(b, at: l.end), 0)
    }

    func testTheThreadHoldsEveryLecture() {
        let span = DayRibbonSpan([(7 * 60 + 30, 9 * 60), (17 * 60, 18 * 60 + 15)])
        XCTAssertEqual(span.from, 7 * 60)
        XCTAssertEqual(span.to, 19 * 60)
        XCTAssertEqual(span.fraction(span.from), 0)
        XCTAssertEqual(span.fraction(span.to + 60), 1)
    }
}
