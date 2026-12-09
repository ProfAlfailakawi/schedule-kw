import AppKit
import SwiftUI
import WebKit

// MARK: - The window: a sidebar of the role's real sections, and the section that is open
//
// The sidebar lists what the web app itself offers the signed-in role (read from its own navigation).
// The detail column shows the native screen for the open section when there is one — the same SwiftUI
// screens the iPhone and iPad use — and the web page otherwise, in the same window.

struct MacRootView: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWebController
    @State private var columns: NavigationSplitViewVisibility = .all

    var body: some View {
        NavigationSplitView(columnVisibility: $columns) {
            MacSidebar(model: model)
                .navigationSplitViewColumnWidth(min: 232, ideal: 268, max: 340)
        } detail: {
            MacDetail(model: model, web: web)
        }
        .navigationSplitViewStyle(.balanced)
        .sheet(item: $web.popup) { popup in
            MacPopupSheet(popup: popup, web: web)
                .environment(\.layoutDirection, .rightToLeft)
        }
        .tint(KitTheme.accent)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
        .task {
            // The sidebar card and the menu-bar extra keep up with the day. A reading from an earlier Kuwait
            // day is never shown (MacToday.data), and this loop reads the new day within minutes.
            while !Task.isCancelled {
                await MacToday.shared.load()
                try? await Task.sleep(nanoseconds: 300 * 1_000_000_000)
            }
        }
        // A sleeping Mac's timers stop: read again as soon as it wakes, and when the calendar day changes.
        .onReceive(NSWorkspace.shared.notificationCenter.publisher(for: NSWorkspace.didWakeNotification)) { _ in
            Task { await MacToday.shared.load(force: true) }
        }
        .onReceive(NotificationCenter.default.publisher(for: .NSCalendarDayChanged)) { _ in
            Task { await MacToday.shared.load(force: true) }
        }
    }
}

// MARK: - Sidebar

struct MacSidebar: View {
    @ObservedObject var model: ShellModel

    var body: some View {
        VStack(spacing: 0) {
            MacBrandCard(model: model)
                .padding(.horizontal, 12).padding(.top, 6).padding(.bottom, 8)
            if model.signedIn {
                List(selection: Binding(get: { model.selection }, set: { model.select($0) })) {
                    Section {
                        MacSidebarRow(title: "بحث شامل", symbol: "magnifyingglass", badge: 0).tag(ShellModel.searchID)
                        if let count = model.bell {
                            MacSidebarRow(title: "الإشعارات", symbol: count > 0 ? "bell.badge" : "bell", badge: count).tag(ShellModel.bellID)
                        }
                    }
                    ForEach(model.sidebarGroups) { group in
                        Section(group.title) {
                            ForEach(group.items) { item in
                                MacSidebarRow(title: item.label, symbol: ShellSymbols.symbol(for: item.id), badge: item.badge,
                                              native: NativeScreenKind.kind(for: item.id) != nil)
                                    .tag(item.id)
                            }
                        }
                    }
                }
                .listStyle(.sidebar)
                .safeAreaInset(edge: .bottom, spacing: 0) { MacAccountBar(model: model) }
            } else {
                MacSignedOutSidebar()
            }
        }
    }
}

struct MacSidebarRow: View {
    let title: String
    let symbol: String
    let badge: Int
    var native = false

    var body: some View {
        Label {
            Text(title).lineLimit(1)
        } icon: {
            Image(systemName: symbol).foregroundStyle(KitTheme.accent)
        }
        .badge(badge)
        // A quiet mark on the sections that open as native screens (a tooltip says so; nothing depends on it).
        .help(native ? "\(title) — شاشة أصلية" : title)
        .accessibilityLabel(badge > 0 ? "\(title)، \(badge) بانتظارك" : title)
    }
}

