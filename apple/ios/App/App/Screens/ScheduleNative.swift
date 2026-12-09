import SwiftUI
import WebKit

// MARK: - SCHEDULE's native screens: identity, typed endpoints, and where they plug into the shell

/// The app's one session (cookie shared with the web view) and its typed reads and writes.
@MainActor
enum ScheduleNative {
    static var baseURL: URL {
        #if DEBUG
        // Debug only: point the native screens at a local demo server (never a real one).
        if let s = UserDefaults.standard.string(forKey: "KitBaseURL"), let u = URL(string: s), u.host == "localhost" || u.host == "127.0.0.1" { return u }
        #endif
        return URL(string: "https://schedule-kw.com")!
    }

    static let session: KitSession = {
        KitConfig.current = KitConfig(
            appName: "SCHEDULE", baseURL: baseURL,
            accentLight: "#2C5E4F", accentDark: "#7FB39A",
            backgroundLight: "#F2F3EF", backgroundDark: "#141513",
            cacheNamespace: "schedule")
        return KitSession(config: KitConfig.current)
    }()

    static var service: ScheduleService { ScheduleService(api: session.api) }
    static var store: KitStore { session.store }

    private static var attached = false
    /// Mirror the web view's cookies from now on (idempotent).
    static func attach(_ web: WKWebView?) {
        guard !attached, let web else { return }
        attached = true
        session.attach(webCookieStore: web.configuration.websiteDataStore.httpCookieStore)
    }

    /// The signed-in person's role and screens, read once per identity.
    static let me = ScheduleMeModel()
}

@MainActor
final class ScheduleMeModel: ObservableObject {
    @Published private(set) var value: ScheduleMe?
    @Published private(set) var failure: KitError?
    private var loadedFor: String?

    func load(force: Bool = false) async {
        let who = ScheduleNative.session.identity
        if !force, value != nil, loadedFor == who { return }
        let key = "me"
        if value == nil, let cached = ScheduleNative.store.load(ScheduleMe.self, key: key) { value = cached.value }
        do {
            let fresh: ScheduleMe = try await ScheduleNative.service.me()
            ScheduleNative.store.save(fresh, key: key)
            value = fresh; failure = nil; loadedFor = ScheduleNative.session.identity
        } catch let error as KitError where error != .cancelled {
            if error == .unauthorized { value = nil }
            failure = error
        } catch {}
    }
}

// MARK: - Typed endpoints

struct ScheduleService {
    let api: KitAPI

    func me() async throws -> ScheduleMe { try await api.get("/api/auth/me") }

    func dashboard(termId: Int?) async throws -> DashboardData {
        try await api.get("/api/dashboard", query: termId.map { ["termId": String($0)] } ?? [:])
    }
    func pulse(termId: Int?) async throws -> LivingPulse {
        var q = ["home": "1"]; if let termId { q["termId"] = String(termId) }
        return try await api.get("/api/intelligence/living", query: q)
    }

    func overview(termId: Int?) async throws -> IntelligenceOverview {
        var q = ["home": "1"]; if let termId { q["termId"] = String(termId) }
        return try await api.get("/api/intelligence/overview", query: q)
    }

    func workspace(collegeId: Int, sectionId: Int, termId: Int) async throws -> ScheduleWorkspace {
        var q: [String: String] = [:]
        if collegeId > 0 { q["collegeId"] = String(collegeId) }
        if sectionId > 0 { q["sectionId"] = String(sectionId) }
        if termId > 0 { q["termId"] = String(termId) }
        if q.isEmpty || q["sectionId"] == nil { q["resolve"] = "1" }
        return try await api.get("/api/schedules/workspace", query: q)
    }

