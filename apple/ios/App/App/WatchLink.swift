import Foundation

// MARK: - The Apple Watch: the same reading of the day the widgets show
//
// What crosses: a `WatchSnapshot` built from the stored briefing (today's lectures: course, code, hall and
// times; no instructor, no account, no cookie, no secret) and the «تغييرات الجدول» count the menu shows.
// How it crosses:
//   • the application context: the latest state, kept by the system and handed to the watch app when it
//     next runs (only the newest one is ever delivered);
//   • a complication transfer, only when what the watch's complications would show right now has changed
//     (the first reading of the day, a lecture that moved): it wakes the watch app in the background so
//     the face moves without opening anything. The system allows a limited number of these a day;
//   • an answer to the watch app's own request when it opens, built from the same stored reading.
// The watch makes no network calls. The sending itself (the three paths, the sixty-item cap, the quarter-hour rule)
// is the shared kit's `WatchKitPhoneLink`; this file only decides what SCHEDULE says. See apple/watch/README.md.
//
// By role: the account the page reads says which of the web's roles this is. Chairs, heads, registrars and deans also get
// the few numbers of their own work (days to deliver, files waiting, delivered, accepted), read from the approvals inbox the
// app already reads for its Lock Screen cards, reduced to counts and dates here; and every role gets the first lecture of
// tomorrow from the home reading. A hall is sent only to a role on the short list of staff roles (see `WatchRoles`): the
// owner's rule is that a professor-type role never sees one, and a role the list does not know gets none.

@MainActor
final class WatchLink: NSObject {
    static let shared = WatchLink()

    private static let ledgerKey = "watchChangeLedger"
    private static let badgeKey = "watchChangesBadge"
    /// Set only by `signedOut()` (from `Companion.forget()`), cleared by the next stored reading.
    private static let forgottenKey = "watchAccountForgotten"
    private static let roleKey = "watchRoleID"
    private static let readingKey = "watchRoleReading"
    private static let swapsKey = "watchHallSwaps"
    private static let tomorrowKey = "watchTomorrow"
    private static let pagesKey = "watchRolePages"

    /// What changed in today's lectures between the readings of the day (moved, added, removed).
    private var ledger: WatchChangeLedger
    /// The «تغييرات الجدول» count from the menu; nil when this role has no such screen.
    private var badge: Int?
    /// The web's role id of the signed-in account (from the page's own account key); nil until the first reading.
    private var roleID: String?
    /// False for the demo and for administrators: they have no cycle of their own, so no role pages (they keep their lectures).
    private var rolePages = true
    /// The role's numbers as the approvals inbox last said them (counts and dates only).
    private var reading: WatchRoleReading?
    /// The menu's dot on «الجدول» (hall swaps waiting); nil when this role has no such screen.
    private var swaps: Int?
    /// The first lecture of tomorrow, with the Kuwait day it was read on.
    private var tomorrow: (day: String, value: WatchTomorrow)?
    private var roleBusy = false
    private var lastRoleRead = Date.distantPast
    /// Bumped on sign-out: an inbox answer that started before is dropped.
    private var generation = 0

    private override init() {
        let defaults = UserDefaults.standard
        ledger = defaults.data(forKey: Self.ledgerKey).flatMap { try? JSONDecoder().decode(WatchChangeLedger.self, from: $0) }
            ?? WatchChangeLedger()
        badge = defaults.object(forKey: Self.badgeKey) as? Int
        roleID = defaults.string(forKey: Self.roleKey)
        rolePages = defaults.object(forKey: Self.pagesKey) as? Bool ?? true
        reading = defaults.data(forKey: Self.readingKey).flatMap { try? JSONDecoder().decode(WatchRoleReading.self, from: $0) }
        swaps = defaults.object(forKey: Self.swapsKey) as? Int
        if let data = defaults.data(forKey: Self.tomorrowKey),
           let kept = try? JSONDecoder().decode(StoredTomorrow.self, from: data) { tomorrow = (kept.day, kept.value) }
        super.init()
        WatchKitPhoneLink.shared.source = { [unowned self] now in self.snapshot(at: now) }
    }

    /// At launch, before anything else: the app may have been started in the background only to answer the watch.
    func activate() {
        WatchKitPhoneLink.shared.activate()
    }

    // MARK: What the app tells it

