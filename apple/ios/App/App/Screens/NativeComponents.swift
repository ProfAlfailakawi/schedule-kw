import SwiftUI

// MARK: - Shared pieces of the native screens

#if canImport(UIKit)
/// A native screen laid over the web view that still sits underneath it.
///
/// The web view is never taken out of the window (its login, push, print and the shell's navigation
/// reading all live in it), so the native screen is drawn above the very slot the web would have
/// filled. «افتح في الويب» simply lifts the native layer: the same destination, in the web, one tap.
struct NativeHost<Content: View>: View {
    let placement: ShellPlacement
    var stopsAtBottomBar = false
    var ignoredEdges: Edge.Set = [.top, .bottom]
    /// Told whether the web layer is what is on screen (the split shell's title bar follows).
    var onWeb: (Bool) -> Void = { _ in }
    @ViewBuilder var native: (_ openWeb: @escaping () -> Void) -> Content
    @State private var showWeb = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        ZStack {
            WebSlot(placement: placement, stopsAtBottomBar: stopsAtBottomBar)
                .ignoresSafeArea(edges: ignoredEdges)
                .accessibilityHidden(!showWeb)
                .allowsHitTesting(showWeb)
            if !showWeb {
                native { toggle(true) }
                    .background(KitTheme.background.ignoresSafeArea())
                    .transition(KitMotion.page(reduce: reduceMotion))
            }
        }
        .onAppear { onWeb(showWeb) }
        .overlay(alignment: .bottomLeading) {
            if showWeb {
                Button { toggle(false) } label: {
                    Label("الشاشة الأصلية", systemImage: "rectangle.on.rectangle.angled")
                        .font(.subheadline.weight(.semibold))
                        .padding(.horizontal, 16).padding(.vertical, 10)
                        .background(.regularMaterial, in: Capsule())
                        .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.5))
                }
                .buttonStyle(KitPress())
                .foregroundStyle(KitTheme.accent)
                .padding(14)
                .transition(.scale.combined(with: .opacity))
            }
        }
    }

    private func toggle(_ web: Bool) {
        KitHaptics.select()
        withAnimation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion)) { showWeb = web }
        onWeb(web)
        // Back from the web: the person or role may have changed there (sign-in, sign-out, demo role switch).
        if !web { Task { await ScheduleNative.session.pullFromWeb(); await ScheduleNative.session.refreshIdentity(); await ScheduleNative.me.load(force: true) } }
    }
}

#endif

/// Search, notifications and «افتح في الويب» in every native screen's navigation bar.
struct NativeToolbar: ToolbarContent {
    @ObservedObject var model: ShellModel
    var openWeb: () -> Void

    var body: some ToolbarContent {
#if canImport(UIKit)
        // Split with the sidebar away: this navigation bar brings it back (rule ق6, nothing floats).
        ToolbarItem(placement: .cancellationAction) {
            if let show = model.showSidebar {
                Button(action: show) { Image(systemName: "sidebar.leading") }
                    .accessibilityLabel("القائمة")
                    .accessibilityHint("يُظهر الشريط الجانبي بكل الصفحات")
            }
        }
#endif
        ToolbarItemGroup(placement: .primaryAction) {
            Menu {
                Button { openWeb() } label: { Label("افتح هذه الشاشة في الويب", systemImage: "safari") }
            } label: { Image(systemName: "ellipsis.circle") }
                .accessibilityLabel("المزيد من الخيارات")
            Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                .accessibilityLabel("بحث شامل")
            if let fresh = model.guide {
                Button { KitHaptics.select(); model.openGuide() } label: {
                    Image(systemName: "questionmark.circle")
                        .overlay(alignment: .topTrailing) {
                            if fresh { Circle().fill(Brand.gold).frame(width: 7, height: 7).offset(x: 2, y: -2) }
                        }
                }
                .accessibilityLabel("المرشد الذكي")
            }
            if let count = model.bell {
                Button { model.openBell() } label: { BellGlyph(count: count) }
                    .accessibilityLabel(count > 0 ? "الإشعارات، \(count) جديدة" : "الإشعارات")
            }
        }
    }
}

// MARK: Small building blocks

