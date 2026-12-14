import SwiftUI

// MARK: - Today, on the wrist
//
// The pages, by role. The first page is the role's own (the deadline and the approval for a committee chair, what waits
// for a head's signature, how many departments delivered or were accepted for the registrars and the deans); every role
// then has today (the lecture running now or the next one with a live countdown, the day as a vertical timeline, when the
// iPhone last read it) and tomorrow (the first lecture). The Digital Crown moves between them: two or three pages at most.
// Calm on purpose: the brand's deep green field, gold for what is happening now, jade for what comes next, nothing that
// moves on its own except the countdown. Always On shows clock times instead of seconds.

struct TodayView: View {
    @ObservedObject private var receiver = WatchReceiver.shared
    @ObservedObject private var runtime = WatchRuntime.shared
    @Environment(\.scenePhase) private var scenePhase
    @AppStorage(WatchCalls.defaultsKey) private var callMinutes = WatchCalls.standard
    @State private var chosen: WatchPage?
    private let text = WatchText.current

    var body: some View {
        NavigationStack {
            TimelineView(.everyMinute) { context in
                let extras = receiver.snapshot?.extras ?? .empty
                let hasRole = Self.hasRolePage(receiver.snapshot, extras)
                TabView(selection: Binding(get: { WatchPage.selection(chosen, hasRole: hasRole) }, set: { chosen = $0 })) {
                    if hasRole {
                        RolePage(snapshot: receiver.snapshot, extras: extras, now: context.date, text: text)
                            .navigationTitle(Self.title(extras.role, text))
                            .tag(WatchPage.role)
                    }
                    DayScreen(snapshot: receiver.snapshot, now: context.date, text: text, callMinutes: $callMinutes)
                        .navigationTitle(text.today)
                        .tag(WatchPage.today)
                    TomorrowPage(snapshot: receiver.snapshot, extras: extras, now: context.date, text: text)
                        .navigationTitle(text.tomorrowTitle)
                        .tag(WatchPage.tomorrow)
                }
                .tabViewStyle(.verticalPage)
            }
            .containerBackground(WatchStyle.field, for: .tabView)
        }
        .tint(WatchStyle.jade)
        .watchKitTheme(WatchStyle.theme)
        .watchLanguage(text)
        .onAppear {
            receiver.ask()
            runtime.arrived(receiver.snapshot, onScreen: scenePhase == .active)
        }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { receiver.ask() }
            runtime.arrived(receiver.snapshot, onScreen: phase == .active)
        }
        .onChange(of: receiver.snapshot) { _, snapshot in
            runtime.arrived(snapshot, onScreen: scenePhase == .active)
        }
        .onChange(of: callMinutes) { _, _ in runtime.reschedule(receiver.snapshot) }
        // The Action button (or a shortcut) asked for the next lecture: today's page, at the top.
        .onChange(of: runtime.nextRequest) { _, _ in chosen = .today }
    }

    /// The role's page exists for a signed-in reading of a role that has one.
    static func hasRolePage(_ s: WatchSnapshot?, _ x: WatchExtras) -> Bool {
        guard let s, s.status == .signedIn, let role = x.role else { return false }
        return role != .advisor
    }

    static func title(_ role: WatchRole?, _ text: WatchText) -> String {
        switch role {
        case .chair: return text.approvalTitle
        case .head: return text.signatureTitle
        case .registrar: return text.deliveryTitle
        case .dean: return text.acceptanceTitle
        default: return text.today
        }
    }
}

private struct DayScreen: View {
    let snapshot: WatchSnapshot?
    let now: Date
    let text: WatchText
    @Binding var callMinutes: Int