/// Who is signed in, and the way to the web's own account menu (role switch, account, sign out).
struct MacAccountBar: View {
    @ObservedObject var model: ShellModel
    @ObservedObject private var me = ScheduleNative.me
    @State private var hovering = false
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Button { model.openFullMenu() } label: {
            HStack(spacing: 10) {
                Image(systemName: "person.crop.circle.fill")
                    .font(.system(size: 24)).symbolRenderingMode(.hierarchical).foregroundStyle(KitTheme.accent)
                VStack(alignment: .leading, spacing: 1) {
                    Text(me.value?.user?.Name ?? "الحساب").font(.system(size: 12.5, weight: .semibold)).lineLimit(1)
                    Text(me.value?.role?.label ?? "القائمة الكاملة والحساب").font(.system(size: 10.5)).foregroundStyle(.secondary).lineLimit(1)
                }
                Spacer(minLength: 0)
                Image(systemName: "ellipsis").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
            }
            .padding(.horizontal, 10).padding(.vertical, 8)
            .background(RoundedRectangle(cornerRadius: 10, style: .continuous).fill(Color.primary.opacity(hovering ? 0.08 : 0)))
            .contentShape(RoundedRectangle(cornerRadius: 10, style: .continuous))
        }
        .buttonStyle(.plain)
        .onHover { inside in withAnimation(reduceMotion ? nil : KitMotion.quick) { hovering = inside } }
        .padding(.horizontal, 8).padding(.vertical, 8)
        .background(.bar)
        .overlay(alignment: .top) { Divider() }
        .help("القائمة الكاملة والحساب: تبديل الصفة، الحساب، تسجيل الخروج")
        .accessibilityLabel("القائمة الكاملة والحساب")
    }
}

/// Before sign-in the sidebar has no sections to list: it says what will be here, honestly.
struct MacSignedOutSidebar: View {
    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            Text("بعد الدخول").font(.system(size: 11, weight: .semibold)).foregroundStyle(.secondary)
            point("house", "الرئيسية ومحاضرات اليوم")
            point("calendar", "الجدول الدراسي: قائمة، أسبوع، قاعات")
            point("arrow.left.arrow.right", "تغييرات الجدول والاعتماد")
            point("magnifyingglass", "بحث شامل وإشعارات")
            Spacer(minLength: 0)
            Text("تظهر هنا أقسام حسابك كما هي في الموقع، بحسب صفتك.")
                .font(.system(size: 11)).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
        }
        .padding(.horizontal, 18).padding(.top, 10).padding(.bottom, 16)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
    }

    private func point(_ symbol: String, _ text: String) -> some View {
        Label {
            Text(text).font(.system(size: 12.5)).foregroundStyle(.primary.opacity(0.8))
        } icon: {
            Image(systemName: symbol).foregroundStyle(KitTheme.accent.opacity(0.7)).frame(width: 18)
        }
    }
}

// MARK: - Detail

struct MacDetail: View {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWebController
    @State private var curtain = true
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    private var showsWeb: Bool { model.webIsShown }

    var body: some View {
        ZStack {
            // The page is always in the window (its session, its scroll position and its sign-in live in it);
            // it is only hidden while a native screen stands in its place.
            MacWebView(webView: web.webView, visible: showsWeb && web.failure == nil)
                .accessibilityHidden(!showsWeb)

            if showsWeb, let failure = web.failure {
                KitErrorView(error: failure) { web.reload() }
                    .kitBackdrop()
                    .transition(.opacity)
            }

            if let kind = model.nativeKind {
                NativeScreens.view(kind, model: model, openWeb: { model.showWebVersion(true) })
                    .id("\(kind.rawValue)#\(model.refreshToken)")
                    .transition(KitMotion.page(reduce: reduceMotion))
            } else if model.signedIn, model.selection == ShellModel.searchID {
                NativeSearchSheet(model: model, close: { model.closePanel() })
                    .id("search#\(model.refreshToken)")
                    .transition(KitMotion.page(reduce: reduceMotion))
            } else if model.signedIn, model.selection == ShellModel.bellID {
                NativeNotificationsSheet(model: model, close: { model.closePanel() })
                    .id("bell#\(model.refreshToken)")
                    .transition(KitMotion.page(reduce: reduceMotion))
            }

            if curtain {
                MacCurtain()
                    .transition(reduceMotion ? .opacity : .opacity.combined(with: .scale(scale: 1.02)))
                    .zIndex(2)
            }
        }
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: model.selection)
        .animation(KitMotion.animation(KitMotion.pageAnimation, reduce: reduceMotion), value: model.showsWebVersion)
        .overlay(alignment: .top) { if showsWeb { MacProgressLine(loading: web.isLoading, progress: web.progress) } }
        .overlay(alignment: .bottom) { MacNoticeBanner(notice: $web.notice) }
        // The open section's name is the window's title in both forms (the native screens carry the same names).
        .navigationTitle(model.signedIn ? model.label(for: model.selection) : "SCHEDULE")
        .toolbar { if showsWeb { MacWebToolbar(model: model, web: web) } }
        .onReceive(model.$pageReady) { ready in if ready { lift(after: 0.3) } }
        .onReceive(web.$failure) { failure in if failure != nil { lift(after: 0) } }
        .onAppear { lift(after: 12) }   // never hold the window hostage
    }

    private func lift(after delay: Double) {
        DispatchQueue.main.asyncAfter(deadline: .now() + delay) {
            guard curtain else { return }
            withAnimation(reduceMotion ? .easeOut(duration: 0.2) : .easeOut(duration: 0.45)) { curtain = false }
        }
    }
}