    func inbox(termId: Int) async throws -> ApprovalInbox {
        try await api.get("/api/approvals/inbox", query: ["termId": String(termId)])
    }
    func approval(collegeId: Int, sectionId: Int, termId: Int) async throws -> ApprovalDetail {
        try await api.get("/api/approvals", query: ["collegeId": String(collegeId), "sectionId": String(sectionId), "termId": String(termId)], retries: 1)
    }
    /// accept / return. The body carries what the reader saw, so a stale view is refused.
    func decide(_ action: String, collegeId: Int, sectionId: Int, termId: Int, expectation: [String: Any]) async throws {
        var body: [String: Any] = ["collegeId": collegeId, "sectionId": sectionId, "termId": termId]
        body.merge(expectation) { a, _ in a }
        try await api.sendIgnoringBody("POST", "/api/approvals/\(action)", json: body)
    }
    func extend(collegeId: Int, sectionId: Int, termId: Int, until: String, reason: String) async throws {
        try await api.sendIgnoringBody("POST", "/api/approvals/extension",
            json: ["collegeId": collegeId, "sectionId": sectionId, "termId": termId, "until": until, "reason": reason])
    }
    func setDeadline(termId: Int, deadline: String) async throws {
        try await api.sendIgnoringBody("POST", "/api/approvals/deadline", json: ["termId": termId, "deadline": deadline])
    }

    func notifications() async throws -> NotificationsData { try await api.get("/api/notifications") }
    func markSeen(_ ids: [String]) async { try? await api.sendIgnoringBody("POST", "/api/notifications/seen", json: ["ids": ids]) }

    func search(_ q: String) async throws -> SearchResults { try await api.get("/api/search", query: ["q": q], retries: 1) }

    func terms() async throws -> [ScheduleTerm] { try await api.get("/api/terms") }
    func colleges() async throws -> [ScheduleCollege] { try await api.get("/api/colleges") }
    func deleteImpact(entity: String, id: Int) async throws -> DeleteImpact { try await api.get("/api/delete-impact/\(entity)/\(id)") }
    func save(path: String, id: Int?, body: [String: Any]) async throws {
        try await api.sendIgnoringBody(id == nil ? "POST" : "PUT", id.map { "\(path)/\($0)" } ?? path, json: body)
    }
    /// A new college is born with its dean's accounts; the server answers with their first passwords, once.
    func createCollege(code: String, name: String) async throws -> [IssuedAccount] {
        let saved: CollegeSaved = try await api.send("POST", "/api/colleges", json: ["AdCollegeCode": code, "AdCollegeName": name])
        return saved.accounts.filter { $0.status == "created" && !($0.password ?? "").isEmpty }
    }
    func delete(path: String, id: Int) async throws { try await api.sendIgnoringBody("DELETE", "\(path)/\(id)") }
}

// MARK: - Which web destination each native screen replaces

enum NativeScreenKind: String, CaseIterable {
    case home, timetable, changes, terms, colleges

    /// The web destination id (the dock's, or the menu's with its «page.» prefix).
    ///
    /// «الجدول الدراسي» (schedules) and «تغييرات الجدول» (scheduleChanges) are the web pages inside the
    /// shell: the web is the authoring workspace and the line-by-line review, far richer than a native
    /// reading of them (hybrid parity). Their native screens stay in the code (and in `-NativePreview`)
    /// but no destination routes to them.
    static func kind(for id: String?) -> NativeScreenKind? {
        guard let bare = NativeRouting.nativeDestination(id) else { return nil }
        switch bare {
        case "dashboard": return .home
        case "terms": return .terms
        case "colleges": return .colleges
        default: return nil
        }
    }

    var title: String {
        switch self {
        case .home: return "الرئيسية"
        case .timetable: return "الجدول الدراسي"
        case .changes: return "تغييرات الجدول"
        case .terms: return "الفصول الدراسية"
        case .colleges: return "الكليات"
        }
    }

    /// The web destination to hand over to («افتح في الويب»).
    var webID: String {
        switch self {
        case .home: return "dashboard"
        case .timetable: return "schedules"
        case .changes: return "scheduleChanges"
        case .terms: return "terms"
        case .colleges: return "colleges"
        }
    }
}

/// What the shell can present over the web view.
enum NativeSheet: String, Identifiable {
    case notifications, search
    var id: String { rawValue }
}
