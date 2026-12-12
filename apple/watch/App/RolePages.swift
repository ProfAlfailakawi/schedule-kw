import SwiftUI

// MARK: - The role's own page, and tomorrow
//
// One hero per page: the days left to deliver the schedule, the number of files waiting for a signature, «سلّم 14 من 22»,
// «مقبول 8 من 12». Nothing here signs, approves, returns or extends anything: what needs a decision opens on the iPhone
// («افتح على الآيفون»). The numbers are the iPhone's last reading of the approvals inbox, and the page says how old it is.

struct RolePage: View {
    let snapshot: WatchSnapshot?
    let extras: WatchExtras
    let now: Date
    let text: WatchText

    private var zone: TimeZone { snapshot?.timeZone ?? .current }

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 10) {
                content
                if let read = extras.roleRead, extras.role != nil {
                    WatchKitUpdatedLine(readAt: read, now: now, zone: zone, words: text.kit)
                }
            }
            .padding(.horizontal, 2)
        }
    }

    @ViewBuilder
    private var content: some View {
        if let read = extras.roleRead, now.timeIntervalSince(read) > WatchKitFreshness.counterTrustFor {
            // Too old to count on: the last-update line, never a number from yesterday dressed as today's.
            if let lines = text.kit.card(for: .stale(read), now: now, zone: zone) {
                WatchKitStateCard(symbol: WatchStyle.symbol(for: .stale(read)), lines: lines)
            }
        } else if !extras.hasRoleNumbers {
            if let lines = text.kit.card(for: .waiting, now: now, zone: zone) {
                WatchKitStateCard(symbol: WatchStyle.symbol(for: .waiting), lines: lines)
            }
        } else {
            switch extras.role {
            case .chair: ChairPage(snapshot: snapshot, extras: extras, now: now, text: text)
            case .head: HeadPage(extras: extras, now: now, text: text)
            case .registrar: RegistrarPage(extras: extras, text: text)
            case .dean: DeanPage(extras: extras, text: text)
            default: EmptyView()
            }
        }
    }
}

// MARK: Committee chair: the deadline and the approval track

