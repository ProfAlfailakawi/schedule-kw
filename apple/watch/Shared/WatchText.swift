import Foundation

// MARK: - The watch's words (القرار الأكاديمي)
//
// Arabic first, with English. Short, plain lines for a glance; Arabic plurals counted properly; clock
// times in Latin digits, as the web and the iPhone app write them. Another app keeps the shape of this
// file and changes its nouns (its "lectures") and its name.

struct WatchText {
    let arabic: Bool

    /// The standard states and shared lines (apple/WatchKit): this app only supplies its name and its nouns.
    var kit: WatchKitWords {
        WatchKitWords(arabic: arabic, appName: appName, nothingToday: noLectures, nothingShort: noneShort, dayDone: dayDone, holiday: weekend)
    }

    /// The words of the language the watch app runs in (its bundle's preferred localization; Arabic by default).
    static var current: WatchText {
        WatchText(arabic: (Bundle.main.preferredLocalizations.first ?? "ar").hasPrefix("ar"))
    }

    /// The app's name in this language: Arabic «القرار الأكاديمي»; the English UI keeps its English name.
    var appName: String { arabic ? "القرار الأكاديمي" : "SCHEDULE" }

    // States
    var today: String { kit.today }
    var next: String { arabic ? "التالية" : "Next" }
    var running: String { arabic ? "الجارية الآن" : "Now" }
    var noLectures: String { arabic ? "لا محاضرات اليوم" : "No lectures today" }
    var weekend: String { arabic ? "عطلة نهاية الأسبوع" : "It's the weekend" }
    var dayDone: String { arabic ? "انتهت محاضرات اليوم" : "Today's lectures are over" }
    var signIn: String { kit.signIn }
    var waiting: String { kit.waiting }
    var waitingDetail: String { kit.waitingDetail }
    var stale: String { kit.stale }
    var staleDetail: String { kit.staleDetail }
    var partial: String { kit.partial }
    var partialDetail: String { kit.partialDetail }
    var changes: String { arabic ? "تغييرات الجدول" : "Schedule changes" }
    var changedMark: String { arabic ? "تغيّرت" : "Changed" }
    var noneShort: String { arabic ? "لا محاضرات" : "No lectures" }
    var openPhoneShort: String { kit.openPhoneShort }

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
    func lastUpdate(_ when: String) -> String { kit.lastUpdate(when) }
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
    func when(_ date: Date, now: Date, zone: TimeZone) -> String { kit.when(date, now: now, zone: zone) }

    /// A span for VoiceOver: «25 دقيقة» · «ساعتان و10 دقائق» · "1 hour 5 minutes" (rounded up to the minute).
    func duration(_ seconds: TimeInterval) -> String { kit.duration(seconds) }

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
