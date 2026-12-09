import XCTest
@testable import ScheduleLogic

/// The hybrid-parity rules: which destinations stay native, the web hand-offs, and the ported web rules
/// (terms, notifications) — each read in Kuwait time.
final class HybridParityTests: XCTestCase {
    private func dec<T: Decodable>(_ type: T.Type, _ json: String) throws -> T {
        try JSONDecoder().decode(type, from: Data(json.utf8))
    }
    private func utc(_ y: Int, _ m: Int, _ d: Int, _ h: Int = 0, _ min: Int = 0) -> Date {
        var cal = Calendar(identifier: .gregorian); cal.timeZone = TimeZone(secondsFromGMT: 0)!
        return cal.date(from: DateComponents(year: y, month: m, day: d, hour: h, minute: min))!
    }
    private func term(_ id: Int, _ name: String, start: String? = nil, weeks: Int? = nil, closed: Bool? = nil) -> ScheduleTerm {
        ScheduleTerm(AdTermId: id, AdTermName: name, AdTermStart: start, AdTermWeeks: weeks, AdTermClosed: closed)
    }

    // MARK: Routing

    func testEveryContentScreenIsTheWebPage() {
        XCTAssertNil(NativeRouting.nativeDestination("schedules"))
        XCTAssertNil(NativeRouting.nativeDestination("page.schedules"))
        XCTAssertNil(NativeRouting.nativeDestination("scheduleChanges"))
        // «الرئيسية» is the web home inside the shell (it carries «سماء اليوم» and the boards).
        XCTAssertNil(NativeRouting.nativeDestination("dashboard"))
        XCTAssertNil(NativeRouting.nativeDestination("page.dashboard"))
        // Web-first: «الفصول» and «الكليات» are the web pages too.
        XCTAssertNil(NativeRouting.nativeDestination("page.terms"))
        XCTAssertNil(NativeRouting.nativeDestination("colleges"))
        XCTAssertTrue(NativeRouting.native.isEmpty)
        XCTAssertNil(NativeRouting.nativeDestination(nil))
    }

    // MARK: Hand-offs

