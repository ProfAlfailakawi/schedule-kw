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

    /// The web's three groups (NotificationCenter.tsx GROUPS), in its order. Empty groups are dropped.
    struct Group: Identifiable, Equatable {
        let id: String
        let label: String
        let items: [NotificationItem]
    }

    static func groups(_ items: [NotificationItem]) -> [Group] {
        let sortedItems = sorted(items)
        let shape: [(String, String, Set<String>)] = [
            ("mine", "مطلوبٌ منك", ["alert", "action"]),
            ("others", "بانتظار غيرك", ["waiting"]),
            ("done", "تمّ", ["done"]),
        ]
        return shape.compactMap { id, label, tones in
            let rows = sortedItems.filter { tones.contains($0.tone ?? "") }
            return rows.isEmpty ? nil : Group(id: id, label: label, items: rows)
        }
    }

    /// The panel's summary line, as the web says it: «٣ أمور تنتظرك» / «لا شيء مطلوبٌ منك الآن».
    static func mineSummary(_ items: [NotificationItem]) -> String {
        let mine = items.filter { $0.tone == "alert" || $0.tone == "action" }.count
        guard mine > 0 else { return "لا شيء مطلوبٌ منك الآن" }
        return "\(ArabicCount.countOf(mine, ArabicCount.matter)) \(ArabicCount.form(mine, ArabicCount.waitsYouVerb))"
    }

    /// «الآن» · «قبل دقيقة» · «قبل ٥ دقائق» · «قبل ساعتين» · then the day and month — the web's `when`.
    /// A time without an offset is read as Kuwait time; the date is the Kuwait calendar day.
    static func relativeTime(_ iso: String?, now: Date = Date()) -> String {
        guard let iso, let date = parseInstant(iso) else { return "" }
        let minutes = Int((now.timeIntervalSince(date) / 60).rounded())
        if minutes < 1 { return "الآن" }
        if minutes < 60 {
            return minutes == 1 ? "قبل دقيقة" : minutes == 2 ? "قبل دقيقتين" : "قبل \(ArabicCount.countOf(minutes, ArabicCount.minute))"
        }
        let hours = Int((Double(minutes) / 60).rounded())
        if hours < 24 {
            return hours == 1 ? "قبل ساعة" : hours == 2 ? "قبل ساعتين" : "قبل \(ArabicCount.countOf(hours, ArabicCount.hour))"
        }
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian)
        f.locale = Locale(identifier: "ar_KW@numbers=latn")
        f.timeZone = TimeZoneKuwait.zone
        f.dateFormat = "d MMMM"
        return f.string(from: date)
    }

    static func parseInstant(_ raw: String) -> Date? {
        let s = raw.trimmingCharacters(in: .whitespaces)
        let iso = ISO8601DateFormatter()
        iso.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = iso.date(from: s) { return d }
        iso.formatOptions = [.withInternetDateTime]
        if let d = iso.date(from: s) { return d }
        let f = DateFormatter()
        f.calendar = Calendar(identifier: .gregorian); f.locale = Locale(identifier: "en_US_POSIX"); f.timeZone = TimeZoneKuwait.zone
        for format in ["yyyy-MM-dd'T'HH:mm:ss.SSS", "yyyy-MM-dd'T'HH:mm:ss", "yyyy-MM-dd HH:mm:ss", "yyyy-MM-dd'T'HH:mm", "yyyy-MM-dd"] {
            f.dateFormat = format
            if let d = f.date(from: s) { return d }
        }
        return nil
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

// MARK: - Arabic counting (src/utils/arabicCount.ts, the forms these screens use)

enum ArabicCount {
    struct Noun: Equatable { let one: String; let two: String; let few: String; let many: String }
    static let matter = Noun(one: "أمر", two: "أمران", few: "أمور", many: "أمراً")
    static let waitsYouVerb = Noun(one: "ينتظرك", two: "ينتظرانك", few: "تنتظرك", many: "تنتظرك")
    static let minute = Noun(one: "دقيقة", two: "دقيقتين", few: "دقائق", many: "دقيقة")   // oblique: «قبل دقيقتين»
    static let hour = Noun(one: "ساعة", two: "ساعتين", few: "ساعات", many: "ساعة")
    static let week = Noun(one: "أسبوع", two: "أسبوعان", few: "أسابيع", many: "أسبوعاً")
    static let term = Noun(one: "فصل", two: "فصلان", few: "فصول", many: "فصلاً")
    static let lecture = Noun(one: "محاضرة", two: "محاضرتان", few: "محاضرات", many: "محاضرة")

    /// The noun alone, agreeing with the count.
    static func form(_ n: Int, _ noun: Noun) -> String {
        let n = max(0, n)
        if n == 0 { return noun.few }
        if n == 1 { return noun.one }
        if n == 2 { return noun.two }
        let rest = n % 100
        if rest == 0 || rest == 1 || rest == 2 { return noun.one }
        if rest >= 3 && rest <= 10 { return noun.few }
        return noun.many
    }

    /// «أمر واحد» · «أمران» · «٣ أمور» · «١١ أمراً» (Latin digits, as the app writes them).
    static func countOf(_ n: Int, _ noun: Noun) -> String {
        let n = max(0, n)
        if n == 0 { return "لا \(noun.few)" }
        if n == 1 { return "\(noun.one) \(noun.one.hasSuffix("ة") ? "واحدة" : "واحد")" }
        if n == 2 { return noun.two }
        return "\(n) \(form(n, noun))"
    }
}

// MARK: - Handing a destination to the web page with what it should open on

enum WebHandoff {
    /// The JSON literal of a string, safe inside a script.
    static func literal(_ s: String) -> String {
        let data = (try? JSONSerialization.data(withJSONObject: [s])) ?? Data("[\"\"]".utf8)
        return String(String(decoding: data, as: UTF8.self).dropFirst().dropLast())
    }

    /// The web timetable's own quick search, seeded the way the home page's «الحرم الحي» does it
    /// (src/utils/actualDemandHandoff.ts `seedScheduleQuickSearch`): read once when the timetable mounts,
    /// or applied at once through its focus event when it is already on screen.
    static func timetableSearch(_ query: String) -> String? {
        let q = query.trimmingCharacters(in: .whitespacesAndNewlines)
        guard !q.isEmpty else { return nil }
        let v = literal(q)
        return "(function(q){try{if(document.querySelector('.schedule-quick-search')){window.dispatchEvent(new CustomEvent('schedule:focus-course',{detail:{code:q}}));}else{sessionStorage.setItem('schedule.focusCourse',q);}}catch(e){}})(\(v));"
    }

    /// A notification knows its department (and term): the screen it opens takes it once and opens on it —
    /// the web's `writeNotifyFocus` (src/utils/notifyFocus.ts), same key and shape. nil when there is nothing to focus.
    static func notifyFocus(_ item: NotificationItem, now: Date = Date()) -> String? {
        let college = item.collegeId ?? 0
        let panel = item.panel == "deadlines" ? "deadlines" : nil
        guard college > 0 || panel != nil else { return nil }
        var focus: [String: Any] = [
            "collegeId": college, "sectionId": item.sectionId ?? 0, "termId": item.termId ?? 0,
            "at": Int64((now.timeIntervalSince1970 * 1000).rounded()),
        ]
        if let view = item.view, !view.isEmpty { focus["view"] = view }
        if let panel { focus["panel"] = panel }
        guard let data = try? JSONSerialization.data(withJSONObject: focus, options: [.sortedKeys]) else { return nil }
        let json = literal(String(decoding: data, as: UTF8.self))
        return "(function(v){try{sessionStorage.setItem('schedule:notify-focus',v);}catch(e){}})(\(json));"
    }
}
