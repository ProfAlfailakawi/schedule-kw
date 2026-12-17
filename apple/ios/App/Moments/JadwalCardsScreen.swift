import SwiftUI
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - «شاشة القفل»: the one page for every Lock Screen card of this app
//
// The shared `LiveScreenPage`: a picture of the lecture card, one main switch, then the lecture card and the approval and deadline
// cards this role can receive. Reached from one row in «المزيد» and the sidebar. No sound or quiet-hours controls: these cards
// make no sound. The main switch is `LiveCalmSettings.allOff` in the cards' book; the lecture card's own choice stays in
// `Companion.liveEnabled`, where earlier builds kept it, so a person who turned it off stays off.

/// Remembers each card switch as the page last saw it, so an edit to one switch cannot undo a «stop» answered meanwhile.
private final class CardSwitchMemory {
    var on: [String: Bool]
    init(_ on: [String: Bool]) { self.on = on }
}

struct LockScreenSettingsView: View {
    @ObservedObject private var moments = JadwalMoments.shared

    var body: some View {
        // A role that arrives after the page opened rebuilds the list of kinds.
        LockScreenSettingsPage(english: LiveLecture.shared.english, audience: moments.audience).id(moments.audience?.rawValue ?? "")
            .task { await JadwalMoments.shared.askIfPending() }
    }
}

private struct LockScreenSettingsPage: View {
    @StateObject private var model: LiveControlCenterModel
    private let english: Bool
    private let hasApprovals: Bool

    init(english: Bool, audience: JadwalAudience?) {
        self.english = english
        self.hasApprovals = audience != nil
        let book = JadwalCalm.book
        let memory = CardSwitchMemory(Dictionary(uniqueKeysWithValues: JadwalKind.allCases.map {
            ($0.rawValue, !book.settings.disabledCards.contains($0.rawValue))
        }))
        let lecture = LockScreenPageRules.lecture
        let kinds = [LiveControlKind(kind: lecture, title: JadwalWords.pick(english, "المحاضرة التالية", "Next lecture"),
                                     detail: JadwalWords.pick(english, "قبل بدئها بساعة وحتى انتهائها", "From an hour before it until it ends"),
                                     symbol: "book.closed.fill", hasAlert: false)]
            + (audience?.kinds ?? []).map {
                LiveControlKind(kind: $0.rawValue, title: JadwalCardWords.title($0, english: english, audience: audience),
                                detail: JadwalCardWords.detail($0, english: english, audience: audience), symbol: $0.symbol, hasAlert: false)
            }
        let save: (LiveCalmSettings) -> Void = { edited in
            var stored = edited
            stored.disabledCards.remove(lecture)
            // The rules (a «stop» stands unless that card's own switch goes off to on) live in the tested book.
            memory.on = book.saveEdit(stored, seen: memory.on)
            Companion.shared.liveEnabled = !edited.disabledCards.contains(lecture)
            JadwalMoments.shared.settingsChanged()
        }
        var current = book.settings
        current.setCard(lecture, on: Companion.shared.liveEnabled)
        // Shown only, never saved here: the role may not have arrived yet, and a choice saved for the lecture card alone would
        // keep the approval and deadline cards off when they appear.
        let tidy = LockScreenPageRules.normalised(current, kinds: kinds.map(\.kind))
        _model = StateObject(wrappedValue: LiveControlCenterModel(kinds: kinds, settings: tidy, english: english, onChange: save))
    }

    var body: some View {
        LiveScreenPage(tint: Brand.accent, summary: summary,
                       privacy: JadwalWords.pick(english, "لا اسم مقرر ولا أستاذ على شاشة القفل.", "No course names or instructor names on the Lock Screen."),
                       model: model, hideToday: hideToday) {
            LecturePreview(english: english)
        }
        // Switching off the last kind is switching the page off, so the main switch never says «on» for nothing.
        .onChange(of: model.settings) { settings in
            let tidy = LockScreenPageRules.normalised(settings, kinds: model.kinds.map(\.kind))
            if tidy != settings { model.settings = tidy }
        }
    }

    private var summary: String {
        hasApprovals
            ? JadwalWords.pick(english, "تظهر المحاضرة قبل بدئها بساعة، وبطاقات الموافقات والمواعيد حين يكون عندك ما يخصّها.",
                               "Your lecture appears an hour before it starts, and approval and deadline cards when something needs you.")
            : JadwalWords.pick(english, "تظهر بطاقة المحاضرة قبل بدئها بساعة، وتختفي بانتهائها.",
                               "The lecture card appears an hour before it starts and goes when it ends.")
    }

    /// The card's own «إخفاء لليوم», offered here only while a lecture card is up.
    private var hideToday: (() -> Void)? {
        #if canImport(ActivityKit)
        if #available(iOS 16.2, *),
           Activity<NextLectureAttributes>.activities.contains(where: { $0.activityState == .active || $0.activityState == .stale }) {
            return { Task { await LiveLecture.shared.hideToday() } }
        }
        #endif
        return nil
    }
}

/// A small copy of the lecture card (the real view lives in the widget extension), with a made-up course and room.
private struct LecturePreview: View {
    let english: Bool

    var body: some View {
        VStack(alignment: .leading, spacing: 10) {
            HStack(alignment: .firstTextBaseline) {
                Label(JadwalWords.pick(english, "المحاضرة التالية", "Next lecture"), systemImage: "clock")
                    .font(.footnote.weight(.bold)).foregroundStyle(Brand.gold)
                Spacer()
                Text(verbatim: JadwalWords.pick(english, "القرار الأكاديمي", "Academic Decision"))
                    .font(.caption2.weight(.heavy)).foregroundStyle(.white.opacity(0.5))
            }
            HStack(alignment: .center, spacing: 12) {
                VStack(alignment: .leading, spacing: 4) {
                    Text(verbatim: "CS 101").font(.title3.weight(.bold)).foregroundStyle(.white)
                    Label { Text(verbatim: "B 12") } icon: { Image(systemName: "mappin.and.ellipse") }
                        .font(.caption.weight(.medium)).foregroundStyle(.white.opacity(0.75))
                }
                Spacer(minLength: 0)
                VStack(alignment: .trailing, spacing: 2) {
                    Text(verbatim: "24:00").font(.system(.title, design: .rounded).weight(.heavy).monospacedDigit()).foregroundStyle(Brand.gold)
                    Text(verbatim: JadwalWords.pick(english, "تبدأ 10:00", "starts 10:00"))
                        .font(.caption2.weight(.semibold)).foregroundStyle(.white.opacity(0.7))
                }
            }
            HStack {
                Spacer(minLength: 0)
                Label(JadwalWords.pick(english, "إخفاء لليوم", "Hide for today"), systemImage: "eye.slash")
                    .font(.caption2.weight(.bold)).foregroundStyle(Brand.gold)
                    .padding(.horizontal, 8).frame(minHeight: 24)
                    .background(.white.opacity(0.12), in: Capsule())
            }
        }
        .padding(16)
        .background(Brand.field, in: RoundedRectangle(cornerRadius: 22, style: .continuous))
    }
}
