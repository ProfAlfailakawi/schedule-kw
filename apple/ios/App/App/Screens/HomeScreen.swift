import SwiftUI

// MARK: - Shared pieces of «اليوم» (the Mac's Today screen uses them)
//
// The iPhone/iPad home is the web home inside the native shell (hybrid parity, Dec 9 2026): the web home
// carries «سماء اليوم», the term film, the department fingerprint and the live campus, which a native copy
// could not match. The tab bar, the Duo rail, widgets, Siri and Live Activities stay native around it.

struct TodayRowView: View {
    let row: DashboardData.TodayRow
    var body: some View {
        HStack(alignment: .top, spacing: 12) {
            VStack(spacing: 2) {
                Text(row.startTime).font(.subheadline.weight(.bold).monospacedDigit())
                Text(row.endTime).font(.caption.monospacedDigit()).foregroundStyle(KitTheme.textSecondary)
            }
            .frame(width: 52)
            VStack(alignment: .leading, spacing: 3) {
                Text(row.courseName ?? "").font(.subheadline.weight(.semibold)).foregroundStyle(KitTheme.textPrimary)
                HStack(spacing: 8) {
                    if let code = row.courseCode, !code.isEmpty { Text(code).monospacedDigit() }
                    if !row.roomLabel.isEmpty { Label(row.roomLabel, systemImage: "mappin.and.ellipse").labelStyle(.titleAndIcon) }
                }
                .font(.caption).foregroundStyle(KitTheme.textSecondary)
                if let who = row.instructorName, !who.isEmpty { Text(who).font(.caption).foregroundStyle(KitTheme.textSecondary) }
            }
            Spacer(minLength: 0)
        }
        .padding(.horizontal, KitTheme.Space.m).padding(.vertical, 10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .accessibilityElement(children: .combine)
    }
}

/// The big «اليوم» card: what is running, what is next, how many are left.
struct TodayHero: View {
    let dayName: String
    let weekend: Bool
    let rows: [DashboardData.TodayRow]
    let total: Int
    let personal: Bool

    var body: some View {
        TimelineView(.periodic(from: .now, by: 30)) { context in
            let now = TimetableLogic.kuwaitClock(context.date).minutes
            let current = HomeLogic.current(rows, nowMinutes: now)
            VStack(alignment: .leading, spacing: 10) {
                HStack {
                    Text(dayName.isEmpty ? "اليوم" : "اليوم — \(dayName)").font(.subheadline.weight(.semibold)).foregroundStyle(.white.opacity(0.85))
                    Spacer()
                    Image(systemName: weekend ? "moon.stars" : "calendar").foregroundStyle(.white.opacity(0.85))
                }
                if weekend {
                    Text("عطلة نهاية الأسبوع").font(KitTheme.title()).foregroundStyle(.white)
                    Text("الجمعة والسبت لا دراسة فيهما.").font(.subheadline).foregroundStyle(.white.opacity(0.8))
                } else if rows.isEmpty {
                    Text("لا محاضرات اليوم").font(KitTheme.title()).foregroundStyle(.white)
                } else if let current {
                    let phase = HomeLogic.phase(start: current.startTime, end: current.endTime, nowMinutes: now)
                    Text(current.courseName ?? "").font(KitTheme.title()).foregroundStyle(.white).fixedSize(horizontal: false, vertical: true)
                    HStack(spacing: 10) {
                        switch phase {
                        case .running(let left): Label("جارية الآن — تنتهي بعد \(HomeLogic.spoken(minutes: left))", systemImage: "play.circle.fill")
                        case .upcoming(let left): Label("التالية بعد \(HomeLogic.spoken(minutes: left))", systemImage: "clock")
                        case .done: Label("انتهت", systemImage: "checkmark.circle")
                        }
                    }
                    .font(.subheadline.weight(.semibold)).foregroundStyle(.white)
                    HStack(spacing: 12) {
                        Text("\(current.startTime) – \(current.endTime)").monospacedDigit()
                        if !current.roomLabel.isEmpty { Label(current.roomLabel, systemImage: "mappin.and.ellipse") }
                    }
                    .font(.footnote).foregroundStyle(.white.opacity(0.85))
                } else {
                    Text("انتهت محاضرات اليوم").font(KitTheme.title()).foregroundStyle(.white)
                }
                if !weekend, !rows.isEmpty {
                    Text(personal ? "\(rows.count) في جدولك اليوم" : "\(total) موعداً اليوم")
                        .font(.caption.weight(.semibold)).foregroundStyle(.white.opacity(0.9))
                        .padding(.horizontal, 10).padding(.vertical, 4)
                        .background(Capsule().fill(.white.opacity(0.18)))
                }
            }
            .frame(maxWidth: .infinity, alignment: .leading)
            .padding(KitTheme.Space.l)
            .background(
                LinearGradient(colors: [KitTheme.brand, KitTheme.brand.opacity(0.8)], startPoint: .topLeading, endPoint: .bottomTrailing),
                in: RoundedRectangle(cornerRadius: KitTheme.Radius.l, style: .continuous))
            .accessibilityElement(children: .combine)
        }
    }
}
