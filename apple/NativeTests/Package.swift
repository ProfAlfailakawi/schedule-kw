// swift-tools-version:5.9
// Unit tests for the native screens' logic (cookies, JSON, cache, timetable maths).
// The sources are symlinks to the app's own files, so the tests run the code that ships.
// Run: cd apple/NativeTests && swift test
import PackageDescription

let package = Package(
    name: "NativeCore",
    platforms: [.macOS(.v13), .iOS(.v16)],
    targets: [
        .target(name: "NativeKit", path: "Sources/NativeKit"),
        .target(name: "ScheduleLogic", dependencies: ["NativeKit"], path: "Sources/ScheduleLogic"),
        .testTarget(name: "NativeCoreTests", dependencies: ["NativeKit", "ScheduleLogic"], path: "Tests/NativeCoreTests"),
    ]
)
