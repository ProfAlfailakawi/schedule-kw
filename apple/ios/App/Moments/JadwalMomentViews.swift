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

enum JadwalTheme {
    /// One identity (gold on the deep green field), one progress shape per kind of card.
    static func theme(_ kind: JadwalKind) -> LiveTheme {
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
    let accessory: Accessory

    init(summary: LivePatternSummary, kind: JadwalKind, surface: LiveSurface, english: Bool, @ViewBuilder accessory: () -> Accessory) {
        self.summary = summary; self.kind = kind; self.surface = surface; self.english = english; self.accessory = accessory()
    }

    var body: some View {
        LivePatternView(summary: summary, theme: JadwalTheme.theme(kind), surface: surface, english: english) { accessory }
            .environment(\.colorScheme, .dark)
    }
}

extension JadwalMomentFace where Accessory == EmptyView {
    init(summary: LivePatternSummary, kind: JadwalKind, surface: LiveSurface, english: Bool) {
        self.init(summary: summary, kind: kind, surface: surface, english: english) { EmptyView() }
    }
}
#endif
