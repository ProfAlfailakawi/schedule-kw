import XCTest
@testable import WatchLogic

/// The wrist by role (phase 2): what the iPhone builds for each of the web's roles, the rule that a professor-type role never gets
/// a hall, how the role's numbers cross, and when the wrist taps.
final class WatchRoleTests: XCTestCase {
    private let kuwait = TimeZone(identifier: "Asia/Kuwait")!

    private var cal: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = kuwait
        return c
    }

    private func at(_ h: Int, _ m: Int = 0, day: Int = 8) -> Date {
        cal.date(from: DateComponents(year: 2026, month: 12, day: day, hour: h, minute: m))!
    }

    private func lecture(_ row: Int, _ h: Int, _ m: Int = 0, place: String = "قاعة 204") -> WatchItem {
        let start = at(h, m)
        return WatchItem(id: "\(row)@\(Int(start.timeIntervalSince1970))", source: String(row), title: "مقرر \(row)", code: "C\(row)",
                         place: place, start: start, end: start.addingTimeInterval(75 * 60))
    }

    private func row(_ status: String, round: Int = 1, deadline: String? = "2026-12-11", late: Bool = false, additions: Int = 0,
                     extensionRequest: Bool = false, updated: Date? = nil) -> WatchRoleRow {
        WatchRoleRow(status: status, round: round, deadline: deadline, late: late, pendingAdditions: additions,
                     hasExtensionRequest: extensionRequest, updatedAt: updated ?? at(8, 30))
    }

    private func build(role: String?, rows: [WatchRoleRow] = [], lectures: [WatchItem]? = nil, rolePages: Bool = true,
                       badge: Int? = nil, swaps: Int? = nil, tomorrow: WatchTomorrow? = nil, now: Date? = nil,
                       changed: Set<String> = [], dropped: Int = 0) -> WatchSnapshot {
        let now = now ?? at(9)
        return WatchRoleBuilder.snapshot(
            readAt: now, sentAt: now, zone: kuwait, term: "الفصل الثاني", weekend: false,
            lectures: lectures ?? [lecture(1, 10), lecture(2, 13)], roleID: role, rolePages: rolePages, badge: badge,
            changed: changed, dropped: dropped, reading: WatchRoleReading(rows: rows, termDeadline: "2026-12-20", lateTotal: 0, readAt: now),
            swaps: swaps, tomorrow: tomorrow, now: now)
    }

    /// Through the wire, as the watch receives it.
    private func crossed(_ s: WatchSnapshot) throws -> WatchSnapshot {
        try XCTUnwrap(WatchSnapshot.from(payload: try XCTUnwrap(s.payload)))
    }

    // MARK: Rooms: never for a professor-type role (owner rule), fail closed

    func testEveryStaffRoleGetsItsRooms() throws {
        for id in ["dean", "viceDean", "registrarDean", "registrarHead", "collegeRegistrar", "registrarStaff", "departmentHead",
                   "committeeChair"] {
            let s = try crossed(build(role: id))
            XCTAssertEqual(s.lectureItems.map(\.place), ["قاعة 204", "قاعة 204"], id)
        }
    }

    func testNoHallForAProfessorTypeRoleOrAnyRoleNotOnTheList() throws {
        let unlisted: [String?] = ["instructor", "professor", "teacher", "faculty", "visitingInstructor", "student", "guest", "advisor", "standard", "admin",
                                   "", "unknown", "Instructor", "COMMITTEECHAIR", " committeeChair", nil]
        for id in unlisted {
            let built = build(role: id, lectures: [lecture(1, 10, place: "قاعة 204 · مبنى 3"), lecture(2, 13, place: "قاعة 117")])
            let s = try crossed(built)
            XCTAssertEqual(s.lectureItems.count, 2, "the lectures still cross for \(String(describing: id))")
            XCTAssertTrue(s.items.allSatisfy { $0.place.isEmpty || $0.source == WatchSnapshot.factSource }, "no hall for \(String(describing: id))")
            let json = String(decoding: try XCTUnwrap(built.encoded()), as: UTF8.self)
            XCTAssertFalse(json.contains("204"), "the hall is not even in the bytes for \(String(describing: id))")
            XCTAssertFalse(json.contains("117"), String(describing: id))
        }
    }

    func testTheListIsAnAllowListAndHasNoProfessorTypeId() {
        for id in WatchRoles.roomRoleIDs {
            let low = id.lowercased()
            XCTAssertFalse(low.contains("instructor") || low.contains("professor") || low.contains("teacher") || low.contains("student"), id)
        }
        XCTAssertFalse(WatchRoles.mayShowRoom(roleID: nil))
        XCTAssertFalse(WatchRoles.mayShowRoom(roleID: "instructor"))
        XCTAssertTrue(WatchRoles.mayShowRoom(roleID: "committeeChair"))
        XCTAssertEqual(WatchRoles.roomRoleIDs.count, 8)
        for id in ["advisor", "standard", "admin"] { XCTAssertFalse(WatchRoles.mayShowRoom(roleID: id), id) }
    }

    func testAdvisorStandardAndAdminSeeLecturesWithoutAHall() throws {
        for id in ["advisor", "standard", "admin"] {
            let s = try crossed(build(role: id))
            XCTAssertEqual(s.lectureItems.count, 2, id)
            XCTAssertTrue(s.lectureItems.allSatisfy { $0.place.isEmpty }, id)
        }
    }

    // MARK: Scenarios

    func testFirstRunWithoutASnapshotAsksNothingAndTapsNothing() {
        XCTAssertTrue(WatchEvents.due(nil, now: at(9), callMinutes: 10).isEmpty)
        XCTAssertEqual(WatchPage.selection(nil, hasRole: false), .today)
        XCTAssertNil(WatchCalls.nextWake(nil, now: at(9), minutes: 10))
    }

    func testRoleSwitchDropsTheOldRolesPageAndEvents() throws {
        let chair = try crossed(build(role: "committeeChair", rows: [row("returned", round: 2)]))
        XCTAssertEqual(WatchEvents.due(chair, now: at(9, 2), callMinutes: 10).map(\.id), ["ret:2"])
        let dean = try crossed(build(role: "dean", rows: [row("returned", round: 2)]))
        XCTAssertEqual(dean.extras.role, .dean)
        XCTAssertNil(dean.extras.track)
        XCTAssertTrue(WatchEvents.due(dean, now: at(9, 2), callMinutes: 10).isEmpty)
        // The page the person was on is gone: back to today. A role without a page of its own has none to fall back from.
        XCTAssertEqual(WatchPage.selection(.role, hasRole: false), .today)
        XCTAssertEqual(WatchPage.selection(.role, hasRole: true), .role)
        XCTAssertEqual(WatchPage.selection(.tomorrow, hasRole: false), .tomorrow)
        let advisor = try crossed(build(role: "advisor", rows: [row("returned", round: 2)]))
        XCTAssertNil(advisor.extras.roleRead)
    }

    func testTwoEventsAtOnceAreBothDueAndEachPlaysOnce() throws {
        let moved = lecture(2, 13)
        let s = try crossed(build(role: "committeeChair", rows: [row("returned", round: 2)],
                                  lectures: [lecture(1, 10), moved], now: at(9, 45), changed: [moved.id]))
        let due = WatchEvents.due(s, now: at(9, 50), callMinutes: 10)
        XCTAssertEqual(Set(due.map(\.kind)), [.call, .reminder])
        XCTAssertTrue(due.contains { $0.id == "ret:2" })
        var m = WatchEventMemory()
        XCTAssertEqual(m.take(due, at: at(9, 50)).count, due.count)
        XCTAssertTrue(m.take(WatchEvents.due(s, now: at(9, 51), callMinutes: 10), at: at(9, 51)).isEmpty, "none plays twice")
    }

    func testTheFactsCarryNoHallEither() throws {
        let s = try crossed(build(role: "departmentHead", rows: [row("committee")]))
        for i in s.items where i.source == WatchSnapshot.factSource {
            XCTAssertTrue(i.place.isEmpty || Int(i.place) != nil, "a fact's only free field is a number: \(i.code)")
        }
    }

    // MARK: Roles

    func testTheTenWebRolesMapToTheirPages() {
        XCTAssertEqual(WatchRoles.role(forRoleID: "committeeChair"), .chair)
        XCTAssertEqual(WatchRoles.role(forRoleID: "standard"), .chair)
        XCTAssertEqual(WatchRoles.role(forRoleID: "departmentHead"), .head)
        for id in ["registrarHead", "collegeRegistrar", "registrarStaff"] { XCTAssertEqual(WatchRoles.role(forRoleID: id), .registrar, id) }
        for id in ["dean", "viceDean", "registrarDean"] { XCTAssertEqual(WatchRoles.role(forRoleID: id), .dean, id) }
        XCTAssertEqual(WatchRoles.role(forRoleID: "advisor"), .advisor)
        XCTAssertNil(WatchRoles.role(forRoleID: "instructor"))
        XCTAssertNil(WatchRoles.role(forRoleID: nil))
    }

    func testTheRoleComesFromThePagesOwnAccountKey() {
        XCTAssertEqual(WatchRoles.roleID(fromAccount: "12:committeeChair:"), "committeeChair")
        XCTAssertEqual(WatchRoles.roleID(fromAccount: "12:departmentHead:لجنة: الحاسوب"), "departmentHead", "a colon in the seat name does not matter")
        XCTAssertNil(WatchRoles.roleID(fromAccount: ""))
        XCTAssertNil(WatchRoles.roleID(fromAccount: "12"))
        XCTAssertNil(WatchRoles.roleID(fromAccount: "12::seat"))
    }

    // MARK: The role's numbers

    func testChairHasTheDeadlineTheTrackAndTheCountsTheMenuShows() throws {
        let s = try crossed(build(role: "committeeChair", rows: [row("committee", updated: at(8, 50))], badge: 2, swaps: 3))
        let x = s.extras
        XCTAssertEqual(x.role, .chair)
        XCTAssertEqual(x.roleRead, at(9))
        XCTAssertEqual(x.deadlineDay, at(0, day: 11))
        XCTAssertEqual(WatchRoleBuilder.daysLeft(to: try XCTUnwrap(x.deadlineDay), now: at(9)), 3)
        XCTAssertEqual(x.track?.outcome, .inProgress)
        XCTAssertEqual(x.track?.station, 1, "the committee signed: it is with the head")
        XCTAssertEqual(x.swaps, 3)
        XCTAssertEqual(s.badge, 2)
        XCTAssertNil(x.toSign)
        XCTAssertNil(x.delivered)
        let text = WatchText(arabic: true)
        XCTAssertEqual(text.roleGlance(x, now: at(9))?.line, "تسليم الجدول: 3 أيام")
        XCTAssertEqual(text.roleGlance(x, now: at(9))?.big, "3")
        XCTAssertEqual(WatchText(arabic: false).roleGlance(x, now: at(9))?.line, "Schedule due: 3 days")
    }

    func testTheTrackReturnedApprovedAndNotStarted() throws {
        let back = try crossed(build(role: "committeeChair", rows: [row("returned", round: 2), row("committee")])).extras.track
        XCTAssertEqual(back?.outcome, .back)
        XCTAssertEqual(back?.station, 0)
        XCTAssertEqual(back?.event, "ret:2")
        XCTAssertEqual(WatchText(arabic: true).trackLine(try XCTUnwrap(back)), "أُعيد بملاحظات")

        let done = try crossed(build(role: "committeeChair", rows: [row("accepted", round: 3), row("accepted", round: 3)])).extras.track
        XCTAssertEqual(done?.outcome, .done)
        XCTAssertEqual(done?.station, 3)
        XCTAssertEqual(done?.event, "acc:3")

        let idle = try crossed(build(role: "committeeChair", rows: [row("drafting")])).extras.track
        XCTAssertEqual(idle?.outcome, .idle)
        XCTAssertEqual(idle?.event, "")
    }

    func testTheDeadlineIsTheNearestOfTheOpenFilesAndGoesAfterThreeDaysPast() throws {
        let soon = row("drafting", deadline: "2026-12-10")
        let later = row("committee", deadline: "2026-12-15")
        XCTAssertEqual(WatchRoleBuilder.deadlineDay(rows: [later, soon], termDeadline: nil, now: at(9)), at(0, day: 10))
        XCTAssertEqual(WatchRoleBuilder.deadlineDay(rows: [row("drafting", deadline: nil)], termDeadline: "2026-12-12", now: at(9)), at(0, day: 12),
                       "a file without its own date follows the term's")
        XCTAssertNil(WatchRoleBuilder.deadlineDay(rows: [row("accepted")], termDeadline: nil, now: at(9)), "nothing open: no deadline")
        XCTAssertNotNil(WatchRoleBuilder.deadlineDay(rows: [row("drafting", deadline: "2026-12-06")], termDeadline: nil, now: at(9)), "two days past still shows")
        XCTAssertNil(WatchRoleBuilder.deadlineDay(rows: [row("drafting", deadline: "2026-12-01")], termDeadline: nil, now: at(9)), "a week past is gone")
        let past = WatchRoleBuilder.dayStart("2026-12-07")!
        XCTAssertEqual(WatchRoleBuilder.daysLeft(to: past, now: at(9)), -1)
        XCTAssertEqual(WatchText(arabic: true).deadlineLine(days: -1), "انتهى موعد التسليم")
        XCTAssertEqual(WatchText(arabic: true).deadlineLine(days: 0), "تسليم الجدول: اليوم")
        XCTAssertEqual(WatchText(arabic: true).deadlineLine(days: 2), "تسليم الجدول: يومان")
    }

    func testHeadSeesWhatWaitsForTheSignatureAndNothingToSignWithTheirOwnHands() throws {
        let rows = [row("committee", updated: at(8, 55)), row("committee", updated: at(8, 40)), row("drafting", additions: 3), row("head")]
        let x = try crossed(build(role: "departmentHead", rows: rows)).extras
        XCTAssertEqual(x.role, .head)
        XCTAssertEqual(x.toSign, 2)
        XCTAssertEqual(x.additions, 3)
        XCTAssertEqual(x.waiting, 3, "two to sign and one file with additions")
        XCTAssertEqual(x.signEvent, "sign:\(Int(at(8, 55).timeIntervalSince1970))")
        XCTAssertEqual(WatchText(arabic: true).roleGlance(x, now: at(9))?.line, "ينتظر توقيعك: 3")
        XCTAssertNil(x.delivered)
        XCTAssertNil(x.track)
    }

    func testRegistrarsDeliveredLateAndExtensionRequests() throws {
        let rows = [row("submitted", late: true, extensionRequest: true), row("accepted"), row("drafting", late: true), row("committee")]
        let head = try crossed(build(role: "registrarHead", rows: rows)).extras
        XCTAssertEqual(head.role, .registrar)
        XCTAssertEqual(head.delivered, 2)
        XCTAssertEqual(head.total, 4)
        XCTAssertEqual(head.late, 2)
        XCTAssertEqual(head.toReview, 1)
        XCTAssertEqual(head.extensions, 1)
        XCTAssertEqual(WatchText(arabic: true).roleGlance(head, now: at(9))?.line, "سلّم 2 من 4")
        XCTAssertEqual(WatchText(arabic: true).roleGlance(head, now: at(9))?.big, "2/4")
        // The employee cannot grant an extension: the number is not even sent.
        XCTAssertNil(try crossed(build(role: "registrarStaff", rows: rows)).extras.extensions)
        XCTAssertEqual(try crossed(build(role: "collegeRegistrar", rows: rows)).extras.extensions, 1)
    }

    func testDeansAcceptedAndLateDepartmentsByNumber() throws {
        let rows = [row("accepted"), row("accepted"), row("submitted", late: true), row("drafting", late: true), row("returned", late: true)]
        for id in ["dean", "viceDean", "registrarDean"] {
            let x = try crossed(build(role: id, rows: rows)).extras
            XCTAssertEqual(x.role, .dean, id)
            XCTAssertEqual(x.accepted, 2)
            XCTAssertEqual(x.total, 5)
            XCTAssertEqual(x.late, 3)
            XCTAssertEqual(WatchText(arabic: true).roleGlance(x, now: at(9))?.line, "مقبول 2 من 5")
            XCTAssertEqual(WatchText(arabic: true).lateDepartments(3), "3 أقسام متأخرة")
        }
    }

    func testAnAdvisorAndAnUnknownRoleHaveNoPagesOfTheirOwn() throws {
        let advisor = try crossed(build(role: "advisor", rows: [row("committee")])).extras
        XCTAssertEqual(advisor.role, .advisor)
        XCTAssertNil(advisor.roleRead, "nothing about files crosses for an advisor: the iPhone holds no section-request reading")
        XCTAssertNil(WatchText(arabic: true).roleGlance(advisor, now: at(9)))
        let other = try crossed(build(role: "instructor", rows: [row("committee")])).extras
        XCTAssertNil(other.role)
        XCTAssertNil(other.roleRead)
    }

    func testAdministratorsAndTheDemoKeepTheirLecturesButGetNoRolePages() throws {
        let s = try crossed(build(role: "committeeChair", rows: [row("committee")], rolePages: false,
                                  tomorrow: WatchTomorrow(kind: .first, first: at(8, day: 9))))
        XCTAssertNil(s.extras.role)
        XCTAssertEqual(s.lectureItems.count, 2)
        XCTAssertEqual(s.extras.tomorrow, .first(at(8, day: 9)), "tomorrow is for every role")
        XCTAssertEqual(s.lectureItems.first?.place, "قاعة 204", "an administrator still has the halls")
    }

    func testTomorrowIsATimeADayOffOrNothingAndNeverAName() throws {
        let first = try crossed(build(role: "dean", tomorrow: WatchTomorrow(kind: .first, first: at(8, day: 9)))).extras.tomorrow
        XCTAssertEqual(first, .first(at(8, day: 9)))
        XCTAssertEqual(try crossed(build(role: nil, tomorrow: WatchTomorrow(kind: .weekend))).extras.tomorrow, .weekend)
        XCTAssertEqual(try crossed(build(role: nil, tomorrow: WatchTomorrow(kind: .none))).extras.tomorrow, WatchExtras.Tomorrow.none)
        XCTAssertNil(try crossed(build(role: nil)).extras.tomorrow)
        XCTAssertEqual(WatchText(arabic: true).firstTomorrow("08:00"), "أول محاضرة غداً 08:00")
        XCTAssertEqual(WatchText(arabic: false).firstTomorrow("08:00"), "First lecture tomorrow 08:00")
    }

    // MARK: How the facts cross

    func testTheFactsNeverBecomeALectureOfTheDay() throws {
        let plain = try crossed(build(role: "committeeChair", rows: []))
        let rich = try crossed(build(role: "committeeChair", rows: [row("committee")], badge: 1, swaps: 1,
                                     tomorrow: WatchTomorrow(kind: .first, first: at(8, day: 9))))
        let now = at(9)
        XCTAssertEqual(rich.items(on: now).map(\.id), plain.items(on: now).map(\.id), "only the real lectures are today's")
        XCTAssertEqual(WatchSnapshot.glance(rich, at: now), WatchSnapshot.glance(plain, at: now), "the complications see the same lecture")
        XCTAssertEqual(rich.timelineDates(from: now), plain.timelineDates(from: now))
        XCTAssertEqual(rich.relevantSpans(from: now), plain.relevantSpans(from: now))
        XCTAssertEqual(rich.relevance(at: now), plain.relevance(at: now))
        XCTAssertEqual(rich.lectureItems.count, 2)
    }

    func testTheLectureTotalSurvivesTheRoundTrip() throws {
        let many = (0..<80).map { lecture($0 + 1, 7 + ($0 % 12), ($0 % 4) * 15) }
        let built = build(role: "committeeChair", rows: [row("committee")], lectures: many)
        let s = try crossed(built)
        XCTAssertEqual(s.lectureTotal, 80)
        XCTAssertEqual(s.lectureItems.count, 60, "the sixty-lecture cap is the lectures'")
        XCTAssertEqual(s, built, "what the iPhone built is what the watch decodes (so a repeat is recognised as nothing new)")
        XCTAssertTrue(built.sameContent(as: s))
    }

    func testAnOlderWatchStillReadsTheNewSnapshotAndTheNewWatchReadsTheOld() throws {
        let old = WatchSnapshot.make(readAt: at(9), sentAt: at(9), zone: kuwait, term: "", weekend: false, all: [lecture(1, 10)], badge: nil)
        let x = try crossed(old).extras
        XCTAssertNil(x.role)
        XCTAssertNil(x.tomorrow)
        XCTAssertEqual(try crossed(old).lectureTotal, 1)
    }

    func testTheRolePayloadStaysSmallAndCarriesNoPerson() throws {
        let rows = (0..<120).map { _ in row("submitted", late: true, extensionRequest: true) }
        let data = try XCTUnwrap(build(role: "registrarHead", rows: rows).encoded())
        XCTAssertLessThan(data.count, 6_000)
        let text = String(decoding: data, as: UTF8.self).lowercased()
        for word in ["token", "cookie", "password", "instructor", "email", "phone"] { XCTAssertFalse(text.contains(word), word) }
    }

    func testSignedOutCarriesNothingOfTheRole() throws {
        let out = try crossed(.signedOut(at: at(9), zone: kuwait))
        XCTAssertEqual(out.status, .signedOut)
        XCTAssertNil(out.extras.role)
        XCTAssertTrue(out.items.isEmpty)
    }

    func testAnOldRoleReadingIsNotShownAsANumber() throws {
        let x = try crossed(build(role: "departmentHead", rows: [row("committee")])).extras
        XCTAssertNotNil(WatchText(arabic: true).roleGlance(x, now: at(9)))
        XCTAssertNil(WatchText(arabic: true).roleGlance(x, now: at(9).addingTimeInterval(13 * 3600)), "after twelve hours the face stops counting on it")
    }

    // MARK: When the wrist taps

    private func fresh(_ s: WatchSnapshot) -> WatchSnapshot { s }

    func testTheCallBeforeALectureComesInsideItsWindowOnlyAndOncePerStartTime() throws {
        let s = try crossed(build(role: "standard", lectures: [lecture(1, 10), lecture(2, 10), lecture(3, 13)], now: at(9, 30)))
        XCTAssertTrue(WatchEvents.due(s, now: at(9, 49), callMinutes: 10).isEmpty, "11 minutes before: not yet")
        let due = WatchEvents.due(s, now: at(9, 50), callMinutes: 10)
        XCTAssertEqual(due.count, 1, "two lectures at the same moment make one call")
        XCTAssertEqual(due.first?.kind, .call)
        XCTAssertTrue(due.first?.timed == true)
        XCTAssertEqual(due.first?.id, "pre:\(Int(at(10).timeIntervalSince1970))")
        XCTAssertEqual(WatchEvents.due(s, now: at(9, 59), callMinutes: 10).count, 1)
        XCTAssertTrue(WatchEvents.due(s, now: at(10), callMinutes: 10).isEmpty, "once it has started the call is over")
        XCTAssertEqual(WatchEvents.due(s, now: at(9, 45), callMinutes: 15).count, 1, "15 minutes before")
        XCTAssertTrue(WatchEvents.due(s, now: at(9, 45), callMinutes: 5).isEmpty)
        XCTAssertEqual(WatchEvents.due(s, now: at(9, 55), callMinutes: 5).count, 1)
    }

    func testTheCallIsOnlyForTodayAndOnlyWhenSignedIn() throws {
        let s = try crossed(build(role: "standard", now: at(9)))
        XCTAssertTrue(WatchEvents.due(s, now: at(9, 55, day: 9), callMinutes: 10).isEmpty, "a reading from yesterday calls for nothing")
        let out = try crossed(.signedOut(at: at(9), zone: kuwait))
        XCTAssertTrue(WatchEvents.due(out, now: at(9, 55), callMinutes: 10).isEmpty)
        XCTAssertTrue(WatchEvents.due(nil, now: at(9, 55), callMinutes: 10).isEmpty)
    }

    func testTheSettingIsFiveTenOrFifteenAndCycles() {
        XCTAssertEqual(WatchCalls.options, [5, 10, 15])
        XCTAssertEqual(WatchCalls.valid(0), 10, "nothing stored yet")
        XCTAssertEqual(WatchCalls.valid(7), 10)
        XCTAssertEqual(WatchCalls.valid(15), 15)
        XCTAssertEqual(WatchCalls.cycled(after: 5), 10)
        XCTAssertEqual(WatchCalls.cycled(after: 10), 15)
        XCTAssertEqual(WatchCalls.cycled(after: 15), 5)
        XCTAssertEqual(WatchText(arabic: true).callBefore(10), "قبلها بـ 10 دقائق")
        XCTAssertEqual(WatchText(arabic: true).callBefore(15), "قبلها بـ 15 دقيقة")
        XCTAssertEqual(WatchText(arabic: false).callBefore(5), "5 min before")
    }

    func testTheNextWakeIsTheNextCallMomentOfToday() throws {
        let s = try crossed(build(role: "standard", lectures: [lecture(1, 10), lecture(2, 13)], now: at(9)))
        XCTAssertEqual(WatchCalls.nextWake(s, now: at(9), minutes: 10), at(9, 50))
        XCTAssertEqual(WatchCalls.nextWake(s, now: at(9, 55), minutes: 10), at(12, 50), "the first call has passed")
        XCTAssertNil(WatchCalls.nextWake(s, now: at(12, 55), minutes: 10).flatMap { _ in nil as Date? } ?? nil)
        XCTAssertNil(WatchCalls.nextWake(s, now: at(13, 5), minutes: 10), "nothing left today")
        XCTAssertNil(WatchCalls.nextWake(nil, now: at(9), minutes: 10))
    }

    func testAChangedLectureMakesOneReminderForThatSetOfChangesOnly() throws {
        let moved = lecture(2, 13)
        let s = try crossed(build(role: "standard", lectures: [lecture(1, 10), moved], now: at(9), changed: [moved.id]))
        let first = WatchEvents.due(s, now: at(9, 5), callMinutes: 10)
        XCTAssertEqual(first.count, 1)
        XCTAssertEqual(first[0].kind, .reminder)
        XCTAssertFalse(first[0].timed)
        XCTAssertTrue(first[0].id.hasPrefix("chg:2026-12-08:"))
        XCTAssertEqual(WatchEvents.due(s, now: at(9, 6), callMinutes: 10).map(\.id), first.map(\.id), "the same set is the same event")
        let again = try crossed(build(role: "standard", lectures: [lecture(1, 10), moved], now: at(9, 8), changed: [moved.id, lecture(1, 10).id]))
        XCTAssertNotEqual(WatchEvents.due(again, now: at(9, 9), callMinutes: 10).map(\.id), first.map(\.id), "a new change is a new event")
        // A change to a lecture that is already over is not news.
        let over = try crossed(build(role: "standard", lectures: [lecture(1, 7), lecture(2, 13)], now: at(9), changed: [lecture(1, 7).id]))
        XCTAssertTrue(WatchEvents.due(over, now: at(9, 5), callMinutes: 10).isEmpty)
        // A removed one counts.
        let gone = try crossed(build(role: "standard", now: at(9), dropped: 1))
        XCTAssertEqual(WatchEvents.due(gone, now: at(9, 5), callMinutes: 10).count, 1)
    }

    func testAnOldReadingTapsForNothingItJustFound() throws {
        let moved = lecture(2, 13)
        let s = try crossed(build(role: "standard", lectures: [lecture(1, 10), moved], now: at(9), changed: [moved.id]))
        XCTAssertTrue(WatchEvents.due(s, now: at(9, 20), callMinutes: 10).isEmpty, "sent twenty minutes ago: not news any more")
    }

    func testTheChairIsToldWhenItComesBackAndWhenItIsApproved() throws {
        let back = try crossed(build(role: "committeeChair", rows: [row("returned", round: 2)]))
        let a = WatchEvents.due(back, now: at(9, 2), callMinutes: 10)
        XCTAssertEqual(a.map(\.id), ["ret:2"])
        XCTAssertEqual(a.first?.kind, .call)
        let done = try crossed(build(role: "committeeChair", rows: [row("accepted", round: 2)]))
        let b = WatchEvents.due(done, now: at(9, 2), callMinutes: 10)
        XCTAssertEqual(b.map(\.id), ["acc:2"])
        XCTAssertEqual(b.first?.kind, .done)
        // In progress is not an event.
        XCTAssertTrue(WatchEvents.due(try crossed(build(role: "committeeChair", rows: [row("committee")])), now: at(9, 2), callMinutes: 10).isEmpty)
        // Another role never gets the chair's events.
        XCTAssertTrue(WatchEvents.due(try crossed(build(role: "dean", rows: [row("returned", round: 2)])), now: at(9, 2), callMinutes: 10).isEmpty)
    }

    func testTheHeadIsToldOnceWhenAFileArrivesForTheSignature() throws {
        let s = try crossed(build(role: "departmentHead", rows: [row("committee", updated: at(8, 58))]))
        let e = WatchEvents.due(s, now: at(9, 2), callMinutes: 10)
        XCTAssertEqual(e.count, 1)
        XCTAssertEqual(e[0].kind, .reminder)
        XCTAssertEqual(e[0].id, "sign:\(Int(at(8, 58).timeIntervalSince1970))")
        XCTAssertTrue(WatchEvents.due(try crossed(build(role: "departmentHead", rows: [row("drafting")])), now: at(9, 2), callMinutes: 10).isEmpty)
    }

    func testTheMemoryMakesAnEventHappenOnceAndForgetsOldOnes() {
        var m = WatchEventMemory()
        let e = WatchEvent(id: "a", kind: .call, timed: true)
        XCTAssertEqual(m.take([e, WatchEvent(id: "b", kind: .done, timed: false)], at: at(9)).map(\.id), ["a", "b"])
        XCTAssertTrue(m.take([e], at: at(9, 1)).isEmpty)
        m.insert("c", at: at(9).addingTimeInterval(8 * 24 * 3600))
        XCTAssertFalse(m.has("a"), "a week old: forgotten")
        for i in 0..<300 { m.insert("e\(i)", at: at(9).addingTimeInterval(8 * 24 * 3600 + Double(i))) }
        XCTAssertLessThanOrEqual(m.seen.count, WatchEventMemory.cap)
    }

    func testTheKitsHapticsPolicyStillSilencesTheNight() {
        // The events go through the kit's policy: quiet hours 22:00-07:00 on the day's own clock.
        var ledger = WatchHapticLedger()
        XCTAssertEqual(WatchHapticPolicy.take(eventID: "pre:1", at: at(22, 30), zone: kuwait, ledger: &ledger), .quiet)
        XCTAssertEqual(WatchHapticPolicy.take(eventID: "pre:1", at: at(6, 59), zone: kuwait, ledger: &ledger), .quiet)
        XCTAssertEqual(WatchHapticPolicy.take(eventID: "pre:1", at: at(7), zone: kuwait, ledger: &ledger), .play)
        XCTAssertEqual(WatchHapticPolicy.take(eventID: "pre:1", at: at(7, 1), zone: kuwait, ledger: &ledger), .alreadyPlayed)
    }

    // MARK: Words and routes

    func testTheWordsOfTheRolePagesAreFixedWordsAndCounts() {
        let ar = WatchText(arabic: true), en = WatchText(arabic: false)
        XCTAssertEqual(ar.waitingForYou(2), "ينتظرك: 2")
        XCTAssertEqual(ar.deliveredLine(14, of: 22), "سلّم 14 من 22")
        XCTAssertEqual(ar.acceptedLine(8, of: 12), "مقبول 8 من 12")
        XCTAssertEqual(en.deliveredLine(14, of: 22), "Delivered 14 of 22")
        XCTAssertEqual(ar.stationName(1), "رئيس القسم")
        XCTAssertEqual(ar.trackLine(.init(station: 1, outcome: .inProgress, event: "", since: nil)), "عند: رئيس القسم")
        XCTAssertEqual(ar.trackLine(.init(station: 3, outcome: .done, event: "", since: nil)), "تم الاعتماد")
        XCTAssertEqual(ar.noneTomorrow, "لا محاضرات غداً")
    }

    func testTheHandoffRouteMatchesTheKitAndOnlyKnownRoutesOpen() {
        XCTAssertEqual(WatchRoutes.activityType(bundleID: "com.dralfailakawi.schedule"), WatchHandoff.activityType(bundleID: "com.dralfailakawi.schedule"))
        XCTAssertEqual(WatchRoutes.routeKey, WatchHandoff.routeKey)
        XCTAssertEqual(WatchRoutes.destination(for: "changes"), "page.scheduleChanges")
        XCTAssertNil(WatchRoutes.destination(for: "../../etc"))
        XCTAssertNil(WatchRoutes.destination(for: "exam/room"))
        XCTAssertNil(WatchRoutes.destination(for: nil))
    }
}
