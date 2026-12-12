import Foundation

// MARK: - When the wrist taps (the rules; the one tap is the kit's `WatchKitHaptic.fire`)
//
// Pure: given the snapshot and the moment, which events are due. The watch app plays them (once each, never at night)
// through the kit's single function. Six moments in all, no others:
//   • «نداء» before a lecture: N minutes before it starts (5, 10 or 15), every role;
//   • «تذكير» when today's lecture moved, appeared or was removed («تغيّر موعد أو قاعة»), every role;
//   • «نداء» when the committee chair's file comes back with notes;
//   • «تم» when it is approved;
//   • «تذكير» when a file arrives for the head's signature;
//   • and the kit's own light tap when the app is on screen and something new arrives (not decided here).

struct WatchEvent: Equatable {
    let id: String
    let kind: WatchHapticKind
    /// A moment on the clock (the call): taps even when the app is on screen. The others arrive with the data; with
    /// the app on screen the kit has already tapped for the arrival, so they are only remembered.
    let timed: Bool
}

enum WatchEvents {
    /// What arrives must be this young to tap: an old reading found later is not news.
    static let freshFor: TimeInterval = 15 * 60

    static func due(_ snapshot: WatchSnapshot?, now: Date, callMinutes: Int) -> [WatchEvent] {
        guard let s = snapshot, s.status == .signedIn, s.isCurrent(at: now) else { return [] }
        var out: [WatchEvent] = []

        // The call before a lecture: one for each start time (two lectures at the same moment make one tap).
        if let start = WatchCalls.dueStart(s, now: now, minutes: callMinutes) {
            out.append(WatchEvent(id: WatchCalls.eventID(start: start), kind: .call, timed: true))
        }

        // What arrives: only a reading that is still young.
        guard now.timeIntervalSince(s.sentAt) <= freshFor else { return out }

        if let id = changeEventID(s, now: now) {
            out.append(WatchEvent(id: id, kind: .reminder, timed: false))
        }
        let x = s.extras
        if x.role == .chair, let t = x.track, !t.event.isEmpty {
            switch t.outcome {
            case .back: out.append(WatchEvent(id: t.event, kind: .call, timed: false))
            case .done: out.append(WatchEvent(id: t.event, kind: .done, timed: false))
            default: break
            }
        }
        if x.role == .head, (x.toSign ?? 0) > 0, !x.signEvent.isEmpty {
            out.append(WatchEvent(id: x.signEvent, kind: .reminder, timed: false))
        }
        return out
    }

    /// One id for today's current set of changes (lectures that moved, appeared or were removed and are not over yet).
    /// A new change makes a new id, the same set arriving again does not.
    static func changeEventID(_ s: WatchSnapshot, now: Date) -> String? {
        let live = s.items(on: now).filter { s.isChanged($0) && $0.end > now }.map(\.id).sorted()
        guard !live.isEmpty || s.dropped > 0 else { return nil }
        return "chg:\(s.dayKey(now)):\(fingerprint(live.joined(separator: ",") + "|\(s.dropped)"))"
    }

    /// A short stable digest (FNV-1a), so an event id stays small however many lectures changed.
    static func fingerprint(_ text: String) -> String {
        var h: UInt64 = 0xcbf29ce484222325
        for b in text.utf8 { h = (h ^ UInt64(b)) &* 0x100000001b3 }
        return String(h, radix: 36)
    }
}

// MARK: The call before a lecture

enum WatchCalls {
    static let options = [5, 10, 15]
    static let standard = 10
    static let defaultsKey = "watch.call.minutes"

    /// Only 5, 10 or 15; anything else is the standard 10.
    static func valid(_ minutes: Int) -> Int { options.contains(minutes) ? minutes : standard }

    /// The next choice when the person taps the setting: 5, then 10, then 15, then 5 again.
    static func cycled(after minutes: Int) -> Int {
        let i = options.firstIndex(of: valid(minutes)) ?? 1
        return options[(i + 1) % options.count]
    }

    /// One id for a start time, whatever the setting says: changing 10 to 5 after the tap never taps again.
    static func eventID(start: Date) -> String { "pre:\(Int(start.timeIntervalSince1970))" }

    /// The start time of the lecture whose call is due: from `minutes` before it starts until it starts.
    static func dueStart(_ s: WatchSnapshot, now: Date, minutes: Int) -> Date? {
        let lead = TimeInterval(valid(minutes) * 60)
        return s.items(on: now).filter { $0.start > now && $0.start.addingTimeInterval(-lead) <= now }.map(\.start).min()
    }

    /// The next moment the watch should wake to make a call: the earliest `start - minutes` still ahead today.
    static func nextWake(_ s: WatchSnapshot?, now: Date, minutes: Int) -> Date? {
        guard let s, s.status == .signedIn, s.isCurrent(at: now) else { return nil }
        let lead = TimeInterval(valid(minutes) * 60)
        return s.items(on: now).map { $0.start.addingTimeInterval(-lead) }.filter { $0 > now }.min()
    }
}

// MARK: What the watch has already handled

/// Event ids already tapped for, or taken in silently because the app was on screen. Small and short-lived.
struct WatchEventMemory: Codable, Equatable {
    var seen: [String: Date] = [:]
    static let cap = 200
    static let keepFor: TimeInterval = 7 * 24 * 3600

    func has(_ id: String) -> Bool { seen[id] != nil }

    mutating func insert(_ id: String, at now: Date) {
        seen[id] = now
        seen = seen.filter { now.timeIntervalSince($0.value) <= Self.keepFor }
        if seen.count > Self.cap {
            let keep = seen.sorted { ($0.value, $0.key) > ($1.value, $1.key) }.prefix(Self.cap)
            seen = Dictionary(uniqueKeysWithValues: keep.map { ($0.key, $0.value) })
        }
    }

    /// The events not handled yet, each remembered as it is taken.
    mutating func take(_ events: [WatchEvent], at now: Date) -> [WatchEvent] {
        var fresh: [WatchEvent] = []
        for e in events where !has(e.id) {
            insert(e.id, at: now)
            fresh.append(e)
        }
        return fresh
    }
}
