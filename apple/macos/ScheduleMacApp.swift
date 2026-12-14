import AppKit
import SwiftUI

// MARK: - SCHEDULE for macOS
//
// One window: a sidebar of the signed-in role's sections, native SwiftUI screens for the sections that
// have them (shared with the iPhone and iPad app), and the web app itself for everything else. A menu-bar
// extra shows today's lectures. See README.md in this folder.

@main
struct ScheduleMacApp: App {
    static let mainWindowID = "main"
    static let menuBarKey = "mac.menuBarToday"
    static let menuBarTimeKey = "mac.menuBarTime"

    @NSApplicationDelegateAdaptor(MacAppDelegate.self) private var appDelegate
    @StateObject private var model: ShellModel
    @State private var showsMenuBarToday = UserDefaults.standard.object(forKey: ScheduleMacApp.menuBarKey) as? Bool ?? true

    init() {
        // The native screens' identity (address, colours, cache) before anything draws.
        _ = ScheduleNative.session
        _model = StateObject(wrappedValue: ShellModel.shared)
    }

    var body: some Scene {
        // One window, on purpose: the web session lives in a single web view, so a second window would
        // either take the page away from the first or sign in twice. There is no «New Window».
        Window("القرار الأكاديمي", id: Self.mainWindowID) {
            MacRootView(model: model, web: model.web)
                .frame(minWidth: 980, minHeight: 640)
                .modifier(MacOpensPendingRoute(model: model))
                .onOpenURL { model.openDeepLink($0) }
                .onContinueUserActivity(KitContinuity.activityType(bundleID: Bundle.main.bundleIdentifier ?? "com.dralfailakawi.schedule")) {
                    model.continueActivity($0)
                }
        }
        .defaultSize(width: 1320, height: 860)
        .windowToolbarStyle(.unified)
        .commands { MacCommands(model: model, web: model.web) }

        Settings { MacSettingsView(model: model, showsMenuBarToday: $showsMenuBarToday) }

        MenuBarExtra(isInserted: $showsMenuBarToday) {
            MacTodayPopover()
                .modifier(MacReopensWindowForIntents())
        } label: {
            MacMenuBarLabel()
        }
        .menuBarExtraStyle(.window)
    }
}

// MARK: - App delegate

/// With the menu-bar extra on, the app keeps running after its window closes (the extra reopens the
/// window, also for Siri). With it off nothing could reopen a closed window, so closing it quits the
/// app: Siri then relaunches it and the requested section opens.
final class MacAppDelegate: NSObject, NSApplicationDelegate {
    func applicationShouldTerminateAfterLastWindowClosed(_ sender: NSApplication) -> Bool {
        let menuBarOn = UserDefaults.standard.object(forKey: ScheduleMacApp.menuBarKey) as? Bool ?? true
        return !menuBarOn
    }
}

// MARK: - Menu bar commands

struct MacCommands: Commands {
    @ObservedObject var model: ShellModel
    @ObservedObject var web: MacWebController

    var body: some Commands {
        SidebarCommands()

        CommandGroup(replacing: .printItem) {
            Button("طباعة…") { web.printPage() }
                .keyboardShortcut("p", modifiers: .command)
                .disabled(!model.webIsShown && web.popup == nil)
        }

        CommandGroup(after: .toolbar) {
            Button("تحديث") { model.refresh() }
                .keyboardShortcut("r", modifiers: .command)
            if model.hasNativeForm {
                Button(model.showsWebVersion ? "الشاشة الأصلية" : "افتح هذه الشاشة في الويب") {
                    model.showWebVersion(!model.showsWebVersion)
                }
                .keyboardShortcut("u", modifiers: [.command, .shift])
            }
            Divider()
        }

        CommandMenu("انتقال") {
            ForEach(Array(model.shortcutRows.enumerated()), id: \.element.id) { index, item in
                Button(item.label) { model.select(item.id) }
                    .keyboardShortcut(KeyEquivalent(Character(String(index + 1))), modifiers: .command)
            }
            if !model.shortcutRows.isEmpty { Divider() }
            Button("بحث شامل") { model.openSearch() }
                .keyboardShortcut("f", modifiers: .command)
                .disabled(!model.signedIn)
            Button("الإشعارات") { model.openBell() }
                .keyboardShortcut("n", modifiers: [.command, .shift])
                .disabled(model.bell == nil)
            if model.guide != nil {
                Button("المرشد الذكي") { model.openGuide() }
            }
            Divider()
            Button("السابق") { web.back() }
                .keyboardShortcut("[", modifiers: .command)
                .disabled(!(model.webIsShown && web.canGoBack))
            Button("التالي") { web.forward() }
                .keyboardShortcut("]", modifiers: .command)
                .disabled(!(model.webIsShown && web.canGoForward))
            Divider()
            Button("القائمة الكاملة والحساب") { model.openFullMenu() }
                .disabled(!model.signedIn)
        }

        CommandGroup(replacing: .help) {
            Button("موقع القرار الأكاديمي") { NSWorkspace.shared.open(ScheduleNative.baseURL) }
        }
    }
}

// MARK: - Settings

struct MacSettingsView: View {
    @ObservedObject var model: ShellModel
    @Binding var showsMenuBarToday: Bool
    @AppStorage(ScheduleMacApp.menuBarTimeKey) private var showsMenuBarTime = true

    private var version: String {
        let info = Bundle.main.infoDictionary
        let short = info?["CFBundleShortVersionString"] as? String ?? ""
        let build = info?["CFBundleVersion"] as? String ?? ""
        return build.isEmpty ? short : "\(short) (\(build))"
    }

    var body: some View {
        Form {
            Section {
                Picker("السمة", selection: Binding(get: { model.theme }, set: { model.setTheme($0) })) {
                    ForEach(KitThemeMode.allCases) { mode in Text(mode.title).tag(mode) }
                }
                .pickerStyle(.segmented)
            } header: {
                Text("المظهر")
            } footer: {
                Text("«تلقائي» يتبع مظهر الماك. الاختيار نفسه يُطبَّق على صفحات الموقع داخل النافذة، وقد تُعاد قراءة الصفحة المفتوحة لتأخذه.")
                    .font(.footnote).foregroundStyle(.secondary).fixedSize(horizontal: false, vertical: true)
            }
            Section {
                Toggle("إظهار محاضرات اليوم في شريط القوائم", isOn: $showsMenuBarToday)
                Toggle("إظهار وقت المحاضرة في لوحة شريط القوائم", isOn: $showsMenuBarTime)
                    .disabled(!showsMenuBarToday)
            } header: {
                Text("شريط القوائم")
            }
            Section {
                LabeledContent("الإصدار", value: version)
                LabeledContent("الموقع") { Link("schedule-kw.com", destination: ScheduleNative.baseURL) }
            } header: {
                Text("حول")
            }
        }
        .formStyle(.grouped)
        .frame(width: 480)
        .fixedSize(horizontal: false, vertical: true)
        .tint(KitTheme.accent)
        .environment(\.layoutDirection, .rightToLeft)
        .environment(\.locale, Locale(identifier: "ar-u-nu-latn"))
        .onChange(of: showsMenuBarToday) { value in
            UserDefaults.standard.set(value, forKey: ScheduleMacApp.menuBarKey)
        }
    }
}