/// Back, forward, reload, search, guide, bell — for the web form of a section.
struct MacWebToolbar: ToolbarContent {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWebController

    var body: some ToolbarContent {
        ToolbarItemGroup(placement: .navigation) {
            Button { web.back() } label: { Image(systemName: "chevron.backward") }
                .disabled(!web.canGoBack).help("السابق").accessibilityLabel("السابق")
            Button { web.forward() } label: { Image(systemName: "chevron.forward") }
                .disabled(!web.canGoForward).help("التالي").accessibilityLabel("التالي")
        }
        ToolbarItemGroup(placement: .primaryAction) {
            if model.hasNativeForm {
                Button { model.showWebVersion(false) } label: { Label("الشاشة الأصلية", systemImage: "rectangle.on.rectangle.angled") }
                    .help("ارجع إلى الشاشة الأصلية لهذا القسم")
            }
            Button { web.reload() } label: { Image(systemName: "arrow.clockwise") }
                .help("تحديث").accessibilityLabel("تحديث")
            if model.signedIn {
                Button { model.openSearch() } label: { Image(systemName: "magnifyingglass") }
                    .help("بحث شامل").accessibilityLabel("بحث شامل")
                if let fresh = model.guide {
                    Button { model.openGuide() } label: {
                        Image(systemName: "questionmark.circle")
                            .overlay(alignment: .topTrailing) {
                                if fresh { Circle().fill(Brand.gold).frame(width: 7, height: 7).offset(x: 2, y: -2) }
                            }
                    }
                    .help("المرشد الذكي").accessibilityLabel("المرشد الذكي")
                }
                if let count = model.bell {
                    Button { model.openBell() } label: { BellGlyph(count: count) }
                        .help("الإشعارات").accessibilityLabel(count > 0 ? "الإشعارات، \(count) جديدة" : "الإشعارات")
                }
            }
            Menu {
                Button { web.printPage() } label: { Label("طباعة…", systemImage: "printer") }
                Button { web.openInBrowser() } label: { Label("افتح في المتصفح", systemImage: "safari") }
            } label: { Image(systemName: "ellipsis.circle") }
                .help("المزيد من الخيارات").accessibilityLabel("المزيد من الخيارات")
        }
    }
}

/// A hairline under the toolbar while the page loads: jade to gold, the app's own colours.
struct MacProgressLine: View {
    let loading: Bool
    let progress: Double
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        GeometryReader { geometry in
            Capsule()
                .fill(LinearGradient(colors: [Brand.jade, Brand.gold], startPoint: .leading, endPoint: .trailing))
                .frame(width: max(0, geometry.size.width * CGFloat(min(1, max(0.06, progress)))), height: 2)
                .opacity(loading ? 1 : 0)
                .animation(reduceMotion ? nil : .easeOut(duration: 0.25), value: progress)
                .animation(reduceMotion ? nil : .easeOut(duration: 0.35), value: loading)
        }
        .frame(height: 2)
        .allowsHitTesting(false)
        .accessibilityHidden(true)
    }
}

