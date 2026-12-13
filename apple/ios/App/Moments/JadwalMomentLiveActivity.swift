import WidgetKit
import SwiftUI
#if canImport(ActivityKit) && os(iOS)
import ActivityKit

// MARK: - Live Activity: approvals and deadlines (الجدول)
//
// One Live Activity type for every kind of moment (JadwalMomentAttributes.kind says which). Everything on a locked phone is a
// fixed phrase, a station name, a day count or a count (the list is in apple/LIVE_ACTIVITY.md): no department, college, person,
// phone or address. A card past its stale date is drawn old (muted, a dash in the island, «آخر تحديث قديم»), never as current.
// Nothing here counts seconds, so nothing can sit at 0:00. Always-On: the kit's dimmed surface.

@available(iOS 16.2, *)
private func kind(_ a: JadwalMomentAttributes) -> JadwalKind { JadwalKind(rawValue: a.kind) ?? .path }

@available(iOS 16.2, *)
private func url(_ s: JadwalMomentState) -> URL {
    // The changes screen is for the roles that have it; for the others (the plain maker, the dean) the card just opens the app.
    URL(string: s.opensChanges == false ? "schedulekw://open" : "schedulekw://open/\(IntentRoute.changes)")!
}

@available(iOS 16.2, *)
private func face(_ s: JadwalMomentState, _ k: JadwalKind, stale: Bool) -> LivePatternSummary {
    JadwalFace.summary(s, kind: k, now: Date(), stale: stale)
}

/// Phase 10 (tinted and clear): hands the system's rendering mode to the kit's cards. A no-op while the mode is full colour, and a
/// no-op on a Live Activity unless the system sets the mode (Apple documents it for widgets only). `JadwalBeauty.tintedEnabled` is the kill switch.
@available(iOS 16.2, *)
private struct Styled<Content: View>: View {
    @ViewBuilder var content: () -> Content
    var body: some View {
        if JadwalBeauty.tintedEnabled { LiveRenderStyleReader(content: content) } else { content() }
    }
}

/// «أخفِ»: the card's one button (iOS 17). Opening is the card itself (its link).
@available(iOS 16.2, *)
private struct HideButton: View {
    let kind: JadwalKind
    let english: Bool
    var body: some View {
        if #available(iOS 17.0, *) {
            Button(intent: HideJadwalMomentIntent(kind: kind.rawValue)) {
                Label(JadwalWords.hide(english), systemImage: "eye.slash").font(.caption2.weight(.bold)).padding(.horizontal, 8).frame(minHeight: 24)
            }
            .buttonStyle(.plain).foregroundStyle(JadwalPalette.gold).background(.white.opacity(0.12), in: Capsule())
        }
    }
}

@available(iOS 16.2, *)
private struct LockCard: View {
    let attributes: JadwalMomentAttributes
    let state: JadwalMomentState
    let stale: Bool
    @Environment(\.isLuminanceReduced) private var dim
    var body: some View {
        let k = kind(attributes)
        Styled {
            JadwalMomentFace(summary: face(state, k, stale: stale), kind: k, surface: dim ? .alwaysOn : .lockScreen, english: state.english) {
                if !dim { HideButton(kind: k, english: state.english) }
            }
        }
        .padding(.horizontal, 4)
        .liveDirection(english: state.english)
    }
}

@available(iOS 16.2, *)
private struct SmallCard: View {
    let attributes: JadwalMomentAttributes
    let state: JadwalMomentState
    let stale: Bool
    var body: some View {
        let k = kind(attributes)
        Styled { JadwalMomentFace(summary: face(state, k, stale: stale), kind: k, surface: .small, english: state.english) }
            .liveDirection(english: state.english)
    }
}

@available(iOS 16.2, *)
struct JadwalMomentLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: JadwalMomentAttributes.self) { context in
            LiveFamily {
                SmallCard(attributes: context.attributes, state: context.state, stale: context.isStale)
            } full: {
                LockCard(attributes: context.attributes, state: context.state, stale: context.isStale)
            }
            .activityBackgroundTint(JadwalPalette.deep)
            .activitySystemActionForegroundColor(JadwalPalette.gold)
            .widgetURL(url(context.state))
        } dynamicIsland: { context in
            let k = kind(context.attributes), s = context.state
            let summary = face(s, k, stale: context.isStale)
            let theme = JadwalTheme.theme(k)
            return DynamicIsland {
                DynamicIslandExpandedRegion(.bottom) {
                    Styled { JadwalMomentFace(summary: summary, kind: k, surface: .expanded, english: s.english) { HideButton(kind: k, english: s.english) } }
                        .liveDirection(english: s.english)
                }
            } compactLeading: {
                Styled { LiveCompactLeading(summary: summary, theme: theme) }
            } compactTrailing: {
                Styled { LiveCompactTrailing(summary: summary, theme: theme) }.liveDirection(english: true)
            } minimal: {
                Styled { LiveMinimal(summary: summary, theme: theme) }
            }
            .keylineTint(JadwalPalette.gold)
            .widgetURL(url(s))
        }
        .liveSmallFamily()
    }
}
#endif
