import AppKit
import SwiftUI

// MARK: - «اليوم» on the Mac: the sidebar card and the menu-bar extra
//
// One reading of GET /api/dashboard — the endpoint the native home screen reads, with the same
// session — shared by the card at the top of the sidebar and the menu-bar extra. Nothing is invented:
// signed out, the reading is empty and both say so.

@MainActor
final class MacToday: ObservableObject {
    static let shared = MacToday()

    /// The reading, tagged with the Kuwait day it was read on.
    @Published private var stored: (day: String, value: DashboardData)?
    @Published private(set) var failure: KitError?
    @Published private(set) var loading = false
    private var loadedAt: Date?
    private var loadedFor: String?

    /// Today's reading only: one taken on an earlier Kuwait day (a Mac that slept overnight) is never shown,
    /// so yesterday's lectures can never appear as the next one.
    var data: DashboardData? {
        guard let stored, stored.day == TimetableLogic.kuwaitDay(Date()) else { return nil }
        return stored.value
    }

    var signedIn: Bool { ScheduleNative.session.identity != nil }
    var personal: Bool { data?.workspace?.mode == "personal" }
    /// Today's lectures: the person's own for a teaching role, the scope's for a managing one.
    var rows: [DashboardData.TodayRow] {
        guard let data else { return [] }
        let list = personal ? (data.workspace?.personalToday ?? []) : (data.today ?? [])
        return list.sorted { TimetableLogic.minutes($0.startTime) < TimetableLogic.minutes($1.startTime) }
    }
    var total: Int { data?.dashboardTotal ?? rows.count }

    func load(force: Bool = false) async {
        let who = ScheduleNative.session.identity
        guard let who else { stored = nil; failure = nil; loadedAt = nil; loadedFor = nil; return }
        if who != loadedFor { stored = nil; loadedAt = nil }
        let day = TimetableLogic.kuwaitDay(Date())
        if stored?.day != day { stored = nil; loadedAt = nil }   // a new day in Kuwait: read again now
        if !force, let loadedAt, Date().timeIntervalSince(loadedAt) < 120 { return }
        guard !loading else { return }
        loading = true
        defer { loading = false }
        do {
            let fresh = try await ScheduleNative.service.dashboard(termId: nil)
            guard ScheduleNative.session.identity == who else { return }
            stored = (day, fresh); failure = nil; loadedAt = Date(); loadedFor = who
        } catch let error as KitError where error != .cancelled {
            failure = error
            if error == .unauthorized { stored = nil }
        } catch {}
    }
}

// MARK: - The app's motif: a timetable, barely there

