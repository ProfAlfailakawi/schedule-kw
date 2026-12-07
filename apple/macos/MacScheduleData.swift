import Foundation
import SwiftUI
import WebKit

private final class ScheduleEndpointRedirectGuard: NSObject, URLSessionTaskDelegate {
    private let endpointHost: String

    init(endpointHost: String) { self.endpointHost = endpointHost.lowercased() }

    func urlSession(
        _ session: URLSession,
        task: URLSessionTask,
        willPerformHTTPRedirection response: HTTPURLResponse,
        newRequest request: URLRequest,
        completionHandler: @escaping (URLRequest?) -> Void
    ) {
        guard let url = request.url,
              url.scheme == "https",
              url.host?.lowercased() == endpointHost,
              (url.port == nil || url.port == 443),
              url.user == nil,
              url.password == nil else {
            completionHandler(nil)
            return
        }
        completionHandler(request)
    }
}

@MainActor
final class MacScheduleWorkspaceModel: ObservableObject {
    @Published private(set) var workspace: ScheduleWorkspace?
    @Published private(set) var isLoading = false
    @Published private(set) var needsSignIn = false
    @Published private(set) var failed = false

    private weak var webView: WKWebView?

    init(webView: WKWebView) { self.webView = webView }

    func refresh() async {
        guard let webView else { failed = true; return }
        isLoading = true
        failed = false
        needsSignIn = false
        defer { isLoading = false }

        let allCookies = await withCheckedContinuation { (continuation: CheckedContinuation<[HTTPCookie], Never>) in
            webView.configuration.websiteDataStore.httpCookieStore.getAllCookies { continuation.resume(returning: $0) }
        }
        var components = URLComponents(url: ScheduleWebModel.homeURL, resolvingAgainstBaseURL: false)
        components?.path = "/api/schedules/workspace"
        components?.queryItems = [URLQueryItem(name: "resolve", value: "1")]
        guard let url = components?.url else { failed = true; return }

        let host = url.host?.lowercased() ?? ""
        let requestPath = url.path
        let now = Date()
        let cookies = allCookies.filter { cookie in
            let domain = cookie.domain.lowercased().trimmingCharacters(in: CharacterSet(charactersIn: "."))
            let domainMatches = domain == host || host.hasSuffix("." + domain)
            let pathMatches = requestPath == cookie.path
                || requestPath.hasPrefix(cookie.path.hasSuffix("/") ? cookie.path : cookie.path + "/")
            let isCurrent = cookie.expiresDate.map { $0 > now } ?? true
            return cookie.isSecure && domainMatches && pathMatches && isCurrent
        }

        var request = URLRequest(url: url)
        request.httpMethod = "GET"
        request.setValue("application/json", forHTTPHeaderField: "Accept")
        if let header = HTTPCookie.requestHeaderFields(with: cookies)["Cookie"] {
            request.setValue(header, forHTTPHeaderField: "Cookie")
        }

        do {
            let configuration = URLSessionConfiguration.ephemeral
            configuration.httpCookieStorage = nil
            configuration.httpShouldSetCookies = false
            let session = URLSession(
                configuration: configuration,
                delegate: ScheduleEndpointRedirectGuard(endpointHost: host),
                delegateQueue: nil
            )
            defer { session.finishTasksAndInvalidate() }
            let (data, response) = try await session.data(for: request)
            guard let response = response as? HTTPURLResponse else { failed = true; return }
            guard response.url?.scheme == "https", response.url?.host?.lowercased() == host else { failed = true; return }
            if response.statusCode == 401 || response.statusCode == 403 { needsSignIn = true; return }
            guard (200..<300).contains(response.statusCode) else { failed = true; return }
            workspace = try JSONDecoder().decode(ScheduleWorkspace.self, from: data)
        } catch {
            failed = true
        }
    }
}

private enum ScheduleMacMode: String, CaseIterable, Identifiable {
    case list, week, rooms
    var id: String { rawValue }
    var title: String {
        switch self {
        case .list: "قائمة"
        case .week: "أسبوع"
        case .rooms: "قاعات"
        }
    }
    var symbol: String {
        switch self {
        case .list: "list.bullet"
        case .week: "calendar"
        case .rooms: "building.2"
        }
    }
}

