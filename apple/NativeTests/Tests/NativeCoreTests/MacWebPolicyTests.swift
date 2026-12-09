import XCTest
@testable import MacLogic

final class MacWebPolicyTests: XCTestCase {
    private func url(_ s: String) -> URL { URL(string: s)! }

    // MARK: Hosts

    func testOnlyTheAppsOwnHostIsInApp() {
        XCTAssertTrue(MacWebPolicy.isAppHost("schedule-kw.com"))
        XCTAssertTrue(MacWebPolicy.isAppHost("WWW.Schedule-KW.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost("evilschedule-kw.com"))
        // Only the exact hosts the site uses, not any subdomain.
        XCTAssertFalse(MacWebPolicy.isAppHost("uploads.schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost("a.www.schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost("schedule-kw.com.evil.example"))
        XCTAssertFalse(MacWebPolicy.isAppHost("accounts.google.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost("x.firebaseapp.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost("www.googleapis.com"))
        XCTAssertFalse(MacWebPolicy.isAppHost(nil))
        XCTAssertFalse(MacWebPolicy.isAppHost(""))
    }

    func testAppURLNeedsHTTPSAndNoCredentialsOrOddPort() {
        XCTAssertTrue(MacWebPolicy.isAppURL(url("https://schedule-kw.com/FSchedule/TimeMachine")))
        XCTAssertFalse(MacWebPolicy.isAppURL(url("http://schedule-kw.com/")))
        XCTAssertFalse(MacWebPolicy.isAppURL(url("https://user:pw@schedule-kw.com/")))
        XCTAssertFalse(MacWebPolicy.isAppURL(url("https://schedule-kw.com:8443/")))
        XCTAssertFalse(MacWebPolicy.isAppURL(nil))
    }

    // MARK: Navigation

    func testMainFrameStaysOnTheAppsHost() {
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://schedule-kw.com/"), mainFrame: true), .allow)
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://example.com/"), mainFrame: true), .external)
        XCTAssertEqual(MacWebPolicy.decide(url: url("http://schedule-kw.com/"), mainFrame: true), .cancel)
        XCTAssertEqual(MacWebPolicy.decide(url: url("file:///etc/passwd"), mainFrame: true), .cancel)
        XCTAssertEqual(MacWebPolicy.decide(url: url("javascript:alert(1)"), mainFrame: true), .cancel)
        XCTAssertEqual(MacWebPolicy.decide(url: nil, mainFrame: true), .cancel)
    }

    func testTheAllowlistLooksAtMainFramesOnly() {
        // What a page embeds is not the allowlist's business.
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://fonts.example.net/frame"), mainFrame: false), .allow)
        XCTAssertEqual(MacWebPolicy.decide(url: url("about:blank"), mainFrame: false), .allow)
        XCTAssertEqual(MacWebPolicy.decide(url: url("blob:https://schedule-kw.com/1"), mainFrame: false), .allow)
    }

    func testNewWindowsFollowTheSameRule() {
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://schedule-kw.com/api/instructor-requests/preview-page?x=1"), mainFrame: false, newWindow: true), .allow)
        XCTAssertEqual(MacWebPolicy.decide(url: url("about:blank"), mainFrame: false, newWindow: true), .allow)
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://apps.apple.com/kw/app/id1"), mainFrame: false, newWindow: true), .external)
        XCTAssertEqual(MacWebPolicy.decide(url: url("about:config"), mainFrame: false, newWindow: true), .cancel)
    }

    func testMailAndPhoneLeaveTheWindow() {
        XCTAssertEqual(MacWebPolicy.decide(url: url("mailto:a@example.com"), mainFrame: true), .external)
        XCTAssertEqual(MacWebPolicy.decide(url: url("tel:+96500000000"), mainFrame: true), .external)
    }

    func testFilesThePageBuiltAreSavedNeverOpened() {
        XCTAssertEqual(MacWebPolicy.decide(url: url("blob:https://schedule-kw.com/9"), mainFrame: true, wantsDownload: true), .download)
        XCTAssertEqual(MacWebPolicy.decide(url: url("data:text/csv,a"), mainFrame: true, wantsDownload: true), .download)
        XCTAssertEqual(MacWebPolicy.decide(url: url("blob:https://schedule-kw.com/9"), mainFrame: true), .cancel)
        XCTAssertEqual(MacWebPolicy.decide(url: url("data:text/html,x"), mainFrame: false, newWindow: true), .cancel)
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://schedule-kw.com/api/export.xlsx"), mainFrame: true, wantsDownload: true), .download)
        // A download link to somewhere else is still somewhere else.
        XCTAssertEqual(MacWebPolicy.decide(url: url("https://example.com/a.zip"), mainFrame: true, wantsDownload: true), .external)
    }

    func testResponsesThatAreDownloads() {
        XCTAssertTrue(MacWebPolicy.isDownload(canShowMIMEType: false, contentDisposition: nil))
        XCTAssertTrue(MacWebPolicy.isDownload(canShowMIMEType: true, contentDisposition: "Attachment; filename=\"a.pdf\""))
        XCTAssertFalse(MacWebPolicy.isDownload(canShowMIMEType: true, contentDisposition: "inline; filename=\"a.pdf\""))
        XCTAssertFalse(MacWebPolicy.isDownload(canShowMIMEType: true, contentDisposition: nil))
    }

    func testSafeFilename() {
        XCTAssertEqual(MacWebPolicy.safeFilename("جدول القسم.xlsx"), "جدول القسم.xlsx")
        XCTAssertEqual(MacWebPolicy.safeFilename("../../.ssh/authorized_keys"), "authorized_keys")
        XCTAssertEqual(MacWebPolicy.safeFilename("..hidden"), "hidden")
        XCTAssertEqual(MacWebPolicy.safeFilename("a\u{0}b\nc.pdf"), "bc.pdf")
        XCTAssertEqual(MacWebPolicy.safeFilename(""), "schedule-download")
        XCTAssertEqual(MacWebPolicy.safeFilename(nil), "schedule-download")
        XCTAssertEqual(MacWebPolicy.safeFilename(String(repeating: "a", count: 400)).count, 180)
    }

    // MARK: schedulekw://

    func testDeepLinks() {
        XCTAssertEqual(MacWebPolicy.deepLinkDestination(url("schedulekw://schedules")), "schedules")
        XCTAssertEqual(MacWebPolicy.deepLinkDestination(url("schedulekw:///dashboard")), "dashboard")
        XCTAssertEqual(MacWebPolicy.deepLinkDestination(url("schedulekw://page.terms")), "page.terms")
        // The sign-in callback is never a destination, and nothing with a query, a secret or a path is.
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://handoff?code=abc")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://handoff")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://schedules?token=1")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://a/b")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://1abc")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("schedulekw://a-b")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(url("https://schedule-kw.com/schedules")))
        XCTAssertNil(MacWebPolicy.deepLinkDestination(nil))
    }

    // MARK: Theme

    func testThemeScriptOnlyEverWritesAKnownValue() {
        XCTAssertTrue(MacWebPolicy.themeScript("dark").contains("'dark'"))
        XCTAssertTrue(MacWebPolicy.themeScript("light").contains("'light'"))
        XCTAssertTrue(MacWebPolicy.themeScript("auto").contains("'auto'"))
        let odd = MacWebPolicy.themeScript("');alert(1);('")
        XCTAssertFalse(odd.contains("alert"))
        XCTAssertTrue(odd.contains("'auto'"))
    }

    // MARK: Sidebar

    private let menu = [
        MacWebPolicy.Group(title: "العمل اليومي", rows: [.init(id: "page.schedules", label: "الجدول"), .init(id: "page.scheduleChanges", label: "التغييرات")]),
        MacWebPolicy.Group(title: "البيانات", rows: [.init(id: "page.terms", label: "الفصول")]),
        MacWebPolicy.Group(title: "فارغة", rows: [])
    ]
    private let dock = [
        MacWebPolicy.Row(id: "dashboard", label: "الرئيسية"), MacWebPolicy.Row(id: "schedules", label: "الجدول"),
        MacWebPolicy.Row(id: "__more", label: "المزيد")
    ]

    func testSidebarAddsTheDockRowsTheMenuLacks() {
        let groups = MacWebPolicy.sidebar(dock: dock, menu: menu)
        XCTAssertEqual(groups.map(\.title), ["اليوم", "العمل اليومي", "البيانات"])
        // «الرئيسية» is not in the web menu; «الجدول» is, so it is not repeated; «المزيد» is never a row.
        XCTAssertEqual(groups[0].rows.map(\.id), ["dashboard"])
        XCTAssertEqual(MacWebPolicy.sidebar(dock: [], menu: menu).map(\.title), ["العمل اليومي", "البيانات"])
        XCTAssertEqual(MacWebPolicy.sidebar(dock: [], menu: []), [])
    }

    func testResolveFindsTheRowAnIdNames() {
        let groups = MacWebPolicy.sidebar(dock: dock, menu: menu)
        XCTAssertEqual(MacWebPolicy.resolve("schedules", in: groups), "page.schedules")
        XCTAssertEqual(MacWebPolicy.resolve("page.terms", in: groups), "page.terms")
        XCTAssertEqual(MacWebPolicy.resolve("page.dashboard", in: groups), "dashboard")
        XCTAssertNil(MacWebPolicy.resolve("users", in: groups))
    }

    func testRolesWithoutATimetableGoHome() {
        let groups = MacWebPolicy.sidebar(dock: [dock[0]], menu: [menu[1]])
        XCTAssertEqual(MacWebPolicy.resolve("schedules", in: groups), "dashboard")
        XCTAssertEqual(MacWebPolicy.resolve("intelligence", in: groups), "dashboard")
        XCTAssertNil(MacWebPolicy.resolve("colleges", in: groups))
    }

    func testPrintMessagesOnlyFromTheWindowsOwnMainFrame() {
        XCTAssertTrue(MacWebPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.acceptsMessage(isMainFrame: false, fromMainView: true, scheme: "https", host: "schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.acceptsMessage(isMainFrame: true, fromMainView: false, scheme: "https", host: "schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "http", host: "schedule-kw.com"))
        XCTAssertFalse(MacWebPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "evil.example.com"))
        XCTAssertFalse(MacWebPolicy.acceptsMessage(isMainFrame: true, fromMainView: true, scheme: "https", host: "x.schedule-kw.com"))
    }
}
