import XCTest
@testable import SharedLogic

/// The lecture card's two languages agree. The server's test (tests/live-lecture-logic-audit.ts) writes the pushes it
/// would send into Fixtures/live-lecture-contract.json; this test decodes them exactly as ActivityKit does (the default
/// JSONDecoder: dates are seconds since 2001). Rename or retype a field on one side and the other side's test fails.
final class LiveLectureContractTests: XCTestCase {
    private struct Push: Decodable { let event: String; let contentState: LiveLectureState; let staleDate: Int?; let dismissalDate: Int?
        enum CodingKeys: String, CodingKey { case event; case contentState = "content-state"; case staleDate = "stale-date"; case dismissalDate = "dismissal-date" } }
    private struct Expect: Decodable { let courseCode: String; let room: String; let after: Int; let startUnix: Int; let endUnix: Int; let key: String }

    private lazy var root: [String: Any] = {
        let url = URL(fileURLWithPath: #filePath).deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
            .appendingPathComponent("Fixtures/live-lecture-contract.json")
        let data = try! Data(contentsOf: url)
        return try! JSONSerialization.jsonObject(with: data) as! [String: Any]
    }()

    private func push(_ name: String) throws -> Push {
        try JSONDecoder().decode(Push.self, from: JSONSerialization.data(withJSONObject: root[name] as Any))
    }

    private func expect() throws -> Expect {
        try JSONDecoder().decode(Expect.self, from: JSONSerialization.data(withJSONObject: root["expect"] as Any))
    }

    func testServerStateDecodesAsActivityKitWouldRead() throws {
        let e = try expect()
        let p = try push("update")
        XCTAssertEqual(p.event, "update")
        XCTAssertEqual(p.contentState.courseCode, e.courseCode)
        XCTAssertEqual(p.contentState.room, e.room)
        XCTAssertEqual(p.contentState.after, e.after)
        XCTAssertEqual(Int(p.contentState.start.timeIntervalSince1970), e.startUnix)
        XCTAssertEqual(Int(p.contentState.end.timeIntervalSince1970), e.endUnix)
        XCTAssertFalse(p.contentState.english)
        XCTAssertNil(p.contentState.changed)
        XCTAssertEqual(p.staleDate, e.endUnix, "a running card is stale at its end")
    }

    func testStartAndEndPushes() throws {
        let e = try expect()
        let start = try push("start")
        XCTAssertEqual(start.event, "start")
        XCTAssertEqual(start.staleDate, e.startUnix, "an upcoming card is stale at its start, so the view re-reads its dates")
        let attributes = (root["start"] as! [String: Any])["attributes"] as! [String: String]
        XCTAssertEqual(attributes["lecture"], e.key, "the attributes name the lecture by the key the app builds")
        XCTAssertEqual((root["start"] as! [String: Any])["attributes-type"] as? String, "NextLectureAttributes")
        let end = try push("end")
        XCTAssertEqual(end.event, "end")
        XCTAssertNotNil(end.dismissalDate)
        XCTAssertNil(end.staleDate)
    }

    func testRoomChangedAndEnglish() throws {
        XCTAssertEqual(try push("updateRoom").contentState.changed, .room)
        XCTAssertTrue(try push("english").contentState.english)
        XCTAssertEqual(try push("end").contentState.changed, .cancelled)
    }

    func testKeyMatchesWhatTheAppBuilds() throws {
        let e = try expect()
        let l = BriefLecture(id: 11, courseName: "", courseCode: e.courseCode, instructor: "", room: e.room,
                             start: Date(timeIntervalSince1970: TimeInterval(e.startUnix)), end: Date(timeIntervalSince1970: TimeInterval(e.endUnix)))
        XCTAssertEqual(l.key, e.key, "BriefLecture.key and the server's lecture key are the same string")
    }

    func testTheStateCarriesNothingAboutTheAcademicRecord() throws {
        let data = try JSONEncoder().encode(try push("update").contentState)
        let keys = Set((try JSONSerialization.jsonObject(with: data) as! [String: Any]).keys)
        XCTAssertEqual(keys, ["courseCode", "room", "start", "end", "after", "english"])
    }

    // MARK: Mode, by the dates alone

    private func state(_ changed: LiveLectureState.Change? = nil, english: Bool = false) -> LiveLectureState {
        LiveLectureState(courseCode: "CS101", room: "B12", start: Date(timeIntervalSince1970: 1_000_000), end: Date(timeIntervalSince1970: 1_005_400),
                         after: 2, english: english, changed: changed)
    }

    func testModeFollowsTheDatesWithoutAPush() {
        let s = state()
        XCTAssertEqual(s.mode(at: s.start.addingTimeInterval(-60)), .upcoming)
        XCTAssertEqual(s.mode(at: s.start), .running)
        XCTAssertEqual(s.mode(at: s.end.addingTimeInterval(-1)), .running)
        XCTAssertEqual(s.mode(at: s.end), .ended)
        XCTAssertEqual(state(.cancelled).mode(at: s.start.addingTimeInterval(-60)), .cancelled)
    }

    func testShortGapUsesScheduledEndAndNeverShowsCancelledLectureAsTransition() {
        let base = state()
        var s = base
        s.previousEnd = s.start.addingTimeInterval(-1200)
        XCTAssertFalse(s.isBetweenLectures(at: s.start.addingTimeInterval(-1201)))
        XCTAssertTrue(s.isBetweenLectures(at: s.start.addingTimeInterval(-1200)))
        XCTAssertTrue(s.spoken(at: s.start.addingTimeInterval(-60)).contains("بين المحاضرتين"))
        XCTAssertFalse(s.isBetweenLectures(at: s.start))
        s.changed = .cancelled
        XCTAssertFalse(s.isBetweenLectures(at: s.start.addingTimeInterval(-60)))
        s.changed = nil
        s.previousEnd = s.start.addingTimeInterval(-1801)
        XCTAssertFalse(s.isBetweenLectures(at: s.start.addingTimeInterval(-60)))
    }

    func testBriefingBuildsShortGapFromActualTimetable() {
        let first = BriefLecture(id: 1, courseName: "", courseCode: "A", instructor: "", room: "1",
                                 start: Date(timeIntervalSince1970: 1000), end: Date(timeIntervalSince1970: 2000))
        let next = BriefLecture(id: 2, courseName: "", courseCode: "B", instructor: "", room: "2",
                                start: Date(timeIntervalSince1970: 2600), end: Date(timeIntervalSince1970: 3600))
        let b = Briefing(updatedAt: first.start, termName: "", weekend: false, lectures: [first, next])
        XCTAssertEqual(b.liveState(for: next, english: false).previousEnd, first.end)
        XCTAssertNil(b.liveState(for: first, english: false).previousEnd)
    }

    func testMinutesRoundUpAndNeverShowZeroWhileCounting() {
        let s = state()
        XCTAssertEqual(s.minutes(at: s.start.addingTimeInterval(-61)), 2)
        XCTAssertEqual(s.minutes(at: s.start.addingTimeInterval(-1)), 1)
        XCTAssertEqual(s.minutes(at: s.end.addingTimeInterval(-30)), 1)
        XCTAssertEqual(s.minutes(at: s.end), 0)
        XCTAssertEqual(s.progress(at: s.start.addingTimeInterval(2_700)), 0.5, accuracy: 0.001)
    }

    // MARK: The sentence VoiceOver reads

    func testSpokenSentenceArabicNamesNothingButCodeAndRoom() {
        let s = state()
        let upcoming = s.spoken(at: s.start.addingTimeInterval(-600))
        XCTAssertTrue(upcoming.contains("المحاضرة التالية") && upcoming.contains("CS101") && upcoming.contains("القاعة B12") && upcoming.contains("10 دقيقة"), upcoming)
        XCTAssertTrue(upcoming.contains("وبعدها محاضرتان اليوم"), upcoming)
        let running = s.spoken(at: s.start.addingTimeInterval(600))
        XCTAssertTrue(running.contains("جارية الآن") && running.contains("باقي"), running)
        XCTAssertTrue(state(.room).spoken(at: s.start.addingTimeInterval(-600)).contains("تغيّرت القاعة"))
        let cancelled = state(.cancelled).spoken(at: s.start.addingTimeInterval(-600))
        XCTAssertTrue(cancelled.contains("أُلغيت") && !cancelled.contains("وبعدها"), cancelled)
        XCTAssertTrue(s.spoken(at: s.end.addingTimeInterval(5)).contains("انتهت"))
        XCTAssertFalse(upcoming.unicodeScalars.contains { (0x0660...0x0669).contains($0.value) }, "Latin digits, never Arabic-Indic")
    }

    func testSpokenSentenceEnglish() {
        let s = state(english: true)
        let text = s.spoken(at: s.start.addingTimeInterval(-600))
        XCTAssertTrue(text.contains("Next lecture") && text.contains("room B12") && text.contains("starts in 10 minutes"), text)
        XCTAssertTrue(s.spoken(at: s.start.addingTimeInterval(60)).contains("Running now"))
    }

    func testBriefLectureBuildsTheStateFromCodeAndRoomOnly() {
        let l = BriefLecture(id: 7, courseName: "اسم مقرر طويل", courseCode: "ENG202", instructor: "د. فلان", room: "A1",
                             start: Date(timeIntervalSince1970: 100), end: Date(timeIntervalSince1970: 200))
        let state = l.liveState(after: 3)
        XCTAssertEqual(state.courseCode, "ENG202")
        XCTAssertEqual(state.room, "A1")
        let json = String(data: try! JSONEncoder().encode(state), encoding: .utf8)!
        XCTAssertFalse(json.contains("اسم مقرر") || json.contains("فلان"))
    }

    // MARK: A stored reading never undoes what the server said

    func testOnlyAReadingFromTodayMayTouchTheCards() {
        let now = Date(timeIntervalSince1970: 1_796_540_000)   // a Sunday morning in Kuwait
        XCTAssertTrue(LiveSyncTrust.isToday(now.addingTimeInterval(-3 * 3600), now: now))
        XCTAssertFalse(LiveSyncTrust.isToday(now.addingTimeInterval(-24 * 3600), now: now), "yesterday's reading is not today's")
        XCTAssertFalse(LiveSyncTrust.isToday(nil, now: now), "no reading yet: the launch must not end a card the server started")
    }

    func testAnOldReadingDoesNotOverwriteAChangedRoomOrACancellation() {
        let derived = state()
        let now = derived.start.addingTimeInterval(-1_800)
        let old = now.addingTimeInterval(-2 * 3600)
        XCTAssertFalse(LiveSyncTrust.mayRewrite(existing: state(.room), derived: derived, readAt: old, now: now))
        XCTAssertFalse(LiveSyncTrust.mayRewrite(existing: state(.cancelled), derived: derived, readAt: old, now: now))
        var moved = derived; moved.room = "Z9"
        XCTAssertFalse(LiveSyncTrust.mayRewrite(existing: moved, derived: derived, readAt: old, now: now), "the server's newer room stands")
        XCTAssertTrue(LiveSyncTrust.mayRewrite(existing: derived, derived: derived, readAt: old, now: now), "same words: the stale date may still move on")
    }

    func testAFreshReadingMayRewrite() {
        let derived = state()
        let now = derived.start.addingTimeInterval(-1_800)
        XCTAssertTrue(LiveSyncTrust.mayRewrite(existing: state(.room), derived: derived, readAt: now.addingTimeInterval(-60), now: now))
        XCTAssertFalse(LiveSyncTrust.mayRewrite(existing: state(.room), derived: derived, readAt: now.addingTimeInterval(-LiveSyncTrust.freshFor - 1), now: now))
    }
}