struct NativeSectionHeader: View {
    let title: String
    var detail: String?
    var body: some View {
        HStack(alignment: .firstTextBaseline) {
            Text(title).font(KitTheme.headline()).foregroundStyle(KitTheme.textPrimary)
            Spacer()
            if let detail { Text(detail).font(.footnote).foregroundStyle(KitTheme.textSecondary) }
        }
        .accessibilityAddTraits(.isHeader)
    }
}

struct NativeStatTile: View {
    let title: String
    let value: Int
    var symbol: String
    var delta: Int?
    /// The last terms' figures, oldest first: drawn as the web's sparkline under the number.
    var series: [Int] = []
    var seriesLabel: String = ""
    var body: some View {
        VStack(alignment: .leading, spacing: 6) {
            HStack {
                Image(systemName: symbol).foregroundStyle(KitTheme.accent)
                Spacer()
                if let delta, delta != 0 {
                    Text("\(delta > 0 ? "▲" : "▼") \(abs(delta))")
                        .font(.caption2.weight(.bold).monospacedDigit())
                        .foregroundStyle(delta > 0 ? KitTheme.success : KitTheme.warning)
                        .accessibilityLabel(delta > 0 ? "زاد \(abs(delta)) عن الفصل السابق" : "نقص \(abs(delta)) عن الفصل السابق")
                }
            }
            Text("\(value)").font(KitTheme.number(.title)).foregroundStyle(KitTheme.textPrimary)
                .contentTransition(.numericText())
            Text(title).font(.footnote).foregroundStyle(KitTheme.textSecondary)
            if series.count > 1 { NativeSparkline(series: series, label: seriesLabel).frame(height: 22) }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
        .kitCard(padding: KitTheme.Space.m)
        .accessibilityElement(children: .combine)
    }
}

/// A horizontal bar with its label and value.
struct NativeBarRow: View {
    let label: String
    let value: Int
    let maximum: Int
    var tint: Color = KitTheme.accent
    var body: some View {
        HStack(spacing: 10) {
            Text(label).font(.footnote).foregroundStyle(KitTheme.textSecondary).frame(width: 70, alignment: .leading).lineLimit(1)
            GeometryReader { g in
                ZStack(alignment: .leading) {
                    Capsule().fill(KitTheme.separator.opacity(0.6))
                    Capsule().fill(tint).frame(width: max(4, g.size.width * CGFloat(value) / CGFloat(max(1, maximum))))
                }
            }
            .frame(height: 8)
            Text("\(value)").font(.footnote.weight(.semibold).monospacedDigit()).frame(minWidth: 28, alignment: .trailing)
        }
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label): \(value)")
    }
}

/// The web's `Spark`: a line through the last terms, its end marked; green when it rose, amber when it fell.
struct NativeSparkline: View {
    let series: [Int]
    var label: String = ""
    var body: some View {
        let lo = series.min() ?? 0, hi = series.max() ?? 0, span = CGFloat(max(1, hi - lo))
        let rising = (series.last ?? 0) >= (series.first ?? 0)
        let tint = rising ? KitTheme.success : KitTheme.warning
        GeometryReader { g in
            let w = g.size.width, h = g.size.height
            let point: (Int, Int) -> CGPoint = { i, v in
                CGPoint(x: series.count > 1 ? w * CGFloat(i) / CGFloat(series.count - 1) : 0,
                        y: h - 2 - (CGFloat(v - lo) / span) * (h - 4))
            }
            ZStack(alignment: .topLeading) {
                Path { p in
                    for (i, v) in series.enumerated() { i == 0 ? p.move(to: point(i, v)) : p.addLine(to: point(i, v)) }
                }
                .stroke(tint, style: StrokeStyle(lineWidth: 2, lineCap: .round, lineJoin: .round))
                if let last = series.last {
                    let end = point(series.count - 1, last)
                    Circle().fill(tint).frame(width: 5, height: 5).position(end)
                }
            }
        }
        // The line reads oldest → newest left to right, as a time axis, whatever the layout direction.
        .environment(\.layoutDirection, .leftToRight)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel(label)
        .accessibilityValue(series.map(String.init).joined(separator: "، "))
    }
}