struct MacScheduleDataView: View {
    @ObservedObject var model: MacScheduleWorkspaceModel
    @State private var mode: ScheduleMacMode = .list
    @State private var query = ""
    private let green = Color(red: 0.12, green: 0.34, blue: 0.29)
    private let gold = Color(red: 0.72, green: 0.55, blue: 0.30)

    private var rows: [ScheduleRow] {
        let term = TimetableLogic.fold(query)
        guard !term.isEmpty else { return model.workspace?.rows ?? [] }
        return (model.workspace?.rows ?? []).filter {
            TimetableLogic.fold($0.courseName ?? "").contains(term)
                || TimetableLogic.fold($0.sectionCode ?? "").contains(term)
                || TimetableLogic.fold($0.roomLabel).contains(term)
                || TimetableLogic.fold($0.detail ?? "").contains(term)
        }
    }

    var body: some View {
        VStack(alignment: .leading, spacing: 18) {
            header
            metrics
            controls

            if model.isLoading && model.workspace == nil {
                VStack(spacing: 12) {
                    ProgressView().tint(green)
                    Text("جارٍ جلب الجدول بأمان من حسابك")
                        .foregroundStyle(.secondary)
                }
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            } else if model.needsSignIn {
                notice("سجّل الدخول من الموقع أولاً، ثم ارجع إلى «جدولي».", symbol: "person.crop.circle.badge.key")
            } else if model.failed && model.workspace == nil {
                notice("تعذّر جلب الجدول. تحقق من الاتصال ثم أعد المحاولة.", symbol: "wifi.exclamationmark")
            } else if rows.isEmpty {
                notice(query.isEmpty ? "لا توجد محاضرات في الجدول المعروض." : "لا توجد نتائج لهذا البحث.", symbol: "calendar.badge.checkmark")
            } else {
                content
            }
        }
        .padding(24)
        .frame(maxWidth: .infinity, maxHeight: .infinity, alignment: .topLeading)
        .background(Color(nsColor: .windowBackgroundColor))
        .environment(\.layoutDirection, .rightToLeft)
        .task { if model.workspace == nil { await model.refresh() } }
    }

    private var header: some View {
        HStack(alignment: .center, spacing: 14) {
            Image(systemName: "calendar.day.timeline.left")
                .font(.system(size: 21, weight: .semibold))
                .foregroundStyle(green)
                .frame(width: 48, height: 48)
                .background(green.opacity(0.10), in: RoundedRectangle(cornerRadius: 15, style: .continuous))
            VStack(alignment: .leading, spacing: 4) {
                Text("جدولك الدراسي")
                    .font(.system(size: 25, weight: .bold, design: .rounded))
                Text(model.workspace?.terms.first(where: { $0.id == model.workspace?.context?.termId })?.name ?? "نظرة واضحة على أسبوعك")
                    .font(.system(size: 13, weight: .medium))
                    .foregroundStyle(.secondary)
            }
            Spacer()
            if model.isLoading { ProgressView().controlSize(.small) }
            Button { Task { await model.refresh() } } label: {
                Label("تحديث", systemImage: "arrow.clockwise")
            }
            .buttonStyle(.bordered)
        }
    }

    private var metrics: some View {
        HStack(spacing: 12) {
            metric("المقررات", value: "\(model.workspace?.rows.count ?? 0)", symbol: "book.closed", tint: green)
            metric("أيام الدراسة", value: "\(Set((model.workspace?.rows ?? []).flatMap(\.days)).count)", symbol: "calendar", tint: gold)
            metric("القاعات", value: "\(Set((model.workspace?.rows ?? []).map(\.roomKey).filter { !$0.isEmpty }).count)", symbol: "building.2", tint: green)
        }
    }

    private var controls: some View {
        HStack(spacing: 14) {
            Picker("طريقة العرض", selection: $mode) {
                ForEach(ScheduleMacMode.allCases) { option in
                    Label(option.title, systemImage: option.symbol).tag(option)
                }
            }
            .pickerStyle(.segmented)
            .frame(width: 310)

            Spacer()

            TextField("ابحث عن مقرر أو قاعة", text: $query)
                .textFieldStyle(.roundedBorder)
                .frame(width: 280)
                .accessibilityLabel("ابحث عن مقرر أو قاعة")
        }
    }

