import Foundation

// MARK: - The watch's words (القرار الأكاديمي)
//
// Arabic first, with English. Short, plain lines for a glance; Arabic plurals counted properly; clock
// times in Latin digits, as the web and the iPhone app write them. Another app keeps the shape of this
// file and changes its nouns (its "lectures") and its name.

struct WatchText {
    let arabic: Bool

    /// The words of the language the watch app runs in (its bundle's preferred localization; Arabic by default).
    static var current: WatchText {
        WatchText(arabic: (Bundle.main.preferredLocalizations.first ?? "ar").hasPrefix("ar"))
    }

    /// The app's name in this language: Arabic «القرار الأكاديمي»; the English UI keeps its English name.
    var appName: String { arabic ? "القرار الأكاديمي" : "SCHEDULE" }

    // States
    var today: String { arabic ? "اليوم" : "Today" }
    var next: String { arabic ? "التالية" : "Next" }
    var running: String { arabic ? "الجارية الآن" : "Now" }
    var noLectures: String { arabic ? "لا محاضرات اليوم" : "No lectures today" }
    var weekend: String { arabic ? "عطلة نهاية الأسبوع" : "It's the weekend" }
    var dayDone: String { arabic ? "انتهت محاضرات اليوم" : "Today's lectures are over" }
    var signIn: String { arabic ? "سجّل الدخول من تطبيق الآيفون" : "Sign in on the iPhone app" }
    var waiting: String { arabic ? "افتح \(appName) على الآيفون" : "Open \(appName) on your iPhone" }
    var waitingDetail: String { arabic ? "يصل جدولك إلى الساعة بعد أول فتح." : "Your schedule comes over after you open it once." }
    var stale: String { arabic ? "لم يصل جدول اليوم بعد" : "Today's schedule hasn't arrived" }
    var staleDetail: String { arabic ? "افتح \(appName) على الآيفون ليصل." : "Open \(appName) on your iPhone to bring it over." }
    var partial: String { arabic ? "بقية اليوم على الآيفون" : "The rest of today is on your iPhone" }
    var partialDetail: String { arabic ? "افتح \(appName) على الآيفون لتصل." : "Open \(appName) on your iPhone to bring it over." }
    var changes: String { arabic ? "تغييرات الجدول" : "Schedule changes" }
    var changedMark: String { arabic ? "تغيّرت" : "Changed" }
    var noneShort: String { arabic ? "لا محاضرات" : "No lectures" }
    var openPhoneShort: String { arabic ? "افتح الآيفون" : "Open iPhone" }

    // Widget gallery
    var nextName: String { arabic ? "المحاضرة التالية" : "Next lecture" }
    var nextDescription: String { arabic ? "وقت محاضرتك التالية وقاعتها." : "When and where your next lecture is." }
    var dayName: String { arabic ? "يومي" : "My day" }
    var dayDescription: String {
        arabic ? "محاضرتك التالية بعدٍّ تنازلي، ترتفع في المجموعة الذكية كلما اقترب موعدها."
               : "Your next lecture with a countdown, raised in the Smart Stack as it nears."
    }

    func until(_ clock: String) -> String { arabic ? "حتى \(clock)" : "Until \(clock)" }
    func starts(_ when: String) -> String { arabic ? "تبدأ \(when)" : "Starts \(when)" }
    func lastUpdate(_ when: String) -> String { arabic ? "آخر تحديث \(when)" : "Updated \(when)" }
    func after(_ n: Int) -> String { arabic ? "وبعدها \(lectures(n))" : "\(lectures(n)) after" }

    /// «محاضرة واحدة» · «محاضرتان» · «3 محاضرات» · «11 محاضرة».
    func lectures(_ n: Int) -> String {
        if arabic {
            switch n {
            case ...0: return "لا محاضرات"
            case 1: return "محاضرة واحدة"
            case 2: return "محاضرتان"
            case 3...10: return "\(n) محاضرات"
            default: return "\(n) محاضرة"
            }
        }
        switch n {
        case ...0: return "No lectures"
        case 1: return "1 lecture"
        default: return "\(n) lectures"
        }
    }

    /// «اليوم 10:00» · «أمس 21:40» · «غداً 08:00» · «الأحد 21:40», on the day's own calendar.
    func when(_ date: Date, now: Date, zone: TimeZone) -> String {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = zone
        let days = cal.dateComponents([.day], from: cal.startOfDay(for: now), to: cal.startOfDay(for: date)).day ?? 0
        let f = DateFormatter()
        f.locale = Locale(identifier: "en_US_POSIX")
        f.timeZone = zone
        f.dateFormat = "HH:mm"
        let clock = f.string(from: date)
        let prefix: String
        switch days {
        case 0: prefix = today
        case -1: prefix = arabic ? "أمس" : "Yesterday"
        case 1: prefix = arabic ? "غداً" : "Tomorrow"
        default:
            let weekday = cal.component(.weekday, from: date) - 1
            let ar = ["الأحد", "الاثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"]
            let en = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"]
            prefix = (arabic ? ar : en)[((weekday % 7) + 7) % 7]
        }
        return "\(prefix) \(clock)"
    }

