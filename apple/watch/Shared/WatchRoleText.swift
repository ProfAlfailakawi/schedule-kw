import Foundation

// MARK: - The words of the role pages, and the one number each role's watch face shows
//
// Every string that can appear on the wrist for a role is in this file or in WatchText.swift: fixed words,
// counts, clock times and days. Never a name, a department, a college, a phone, an address or an amount.

extension WatchText {
    // MARK: Every role

    var tomorrowTitle: String { arabic ? "غداً" : "Tomorrow" }
    func firstTomorrow(_ clock: String) -> String { arabic ? "أول محاضرة غداً \(clock)" : "First lecture tomorrow \(clock)" }
    var noneTomorrow: String { arabic ? "لا محاضرات غداً" : "No lectures tomorrow" }
    var weekendTomorrow: String { arabic ? "غداً عطلة" : "Tomorrow is a day off" }
    /// Tomorrow's first lecture has not reached the watch (or only an older day's did).
    var tomorrowUnknown: String { arabic ? "لم يصل جدول الغد بعد" : "Tomorrow's schedule hasn't arrived" }

    var callTitle: String { arabic ? "نداء قبل المحاضرة" : "Call before a lecture" }
    /// «قبلها بـ 10 دقائق» / "10 min before".
    func callBefore(_ minutes: Int) -> String {
        if arabic { return minutes <= 10 ? "قبلها بـ \(minutes) دقائق" : "قبلها بـ \(minutes) دقيقة" }
        return "\(minutes) min before"
    }

    var openNextTitle: String { arabic ? "افتح المحاضرة القادمة" : "Open the next lecture" }
    var openNextPhrase: String { arabic ? "محاضرتي القادمة" : "My next lecture" }

    // MARK: Chair (رئيس لجنة الجدول)

    var approvalTitle: String { arabic ? "الاعتماد" : "Approval" }
    /// «تسليم الجدول: 3 أيام» · «اليوم» · «غداً» · «يومان».
    func deadlineLine(days: Int) -> String {
        if days < 0 { return pastDeadline }
        let when: String
        switch days {
        case 0: when = arabic ? "اليوم" : "today"
        case 1: when = arabic ? "غداً" : "tomorrow"
        default:
            if arabic { when = days == 2 ? "يومان" : (days <= 10 ? "\(days) أيام" : "\(days) يوماً") } else { when = "\(days) days" }
        }
        return arabic ? "تسليم الجدول: \(when)" : "Schedule due: \(when)"
    }
    var pastDeadline: String { arabic ? "انتهى موعد التسليم" : "The delivery date has passed" }
    var deliverySchedule: String { arabic ? "تسليم الجدول" : "Schedule due" }

    func stationName(_ i: Int) -> String {
        let ar = ["اللجنة", "رئيس القسم", "التسجيل", "الاعتماد"]
        let en = ["Committee", "Head", "Registrar", "Approved"]
        let list = arabic ? ar : en
        return list[min(max(i, 0), list.count - 1)]
    }
    /// The words under the approval track.
    func trackLine(_ t: WatchExtras.Track) -> String {
        switch t.outcome {
        case .back: return arabic ? "أُعيد بملاحظات" : "Returned with notes"
        case .done: return arabic ? "تم الاعتماد" : "Approved"
        case .inProgress: return arabic ? "عند: \(stationName(t.station))" : "With: \(stationName(t.station))"
        case .idle: return arabic ? "لم يبدأ مسار الاعتماد" : "The approval hasn't started"
        }
    }
    func notesArrived(_ n: Int) -> String { arabic ? "ملاحظات وصلت: \(n)" : "Notes arrived: \(n)" }
    func swapsWaiting(_ n: Int) -> String { arabic ? "مبادلات قاعات تنتظر: \(n)" : "Hall swaps waiting: \(n)" }

    // MARK: Head (رئيس القسم)

    var signatureTitle: String { arabic ? "التوقيع" : "Signature" }
    func waitingForYou(_ n: Int) -> String { kit.waitingCount(n) }
    var nothingWaits: String { arabic ? "لا شيء ينتظرك" : "Nothing waits for you" }
    func toSignLine(_ n: Int) -> String { arabic ? "جدول للتوقيع: \(n)" : "To sign: \(n)" }
    func additionsLine(_ n: Int) -> String { arabic ? "إضافات للإقرار: \(n)" : "Additions to confirm: \(n)" }

