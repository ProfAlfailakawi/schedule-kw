import XCTest

/// Scans every shipped file of the kit for what must never reach a wrist (see WRIST.md): money words, grades and
/// ranking, spoken or played sound, loud effects, any network, and any haptic made outside the one function.
final class WatchKitGuardTests: XCTestCase {
    private let sources: URL = URL(fileURLWithPath: #filePath)
        .deletingLastPathComponent().deletingLastPathComponent().deletingLastPathComponent()
        .appendingPathComponent("Sources")

    func testTheKitHasFilesToScan() throws {
        XCTAssertGreaterThanOrEqual(try WatchGuard.swiftFiles(under: [sources]).count, 10, "the guard is scanning the real folder")
    }

    func testNoMoneyGradesSpeechLoudEffectsOrNetwork() throws {
        XCTAssertEqual(try WatchGuard.violations(under: [sources]), [])
    }

    func testOnlyTheHapticPlayerTouchesTheDevice() throws {
        XCTAssertEqual(try WatchGuard.deviceCallSites(under: [sources]), ["WatchKitHapticPlayer.swift": 1],
                       "one WKInterfaceDevice call, in the one function that taps")
    }
}
