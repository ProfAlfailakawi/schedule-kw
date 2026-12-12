import SwiftUI

// MARK: - SCHEDULE's identity on the watch
//
// The web's own tokens: jade, brass and gold on deep green (the same values as `Brand` in
// apple/ios/App/Shared/ScheduleShared.swift, which the iPhone widgets and Live Activity use).
// The watch is always dark, so the light colours carry the text and the deep green the ground.
// Another app replaces these values with its own brand tokens and keeps the names.

enum WatchStyle {
    static let jade = Color(red: 0x5f / 255, green: 0xbf / 255, blue: 0xa6 / 255)
    static let brass = Color(red: 0xc7 / 255, green: 0x9b / 255, blue: 0x5f / 255)
    static let gold = Color(red: 0xe2 / 255, green: 0xbd / 255, blue: 0x76 / 255)
    static let deep = Color(red: 0x0f / 255, green: 0x42 / 255, blue: 0x39 / 255)

    /// The deep green field of the iPhone widgets and Live Activity.
    static var field: LinearGradient {
        LinearGradient(colors: [Color(red: 0.07, green: 0.27, blue: 0.23), Color(red: 0.03, green: 0.13, blue: 0.11)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }

    /// The glyph of one item of the day (a lecture).
    static let itemSymbol = "book.closed.fill"
    /// The glyph of the «تغييرات الجدول» chip (the web's own icon for that screen).
    static let changesSymbol = "arrow.left.arrow.right"

    /// The glyph for each state that has no item to show.
    static func symbol(for day: WatchDay) -> String {
        switch day {
        case .waiting: return "iphone"
        case .signedOut: return "person.crop.circle.badge.exclamationmark"
        case .stale, .partial: return "clock.arrow.circlepath"
        case .weekend: return "sun.max"
        case .empty: return "calendar"
        case .finished: return "checkmark.circle"
        case .focus: return itemSymbol
        }
    }
}

/// The widget kinds, shared by the app (which reloads them) and the widget extension (which draws them).
enum WatchKinds {
    static let next = "ScheduleWatchNext"
    static let day = "ScheduleWatchDay"
    /// The role's own face: the one number that waits for the person at work.
    static let role = "ScheduleWatchRole"
}

extension WatchStyle {
    /// The iPhone app's bundle id (the handoff's activity type is named after it).
    static var phoneBundleID: String {
        (Bundle.main.object(forInfoDictionaryKey: "WKCompanionAppBundleIdentifier") as? String) ?? "com.dralfailakawi.schedule"
    }
}

extension WatchStyle {
    /// The brand tokens the kit's views draw with: jade for what is next, gold for what is happening now.
    static let theme = WatchKitTheme(accent: jade, highlight: gold, card: deep.opacity(0.6))
}

extension View {
    /// The watch's language for everything under it: Arabic right to left with Latin digits, or English.
    func watchLanguage(_ text: WatchText) -> some View { watchLanguage(arabic: text.arabic) }
}