/// A faint week grid with a few lessons on it, drawn behind the brand surfaces (sidebar card, launch
/// curtain). Decorative only: hidden from VoiceOver, never carries information.
struct MacTimetableMotif: View {
    var body: some View {
        Canvas { context, size in
            let columns = 6, rows = 5
            let w = size.width / CGFloat(columns), h = size.height / CGFloat(rows)
            var grid = Path()
            for i in 1..<columns { grid.move(to: CGPoint(x: CGFloat(i) * w, y: 0)); grid.addLine(to: CGPoint(x: CGFloat(i) * w, y: size.height)) }
            for i in 1..<rows { grid.move(to: CGPoint(x: 0, y: CGFloat(i) * h)); grid.addLine(to: CGPoint(x: size.width, y: CGFloat(i) * h)) }
            context.stroke(grid, with: .color(.white.opacity(0.07)), lineWidth: 0.5)
            let lessons: [(Int, Int, Int, Color)] = [
                (0, 1, 2, Brand.jade), (2, 0, 1, Brand.gold), (3, 2, 2, Brand.jade),
                (5, 1, 1, Brand.brass), (1, 3, 1, Brand.gold), (4, 4, 1, Brand.jade)
            ]
            for (column, row, span, color) in lessons {
                let rect = CGRect(x: CGFloat(column) * w + 3, y: CGFloat(row) * h + 3, width: w - 6, height: h * CGFloat(span) - 6)
                context.fill(Path(roundedRect: rect, cornerRadius: 4), with: .color(color.opacity(0.15)))
            }
        }
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

// MARK: - The card at the top of the sidebar

/// The brand, and under it what is happening now: the lecture running, the next one, or a quiet day.
struct MacBrandCard: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var today = MacToday.shared
    @State private var hovering = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Button {
            if model.signedIn { model.open("dashboard") }
        } label: {
            VStack(alignment: .leading, spacing: 10) {
                HStack(alignment: .firstTextBaseline) {
                    VStack(alignment: .leading, spacing: 1) {
                        Text("القرار الأكاديمي").font(.system(size: 15, weight: .bold)).foregroundStyle(.white)
                        Text("SCHEDULE").font(.system(size: 9.5, weight: .semibold, design: .rounded)).tracking(2.4)
                            .foregroundStyle(Brand.gold)
                    }
                    Spacer(minLength: 0)
                    Image(systemName: "calendar.day.timeline.left").font(.system(size: 15, weight: .semibold))
                        .foregroundStyle(Brand.jade)
                }
                Rectangle().fill(LinearGradient(colors: [Brand.gold.opacity(0.7), Brand.gold.opacity(0)], startPoint: .leading, endPoint: .trailing))
                    .frame(height: 1)
                status
            }
            .padding(14)
            .frame(maxWidth: .infinity, alignment: .leading)
            .background {
                ZStack {
                    Brand.field
                    MacTimetableMotif().opacity(hovering ? 1 : 0.75)
                }
            }
            .clipShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
            .overlay(RoundedRectangle(cornerRadius: 14, style: .continuous).strokeBorder(.white.opacity(hovering ? 0.22 : 0.10), lineWidth: 0.6))
            .shadow(color: .black.opacity(hovering ? 0.28 : 0.18), radius: hovering ? 14 : 9, y: hovering ? 7 : 4)
            .contentShape(RoundedRectangle(cornerRadius: 14, style: .continuous))
        }
        .buttonStyle(KitPress())
        .onHover { inside in withAnimation(reduceMotion ? nil : KitMotion.quick) { hovering = inside } }
        .help(model.signedIn ? "الرئيسية" : "SCHEDULE")
        .accessibilityElement(children: .combine)
        .accessibilityAddTraits(.isButton)
    }

    @ViewBuilder private var status: some View {
        if !model.signedIn {
            line("ادخل بحسابك لترى يومك", symbol: "person.crop.circle")
        } else if today.data == nil {
            if today.failure != nil { line("تعذّرت قراءة اليوم", symbol: "wifi.exclamationmark") }
            else { line("جارٍ قراءة يومك…", symbol: "hourglass") }
        } else if today.data?.weekend == true {
            line("عطلة نهاية الأسبوع", symbol: "moon.stars")
        } else if today.rows.isEmpty {
            line("لا محاضرات اليوم", symbol: "checkmark.circle")
        } else {
            TimelineView(.periodic(from: .now, by: 30)) { context in
                let now = TimetableLogic.kuwaitClock(context.date).minutes
                if let current = HomeLogic.current(today.rows, nowMinutes: now) {
                    VStack(alignment: .leading, spacing: 4) {
                        switch HomeLogic.phase(start: current.startTime, end: current.endTime, nowMinutes: now) {
                        case .running(let left): tag("جارية الآن · تنتهي بعد \(HomeLogic.spoken(minutes: left))", symbol: "play.circle.fill")
                        case .upcoming(let left): tag("التالية بعد \(HomeLogic.spoken(minutes: left))", symbol: "clock")
                        case .done: tag("انتهت", symbol: "checkmark.circle")
                        }
                        Text(current.courseName ?? current.courseCode ?? "")
                            .font(.system(size: 13, weight: .semibold)).foregroundStyle(.white).lineLimit(2)
                            .fixedSize(horizontal: false, vertical: true)
                        Text([("\(current.startTime) – \(current.endTime)"), current.roomLabel].filter { !$0.isEmpty }.joined(separator: "   ·   "))
                            .font(.system(size: 11, weight: .medium, design: .rounded)).monospacedDigit()
                            .foregroundStyle(.white.opacity(0.78)).lineLimit(1)
                    }
                } else {
                    line("انتهت محاضرات اليوم", symbol: "checkmark.circle")
                }
            }
        }
    }

    private func line(_ text: String, symbol: String) -> some View {
        Label(text, systemImage: symbol).font(.system(size: 12, weight: .medium)).foregroundStyle(.white.opacity(0.86))
    }

    private func tag(_ text: String, symbol: String) -> some View {
        Label(text, systemImage: symbol).font(.system(size: 10.5, weight: .semibold)).foregroundStyle(Brand.gold)
    }
}