    /// The companion stored a new reading of the day.
    func briefingStored(_ b: Briefing) {
        UserDefaults.standard.removeObject(forKey: Self.forgottenKey)
        ledger.absorb(Self.items(of: b), day: WatchSnapshot.dayKey(b.updatedAt, zone: ScheduleShared.kuwait))
        if let data = try? JSONEncoder().encode(ledger) { UserDefaults.standard.set(data, forKey: Self.ledgerKey) }
        schedulePush()
        refreshRole()
    }

    /// Who this reading belongs to: the page's own account key (`<user id>:<role>:<seat>`). Only the role is kept.
    func identity(account: String) {
        let id = WatchRoles.roleID(fromAccount: account)
        guard id != roleID else { return }
        roleID = id
        reading = nil
        UserDefaults.standard.removeObject(forKey: Self.readingKey)
        if let id { UserDefaults.standard.set(id, forKey: Self.roleKey) } else { UserDefaults.standard.removeObject(forKey: Self.roleKey) }
    }

    /// The home reading's «tomorrow» (a first time, a day off, or none): a time only, never a name or a hall.
    func tomorrowRead(_ raw: [String: Any]?, at now: Date = Date()) {
        var cal = Calendar(identifier: .gregorian)
        cal.timeZone = ScheduleShared.kuwait
        let value: WatchTomorrow?
        if let raw {
            if (raw["weekend"] as? Bool) == true {
                value = WatchTomorrow(kind: .weekend)
            } else if let parts = (raw["first"] as? String)?.split(separator: ":").compactMap({ Int($0) }), parts.count >= 2,
                      let next = cal.date(byAdding: .day, value: 1, to: cal.startOfDay(for: now)),
                      let at = cal.date(byAdding: .minute, value: parts[0] * 60 + parts[1], to: next) {
                value = WatchTomorrow(kind: .first, first: at)
            } else if (raw["count"] as? Int) == 0 {
                value = WatchTomorrow(kind: .none)
            } else {
                value = nil
            }
        } else {
            value = nil   // a page script that does not carry it: nothing is said about tomorrow
        }
        tomorrow = value.map { (WatchSnapshot.dayKey(now, zone: ScheduleShared.kuwait), $0) }
        if let t = tomorrow, let data = try? JSONEncoder().encode(StoredTomorrow(day: t.day, value: t.value)) {
            UserDefaults.standard.set(data, forKey: Self.tomorrowKey)
        } else {
            UserDefaults.standard.removeObject(forKey: Self.tomorrowKey)
        }
    }

    private struct StoredTomorrow: Codable {
        var day: String
        var value: WatchTomorrow
    }

    /// The menu's dot on «الجدول»: hall swaps waiting for a decision (nil: this role has no such screen).
    func swapsBadge(_ n: Int?) {
        guard n != swaps else { return }
        swaps = n
        if let n { UserDefaults.standard.set(n, forKey: Self.swapsKey) } else { UserDefaults.standard.removeObject(forKey: Self.swapsKey) }
        schedulePush()
    }

    /// The menu's «تغييرات الجدول» count (nil: no such screen for this role).
    func changesBadge(_ n: Int?) {
        guard n != badge else { return }
        badge = n
        if let n { UserDefaults.standard.set(n, forKey: Self.badgeKey) } else { UserDefaults.standard.removeObject(forKey: Self.badgeKey) }
        schedulePush()
        refreshRole(force: true)
    }

    /// Signed out, or another account: nothing of the last person stays on the watch either.
    func signedOut() {
        ledger = WatchChangeLedger()
        badge = nil
        roleID = nil
        rolePages = true
        reading = nil
        swaps = nil
        tomorrow = nil
        generation += 1
        roleBusy = false
        let defaults = UserDefaults.standard
        for key in [Self.ledgerKey, Self.badgeKey, Self.roleKey, Self.readingKey, Self.swapsKey, Self.tomorrowKey, Self.pagesKey] {
            defaults.removeObject(forKey: key)
        }
        defaults.set(true, forKey: Self.forgottenKey)
        schedulePush()
    }

    // MARK: The role's numbers (the approvals inbox, reduced)

