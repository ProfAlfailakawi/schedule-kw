import Foundation
import Security
import SwiftUI
#if canImport(ActivityKit)
import ActivityKit
#endif

// MARK: - Shared between the app and its widget extension
//
// Everything here is a *reading* the web app already showed the signed-in
// person: the home screen's «التالية» line, its readiness strip and today's
// rows from GET /api/dashboard — fetched by the page itself, with the page's
// own session. Nothing here decides anything; it only keeps the last reading
// so the lock screen and the home screen can show it.

enum ScheduleShared {
    /// The legacy App Group is only a read-only fallback now: App Groups cannot be registered through the
    /// App Store Connect API, so the signed build no longer carries the capability. The app and its widget
    /// extension share one keychain access group instead (`$(AppIdentifierPrefix)` is covered by the team
    /// wildcard every automatic profile already has, so no portal registration is needed).
    static let appGroup = "group.com.dralfailakawi.schedule"
    static let snapshotFile = "briefing.json"
    static let indexFile = "spotlight-index.json"
    static let kuwait = TimeZone(identifier: "Asia/Kuwait") ?? TimeZone(secondsFromGMT: 3 * 3600)!

    static let keychainService = "com.dralfailakawi.schedule.shared"

    /// Resolved from Info.plist (`$(AppIdentifierPrefix)` is expanded at build time). Nil in unsigned builds.
    static var accessGroup: String? {
        guard let g = Bundle.main.object(forInfoDictionaryKey: "ScheduleSharedKeychainGroup") as? String,
              !g.isEmpty, !g.contains("$(") else { return nil }
        return g
    }

    /// Only the snapshot crosses into the widget extension; it goes through the keychain.
    private static func usesKeychain(_ name: String) -> Bool { name == snapshotFile }

    private static func keychainQuery(_ name: String) -> [String: Any] {
        var q: [String: Any] = [kSecClass as String: kSecClassGenericPassword,
                                kSecAttrService as String: keychainService,
                                kSecAttrAccount as String: name]
        if let g = accessGroup { q[kSecAttrAccessGroup as String] = g }
        return q
    }

    private static func keychainRead(_ name: String) -> Data? {
        var q = keychainQuery(name)
        q[kSecReturnData as String] = true
        q[kSecMatchLimit as String] = kSecMatchLimitOne
        var out: AnyObject?
        guard SecItemCopyMatching(q as CFDictionary, &out) == errSecSuccess else { return nil }
        return out as? Data
    }

    private static func keychainWrite(_ data: Data, _ name: String) {
        let update: [String: Any] = [kSecValueData as String: data]
        if SecItemUpdate(keychainQuery(name) as CFDictionary, update as CFDictionary) == errSecItemNotFound {
            var add = keychainQuery(name)
            add[kSecValueData as String] = data
            add[kSecAttrAccessible as String] = kSecAttrAccessibleAfterFirstUnlockThisDeviceOnly
            SecItemAdd(add as CFDictionary, nil)
        }
    }

    /// Optional App Group container (nil when the capability is absent).
    static var container: URL? {
        FileManager.default.containerURL(forSecurityApplicationGroupIdentifier: appGroup)
    }

    /// App-private folder for files only the app itself reads (search index, destinations).
    private static var localDirectory: URL? {
        guard let base = FileManager.default.urls(for: .applicationSupportDirectory, in: .userDomainMask).first else { return nil }
        let dir = base.appendingPathComponent("schedule-shared", isDirectory: true)
        try? FileManager.default.createDirectory(at: dir, withIntermediateDirectories: true)
        return dir
    }

    private static func fileURL(_ name: String) -> URL? { localDirectory?.appendingPathComponent(name) }

    static func read<T: Decodable>(_ type: T.Type, from name: String) -> T? {
        var data: Data?
        if usesKeychain(name) { data = keychainRead(name) }
        if data == nil, let url = fileURL(name) { data = try? Data(contentsOf: url) }
        if data == nil, let url = container?.appendingPathComponent(name) { data = try? Data(contentsOf: url) }
        guard let data else { return nil }
        let decoder = JSONDecoder()
        decoder.dateDecodingStrategy = .secondsSince1970
        return try? decoder.decode(type, from: data)
    }

    static func write<T: Encodable>(_ value: T, to name: String) {
        let encoder = JSONEncoder()
        encoder.dateEncodingStrategy = .secondsSince1970
        guard let data = try? encoder.encode(value) else { return }
        if usesKeychain(name) { keychainWrite(data, name); return }
        if let url = fileURL(name) { try? data.write(to: url, options: .atomic) }
    }

    static func remove(_ name: String) {
        if usesKeychain(name) { SecItemDelete(keychainQuery(name) as CFDictionary) }
        if let url = fileURL(name) { try? FileManager.default.removeItem(at: url) }
        if let url = container?.appendingPathComponent(name) { try? FileManager.default.removeItem(at: url) }
    }
}