private struct ChairPage: View {
    let snapshot: WatchSnapshot?
    let extras: WatchExtras
    let now: Date
    let text: WatchText
    @Environment(\.watchKitTheme) private var theme

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let day = extras.deadlineDay {
                let days = WatchRoleBuilder.daysLeft(to: day, now: now)
                let end = WatchRoleBuilder.calendar.date(byAdding: .day, value: 1, to: day) ?? day
                Text(text.deadlineLine(days: days))
                    .font(.system(.title3, design: .rounded).weight(.semibold))
                    .foregroundStyle(theme.color(for: WatchDeadline.tone(deadline: end, now: now)))
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let t = extras.track {
                if t.outcome != .idle {
                    WatchApprovalTrackView(track: WatchApprovalTrack(count: 4, current: t.station, returned: t.outcome == .back,
                                                                    finished: t.outcome == .done))
                }
                Text(text.trackLine(t))
                    .font(.footnote.weight(.semibold))
                    .foregroundStyle(t.outcome == .back ? theme.late : (t.outcome == .done ? theme.highlight : .primary))
            }
            if let n = snapshot?.badge, n > 0 {
                Label(text.notesArrived(n), systemImage: WatchStyle.changesSymbol).font(.footnote)
            }
            if let n = extras.swaps, n > 0 {
                Label(text.swapsWaiting(n), systemImage: "arrow.left.arrow.right.square").font(.footnote)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Head of department: what waits for the signature (no signing from the wrist)

private struct HeadPage: View {
    let extras: WatchExtras
    let now: Date
    let text: WatchText

    var body: some View {
        let waiting = extras.waiting ?? 0
        VStack(alignment: .leading, spacing: 8) {
            HStack(spacing: 8) {
                WatchCountBadge(count: waiting, oldestAge: extras.signSince.map { now.timeIntervalSince($0) })
                Text(waiting > 0 ? text.waitingForYou(waiting) : text.nothingWaits)
                    .font(.footnote.weight(.semibold))
                    .fixedSize(horizontal: false, vertical: true)
            }
            if let n = extras.toSign, n > 0 { Label(text.toSignLine(n), systemImage: "signature").font(.footnote) }
            if let n = extras.additions, n > 0 { Label(text.additionsLine(n), systemImage: "plus.square.on.square").font(.footnote) }
            if waiting > 0 {
                WatchOpenOnPhone(route: "schedules", activityType: WatchRoutes.activityType(bundleID: WatchStyle.phoneBundleID),
                                 words: text.kit)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Registrars: delivered, late, extension requests

private struct RegistrarPage: View {
    let extras: WatchExtras
    let text: WatchText

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let d = extras.delivered, let t = extras.total, t > 0 {
                WatchGroupProgressView(progress: WatchGroupProgress(done: d, total: t), words: text.kit)
                Text(text.deliveredLine(d, of: t)).font(.footnote.weight(.semibold))
            }
            if let n = extras.late, n > 0 { Label(text.lateLine(n), systemImage: "exclamationmark.circle").font(.footnote) }
            if let n = extras.extensions, n > 0 { Label(text.extensionsLine(n), systemImage: "calendar.badge.clock").font(.footnote) }
            if let n = extras.toReview, n > 0 { Label(text.reviewLine(n), systemImage: "tray.full").font(.footnote) }
            WatchOpenOnPhone(route: "schedules", activityType: WatchRoutes.activityType(bundleID: WatchStyle.phoneBundleID),
                             words: text.kit)
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Deans: accepted, and the late departments by number

private struct DeanPage: View {
    let extras: WatchExtras
    let text: WatchText

    var body: some View {
        VStack(alignment: .leading, spacing: 8) {
            if let a = extras.accepted, let t = extras.total, t > 0 {
                WatchGroupProgressView(progress: WatchGroupProgress(done: a, total: t), words: text.kit)
                Text(text.acceptedLine(a, of: t)).font(.footnote.weight(.semibold))
                Label(text.lateDepartments(extras.late ?? 0), systemImage: "exclamationmark.circle").font(.footnote)
            }
        }
        .frame(maxWidth: .infinity, alignment: .leading)
    }
}

// MARK: Tomorrow (every role)

struct TomorrowPage: View {
    let snapshot: WatchSnapshot?
    let extras: WatchExtras
    let now: Date
    let text: WatchText

    var body: some View {
        ScrollView {
            VStack(alignment: .leading, spacing: 8) {
                if let s = snapshot, s.status == .signedIn, s.isCurrent(at: now), let t = extras.tomorrow {
                    switch t {
                    case .first(let at):
                        Text(text.firstTomorrow(s.clock(at)))
                            .font(.system(.title3, design: .rounded).weight(.semibold))
                            .foregroundStyle(WatchStyle.jade)
                            .fixedSize(horizontal: false, vertical: true)
                    case .none:
                        Text(text.noneTomorrow).font(.headline)
                    case .weekend:
                        Text(text.weekendTomorrow).font(.headline)
                    }
                } else {
                    // Nothing about tomorrow has crossed (or the reading is from another day): say so, in the standard words.
                    let day = WatchSnapshot.day(snapshot, at: now)
                    switch day {
                    case .waiting, .signedOut, .stale:
                        if let lines = text.kit.card(for: day, now: now, zone: snapshot?.timeZone ?? .current) {
                            WatchKitStateCard(symbol: WatchStyle.symbol(for: day), lines: lines)
                        }
                    default:
                        Text(text.tomorrowUnknown).font(.headline)
                        Text(text.openPhoneShort).font(.footnote).foregroundStyle(.secondary)
                    }
                }
            }
            .padding(.horizontal, 2)
        }
    }
}
