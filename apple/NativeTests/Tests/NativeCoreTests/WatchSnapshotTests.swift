import XCTest
@testable import WatchLogic

/// What the iPhone hands the Apple Watch, and what the watch and its complications make of it (Kuwait time).
final class WatchSnapshotTests: XCTestCase {
    private let kuwait = TimeZone(identifier: "Asia/Kuwait")!

    private var cal: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = kuwait
        return c
    }

    /// Tuesday 2026-12-08 in Kuwait at hh:mm (day 9 is the next day).
    private func at(_ h: Int, _ m: Int = 0, day: Int = 8) -> Date {
        cal.date(from: DateComponents(year: 2026, month: 12, day: day, hour: h, minute: m))!
    }

    private func item(_ row: Int, _ h: Int, _ m: Int = 0, minutes: Int = 75, name: String = "", place: String = "") -> WatchItem {
        let start = at(h, m)
        return WatchItem(id: "\(row)@\(Int(start.timeIntervalSince1970))", source: String(row),
                         title: name.isEmpty ? "مقرر \(row)" : name, code: "C\(row)", place: place,
                         start: start, end: start.addingTimeInterval(TimeInterval(minutes * 60)))
    }

    /// Three lectures: 08:00–09:15, 10:00–11:15, 13:00–14:15, read at 07:30.
    private func day(readAt: Date? = nil, badge: Int? = nil, changed: Set<String> = [], weekend: Bool = false,
                     items: [WatchItem]? = nil) -> WatchSnapshot {
        .make(readAt: readAt ?? at(7, 30), sentAt: readAt ?? at(7, 30), zone: kuwait, term: "الفصل الثاني",
              weekend: weekend, all: items ?? [item(3, 13), item(1, 8, place: "قاعة 12"), item(2, 10)], badge: badge, changed: changed)
    }

    // MARK: Encoding

    func testRoundTripThroughTheWatchConnectivityPayload() throws {
        let s = day(badge: 2, changed: [item(2, 10).id])
        let payload = try XCTUnwrap(s.payload)
        XCTAssertEqual(Array(payload.keys), [WatchSnapshot.payloadKey])
        XCTAssertTrue(payload[WatchSnapshot.payloadKey] is Data, "a property-list value WatchConnectivity accepts")
        let back = try XCTUnwrap(WatchSnapshot.from(payload: payload))
        XCTAssertEqual(back, s)
        XCTAssertEqual(back.items.map(\.source), ["1", "2", "3"], "in time order")
        XCTAssertEqual(back.changed, [item(2, 10).id])
        XCTAssertEqual(back.badge, 2)
    }

    func testThePayloadCarriesNoAccountAndStaysSmall() throws {
        let data = try XCTUnwrap(day().encoded())
        let json = try XCTUnwrap(JSONSerialization.jsonObject(with: data) as? [String: Any])
        XCTAssertEqual(Set(json.keys), ["format", "status", "readAt", "sentAt", "zone", "term", "weekend", "items",
                                        "total", "beyond", "changed", "dropped"])
        let first = try XCTUnwrap((json["items"] as? [[String: Any]])?.first)
        XCTAssertEqual(Set(first.keys), ["id", "source", "title", "code", "place", "start", "end"])
        let text = String(decoding: data, as: UTF8.self).lowercased()
        for word in ["token", "cookie", "account", "password", "instructor", "session"] {
            XCTAssertFalse(text.contains(word), word)
        }

        // A whole department's day: the cap keeps the payload far under WatchConnectivity's limit.
        let many = (0..<400).map { item($0 + 1, 8 + ($0 % 10), ($0 % 4) * 15, name: String(repeating: "مقرر طويل الاسم ", count: 8),
                                         place: String(repeating: "قاعة ", count: 12)) }
        let big = try XCTUnwrap(WatchSnapshot.make(readAt: at(7), sentAt: at(7), zone: kuwait, term: "", weekend: false,
                                                   all: many, badge: nil).encoded())
        XCTAssertLessThan(big.count, 40_000)
    }

    func testDecodingIsLenient() throws {
        // An older or newer iPhone: missing fields take their defaults, unknown ones are ignored,
        // an item that does not end after it starts is dropped, an unknown status shows nothing.
        let start = at(10).timeIntervalSince1970
        let json = """
        {"readAt": \(at(7).timeIntervalSince1970), "zone": "Asia/Kuwait", "futureField": [1, 2],
         "items": [{"id": "a", "source": "1", "title": "أ", "code": "", "place": "", "start": \(start), "end": \(start + 3600)},
                   {"id": "b", "source": "2", "title": "ب", "code": "", "place": "", "start": \(start), "end": \(start)}]}
        """
        let s = try XCTUnwrap(WatchSnapshot.decoded(Data(json.utf8)))
        XCTAssertEqual(s.status, .signedIn)
        XCTAssertEqual(s.sentAt, s.readAt)
        XCTAssertEqual(s.items.map(\.id), ["a"])
        XCTAssertEqual(s.total, 1)
        XCTAssertNil(s.badge)
        XCTAssertEqual(s.changed, [])

        let odd = try XCTUnwrap(WatchSnapshot.decoded(Data(#"{"readAt": 0, "status": "somethingNew"}"#.utf8)))
        XCTAssertEqual(odd.status, .signedOut)
        XCTAssertNil(WatchSnapshot.decoded(Data(#"{"zone": "Asia/Kuwait"}"#.utf8)), "no reading time: not a snapshot")
        XCTAssertNil(WatchSnapshot.from(payload: ["snapshot": "not data"]))
    }

    // MARK: The next lecture and its countdown

    func testFocusIsTheRunningLectureElseTheNextOne() throws {
        let s = day()
        let running = try XCTUnwrap(s.focus(at: at(8, 30)))
        XCTAssertTrue(running.running)
        XCTAssertEqual(running.item.source, "1")
        XCTAssertEqual(running.index, 0)
        XCTAssertEqual(running.count, 3)
        XCTAssertEqual(running.after, 2)

        let next = try XCTUnwrap(s.focus(at: at(9, 30)))
        XCTAssertFalse(next.running)
        XCTAssertEqual(next.item.source, "2")
        XCTAssertEqual(next.after, 1)

        XCTAssertEqual(s.focus(at: at(10))?.item.source, "2", "a lecture runs from its first minute")
        XCTAssertEqual(s.focus(at: at(11, 15))?.item.source, "3", "and is over at its end")
        XCTAssertNil(s.focus(at: at(14, 15)))
    }

    func testCountdownCountsToTheStartThenToTheEnd() throws {
        let s = day()
        let next = try XCTUnwrap(s.focus(at: at(9, 40)))
        XCTAssertEqual(next.countdown(from: at(9, 40)), at(9, 40)...at(10))
        XCTAssertEqual(next.remaining(at: at(9, 40)), 20 * 60)
        XCTAssertEqual(next.progress(at: at(9, 40)), 0)

        let running = try XCTUnwrap(s.focus(at: at(10, 30)))
        XCTAssertEqual(running.countdown(from: at(10, 30)), at(10)...at(11, 15))
        XCTAssertEqual(running.remaining(at: at(10, 30)), 45 * 60)
        XCTAssertEqual(running.progress(at: at(10, 30)), 0.4, accuracy: 0.0001)
        XCTAssertEqual(running.remaining(at: at(12)), 0, "never negative")
    }

    func testTheCountdownAppearsThreeHoursBeforeTheStart() throws {
        let s = day(items: [item(1, 13)])
        let f = try XCTUnwrap(s.focus(at: at(9)))
        XCTAssertFalse(f.showsCountdown(at: at(9, 59)))
        XCTAssertTrue(f.showsCountdown(at: at(10)))
        XCTAssertTrue(try XCTUnwrap(s.focus(at: at(13, 30))).showsCountdown(at: at(13, 30)), "always while it runs")
    }

    // MARK: What the watch shows

    func testEveryState() {
        let s = day()
        XCTAssertEqual(WatchSnapshot.day(nil, at: at(9)), .waiting)
        XCTAssertEqual(WatchSnapshot.day(.signedOut(at: at(7), zone: kuwait), at: at(9)), .signedOut)
        if case .focus(let f) = WatchSnapshot.day(s, at: at(9, 30)) { XCTAssertEqual(f.item.source, "2") } else { XCTFail("focus") }
        XCTAssertEqual(WatchSnapshot.day(s, at: at(15)), .finished)
        XCTAssertEqual(WatchSnapshot.day(day(items: []), at: at(9)), .empty)
        XCTAssertEqual(WatchSnapshot.day(day(weekend: true, items: []), at: at(9)), .weekend)
        XCTAssertEqual(WatchSnapshot.day(s, at: at(8, day: 9)), .stale(at(7, 30)), "yesterday's reading is not today's")
        XCTAssertTrue(WatchSnapshot.day(s, at: at(15)).hasDay)
        XCTAssertFalse(WatchSnapshot.day(s, at: at(8, day: 9)).hasDay)
    }

    func testTheDayTurnsAtKuwaitMidnightNotUTC() {
        // Read at 23:30 in Kuwait (20:30 UTC). At 00:30 in Kuwait it is still the same UTC day, but a new day here.
        let late = day(readAt: at(23, 30), items: [])
        XCTAssertTrue(late.isCurrent(at: at(23, 59)))
        XCTAssertEqual(WatchSnapshot.day(late, at: at(0, 30, day: 9)), .stale(at(23, 30)))
        XCTAssertEqual(late.nextDay(after: at(23, 30)), at(0, 0, day: 9))
        XCTAssertEqual(late.dayKey(at(23, 30)), "2026-12-08")
        XCTAssertEqual(late.clock(at(8, 5)), "08:05")
    }

    func testChangesShowOnlyForTodaysReading() {
        XCTAssertFalse(day().hasChanges(at: at(9)))
        XCTAssertTrue(day(badge: 3).hasChanges(at: at(9)), "the menu's «تغييرات الجدول» count")
        XCTAssertFalse(day(badge: 0).hasChanges(at: at(9)))
        let moved = day(changed: [item(2, 10).id])
        XCTAssertTrue(moved.hasChanges(at: at(9)))
        XCTAssertTrue(moved.isChanged(item(2, 10)))
        XCTAssertFalse(moved.isChanged(item(1, 8)))
        XCTAssertFalse(day(badge: 3).hasChanges(at: at(9, day: 9)), "yesterday's count is not shown as today's")
        XCTAssertFalse(WatchSnapshot.signedOut(at: at(9), zone: kuwait).hasChanges(at: at(9)))
    }

    // MARK: Complications and the Smart Stack

    func testTheTimelineHasAnEntryAtEveryChange() {
        let s = day(items: [item(1, 10)])
        let dates = s.timelineDates(from: at(6))
        XCTAssertEqual(dates, [at(6), at(7), at(9), at(9, 45), at(10), at(11, 15), at(0, 0, day: 9)])
        XCTAssertEqual(s.timelineDates(from: at(9, 50)), [at(9, 50), at(10), at(11, 15), at(0, 0, day: 9)])
        XCTAssertEqual(day().timelineDates(from: at(6)).count, 14, "shared moments count once (10:00 starts one and nears another)")
        XCTAssertEqual(day().timelineDates(from: at(6), limit: 5).count, 5)
        // Yesterday's reading: only midnight is ahead.
        XCTAssertEqual(s.timelineDates(from: at(6, day: 9)), [at(6, day: 9), at(0, 0, day: 10)])
    }

    func testRelevanceRisesAsTheLectureNears() {
        let s = day(items: [item(1, 10)])
        XCTAssertEqual(s.relevance(at: at(7)), 0.2)
        XCTAssertEqual(s.relevance(at: at(9, 15)), 0.6)
        XCTAssertEqual(s.relevance(at: at(9, 50)), 0.9)
        XCTAssertEqual(s.relevance(at: at(10, 30)), 1)
        XCTAssertEqual(s.relevance(at: at(12)), 0)
        XCTAssertEqual(s.relevance(at: at(10, day: 9)), 0, "stale")
        XCTAssertEqual(s.relevantSpans(from: at(7)), [DateInterval(start: at(9, 15), end: at(11, 15))])
        XCTAssertEqual(s.relevantSpans(from: at(9, 30)), [DateInterval(start: at(9, 30), end: at(11, 15))])
        XCTAssertEqual(s.relevantSpans(from: at(12)), [])
    }

    func testAComplicationTransferIsSpentOnlyWhenTheFaceWouldChange() {
        let s = day()
        let reread = WatchSnapshot.make(readAt: at(9), sentAt: at(9), zone: kuwait, term: "", weekend: false,
                                        all: [item(3, 13), item(1, 8, place: "قاعة 12"), item(2, 10)], badge: 4)
        XCTAssertFalse(WatchSnapshot.focusChanged(from: s, to: reread, at: at(9)), "same next lecture: the face is right")
        let movedHall = day(items: [item(1, 8, place: "قاعة 12"), item(2, 10, place: "قاعة 30"), item(3, 13)])
        XCTAssertFalse(WatchSnapshot.focusChanged(from: s, to: movedHall, at: at(9)), "the face shows the running one, unchanged")
        XCTAssertTrue(WatchSnapshot.focusChanged(from: s, to: movedHall, at: at(9, 30)))
        let movedHour = day(items: [item(1, 8, place: "قاعة 12"), item(2, 10, 30), item(3, 13)])
        XCTAssertTrue(WatchSnapshot.focusChanged(from: s, to: movedHour, at: at(9, 30)))
        XCTAssertTrue(WatchSnapshot.focusChanged(from: nil, to: s, at: at(9)))
        XCTAssertTrue(WatchSnapshot.focusChanged(from: s, to: .signedOut(at: at(9), zone: kuwait), at: at(9)))
        let yesterday = day(readAt: at(7, day: 7))
        XCTAssertTrue(WatchSnapshot.focusChanged(from: yesterday, to: s, at: at(7, 45)), "the first reading of the day")
    }

    func testOnlyForgettingTheAccountSaysSignedOut() throws {
        let reading = day()
        XCTAssertEqual(WatchSnapshot.outgoing(reading: reading, forgotten: false, at: at(9), zone: kuwait), reading)
        XCTAssertEqual(WatchSnapshot.outgoing(reading: reading, forgotten: true, at: at(9), zone: kuwait), reading,
                       "a reading stored after the sign-out is the new person's")
        // The stored reading cannot be opened (keychain locked before the first unlock): send nothing.
        XCTAssertNil(WatchSnapshot.outgoing(reading: nil, forgotten: false, at: at(9), zone: kuwait))
        let out = try XCTUnwrap(WatchSnapshot.outgoing(reading: nil, forgotten: true, at: at(9), zone: kuwait))
        XCTAssertEqual(out.status, .signedOut)
        XCTAssertEqual(WatchSnapshot.day(out, at: at(9)), .signedOut)
    }

    // MARK: Building on the iPhone

    func testALongDayKeepsWhatIsRunningAndComing() {
        let all = (0..<100).map { item($0 + 1, 7, $0 * 6, minutes: 5) }   // every six minutes from 07:00
        let s = WatchSnapshot.make(readAt: at(7), sentAt: at(9), zone: kuwait, term: "", weekend: false, all: all, badge: nil, limit: 10)
        XCTAssertEqual(s.items.count, 10)
        XCTAssertEqual(s.total, 100)
        XCTAssertEqual(s.items.first?.source, "19", "two finished ones before the first open one (07:00 + 20×6 = 09:00)")
        XCTAssertEqual(s.beyond, 72)
        XCTAssertEqual(s.focus(at: at(9))?.item.source, "21")
        XCTAssertEqual(s.focus(at: at(9))?.after, 79)
        // When the items that crossed are over, the watch says the rest is on the iPhone.
        XCTAssertEqual(WatchSnapshot.day(s, at: at(10)), .partial(at(7)))
        XCTAssertEqual(WatchSnapshot.window(Array(all.prefix(5)), around: at(9), limit: 10), 0..<5)
        XCTAssertEqual(WatchSnapshot.window(all, around: at(23), limit: 10), 90..<100)
    }

    func testMakeTidiesWhatCrosses() {
        let long = String(repeating: "ب", count: 200)
        let twin = WatchItem(id: "0@1", source: "0@1", title: "أ", code: "", place: "", start: at(8), end: at(9))
        let s = WatchSnapshot.make(readAt: at(7), sentAt: at(7), zone: kuwait, term: "  الفصل  ", weekend: false,
                                   all: [item(1, 9, name: long), twin, twin,
                                         WatchItem(id: "x", source: "x", title: "ج", code: "", place: "", start: at(10), end: at(10))],
                                   badge: -2)
        XCTAssertEqual(s.items.count, 3, "an item that does not end after it starts never crosses")
        XCTAssertEqual(Set(s.items.map(\.id)).count, 3, "two rows without an id at the same start are drawn once each")
        XCTAssertEqual(s.items.last?.title.count, 80)
        XCTAssertTrue(s.items.last?.title.hasSuffix("…") ?? false)
        XCTAssertEqual(s.term, "الفصل")
        XCTAssertEqual(s.badge, 0)
        XCTAssertEqual(WatchItem(id: "a", source: "a", title: "", code: "CS 101", place: "", start: at(8), end: at(9)).name, "CS 101")
    }

    func testTheNewestSnapshotWins() {
        let older = day(readAt: at(7))
        let newer = day(readAt: at(8))
        XCTAssertTrue(newer.isNewer(than: older))
        XCTAssertFalse(older.isNewer(than: newer))
        XCTAssertTrue(older.isNewer(than: nil))
        var sameSend = older
        sameSend.readAt = at(7, 5)
        XCTAssertTrue(sameSend.isNewer(than: older), "sent together: the later reading")
    }

    func testSameContentIgnoresTheMomentsButNotTheDay() {
        let morning = day(readAt: at(7))
        XCTAssertTrue(day(readAt: at(9)).sameContent(as: morning))
        XCTAssertFalse(day(readAt: at(9), badge: 1).sameContent(as: morning))
        XCTAssertFalse(day(readAt: at(9), items: []).sameContent(as: morning))
        // An empty day read again the next day is not «nothing new»: the watch must learn it is today's.
        let emptyToday = day(readAt: at(7), items: [])
        XCTAssertFalse(day(readAt: at(7, day: 9), items: []).sameContent(as: emptyToday))
        XCTAssertFalse(morning.sameContent(as: nil))
    }

    // MARK: What changed during the day

    func testTheLedgerMarksMovedAddedAndRemovedLectures() {
        var ledger = WatchChangeLedger()
        let first = [item(1, 8, place: "قاعة 12"), item(2, 10), item(3, 13)]
        ledger.absorb(first, day: "2026-12-08")
        XCTAssertEqual(ledger.changed, [], "the day's first reading is the baseline")
        XCTAssertEqual(ledger.dropped, [])

        ledger.absorb(first, day: "2026-12-08")
        XCTAssertEqual(ledger.changed, [])

        // Lecture 2 moves to 10:30, lecture 4 is added, lecture 3 is removed.
        let second = [item(1, 8, place: "قاعة 12"), item(2, 10, 30), item(4, 15)]
        ledger.absorb(second, day: "2026-12-08")
        XCTAssertEqual(ledger.changed, ["2", "4"])
        XCTAssertEqual(ledger.dropped, ["3"])
        XCTAssertEqual(ledger.changedIDs(in: second), [item(2, 10, 30).id, item(4, 15).id])

        // Marks stay for the rest of the day; a lecture that comes back is a change, not a removal.
        ledger.absorb(second + [item(3, 13)], day: "2026-12-08")
        XCTAssertEqual(ledger.changed, ["2", "3", "4"])
        XCTAssertEqual(ledger.dropped, [])

        // A new day starts clean.
        ledger.absorb(second, day: "2026-12-09")
        XCTAssertEqual(ledger.changed, [])
        XCTAssertEqual(ledger.dropped, [])
        XCTAssertEqual(ledger.day, "2026-12-09")
    }

    func testTheLedgerSurvivesBeingStored() throws {
        var ledger = WatchChangeLedger()
        ledger.absorb([item(1, 8)], day: "2026-12-08")
        ledger.absorb([item(1, 9)], day: "2026-12-08")
        let back = try JSONDecoder().decode(WatchChangeLedger.self, from: JSONEncoder().encode(ledger))
        XCTAssertEqual(back, ledger)
    }

    // MARK: The words

    func testArabicWordsAndPlurals() {
        let ar = WatchText(arabic: true)
        XCTAssertEqual(ar.lectures(0), "لا محاضرات")
        XCTAssertEqual(ar.lectures(1), "محاضرة واحدة")
        XCTAssertEqual(ar.lectures(2), "محاضرتان")
        XCTAssertEqual(ar.lectures(3), "3 محاضرات")
        XCTAssertEqual(ar.lectures(11), "11 محاضرة")
        XCTAssertEqual(ar.noLectures, "لا محاضرات اليوم")
        XCTAssertEqual(ar.signIn, "سجّل الدخول من تطبيق الآيفون")
        XCTAssertEqual(ar.duration(25 * 60), "25 دقيقة")
        XCTAssertEqual(ar.duration(2 * 3600 + 600), "ساعتان و10 دقائق")
        XCTAssertEqual(ar.duration(3600), "ساعة واحدة")
        XCTAssertEqual(ar.duration(20), "دقيقة واحدة", "rounded up to the minute")
        XCTAssertEqual(ar.when(at(21, 40, day: 7), now: at(9), zone: kuwait), "أمس 21:40")
        XCTAssertEqual(ar.when(at(7, 30), now: at(9), zone: kuwait), "اليوم 07:30")
        XCTAssertEqual(ar.when(at(21, 40, day: 6), now: at(9), zone: kuwait), "الأحد 21:40")

        let en = WatchText(arabic: false)
        XCTAssertEqual(en.lectures(1), "1 lecture")
        XCTAssertEqual(en.lectures(3), "3 lectures")
        XCTAssertEqual(en.duration(3600 + 300), "1 hour 5 minutes")
        XCTAssertEqual(en.when(at(21, 40, day: 7), now: at(9), zone: kuwait), "Yesterday 21:40")
    }

    func testVoiceOverLines() throws {
        let s = day()
        let ar = WatchText(arabic: true)
        let next = try XCTUnwrap(s.focus(at: at(7, 35)))
        XCTAssertEqual(ar.focusLabel(next, at: at(7, 35), clock: s.clock),
                       "التالية: مقرر 1، قاعة 12، تبدأ الساعة 08:00 بعد 25 دقيقة.")
        let running = try XCTUnwrap(s.focus(at: at(10, 30)))
        XCTAssertEqual(WatchText(arabic: false).focusLabel(running, at: at(10, 30), clock: s.clock),
                       "Now: مقرر 2, ends at 11:15, in 45 minutes.")
        XCTAssertEqual(ar.rowLabel(item(1, 8, place: "قاعة 12"), phase: .done, changed: true, clock: s.clock),
                       "من 08:00 إلى 09:15، مقرر 1، قاعة 12، انتهت، تغيّرت اليوم")
        // Complications and the Smart Stack: clock times only, nothing relative that goes stale between entries.
        XCTAssertEqual(ar.glanceLabel(next, clock: s.clock), "التالية: مقرر 1، قاعة 12، تبدأ الساعة 08:00.")
        XCTAssertEqual(WatchText(arabic: false).glanceLabel(running, clock: s.clock), "Now: مقرر 2, ends at 11:15.")
        XCTAssertEqual(ar.staleGlanceLabel(ar.stale, readAt: at(7, 30), now: at(8, day: 9), zone: kuwait),
                       "لم يصل جدول اليوم بعد. آخر تحديث أمس 07:30.")
        XCTAssertEqual(ar.changesLabel(badge: 2), "تغييرات الجدول: 2 بانتظارك")
        XCTAssertEqual(ar.changesLabel(badge: nil), "تغيّر جدول اليوم")
    }
}