    /// The same inbox the Lock Screen cards read, once in ten minutes at most (a minute after the menu's count moves).
    /// Foreground only: it runs where the app already reads, and keeps nothing but counts and dates.
    func refreshRole(force: Bool = false) {
        guard let role = WatchRoles.role(forRoleID: roleID), role != .advisor, ShellModel.shared.signedIn, !roleBusy,
              Date().timeIntervalSince(lastRoleRead) >= (force ? 60 : 10 * 60) else { return }
        roleBusy = true
        lastRoleRead = Date()
        let epoch = generation
        let who = roleID
        Task {
            defer { if epoch == generation { roleBusy = false } }
            await ScheduleNative.me.load()
            guard epoch == generation, let me = ScheduleNative.me.value else { return }
            let own = !(me.user?.IsDemo == true || me.isPower)
            if own != rolePages {
                rolePages = own
                UserDefaults.standard.set(own, forKey: Self.pagesKey)
                schedulePush()
            }
            guard own else { return }
            do {
                let service = ScheduleNative.service
                let terms = try await service.terms()
                guard let term = terms.filter({ $0.AdTermClosed != true }).max(by: { $0.AdTermId < $1.AdTermId })
                        ?? terms.max(by: { $0.AdTermId < $1.AdTermId }) else { return }
                let inbox = try await service.inbox(termId: term.AdTermId)
                // Someone signed out, or another role signed in, while this was on the wire: the answer is dropped.
                guard epoch == generation, who == roleID, ShellModel.shared.signedIn else { return }
                let next = WatchRoleReading(
                    rows: inbox.rows.map(Self.row),
                    termDeadline: (inbox.termDeadline ?? term.AdTermSubmissionDeadline).map { String($0.prefix(10)) },
                    lateTotal: inbox.totals?.late ?? 0, readAt: Date())
                reading = next
                if let data = try? JSONEncoder().encode(next) { UserDefaults.standard.set(data, forKey: Self.readingKey) }
                schedulePush()
            } catch {
                // Offline or refused: the last reading stays, and the watch says how old it is.
            }
        }
    }

    private static func row(_ r: ApprovalInboxRow) -> WatchRoleRow {
        WatchRoleRow(status: r.status, round: r.round ?? 0, deadline: (r.deadline?.effective).map { String($0.prefix(10)) },
                     late: r.late == true, pendingAdditions: r.pendingAdditions ?? 0,
                     hasExtensionRequest: r.extensionRequest != nil, updatedAt: date(r.updatedAt))
    }

    private static func date(_ text: String?) -> Date? {
        guard let text else { return nil }
        let f = ISO8601DateFormatter()
        f.formatOptions = [.withInternetDateTime, .withFractionalSeconds]
        if let d = f.date(from: text) { return d }
        f.formatOptions = [.withInternetDateTime]
        return f.date(from: text)
    }

    // MARK: Building the snapshot

    private static func items(of b: Briefing) -> [WatchItem] {
        b.lectures.map { l in
            WatchItem(id: l.key, source: l.id != 0 ? String(l.id) : l.key, title: l.courseName, code: l.courseCode,
                      place: l.room, start: l.start, end: l.end)
        }
    }

    /// The snapshot for `now`, or nil when there is nothing to say: no reading that can be opened (before the
    /// first unlock after a restart, the keychain is closed) and the app did not forget the account. Only
    /// `Companion.forget()` (through `signedOut()`) makes the watch show «sign in».
    func snapshot(at now: Date) -> WatchSnapshot? {
        let zone = ScheduleShared.kuwait
        let reading = Companion.shared.briefing.map { b -> WatchSnapshot in
            let all = Self.items(of: b)
            let day = WatchSnapshot.dayKey(b.updatedAt, zone: zone)
            let sameDay = ledger.day == day
            // Halls only for a staff role, and the role's own pages only for an account that has them.
            return WatchRoleBuilder.snapshot(
                readAt: b.updatedAt, sentAt: now, zone: zone, term: b.termName, weekend: b.weekend, lectures: all,
                roleID: roleID, rolePages: rolePages, badge: badge, changed: sameDay ? ledger.changedIDs(in: all) : [],
                dropped: sameDay ? ledger.dropped.count : 0, reading: reading, swaps: swaps,
                tomorrow: tomorrow.flatMap { $0.day == day ? $0.value : nil }, now: now)
        }
        return WatchSnapshot.outgoing(reading: reading, forgotten: UserDefaults.standard.bool(forKey: Self.forgottenKey),
                                      at: now, zone: zone)
    }

    // MARK: Sending

    /// Several changes in a row (an account switch is a sign-out and a reading) leave as one.
    private func schedulePush() { WatchKitPhoneLink.shared.schedulePush() }
}