struct NativeRing: View {
    let percent: Int
    var tint: Color = KitTheme.accent
    var label: String = "الذروة"
    var body: some View {
        ZStack {
            Circle().stroke(KitTheme.separator.opacity(0.7), lineWidth: 8)
            Circle().trim(from: 0, to: CGFloat(min(100, max(0, percent))) / 100)
                .stroke(tint, style: StrokeStyle(lineWidth: 8, lineCap: .round))
                .rotationEffect(.degrees(-90))
            Text("\(percent)٪").font(.system(.subheadline, design: .rounded).weight(.bold)).monospacedDigit()
        }
        .frame(width: 64, height: 64)
        .accessibilityElement(children: .ignore)
        .accessibilityLabel("\(label) \(percent) بالمئة")
    }
}

/// An inline banner for a failed action (the screen stays as it was).
struct NativeActionBanner: View {
    let message: String
    var tone: Color = KitTheme.danger
    var body: some View {
        HStack(alignment: .top, spacing: 8) {
            Image(systemName: "exclamationmark.circle.fill")
            Text(message).font(.footnote).fixedSize(horizontal: false, vertical: true)
        }
        .foregroundStyle(tone)
        .padding(10)
        .frame(maxWidth: .infinity, alignment: .leading)
        .background(tone.opacity(0.1), in: RoundedRectangle(cornerRadius: KitTheme.Radius.s, style: .continuous))
        .accessibilityElement(children: .combine)
    }
}

/// «الجلسة انتهت» in a native screen: the web is where one signs in.
struct NativeSessionNotice: View {
    var openWeb: () -> Void
    var body: some View {
        KitEmptyView(symbol: "lock", title: "انتهت الجلسة", message: "ادخل من الصفحة ثم ارجع إلى هذه الشاشة.",
                     actionTitle: "افتح في الويب", action: openWeb)
    }
}


/// A navigation stack of its own on a tab or in the split view's detail; none when it is pushed inside «المزيد».
struct NativeNav<Content: View>: View {
    var embedded: Bool
    @ViewBuilder var content: Content
    var body: some View {
        if embedded { content } else { NavigationStack { content } }
    }
}

/// The native screen for each web destination that has one.
@MainActor
enum NativeScreens {
    @ViewBuilder
    static func view(_ kind: NativeScreenKind, model: ShellModel, openWeb: @escaping () -> Void, embedded: Bool = false) -> some View {
        switch kind {
        case .terms: NativeTermsScreen(model: model, openWeb: openWeb, embedded: embedded)
        case .colleges: NativeCollegesScreen(model: model, openWeb: openWeb, embedded: embedded)
        }
    }
}

// MARK: - Where iOS and macOS differ (one name, the right thing on each)

extension View {
    /// The search field: in the navigation bar's drawer on iOS, in the window toolbar on the Mac.
    @ViewBuilder func kitSearchable(text: Binding<String>, always: Bool = false, prompt: String) -> some View {
        #if os(iOS)
        searchable(text: text, placement: .navigationBarDrawer(displayMode: always ? .always : .automatic), prompt: prompt)
        #else
        searchable(text: text, prompt: prompt)
        #endif
    }

    /// Codes are typed as they are (iOS would capitalise the first letter; the Mac never does).
    @ViewBuilder func kitPlainTyping() -> some View {
        #if os(iOS)
        textInputAutocapitalization(.never).autocorrectionDisabled()
        #else
        autocorrectionDisabled()
        #endif
    }

    /// A Mac sheet takes the size of its content: give forms and details a comfortable one. Nothing on iOS (detents do it).
    @ViewBuilder func kitSheetFrame(width: CGFloat = 520, height: CGFloat = 460) -> some View {
        #if os(macOS)
        frame(minWidth: width, idealWidth: width, minHeight: height, idealHeight: height)
        #else
        self
        #endif
    }
}

// MARK: - Small cross-version helpers

extension View {
    /// `.navigationBarTitleDisplayMode(.inline)` where it exists (not on macOS).
    @ViewBuilder func navigationBarTitleDisplayModeInline() -> some View {
        #if os(iOS)
        navigationBarTitleDisplayMode(.inline)
        #else
        self
        #endif
    }
}