    var body: some View {
        let day = WatchSnapshot.day(snapshot, at: now)
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                if let s = snapshot, s.hasChanges(at: now) {
                    ChangesChip(badge: s.badge, text: text)
                }
                lead(day)
                if day.hasDay, let s = snapshot {
                    DayTimeline(snapshot: s, items: s.items(on: now), now: now, text: text)
                }
                if let s = snapshot, s.status == .signedIn, s.isCurrent(at: now) {
                    Text(text.lastUpdate(text.when(s.readAt, now: now, zone: s.timeZone)))
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .frame(maxWidth: .infinity, alignment: .leading)
                }
                if let s = snapshot, s.status == .signedIn { CallSetting(minutes: $callMinutes, text: text) }
                WatchKitQuietHoursLink(arabic: text.kit.arabic)
            }
            .padding(.horizontal, 2)
        }
    }

    @ViewBuilder
    private func lead(_ day: WatchDay) -> some View {
        if case .focus(let f) = day {
            if let s = snapshot { FocusCard(focus: f, snapshot: s, now: now, text: text) }
        } else if let lines = text.kit.card(for: day, now: now, zone: snapshot?.timeZone ?? .current) {
            WatchKitStateCard(symbol: WatchStyle.symbol(for: day), lines: lines)
        }
    }
}

/// «نداء قبل المحاضرة: قبلها بـ 10 دقائق»: one visible button that goes 5, 10, 15 and round.
private struct CallSetting: View {
    @Binding var minutes: Int
    let text: WatchText

    var body: some View {
        Button {
            minutes = WatchCalls.cycled(after: minutes)
        } label: {
            VStack(alignment: .leading, spacing: 1) {
                Text(text.callTitle).font(.caption2).foregroundStyle(.secondary)
                Text(text.callBefore(WatchCalls.valid(minutes))).font(.footnote.weight(.semibold))
            }
            .frame(maxWidth: .infinity, alignment: .leading)
        }
    }
}

// MARK: - The lecture running now, or the next one

private struct FocusCard: View {
    let focus: WatchFocus
    let snapshot: WatchSnapshot
    let now: Date
    let text: WatchText
    @Environment(\.isLuminanceReduced) private var dimmed

    private var tone: Color { focus.running ? WatchStyle.gold : WatchStyle.jade }

    /// «CS101 · قاعة 204» (the code only when the name is not already the code).
    private var detail: String {
        let code = focus.item.title.isEmpty ? "" : focus.item.code
        return [code, focus.item.place].filter { !$0.isEmpty }.joined(separator: " · ")
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 3) {
            HStack(spacing: 5) {
                Circle().fill(tone).frame(width: 6, height: 6)
                Text(focus.running ? text.running : text.next)
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(tone)
            }
            Text(focus.item.name)
                .font(.headline)
                .lineLimit(3)
                .fixedSize(horizontal: false, vertical: true)
            if !detail.isEmpty {
                Text(detail)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .lineLimit(2)
            }
            if !dimmed, focus.showsCountdown(at: now) {
                Text(timerInterval: focus.countdown(from: now), countsDown: true)
                    .font(.system(.title2, design: .rounded).weight(.semibold).monospacedDigit())
                    .foregroundStyle(WatchStyle.gold)
                    .clockDirection()
                    .frame(maxWidth: .infinity, alignment: .leading)
            }
            Text(focus.running ? text.until(snapshot.clock(focus.item.end)) : text.starts(snapshot.clock(focus.item.start)))
                .font(.caption)
                .foregroundStyle(.secondary)
            if focus.running, !dimmed {
                ProgressView(timerInterval: focus.item.start...focus.item.end, countsDown: false) {
                    EmptyView()
                } currentValueLabel: {
                    EmptyView()
                }
                .tint(WatchStyle.gold)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 16, style: .continuous).fill(WatchStyle.deep.opacity(0.6))
        }
        .overlay {
            RoundedRectangle(cornerRadius: 16, style: .continuous).strokeBorder(tone.opacity(0.4), lineWidth: 1)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text.focusLabel(focus, at: now, clock: snapshot.clock))
    }
}

// MARK: - «تغييرات الجدول»

private struct ChangesChip: View {
    let badge: Int?
    let text: WatchText
    @Environment(\.dynamicTypeSize) private var typeSize