    // MARK: Registrars

    var deliveryTitle: String { arabic ? "التسليم" : "Delivery" }
    /// «سلّم 14 من 22».
    func deliveredLine(_ done: Int, of total: Int) -> String { arabic ? "سلّم \(kit.group(done, of: total))" : "Delivered \(kit.group(done, of: total))" }
    func lateLine(_ n: Int) -> String { arabic ? "متأخر: \(n)" : "Late: \(n)" }
    func extensionsLine(_ n: Int) -> String { arabic ? "طلبات تمديد: \(n)" : "Extension requests: \(n)" }
    func reviewLine(_ n: Int) -> String { arabic ? "بانتظار المراجعة: \(n)" : "Waiting for review: \(n)" }

    // MARK: Deans

    var acceptanceTitle: String { arabic ? "القبول" : "Acceptance" }
    /// «مقبول 8 من 12».
    func acceptedLine(_ done: Int, of total: Int) -> String { arabic ? "مقبول \(kit.group(done, of: total))" : "Accepted \(kit.group(done, of: total))" }
    func lateDepartments(_ n: Int) -> String {
        if n <= 0 { return arabic ? "لا أقسام متأخرة" : "No late departments" }
        if arabic { return n == 1 ? "قسم متأخر واحد" : (n == 2 ? "قسمان متأخران" : (n <= 10 ? "\(n) أقسام متأخرة" : "\(n) قسماً متأخراً")) }
        return n == 1 ? "1 late department" : "\(n) late departments"
    }

    var roleFaceName: String { arabic ? "دوري" : "My role" }
    var roleFaceDescription: String {
        arabic ? "الرقم الذي ينتظرك في عملك: التسليم أو التوقيع أو القبول." : "The one number waiting for you at work: delivery, signature or acceptance."
    }
}

// MARK: The one number a role's face shows

struct WatchRoleGlance: Equatable {
    /// «3» · «اليوم» · «14/22».
    var big: String
    /// «تسليم الجدول» · «ينتظر توقيعك» · «سلّم» · «مقبول».
    var caption: String
    /// The whole thing on one line: «تسليم الجدول: 3 أيام».
    var line: String
    var tone: WatchTone?
}

extension WatchText {
    /// What the role's face says at `now`; nil when the iPhone has not read the numbers, or the reading is too old to count on.
    func roleGlance(_ x: WatchExtras, now: Date) -> WatchRoleGlance? {
        guard let role = x.role, let read = x.roleRead,
              now.timeIntervalSince(read) <= WatchKitFreshness.counterTrustFor else { return nil }
        switch role {
        case .chair:
            guard let day = x.deadlineDay else { return nil }
            let days = WatchRoleBuilder.daysLeft(to: day, now: now)
            let end = WatchRoleBuilder.calendar.date(byAdding: .day, value: 1, to: day) ?? day
            let big: String
            switch days {
            case ..<0: big = arabic ? "انتهى" : "Over"
            case 0: big = arabic ? "اليوم" : "Today"
            case 1: big = arabic ? "غداً" : "Tmrw"
            default: big = String(days)
            }
            return WatchRoleGlance(big: big, caption: deliverySchedule, line: deadlineLine(days: days),
                                   tone: WatchDeadline.tone(deadline: end, now: now))
        case .head:
            guard let n = x.waiting else { return nil }
            return WatchRoleGlance(big: String(n), caption: arabic ? "ينتظر توقيعك" : "Waiting", line: arabic ? "ينتظر توقيعك: \(n)" : "Waiting for your signature: \(n)", tone: nil)
        case .registrar:
            guard let d = x.delivered, let t = x.total, t > 0 else { return nil }
            return WatchRoleGlance(big: "\(d)/\(t)", caption: arabic ? "سلّم" : "Delivered", line: deliveredLine(d, of: t), tone: nil)
        case .dean:
            guard let a = x.accepted, let t = x.total, t > 0 else { return nil }
            return WatchRoleGlance(big: "\(a)/\(t)", caption: arabic ? "مقبول" : "Accepted", line: acceptedLine(a, of: t), tone: nil)
        case .advisor:
            return nil
        }
    }
}