    @ViewBuilder private var content: some View {
        switch mode {
        case .list:
            Table(rows) {
                TableColumn("المقرر") { row in Text(row.courseName ?? "مقرر").fontWeight(.semibold) }
                TableColumn("الأيام") { row in Text(dayLabels(row.days)) }
                TableColumn("الوقت") { row in Text("\(row.start) – \(row.end)").monospacedDigit() }
                TableColumn("القاعة") { row in Text(row.roomLabel.isEmpty ? "—" : row.roomLabel) }
            }
        case .week:
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 250), spacing: 12)], spacing: 12) {
                    ForEach(TimetableLogic.byDay(rows)) { group in
                        VStack(alignment: .leading, spacing: 10) {
                            Text(TimetableLogic.dayNames[group.day])
                                .font(.system(size: 15, weight: .bold))
                                .foregroundStyle(green)
                            ForEach(group.rows) { row in lesson(row) }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                .padding(.bottom, 4)
            }
        case .rooms:
            ScrollView {
                LazyVGrid(columns: [GridItem(.adaptive(minimum: 250), spacing: 12)], spacing: 12) {
                    ForEach(TimetableLogic.byRoom(rows)) { group in
                        VStack(alignment: .leading, spacing: 10) {
                            HStack {
                                Label(group.label, systemImage: "building.2")
                                    .font(.system(size: 15, weight: .bold))
                                    .foregroundStyle(green)
                                Spacer()
                                Text("\(group.weeklyMinutes / 60) س")
                                    .font(.system(size: 12, weight: .semibold, design: .rounded))
                                    .foregroundStyle(.secondary)
                            }
                            ForEach(group.rows) { row in lesson(row) }
                        }
                        .frame(maxWidth: .infinity, alignment: .leading)
                        .padding(14)
                        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 16, style: .continuous))
                    }
                }
                .padding(.bottom, 4)
            }
        }
    }

    private func lesson(_ row: ScheduleRow) -> some View {
        HStack(spacing: 10) {
            RoundedRectangle(cornerRadius: 3).fill(gold).frame(width: 3, height: 36)
            VStack(alignment: .leading, spacing: 3) {
                Text(row.courseName ?? "مقرر").font(.system(size: 13, weight: .semibold))
                Text("\(row.start) – \(row.end)   ·   \(row.roomLabel.isEmpty ? "بلا قاعة" : row.roomLabel)")
                    .font(.system(size: 11, weight: .medium, design: .rounded))
                    .foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(.vertical, 3)
    }

    private func metric(_ title: String, value: String, symbol: String, tint: Color) -> some View {
        HStack(spacing: 11) {
            Image(systemName: symbol).foregroundStyle(tint).frame(width: 34, height: 34)
                .background(tint.opacity(0.10), in: RoundedRectangle(cornerRadius: 10, style: .continuous))
            VStack(alignment: .leading, spacing: 3) {
                Text(value).font(.system(size: 19, weight: .bold, design: .rounded)).monospacedDigit()
                Text(title).font(.system(size: 11, weight: .medium)).foregroundStyle(.secondary)
            }
            Spacer(minLength: 0)
        }
        .padding(13)
        .frame(maxWidth: .infinity)
        .background(Color(nsColor: .controlBackgroundColor), in: RoundedRectangle(cornerRadius: 14, style: .continuous))
    }

    private func notice(_ message: String, symbol: String) -> some View {
        VStack(spacing: 12) {
            Image(systemName: symbol).font(.system(size: 28)).foregroundStyle(green)
            Text(message).font(.system(size: 14, weight: .medium)).foregroundStyle(.secondary)
        }
        .frame(maxWidth: .infinity, maxHeight: .infinity)
    }

    private func dayLabels(_ days: [Int]) -> String {
        days.compactMap { TimetableLogic.dayNames.indices.contains($0) ? TimetableLogic.dayNames[$0] : nil }
            .joined(separator: "، ")
    }
}