/// One lecture of today, as /api/dashboard returned it.
struct BriefLecture: Codable, Hashable, Identifiable {
    let id: Int
    let courseName: String
    let courseCode: String
    let instructor: String
    let room: String
    let start: Date
    let end: Date

    var title: String { courseName.isEmpty ? courseCode : courseName }
}

/// The last reading of the home screen.
struct Briefing: Codable, Equatable {
    var updatedAt: Date
    var termName: String
    var weekend: Bool
    var lectures: [BriefLecture]
    /// «تعارضات حرجة» as the readiness strip shows it (nil when the strip does not show it to this role).
    var conflicts: Int?
    /// «الجاهزية» percent (nil when not shown to this role).
    var readiness: Int?
    /// The primary decision line of the home screen («الجدول سليم» or what needs a decision).
    var headline: String?

    /// The lecture running at `date`, else the next one today.
    func focus(at date: Date) -> (lecture: BriefLecture, running: Bool)? {
        if let now = lectures.first(where: { $0.start <= date && $0.end > date }) { return (now, true) }
        if let next = lectures.filter({ $0.start > date }).min(by: { $0.start < $1.start }) { return (next, false) }
        return nil
    }

    func remaining(after date: Date) -> Int {
        lectures.filter { $0.start > date }.count
    }

    /// Times at which what a widget should say changes.
    var changePoints: [Date] {
        Array(Set(lectures.flatMap { [$0.start, $0.end] })).sorted()
    }

    static let placeholder = Briefing(
        updatedAt: Date(), termName: "الفصل الحالي", weekend: false,
        lectures: [BriefLecture(id: 0, courseName: "تصميم التعليم", courseCode: "EDT 210", instructor: "",
                                room: "قاعة 12", start: Date().addingTimeInterval(40 * 60), end: Date().addingTimeInterval(115 * 60))],
        conflicts: 0, readiness: 92, headline: "الجدول سليم")
}

// MARK: - Brand (the web's own tokens: jade, brass and gold on deep green)

enum Brand {
    static let jade = Color(red: 0x5f / 255, green: 0xbf / 255, blue: 0xa6 / 255)
    static let brass = Color(red: 0xc7 / 255, green: 0x9b / 255, blue: 0x5f / 255)
    static let gold = Color(red: 0xe2 / 255, green: 0xbd / 255, blue: 0x76 / 255)
    static let accent = Color(red: 0x1f / 255, green: 0x6b / 255, blue: 0x5c / 255)
    static let deep = Color(red: 0x0f / 255, green: 0x42 / 255, blue: 0x39 / 255)
    static let ground = Color(red: 0x14 / 255, green: 0x19 / 255, blue: 0x17 / 255)
    static let warning = Color(red: 0.89, green: 0.33, blue: 0.29)

    /// The deep green field the widgets, the Live Activity and the launch screen share.
    static var field: LinearGradient {
        LinearGradient(colors: [Color(red: 0.07, green: 0.27, blue: 0.23), Color(red: 0.03, green: 0.13, blue: 0.11)],
                       startPoint: .topLeading, endPoint: .bottomTrailing)
    }
}

enum ArabicText {
    static let digits = Locale(identifier: "ar-KW@numbers=latn")

    static func clock(_ date: Date) -> String {
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = ScheduleShared.kuwait
        f.dateFormat = "HH:mm"
        return f.string(from: date)
    }

    /// «اليوم 10:00» · «غداً 08:00» · «الأحد 08:00», on Kuwait's calendar.
    static func when(_ date: Date, now: Date = Date()) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: date)).day ?? 0
        let names = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
        let prefix: String
        switch days {
        case 0: prefix = "اليوم"
        case 1: prefix = "غداً"
        default: prefix = names[(cal.component(.weekday, from: date) - 1) % 7]
        }
        return "\(prefix) \(clock(date))"
    }

    static func lectures(_ n: Int) -> String {
        switch n {
        case 0: return "لا محاضرات"
        case 1: return "محاضرة واحدة"
        case 2: return "محاضرتان"
        case 3...10: return "\(n) محاضرات"
        default: return "\(n) محاضرة"
        }
    }

    static func conflicts(_ n: Int) -> String {
        switch n {
        case 0: return "لا تعارضات حرجة"
        case 1: return "تعارض حرج واحد"
        case 2: return "تعارضان حرجان"
        case 3...10: return "\(n) تعارضات حرجة"
        default: return "\(n) تعارضاً حرجاً"
        }
    }
}

// MARK: - Live Activity for the next lecture

#if canImport(ActivityKit) && os(iOS)
@available(iOS 16.1, *)
struct NextLectureAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var courseName: String
        var courseCode: String
        var room: String
        var instructor: String
        var start: Date
        var end: Date
        /// How many lectures come after this one today.
        var after: Int
    }
    var termName: String
}
#endif
