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
        // The shell's own rules: the Duo rail's measures and what a failed page load means.
        .target(name: "ShellLogic", path: "Sources/ShellLogic"),
        .target(name: "ScheduleLogic", dependencies: ["NativeKit"], path: "Sources/ScheduleLogic"),
        // The Mac window's own rules (what its web view may open, save or hand to the browser).
        .target(name: "MacLogic", path: "Sources/MacLogic"),
        // What the app, its widgets and its intents share (the briefing, the widget's browsing, Siri's lines).
        .target(name: "SharedLogic", path: "Sources/Shared"),
        // The Live Activity moments (apple/ios/App/Moments) with the kit files they use, and the macOS shims for the kit's iOS-only view helpers.
        .target(name: "MomentsLogic", path: "Sources/MomentsLogic"),
        // What the iPhone hands the Apple Watch and what the watch makes of it (apple/WatchKit/Sources/Core with apple/watch/Shared/WatchText.swift).
        .target(name: "WatchLogic", path: "Sources/WatchLogic"),
        .testTarget(name: "NativeCoreTests", dependencies: ["NativeKit", "ScheduleLogic", "MacLogic", "SharedLogic", "WatchLogic", "MomentsLogic", "ShellLogic"], path: "Tests/NativeCoreTests"),
    ]
)
