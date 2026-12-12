#if canImport(SwiftUI)
import SwiftUI

// MARK: - How the moments look: the kit's one renderer, in this app's colours
//
// The widget (ScheduleWidgets/JadwalMomentLiveActivity.swift), the gallery and the tests draw from the same summary
// (`JadwalFace.summary`), so what is photographed is what the Lock Screen draws. Colours are the app's own (the same values as
// `Brand` in Shared/ScheduleShared.swift, repeated here because this folder is also built without the app's Shared files in the
// unit tests). The symbols are system symbols; no logo, icon or asset is touched.

enum JadwalPalette {
    static let gold = Color(red: 0xe2 / 255, green: 0xbd / 255, blue: 0x76 / 255)
    static let deep = Color(red: 0x0f / 255, green: 0x42 / 255, blue: 0x39 / 255)
    static let warning = Color(red: 0.89, green: 0.33, blue: 0.29)
    static let ink = Color(red: 0.03, green: 0.13, blue: 0.11)
}

/// Phase 10 (charter 4.6 seasons, 4.5 tinted): the cards' two beauty touches, each with a one-line kill switch.
/// There is no per-person switch on purpose: the card is drawn by the widget extension, which shares no App Groups with the app,
/// so a setting made in the app could not reach it. Nothing here celebrates: «تم الاعتماد» and the other endings of these cards
/// are not among the four happy endings of charter 4.4 (delivered, tested, recovered, handed in), so no celebration is wired.
/// The exam and competition seasons are not wired either: the card knows a schedule deadline, not an exam window.
enum JadwalBeauty {
    /// Ramadan only: a small moon and a tint on the leading glyph, computed on the device (kit `LiveSeasonCalendar`). Set false to remove.
    static let seasonsEnabled = true
    /// Passes the system's rendering mode to the kit (tinted and clear). Set false to keep the full-colour look in every mode.
    static let tintedEnabled = true
}

enum JadwalTheme {
    /// One identity (gold on the deep green field), one progress shape per kind of card. `now` only decides the season.
    static func theme(_ kind: JadwalKind, now: Date = Date(), seasons: Bool = JadwalBeauty.seasonsEnabled) -> LiveTheme {
        LiveSeasonedTheme(base(kind), now: now, enabled: seasons)
    }

    private static func base(_ kind: JadwalKind) -> LiveTheme {
        let symbol: String, shape: LiveProgressStyle
        switch kind {
        case .deadline: (symbol, shape) = ("calendar.badge.clock", .drainGauge)
        case .path: (symbol, shape) = ("checkmark.seal", .numberedSteps)
        case .inbox: (symbol, shape) = ("tray.full.fill", .heatTiles)
        case .extensionRequests: (symbol, shape) = ("clock.arrow.circlepath", .heatTiles)
        case .delivery: (symbol, shape) = ("building.2", .giantRing)
        }
        return LiveTheme(accent: JadwalPalette.gold, symbol: symbol, progress: shape, warm: .orange, hot: JadwalPalette.warning, done: .green)
    }
}

/// One card on one surface. The ground is the card's own (deep green), so the text is always the light scheme's opposite.
struct JadwalMomentFace<Accessory: View>: View {
    let summary: LivePatternSummary
    let kind: JadwalKind
    let surface: LiveSurface
    let english: Bool
    let now: Date
    let accessory: Accessory

    init(summary: LivePatternSummary, kind: JadwalKind, surface: LiveSurface, english: Bool, now: Date = Date(), @ViewBuilder accessory: () -> Accessory) {
        self.summary = summary; self.kind = kind; self.surface = surface; self.english = english; self.now = now; self.accessory = accessory()
    }

    var body: some View {
        LivePatternView(summary: summary, theme: JadwalTheme.theme(kind, now: now), surface: surface, english: english) { accessory }
            .environment(\.colorScheme, .dark)
    }
}

extension JadwalMomentFace where Accessory == EmptyView {
    init(summary: LivePatternSummary, kind: JadwalKind, surface: LiveSurface, english: Bool, now: Date = Date()) {
        self.init(summary: summary, kind: kind, surface: surface, english: english, now: now) { EmptyView() }
    }
}
#endif