    var body: some View {
        HStack(spacing: 5) {
            Image(systemName: WatchStyle.changesSymbol)
                .font(.caption2.weight(.bold))
            Text(text.changes)
                .font(.caption2.weight(.semibold))
                .lineLimit(typeSize.isAccessibilitySize ? 2 : 1)   // the largest sizes wrap instead of cutting the words
                .fixedSize(horizontal: false, vertical: true)
            if let n = badge, n > 0 {
                Text(verbatim: String(n))
                    .font(.caption2.weight(.bold).monospacedDigit())
                    .foregroundStyle(WatchStyle.deep)
                    .padding(.horizontal, 5)
                    .background { Capsule().fill(WatchStyle.gold) }
            }
        }
        .foregroundStyle(WatchStyle.gold)
        .padding(.horizontal, 8)
        .padding(.vertical, 4)
        .background { RoundedRectangle(cornerRadius: 12, style: .continuous).fill(WatchStyle.brass.opacity(0.25)) }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text.changesLabel(badge: badge))
    }
}

// MARK: - The day as a timeline

private struct DayTimeline: View {
    let snapshot: WatchSnapshot
    let items: [WatchItem]
    let now: Date
    let text: WatchText

    var body: some View {
        VStack(alignment: .leading, spacing: 0) {
            Text(text.lectures(snapshot.lectureTotal))
                .font(.caption2.weight(.semibold))
                .foregroundStyle(.secondary)
                .padding(.bottom, 6)
            ForEach(items) { item in
                TimelineRow(item: item,
                            phase: item.phase(at: now),
                            first: item.id == items.first?.id,
                            last: item.id == items.last?.id,
                            changed: snapshot.isChanged(item),
                            clock: snapshot.clock,
                            text: text)
            }
        }
    }
}

private struct TimelineRow: View {
    let item: WatchItem
    let phase: WatchItem.Phase
    let first: Bool
    let last: Bool
    let changed: Bool
    let clock: (Date) -> String
    let text: WatchText

    var body: some View {
        HStack(alignment: .top, spacing: 6) {
            VStack(alignment: .trailing, spacing: 0) {
                Text(clock(item.start))
                    .font(.caption2.weight(.semibold).monospacedDigit())
                Text(clock(item.end))
                    .font(.caption2.monospacedDigit())
                    .foregroundStyle(.secondary)
            }
            .fixedSize()
            Rail(phase: phase, first: first, last: last)
            VStack(alignment: .leading, spacing: 1) {
                Text(item.name)
                    .font(.footnote.weight(phase == .running ? .semibold : .regular))
                    .lineLimit(2)
                if !item.place.isEmpty {
                    Text(item.place)
                        .font(.caption2)
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                }
                if changed {
                    HStack(spacing: 3) {
                        Image(systemName: WatchStyle.changesSymbol)
                        Text(text.changedMark)
                    }
                    .font(.caption2.weight(.semibold))
                    .foregroundStyle(WatchStyle.gold)
                }
            }
            .padding(.bottom, last ? 0 : 10)
            Spacer(minLength: 0)
        }
        .fixedSize(horizontal: false, vertical: true)
        .opacity(phase == .done ? 0.55 : 1)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(text.rowLabel(item, phase: phase, changed: changed, clock: clock))
    }
}

/// The line through the day, with this lecture's mark on it.
private struct Rail: View {
    let phase: WatchItem.Phase
    let first: Bool
    let last: Bool

    private let line = Color.white.opacity(0.2)

    var body: some View {
        ZStack(alignment: .top) {
            VStack(spacing: 0) {
                Rectangle().fill(first ? Color.clear : line).frame(width: 2, height: 5)
                Rectangle().fill(last ? Color.clear : line).frame(width: 2).frame(maxHeight: .infinity)
            }
            mark.padding(.top, 2)
        }
        .frame(width: 12)
        .accessibilityHidden(true)
    }

    @ViewBuilder
    private var mark: some View {
        switch phase {
        case .running:
            Circle()
                .fill(WatchStyle.gold)
                .frame(width: 10, height: 10)
                .overlay { Circle().stroke(WatchStyle.gold.opacity(0.35), lineWidth: 3).padding(-3) }
        case .upcoming:
            Circle()
                .strokeBorder(WatchStyle.jade, lineWidth: 2)
                .frame(width: 10, height: 10)
                .background { Circle().fill(WatchStyle.deep) }
        case .done:
            Circle()
                .fill(WatchStyle.jade.opacity(0.6))
                .frame(width: 8, height: 8)
        }
    }
}
