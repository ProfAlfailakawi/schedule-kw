import XCTest

/// What must never reach SCHEDULE's wrist, scanned over every shipped file of the watch app, its widgets, the shared kit
/// and the iPhone's sender (the scan is `WatchGuard`, one file shared with the kit's own tests).
final class WatchGuardTests: XCTestCase {
    private let apple: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()

    private var roots: [URL] {
        [apple.appendingPathComponent("watch"), apple.appendingPathComponent("WatchKit/Sources"),
         apple.appendingPathComponent("ios/App/App/WatchLink.swift")]
    }

    func testTheShippedWatchFilesAreFound() throws {
        let names = try WatchGuard.swiftFiles(under: roots).map(\.lastPathComponent)
        for expected in ["TodayView.swift", "ScheduleWatchWidgets.swift", "WatchText.swift", "WatchKitSnapshot.swift", "WatchLink.swift"] {
            XCTAssertTrue(names.contains(expected), "\(expected) is scanned")
        }
    }

    func testNoMoneyGradesSpeechLoudEffectsOrNetworkOnTheWrist() throws {
        XCTAssertEqual(try WatchGuard.violations(under: roots), [])
    }

    func testOnlyTheKitsOneFunctionTapsTheWrist() throws {
        XCTAssertEqual(try WatchGuard.deviceCallSites(under: roots), ["WatchKitHapticPlayer.swift": 1])
    }

    /// The schedule's snapshot is still built from a lecture's course, code, hall and times: nothing about people.
    func testTheIPhoneSendsNoInstructorNoAccountNoToken() throws {
        let link = try WatchGuard.code(of: apple.appendingPathComponent("ios/App/App/WatchLink.swift"))
        for word in ["instructor", "professor", "email", "token", "cookie", "password"] {
            XCTAssertFalse(link.lowercased().contains(word), "WatchLink never touches \(word)")
        }
    }
}
