import Foundation

// MARK: - Notifications and search (pure)

enum NotificationLogic {
    /// The key a read mark is kept under — the same rule as the web (`seenKey`):
    /// the id within its term, with the planning-term prefix removed.
    static func seenKey(_ item: NotificationItem) -> String {
        var id = item.id
        if let r = id.range(of: #"^term-\d+:"#, options: .regularExpression) { id.removeSubrange(r) }
        if let t = item.termId, t > 0 { return "\(t):\(id)" }
        return id
    }

    static func isSeen(_ item: NotificationItem, seen: Set<String>) -> Bool { seen.contains(seenKey(item)) }

    static func unreadCount(_ items: [NotificationItem], seen: Set<String>) -> Int {
        items.filter { !isSeen($0, seen: seen) }.count
    }

    static func toneRank(_ tone: String?) -> Int {
        switch tone { case "alert": return 0; case "action": return 1; case "waiting": return 2; default: return 3 }
    }

    static func toneLabel(_ tone: String?) -> String {
        switch tone { case "alert": return "تنبيه"; case "action": return "يحتاج إجراءً"; case "waiting": return "بانتظار"; case "done": return "تمّ"; default: return "" }
    }

    /// Sort as the web does: by tone, then newest first.
    static func sorted(_ items: [NotificationItem]) -> [NotificationItem] {
        items.enumerated().sorted { a, b in
            let ra = toneRank(a.element.tone), rb = toneRank(b.element.tone)
            if ra != rb { return ra < rb }
            let ta = a.element.at ?? "", tb = b.element.at ?? ""
            if ta != tb { return ta > tb }
            return a.offset < b.offset
        }.map(\.element)
    }
}

enum SearchLogic {
    /// The web searches from two characters.
    static let minimumLength = 2
    static func isSearchable(_ q: String) -> Bool { q.trimmingCharacters(in: .whitespacesAndNewlines).count >= minimumLength }

    /// Where a hit leads: the web destination that shows it.
    static func destination(kind: String?) -> String {
        switch kind {
        case "schedule", "room", "course", "instructor": return "schedules"
        default: return "schedules"
        }
    }
}
