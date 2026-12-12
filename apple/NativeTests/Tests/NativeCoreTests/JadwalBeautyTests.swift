#if canImport(SwiftUI)
import XCTest
@testable import MomentsLogic

// Phase 10 for الجدول: Ramadan on the approval and deadline cards, and the choice NOT to celebrate. The guard tests read whole
// shipped folders, so a file added later is covered too.
final class JadwalBeautyTests: XCTestCase {
    private func utc(_ y: Int, _ m: Int, _ d: Int, hour: Int = 12) -> Date {
        var c = Calendar(identifier: .gregorian); c.timeZone = TimeZone(identifier: "UTC")!
        return c.date(from: DateComponents(year: y, month: m, day: d, hour: hour))!
    }
    private let apple = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    func testRamadanAddsOnlyTheMoonAndKeepsTheIdentity() {
        for kind in JadwalKind.allCases {
            let plain = JadwalTheme.theme(kind, now: utc(2027, 1, 15))
            let ramadan = JadwalTheme.theme(kind, now: utc(2027, 2, 20))
            XCTAssertNil(plain.season, "\(kind) outside Ramadan")
            XCTAssertEqual(ramadan.season?.symbol, "moon.stars.fill", "\(kind) in Ramadan")
            XCTAssertEqual(ramadan.symbol, plain.symbol)
            XCTAssertEqual(ramadan.progress, plain.progress)
        }
    }

    func testTheKillSwitchRemovesTheSeason() {
        XCTAssertNil(JadwalTheme.theme(.deadline, now: utc(2027, 2, 20), seasons: false).season)
        XCTAssertTrue(JadwalBeauty.seasonsEnabled && JadwalBeauty.tintedEnabled, "owner decision: on by default")
    }

    func testNoExamOrCompetitionSeasonIsEverInjected() {
        // The card knows a schedule deadline, not an exam window: so no interval is ever passed to the kit.
        for file in swiftFiles(["ios/App/Moments", "ios/App/ScheduleWidgets", "ios/App/App", "ios/App/Shared"]) {
            let text = (try? String(contentsOf: file)) ?? ""
            XCTAssertFalse(text.contains("LiveSeasonWindows("), file.lastPathComponent)
        }
    }

    func testNothingCelebratesAndNothingSpeaks() {
        let banned = ["liveCelebration(", "LiveCelebrationRequest(", "LiveCelebrationGate", "AVSpeechSynthesizer", "AudioToolbox", "AVAudioPlayer", "AudioServicesPlaySystemSound"]
        let files = swiftFiles(["ios/App/Moments", "ios/App/ScheduleWidgets", "ios/App/App", "ios/App/Shared", "ios/App/Moments"])
        XCTAssertGreaterThan(files.count, 10)
        for file in files {
            let text = (try? String(contentsOf: file)) ?? ""
            for word in banned { XCTAssertFalse(text.contains(word), "\(file.lastPathComponent) has \(word)") }
        }
    }

    func testAnApprovalEndingIsNotACelebrationEnding() {
        // charter 4.4 names four endings; none is a schedule's approval.
        XCTAssertEqual(LiveCelebrationEnding.allCases.count, 4)
    }

    private func swiftFiles(_ folders: [String]) -> [URL] {
        var out: [URL] = []
        for f in folders {
            guard let e = FileManager.default.enumerator(at: apple.appendingPathComponent(f), includingPropertiesForKeys: nil) else { continue }
            for case let u as URL in e where u.pathExtension == "swift" { out.append(u) }
        }
        return Array(Set(out))
    }
}
#endif