/// «حُفظ الملف» with a way to it; leaves by itself.
struct MacNoticeBanner: View {
    @Binding var notice: MacNotice?
    @Environment(\.accessibilityReduceMotion) private var reduceMotion

    var body: some View {
        Group {
            if let notice {
                HStack(spacing: 10) {
                    Image(systemName: notice.failed ? "exclamationmark.triangle.fill" : "checkmark.circle.fill")
                        .foregroundStyle(notice.failed ? KitTheme.danger : KitTheme.success)
                    Text(notice.text).font(.system(size: 12.5, weight: .medium)).lineLimit(2)
                    if let file = notice.file {
                        Button("إظهار في Finder") { NSWorkspace.shared.activateFileViewerSelecting([file]) }
                            .buttonStyle(.link)
                    }
                    Button { self.notice = nil } label: { Image(systemName: "xmark") }
                        .buttonStyle(.plain).foregroundStyle(.secondary).accessibilityLabel("إغلاق")
                }
                .padding(.horizontal, 14).padding(.vertical, 10)
                .background(.regularMaterial, in: Capsule())
                .overlay(Capsule().strokeBorder(KitTheme.separator, lineWidth: 0.5))
                .shadow(color: .black.opacity(0.16), radius: 14, y: 6)
                .padding(18)
                .transition(reduceMotion ? .opacity : .move(edge: .bottom).combined(with: .opacity))
                .task(id: notice.id) {
                    try? await Task.sleep(nanoseconds: 7 * 1_000_000_000)
                    if !Task.isCancelled, self.notice?.id == notice.id { self.notice = nil }
                }
            }
        }
        .animation(reduceMotion ? nil : KitMotion.spring, value: notice)
    }
}

/// What the window shows until the page has drawn: the brand's deep green, the timetable motif, the name.
struct MacCurtain: View {
    @Environment(\.accessibilityReduceMotion) private var reduceMotion
    @State private var breathing = false

    var body: some View {
        ZStack {
            Brand.field
            MacTimetableMotif()
                .opacity(breathing && !reduceMotion ? 1 : 0.6)
                .animation(reduceMotion ? nil : .easeInOut(duration: 2.4).repeatForever(autoreverses: true), value: breathing)
            VStack(spacing: 14) {
                Image(systemName: "calendar.day.timeline.left")
                    .font(.system(size: 34, weight: .medium)).foregroundStyle(Brand.jade)
                VStack(spacing: 4) {
                    Text("القرار الأكاديمي").font(.system(size: 24, weight: .bold)).foregroundStyle(.white)
                    Text("SCHEDULE").font(.system(size: 11, weight: .semibold, design: .rounded)).tracking(4).foregroundStyle(Brand.gold)
                }
                ProgressView().controlSize(.small).tint(.white).colorScheme(.dark).padding(.top, 6)
                    .accessibilityLabel("جارٍ التحميل")
            }
        }
        .ignoresSafeArea()
        .onAppear { breathing = true }
        .accessibilityElement(children: .combine)
    }
}

// MARK: - A window the page asked for

/// `window.open` and `target=_blank` inside the app's own pages: a real child web view, in a sheet.
struct MacPopupSheet: View {
    let popup: MacPopup
    @ObservedObject var web: MacWebController
    @State private var title = ""

    var body: some View {
        VStack(spacing: 0) {
            HStack(spacing: 10) {
                Text(title.isEmpty ? "SCHEDULE" : title).font(.headline).lineLimit(1)
                Spacer(minLength: 12)
                Button { web.printPage(popup.webView) } label: { Label("طباعة…", systemImage: "printer") }
                if let url = popup.webView.url, MacWebPolicy.isAppURL(url) {
                    Button { NSWorkspace.shared.open(url) } label: { Label("افتح في المتصفح", systemImage: "safari") }
                }
                Button("إغلاق") { web.closePopup() }.keyboardShortcut(.cancelAction)
            }
            .padding(.horizontal, 16).padding(.vertical, 10)
            .background(.bar)
            Divider()
            MacWebView(webView: popup.webView, visible: true)
        }
        .frame(minWidth: 860, idealWidth: 980, minHeight: 620, idealHeight: 740)
        .onReceive(popup.webView.publisher(for: \.title)) { title = $0 ?? "" }
    }
}
