import SwiftUI

// MARK: - Today, on the wrist
//
// The state first (the lecture running now or the next one, with a live countdown; or why there is none),
// then the day as a vertical timeline, then when the iPhone last read it. Calm on purpose: the brand's deep
// green field, gold for what is happening now, jade for what comes next, nothing that moves on its own
// except the countdown. Always On shows clock times instead of seconds.

struct TodayView: View {
    @ObservedObject private var receiver = WatchReceiver.shared
    @Environment(\.scenePhase) private var scenePhase
    private let text = WatchText.current

    var body: some View {
        NavigationStack {
            TimelineView(.everyMinute) { context in
                DayScreen(snapshot: receiver.snapshot, now: context.date, text: text)
            }
            .navigationTitle(text.today)
            .containerBackground(WatchStyle.field, for: .navigation)
        }
        .tint(WatchStyle.jade)
        .watchLanguage(text)
        .onAppear { receiver.ask() }
        .onChange(of: scenePhase) { _, phase in
            if phase == .active { receiver.ask() }
        }
    }
}

private struct DayScreen: View {
    let snapshot: WatchSnapshot?
    let now: Date
    let text: WatchText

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
            }
            .padding(.horizontal, 2)
        }
    }

    @ViewBuilder
    private func lead(_ day: WatchDay) -> some View {
        switch day {
        case .focus(let f):
            if let s = snapshot { FocusCard(focus: f, snapshot: s, now: now, text: text) }
        case .finished:
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.dayDone, detail: nil, footnote: nil)
        case .weekend:
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.noLectures, detail: text.weekend, footnote: nil)
        case .empty:
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.noLectures, detail: nil, footnote: nil)
        case .signedOut:
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.signIn, detail: nil, footnote: nil)
        case .waiting:
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.waiting, detail: text.waitingDetail, footnote: nil)
        case .stale(let read):
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.stale, detail: text.staleDetail,
                      footnote: text.lastUpdate(text.when(read, now: now, zone: snapshot?.timeZone ?? .current)))
        case .partial(let read):
            StateCard(symbol: WatchStyle.symbol(for: day), title: text.partial, detail: text.partialDetail,
                      footnote: text.lastUpdate(text.when(read, now: now, zone: snapshot?.timeZone ?? .current)))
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

// MARK: - Why there is nothing to count down to

private struct StateCard: View {
    let symbol: String
    let title: String
    let detail: String?
    let footnote: String?

    var body: some View {
        VStack(alignment: .leading, spacing: 4) {
            Image(systemName: symbol)
                .font(.title3)
                .foregroundStyle(WatchStyle.jade)
                .accessibilityHidden(true)
            Text(title)
                .font(.headline)
                .fixedSize(horizontal: false, vertical: true)
            if let detail {
                Text(detail)
                    .font(.footnote)
                    .foregroundStyle(.secondary)
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let footnote {
                Text(footnote)
                    .font(.caption2)
                    .foregroundStyle(WatchStyle.gold)
            }
        }
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background {
            RoundedRectangle(cornerRadius: 16, style: .continuous).fill(WatchStyle.deep.opacity(0.6))
        }
        .accessibilityElement(children: .combine)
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
            Text(text.lectures(snapshot.total))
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
