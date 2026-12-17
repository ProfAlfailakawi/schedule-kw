import SwiftUI
#if canImport(WidgetKit)
import WidgetKit
#endif

// MARK: - «خيطُ اليوم»: the schedule app's own drawing
//
// The day is one thread running from right to left (the way it is read). Lectures are blocks strung on it,
// the gaps stay as bare thread with a knot every two hours, and a brass needle stands where «now» is.
// Drawn with shapes only, so it survives tinted and clear widgets: blocks and needle carry the accent.

struct DayRibbonSpan: Equatable {
    /// Minutes after midnight shown by the two ends of the thread: 08:00–16:00, widened to hold every lecture.
    var from: Int
    var to: Int

    init(_ ranges: [(Int, Int)]) {
        let first = ranges.map(\.0).min() ?? 8 * 60
        let last = ranges.map(\.1).max() ?? 16 * 60
        from = min(8 * 60, first / 60 * 60)
        to = max(16 * 60, (last + 59) / 60 * 60)
    }

    func fraction(_ minute: Int) -> CGFloat { CGFloat(min(max(minute - from, 0), to - from)) / CGFloat(to - from) }
    var knots: [Int] { stride(from: from, through: to, by: 120).map { $0 } }
}

struct DayRibbon: View {
    let lectures: [BriefLecture]
    /// Nil draws no needle (another day of the week).
    var now: Date?
    var span: DayRibbonSpan
    var height: CGFloat = 34
    var hours = false
    /// Tinted, clear and StandBy night: opacity instead of colour.
    var plain = false

    private func minute(_ d: Date) -> Int { ScheduleDay.minutes(d) }

    var body: some View {
        VStack(spacing: 2) {
            GeometryReader { g in
                let w = g.size.width, mid = g.size.height / 2
                // Right to left: the morning is on the right.
                let x = { (m: Int) -> CGFloat in w - span.fraction(m) * w }
                ZStack {
                    Path { p in p.move(to: CGPoint(x: 0, y: mid)); p.addLine(to: CGPoint(x: w, y: mid)) }
                        .stroke(Color.white.opacity(0.28), style: StrokeStyle(lineWidth: 1, dash: [2, 3]))
                    ForEach(span.knots, id: \.self) { m in
                        Circle().fill(Color.white.opacity(0.4)).frame(width: 3, height: 3).position(x: x(m), y: mid)
                    }
                    ForEach(lectures, id: \.key) { l in
                        let a = x(minute(l.end)), b = x(minute(l.start))
                        block(l).frame(width: max(b - a - 1.5, 4), height: max(g.size.height * 0.52, 7)).position(x: (a + b) / 2, y: mid)
                    }
                    if let now, (span.from...span.to).contains(minute(now)) {
                        Needle()
                            .fill(plain ? Color.white : Brand.gold)
                            .frame(width: 8, height: g.size.height)
                            .position(x: x(minute(now)), y: mid)
                            .widgetAccentableIfAvailable()
                    }
                }
            }
            .frame(height: height)
            if hours {
                GeometryReader { g in
                    ForEach(span.knots, id: \.self) { m in
                        Text("\(m / 60)")
                            .font(.system(size: 9, weight: .semibold, design: .rounded).monospacedDigit())
                            .foregroundStyle(Color.white.opacity(0.55))
                            .position(x: min(max(g.size.width - span.fraction(m) * g.size.width, 6), g.size.width - 6), y: 6)
                    }
                }
                .frame(height: 12)
            }
        }
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement()
        .accessibilityLabel(Self.spoken(lectures))
    }

    static func spoken(_ lectures: [BriefLecture]) -> String {
        if lectures.isEmpty { return "لا محاضرات في هذا اليوم" }
        return "خط اليوم، \(ArabicText.lectures(lectures.count)): " + lectures.map { "\(ArabicText.clock($0.start)) إلى \(ArabicText.clock($0.end))" }.joined(separator: "، ")
    }

    @ViewBuilder private func block(_ l: BriefLecture) -> some View {
        let phase = now.map { l.phase(at: $0) } ?? .upcoming
        let shape = RoundedRectangle(cornerRadius: 3.5, style: .continuous)
        if plain {
            shape.fill(Color.white.opacity(phase == .done ? 0.3 : (phase == .running ? 1 : 0.7))).widgetAccentableIfAvailable()
        } else {
            shape.fill(phase == .running ? Brand.gold : Brand.jade.opacity(phase == .done ? 0.35 : 1))
        }
    }

    /// A pin standing across the thread: a small diamond head and a fine stem.
    private struct Needle: Shape {
        func path(in r: CGRect) -> Path {
            var p = Path()
            p.addLines([CGPoint(x: r.midX, y: 0), CGPoint(x: r.maxX, y: 4), CGPoint(x: r.midX, y: 8), CGPoint(x: r.minX, y: 4)])
            p.closeSubpath()
            p.addRoundedRect(in: CGRect(x: r.midX - 1, y: 6, width: 2, height: r.height - 6), cornerSize: CGSize(width: 1, height: 1))
            return p
        }
    }
}

extension View {
    @ViewBuilder func widgetAccentableIfAvailable() -> some View {
        #if canImport(WidgetKit) && !os(macOS)
        if #available(iOS 16.0, watchOS 9.0, *) { widgetAccentable() } else { self }
        #else
        self
        #endif
    }
}