    func testTimetableSearchSeedIsEscaped() throws {
        let js = try XCTUnwrap(WebHandoff.timetableSearch("قاعة 'A1' \"x\""))
        XCTAssertTrue(js.contains("schedule.focusCourse"))
        XCTAssertTrue(js.contains("schedule:focus-course"))
        XCTAssertTrue(js.contains(#"\"x\""#), "quotes are JSON-escaped")
        XCTAssertNil(WebHandoff.timetableSearch("   "))
    }

    func testNotifyFocusMatchesTheWebShape() throws {
        let item = try dec(NotificationItem.self, #"{"id":"a","tone":"action","title":"t","view":"scheduleChanges","collegeId":3,"sectionId":9,"termId":41}"#)
        let js = try XCTUnwrap(WebHandoff.notifyFocus(item, now: Date(timeIntervalSince1970: 1_000)))
        XCTAssertTrue(js.contains("schedule:notify-focus"))
        XCTAssertTrue(js.contains(#"\"collegeId\":3"#))
        XCTAssertTrue(js.contains(#"\"sectionId\":9"#))
        XCTAssertTrue(js.contains(#"\"termId\":41"#))
        XCTAssertTrue(js.contains(#"\"view\":\"scheduleChanges\""#))
        XCTAssertTrue(js.contains(#"\"at\":1000000"#))
        let bare = try dec(NotificationItem.self, #"{"id":"b","title":"t","view":"terms"}"#)
        XCTAssertNil(WebHandoff.notifyFocus(bare), "no department, nothing to focus")
        let deadlines = try dec(NotificationItem.self, #"{"id":"c","title":"t","view":"scheduleChanges","panel":"deadlines"}"#)
        XCTAssertTrue(try XCTUnwrap(WebHandoff.notifyFocus(deadlines)).contains(#"\"panel\":\"deadlines\""#))
    }

    // MARK: Notifications

    func testNotificationGroupsFollowTheWeb() throws {
        let items = try dec([NotificationItem].self, #"[{"id":"1","tone":"done","title":"a"},{"id":"2","tone":"waiting","title":"b"},{"id":"3","tone":"alert","title":"c"},{"id":"4","tone":"action","title":"d"}]"#)
        let groups = NotificationLogic.groups(items)
        XCTAssertEqual(groups.map(\.id), ["mine", "others", "done"])
        XCTAssertEqual(groups[0].items.map(\.id), ["3", "4"])
        XCTAssertEqual(groups.map(\.label), ["مطلوبٌ منك", "بانتظار غيرك", "تمّ"])
        XCTAssertEqual(NotificationLogic.groups(Array(items.prefix(1))).map(\.id), ["done"])
    }

    func testMineSummary() throws {
        let none = try dec([NotificationItem].self, #"[{"id":"1","tone":"done","title":"a"}]"#)
        XCTAssertEqual(NotificationLogic.mineSummary(none), "لا شيء مطلوبٌ منك الآن")
        let three = try dec([NotificationItem].self, #"[{"id":"1","tone":"alert","title":"a"},{"id":"2","tone":"action","title":"b"},{"id":"3","tone":"action","title":"c"}]"#)
        XCTAssertEqual(NotificationLogic.mineSummary(three), "3 أمور تنتظرك")
        XCTAssertEqual(NotificationLogic.mineSummary(Array(three.prefix(1))), "أمر واحد ينتظرك")
        XCTAssertEqual(NotificationLogic.mineSummary(Array(three.prefix(2))), "أمران ينتظرانك")
    }

    func testRelativeTimes() {
        let now = utc(2026, 12, 9, 12, 0)
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T11:59:50Z", now: now), "الآن")
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T11:59:00.000Z", now: now), "قبل دقيقة")
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T11:58:00Z", now: now), "قبل دقيقتين")
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T11:55:00Z", now: now), "قبل 5 دقائق")
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T11:30:00Z", now: now), "قبل 30 دقيقة")
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T10:00:00Z", now: now), "قبل ساعتين")
        // No offset: Kuwait time (UTC+3). 14:00 Kuwait = 11:00 UTC, an hour ago.
        XCTAssertEqual(NotificationLogic.relativeTime("2026-12-09T14:00:00", now: now), "قبل ساعة")
        // Over a day: the Kuwait calendar day. 22:30 UTC on the 6th is already the 7th in Kuwait.
        let old = NotificationLogic.relativeTime("2026-12-06T22:30:00Z", now: now)
        XCTAssertTrue(old.hasPrefix("7 "), old)
        XCTAssertEqual(NotificationLogic.relativeTime(nil, now: now), "")
        XCTAssertEqual(NotificationLogic.relativeTime("bad", now: now), "")
    }

    // MARK: Terms

    func testSuggestNextTermName() {
        XCTAssertEqual(TermLogic.suggestNextName("الفصل الأول 2026/2027"), "الفصل الثاني 2026/2027")
        XCTAssertEqual(TermLogic.suggestNextName("الفصل الثاني 2026/2027"), "الفصل الصيفي 2026/2027")
        XCTAssertEqual(TermLogic.suggestNextName("الفصل الصيفي 2026/2027"), "الفصل الأول 2027/2028")
        XCTAssertEqual(TermLogic.suggestNextName("فصل خاص"), "")
        XCTAssertEqual(TermLogic.suggestNextName(nil), "")
    }

    func testDefaultTermCalendarMatchesTheWebExamples() throws {
        // The web's own examples (termSequence.ts): الأول 2026/2027 = 13/9/2026 → 17/12/2026, etc.
        let first = try XCTUnwrap(TermLogic.defaultDates("الفصل الأول 2026/2027"))
        XCTAssertEqual(first.start, "2026-09-13"); XCTAssertEqual(first.end, "2026-12-17"); XCTAssertEqual(first.weeks, 14)
        let second = try XCTUnwrap(TermLogic.defaultDates("الفصل الثاني 2026/2027"))
        XCTAssertEqual(second.start, "2027-01-31"); XCTAssertEqual(second.end, "2027-05-06")
        let summer = try XCTUnwrap(TermLogic.defaultDates("الفصل الصيفي 2026/2027"))
        XCTAssertEqual(summer.start, "2027-06-13"); XCTAssertEqual(summer.end, "2027-07-29"); XCTAssertEqual(summer.weeks, 7)
        XCTAssertNil(TermLogic.defaultDates("دورة"))
    }

    func testSameNameIgnoresSpacing() {
        XCTAssertTrue(TermLogic.sameName("الفصل الأول  2026/2027", "الفصل الأول 2026/2027"))
        XCTAssertFalse(TermLogic.sameName("", ""))
    }

    func testChronologicalOrderNotIdOrder() {
        let list = TermLogic.sortedNewest([term(9, "الفصل الأول 2025/2026"), term(3, "الفصل الثاني 2025/2026"), term(5, "الفصل الصيفي 2024/2025")])
        XCTAssertEqual(list.map(\.AdTermId), [3, 9, 5])
    }

    func testAutoTermDueReadsKuwaitMonth() {
        // 30 Sep 2026 22:00 UTC is already 1 October in Kuwait.
        XCTAssertEqual(TermLogic.autoTermDueName(now: utc(2026, 9, 30, 22)), "الفصل الثاني 2026/2027")
        XCTAssertEqual(TermLogic.autoTermDueName(now: utc(2026, 9, 30, 20)), "الفصل الأول 2026/2027")
        XCTAssertEqual(TermLogic.autoTermDueName(now: utc(2027, 2, 1)), "الفصل الصيفي 2026/2027")
    }

    func testTermStatus() {
        let terms = [
            term(1, "الفصل الثاني 2025/2026", closed: true),
            term(2, "الفصل الأول 2026/2027", start: "2026-09-13", weeks: 14, closed: false),
            term(3, "الفصل الثاني 2026/2027"),
            term(4, "الفصل الصيفي 2024/2025"),
        ]
        let now = utc(2026, 12, 9)
        XCTAssertEqual(TermLogic.currentTermId(terms, now: now), 2)
        XCTAssertEqual(TermLogic.status(terms[0], in: terms, now: now), .closed)
        XCTAssertEqual(TermLogic.status(terms[1], in: terms, now: now), .current)
        XCTAssertEqual(TermLogic.status(terms[2], in: terms, now: now), .open)
        XCTAssertEqual(TermLogic.status(terms[3], in: terms, now: now), .ended)
        XCTAssertEqual(TermLogic.pill(.current), "جارٍ")
    }

    func testTermEndsAtKuwaitMidnight() {
        let t = term(2, "الفصل الأول 2026/2027", start: "2026-09-13", weeks: 14)
        // Last day 17 Dec; Kuwait midnight after it is 17 Dec 21:00 UTC.
        XCTAssertFalse(TermLogic.hasEnded(t, now: utc(2026, 12, 17, 20, 59)))
        XCTAssertTrue(TermLogic.hasEnded(t, now: utc(2026, 12, 17, 21, 0)))
    }

    func testCurrentTermWithoutMarksIsTheNewestStarted() {
        // Legacy data: no explicit marks. A planned future term does not displace the one being taught.
        let terms = [term(1, "الفصل الأول 2026/2027"), term(2, "الفصل الثاني 2026/2027")]
        XCTAssertEqual(TermLogic.currentTermId(terms, now: utc(2026, 12, 9)), 1)
    }

    // MARK: Home charts

    func testHourLoadCountsEveryHourALectureTouches() throws {
        let rows = try dec([DashboardData.TodayRow].self, #"[{"id":1,"startTime":"08:00","endTime":"09:15"},{"id":2,"startTime":"09:00","endTime":"09:00"},{"id":3,"startTime":"19:30","endTime":"20:30"}]"#)
        let load = Dictionary(uniqueKeysWithValues: HomeLogic.hourLoad(rows).map { ($0.hour, $0.count) })
        XCTAssertEqual(HomeLogic.hourLoad(rows).count, 12)
        XCTAssertEqual(load[8], 1)
        XCTAssertEqual(load[9], 2, "a zero-length lecture still counts half an hour")
        XCTAssertEqual(load[10], 0)
        XCTAssertEqual(load[19], 1)
    }

    func testLiveHourIsTheTeachingDayOnly() {
        XCTAssertNil(HomeLogic.liveHour(nowMinutes: 7 * 60 + 59))
        XCTAssertEqual(HomeLogic.liveHour(nowMinutes: 8 * 60), 8)
        XCTAssertEqual(HomeLogic.liveHour(nowMinutes: 19 * 60 + 59), 19)
        XCTAssertNil(HomeLogic.liveHour(nowMinutes: 20 * 60), "20:00 is the strip's edge, not a column")
        XCTAssertNil(HomeLogic.liveHour(nowMinutes: 21 * 60))
    }

    func testCompactDurationAndHealthTone() {
        XCTAssertEqual(HomeLogic.compactDuration(minutes: 80), "1س 20د")
        XCTAssertEqual(HomeLogic.compactDuration(minutes: 120), "2س")
        XCTAssertEqual(HomeLogic.compactDuration(minutes: 0), "0د")
        XCTAssertEqual(HomeLogic.healthTone(20, occupancy: false), "bad")
        XCTAssertEqual(HomeLogic.healthTone(20, occupancy: true), "calm")
        XCTAssertEqual(HomeLogic.healthTone(85, occupancy: false), "good")
        XCTAssertEqual(HomeLogic.healthTone(60, occupancy: false), "mid")
        XCTAssertEqual(HomeLogic.percent(101.4), 100)
        XCTAssertNil(HomeLogic.percent(nil))
    }

    func testHomeDateIsKuwaitsDay() {
        // 22:30 UTC on Tuesday 8 Dec 2026 is already Wednesday 9 Dec in Kuwait.
        let label = HomeLogic.dateLabel(utc(2026, 12, 8, 22, 30))
        XCTAssertTrue(label.contains("9"), label)
        XCTAssertTrue(label.contains("الأربعاء"), label)
    }

    func testHealthFactorsDecode() throws {
        let p = try dec(LivingPulse.self, #"{"pulse":{"items":[],"health":{"score":81,"quality":88,"resilience":72.5,"fairness":64}}}"#)
        XCTAssertEqual(HomeLogic.percent(p.pulse?.health?.resilience), 73)
        XCTAssertEqual(p.pulse?.health?.score, 81)
    }

    // MARK: What the term editor sends

    func testNewTermWithUnparsedNameSendsNoWeeks() {
        var draft = TermDraft(suggestedAfter: term(1, "دورة خاصة"))
        draft.name = "دورة صيفية مكثفة"
        XCTAssertNil(draft.body["AdTermWeeks"], "no invented 14 weeks")
        XCTAssertNil(draft.body["AdTermStart"])
        XCTAssertNil(draft.body["AdTermClosed"], "a new term is not announced as ended")
    }

    func testEditingTermWithStartButNoWeeksSendsNoWeeks() {
        let draft = TermDraft(term(4, "الفصل الأول 2026/2027", start: "2026-09-13", weeks: nil, closed: false))
        XCTAssertNil(draft.body["AdTermWeeks"])
        XCTAssertEqual(draft.body["AdTermStart"] as? String, "2026-09-13")
        XCTAssertEqual(draft.body["AdTermClosed"] as? Bool, false)
    }

    func testWeeksAreSentWhenKnownOrChosen() {
        let suggested = TermDraft(suggestedAfter: term(1, "الفصل الثاني 2026/2027"))
        XCTAssertEqual(suggested.name, "الفصل الصيفي 2026/2027")
        XCTAssertEqual(suggested.body["AdTermWeeks"] as? Int, 7)
        XCTAssertEqual(TermDraft(term(5, "الفصل الأول 2026/2027", weeks: 12)).body["AdTermWeeks"] as? Int, 12)
        var chosen = TermDraft(term(6, "قديم"))
        chosen.weeks = 10; chosen.hasWeeks = true
        XCTAssertEqual(chosen.body["AdTermWeeks"] as? Int, 10)
    }
}