    /// A span for VoiceOver: «25 دقيقة» · «ساعتان و10 دقائق» · "1 hour 5 minutes" (rounded up to the minute).
    func duration(_ seconds: TimeInterval) -> String {
        let minutes = Int((max(seconds, 0) / 60).rounded(.up))
        let h = minutes / 60, m = minutes % 60
        if arabic {
            func hours(_ n: Int) -> String {
                switch n { case 1: return "ساعة واحدة"; case 2: return "ساعتان"; case 3...10: return "\(n) ساعات"; default: return "\(n) ساعة" }
            }
            func mins(_ n: Int) -> String {
                switch n { case ...0: return "أقل من دقيقة"; case 1: return "دقيقة واحدة"; case 2: return "دقيقتان"; case 3...10: return "\(n) دقائق"; default: return "\(n) دقيقة" }
            }
            if h == 0 { return mins(m) }
            return m == 0 ? hours(h) : "\(hours(h)) و\(mins(m))"
        }
        func hours(_ n: Int) -> String { n == 1 ? "1 hour" : "\(n) hours" }
        func mins(_ n: Int) -> String { n <= 0 ? "less than a minute" : (n == 1 ? "1 minute" : "\(n) minutes") }
        if h == 0 { return mins(m) }
        return m == 0 ? hours(h) : "\(hours(h)) \(mins(m))"
    }

    /// What VoiceOver says for the item the watch shows first.
    func focusLabel(_ f: WatchFocus, at now: Date, clock: (Date) -> String) -> String {
        let place = f.item.place.isEmpty ? "" : (arabic ? "، \(f.item.place)" : ", \(f.item.place)")
        if f.running {
            let left = duration(f.remaining(at: now))
            return arabic ? "الجارية الآن: \(f.item.name)\(place)، تنتهي الساعة \(clock(f.item.end)) بعد \(left)."
                          : "Now: \(f.item.name)\(place), ends at \(clock(f.item.end)), in \(left)."
        }
        let wait = duration(f.remaining(at: now))
        return arabic ? "التالية: \(f.item.name)\(place)، تبدأ الساعة \(clock(f.item.start)) بعد \(wait)."
                      : "Next: \(f.item.name)\(place), starts at \(clock(f.item.start)), in \(wait)."
    }

    /// What VoiceOver says for a complication or the Smart Stack card. Clock times only: a widget is redrawn
    /// at its timeline entries, not every minute, so «in 25 minutes» would be wrong by the time it is read.
    func glanceLabel(_ f: WatchFocus, clock: (Date) -> String) -> String {
        let place = f.item.place.isEmpty ? "" : (arabic ? "، \(f.item.place)" : ", \(f.item.place)")
        if f.running {
            return arabic ? "الجارية الآن: \(f.item.name)\(place)، تنتهي الساعة \(clock(f.item.end))."
                          : "Now: \(f.item.name)\(place), ends at \(clock(f.item.end))."
        }
        return arabic ? "التالية: \(f.item.name)\(place)، تبدأ الساعة \(clock(f.item.start))."
                      : "Next: \(f.item.name)\(place), starts at \(clock(f.item.start))."
    }

    /// What VoiceOver says for a widget showing an old reading: what is missing and when the iPhone last read it.
    func staleGlanceLabel(_ headline: String, readAt: Date, now: Date, zone: TimeZone) -> String {
        "\(headline). \(lastUpdate(when(readAt, now: now, zone: zone)))."
    }

    /// What VoiceOver says for one row of the day.
    func rowLabel(_ item: WatchItem, phase: WatchItem.Phase, changed: Bool, clock: (Date) -> String) -> String {
        let state: String
        switch phase {
        case .done: state = arabic ? "انتهت" : "finished"
        case .running: state = arabic ? "جارية الآن" : "in progress"
        case .upcoming: state = arabic ? "قادمة" : "coming up"
        }
        var parts = [arabic ? "من \(clock(item.start)) إلى \(clock(item.end))" : "\(clock(item.start)) to \(clock(item.end))", item.name]
        if !item.place.isEmpty { parts.append(item.place) }
        parts.append(state)
        if changed { parts.append(arabic ? "تغيّرت اليوم" : "changed today") }
        return parts.joined(separator: arabic ? "، " : ", ")
    }

    /// The «تغييرات الجدول» chip for VoiceOver.
    func changesLabel(badge: Int?) -> String {
        guard let n = badge, n > 0 else { return arabic ? "تغيّر جدول اليوم" : "Today's schedule changed" }
        return arabic ? "تغييرات الجدول: \(n) بانتظارك" : "Schedule changes: \(n) waiting for you"
    }
}