// MARK: - The menu-bar extra

/// Today at a glance from the menu bar, without bringing the window forward.
struct MacTodayPopover: View {
    @ObservedObject private var today = MacToday.shared
    @ObservedObject private var session = ScheduleNative.session
    @Environment(\.openWindow) private var openWindow

    var body: some View {
        VStack(alignment: .leading, spacing: 12) {
            if session.identity == nil {
                KitEmptyView(symbol: "person.crop.circle", title: "ادخل بحسابك أولاً",
                             message: "افتح SCHEDULE وادخل بحسابك لتظهر محاضرات اليوم هنا.",
                             actionTitle: "افتح SCHEDULE", action: showApp)
                    .frame(height: 230)
            } else if let data = today.data {
                TodayHero(dayName: data.dayName ?? "", weekend: data.weekend == true, rows: today.rows,
                          total: today.total, personal: today.personal)
                if !today.rows.isEmpty, data.weekend != true {
                    ScrollView {
                        VStack(spacing: 0) {
                            ForEach(Array(today.rows.enumerated()), id: \.element.id) { index, row in
                                if index > 0 { Divider().padding(.leading, 64) }
                                TodayRowView(row: row)
                            }
                        }
                        .background(KitTheme.surface, in: RoundedRectangle(cornerRadius: KitTheme.Radius.m, style: .continuous))
                    }
                    .frame(maxHeight: 260)
                }
                footer
            } else if let failure = today.failure {
                KitErrorView(error: failure) { Task { await today.load(force: true) } }
                    .frame(height: 230)
            } else {
                KitSkeletonList(rows: 3).frame(height: 230)
            }
        }
        .padding(14)
        .frame(width: 360)
        .background(KitTheme.background)
        .tint(KitTheme.accent)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
        .task(id: session.identity ?? "-") { await today.load() }
    }

    private var footer: some View {
        HStack {
            Button { showApp() } label: { Label("افتح SCHEDULE", systemImage: "macwindow") }
            Button { showApp(IntentRoute.timetable) } label: { Image(systemName: "calendar") }
                .help("جدول اليوم")
                .accessibilityLabel("جدول اليوم")
            Button { showApp(IntentRoute.changes) } label: { Image(systemName: "arrow.triangle.2.circlepath") }
                .help("تغييرات الجدول")
                .accessibilityLabel("تغييرات الجدول")
            Spacer()
            if today.loading { ProgressView().controlSize(.small) }
            Button { Task { await today.load(force: true) } } label: { Image(systemName: "arrow.clockwise") }
                .help("تحديث")
                .accessibilityLabel("تحديث")
        }
        .buttonStyle(.bordered)
        .controlSize(.small)
    }

    private func showApp() { showApp(nil) }

    /// Brings the window forward, on a given section when one is named (the same ids as the sidebar).
    private func showApp(_ id: String?) {
        openWindow(id: ScheduleMacApp.mainWindowID)
        NSApplication.shared.activate(ignoringOtherApps: true)
        if let id, ShellModel.shared.signedIn { ShellModel.shared.open(id) }
    }
}

// MARK: - The menu-bar label

/// The icon, and beside it the one time that matters now: «حتى 11:45» while a lecture runs, the next
/// start time before it, nothing on a quiet or finished day. Read once when the app starts (and on every
/// open of the extra); the minute-by-minute change is the Mac's clock, not a new reading.
struct MacMenuBarLabel: View {
    @ObservedObject private var today = MacToday.shared
    @ObservedObject private var session = ScheduleNative.session
    @AppStorage(ScheduleMacApp.menuBarTimeKey) private var showsTime = true

    var body: some View {
        TimelineView(.everyMinute) { context in
            let line = showsTime && today.data?.weekend != true
                ? HomeLogic.menuBarLine(today.rows, nowMinutes: TimetableLogic.kuwaitClock(context.date).minutes) : nil
            HStack(spacing: 4) {
                Image(systemName: "calendar.day.timeline.left")
                if let line { Text(line).monospacedDigit() }
            }
            .accessibilityElement(children: .ignore)
            .accessibilityLabel(line.map { "محاضرات اليوم في SCHEDULE، \($0)" } ?? "محاضرات اليوم في SCHEDULE")
        }
        .task(id: session.identity ?? "-") { await today.load() }
        .modifier(MacReopensWindowForIntents())
    }
}
