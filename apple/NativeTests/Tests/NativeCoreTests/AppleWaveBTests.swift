import XCTest
@testable import ScheduleLogic
@testable import SharedLogic

/// «إخفاء لليوم» on the Live Activity, and the Mac menu-bar line and Siri sentence.
final class AppleWaveBTests: XCTestCase {
    private func at(_ y: Int, _ m: Int, _ d: Int, _ h: Int, _ min: Int) -> Date {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = ScheduleShared.kuwait
        return c.date(from: DateComponents(year: y, month: m, day: d, hour: h, minute: min))!
    }

    func testHiddenOnlyForTheSameKuwaitDay() {
        let evening = at(2026, 12, 8, 23, 30)
        let stored = LiveDismissal.day(evening)
        XCTAssertEqual(stored, "2026-12-08")
        XCTAssertTrue(LiveDismissal.isHidden(storedDay: stored, at: at(2026, 12, 8, 8, 0)))
        // Kuwait midnight passed: it returns by itself.
        XCTAssertFalse(LiveDismissal.isHidden(storedDay: stored, at: at(2026, 12, 9, 0, 5)))
        XCTAssertFalse(LiveDismissal.isHidden(storedDay: nil, at: evening))
        XCTAssertFalse(LiveDismissal.isHidden(storedDay: "", at: evening))
    }

    private func rows() throws -> [DashboardData.TodayRow] {
        let json = """
        [{"id":1,"courseName":"برمجة","courseCode":"CS101","startTime":"08:00","endTime":"09:15","roomCode":"A1"},
         {"id":2,"courseCode":"MA201","startTime":"10:00","endTime":"11:15"}]
        """
        return try JSONDecoder().decode([DashboardData.TodayRow].self, from: Data(json.utf8))
    }

    func testMenuBarLine() throws {
        let r = try rows()
        XCTAssertEqual(HomeLogic.menuBarLine(r, nowMinutes: 7 * 60), "08:00")
        XCTAssertEqual(HomeLogic.menuBarLine(r, nowMinutes: 8 * 60 + 30), "حتى 09:15")
        XCTAssertEqual(HomeLogic.menuBarLine(r, nowMinutes: 9 * 60 + 30), "10:00")
        XCTAssertNil(HomeLogic.menuBarLine(r, nowMinutes: 12 * 60))
        XCTAssertNil(HomeLogic.menuBarLine([], nowMinutes: 8 * 60))
    }

    func testNextSentence() throws {
        let r = try rows()
        XCTAssertEqual(HomeLogic.nextSentence(r, nowMinutes: 8 * 60 + 30), "الجارية الآن: برمجة، A1، تنتهي بعد 45 دقيقة.")
        XCTAssertEqual(HomeLogic.nextSentence(r, nowMinutes: 9 * 60 + 50), "التالية: MA201 الساعة 10:00، بعد 10 دقائق.")
        XCTAssertEqual(HomeLogic.nextSentence(r, nowMinutes: 12 * 60), "انتهت محاضرات اليوم.")
        XCTAssertEqual(HomeLogic.nextSentence([], nowMinutes: 12 * 60), "لا محاضرات اليوم.")
    }
}
