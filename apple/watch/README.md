# SCHEDULE on Apple Watch — the reference pattern

A watchOS companion for the iPhone app: today's lectures as the iPhone app last read them, the running or
next one first with a live countdown, the day as a timeline, the «تغييرات الجدول» mark, and complications
plus a Smart Stack card. It has no sign-in and makes no network calls: the iPhone hands it the day.
The reusable parts live in the shared kit `apple/WatchKit/` (see its README and WRIST.md): this folder holds only what is
SCHEDULE's own. The kit is copied byte for byte into the other apps; the steps to adopt it are in its README.

## Files

| Folder | Built into | What it holds |
| --- | --- | --- |
| `../WatchKit/` | iPhone app (sender), watch app, watch widgets | The shared kit: `WatchKitSnapshot.swift` (the snapshot, every rule about it: the next item, the countdown, the states, the timeline dates, relevance, the change ledger, the 60-item cap), `WatchKitWords.swift` (the seven standard states), `WatchKitStore.swift` (`WatchVault`, newest wins), `WatchKitLink.swift` (sender and receiver), `WatchKitHaptics*.swift`, `WatchKitFreshness.swift`, the patterns and their views. Pure Foundation where it can be, unit tested. |
| `Shared/` | watch app, watch widgets, `NativeTests` | `WatchText.swift`: SCHEDULE's own words (its nouns, «محاضرات», `SCHEDULE`), built on `WatchKitWords`. |
| `Common/` | watch app, watch widgets | `WatchStyle.swift` (brand colours, symbols, widget kinds, `WatchStyle.theme` for the kit's views), `WatchSample.swift` (the gallery's sample day). |
| `App/` | watch app (`ScheduleWatch`) | The SwiftUI app (`ScheduleWatchApp.swift`, `TodayView.swift`), the icon, `Info.plist`, entitlements, `ar`/`en` `InfoPlist.strings`. The receiver is the kit's `WatchReceiver`. |
| `Widgets/` | watch widget extension (`ScheduleWatchWidgets`) | Complications (circular, corner, inline, rectangular) and the «يومي» Smart Stack card. |
| `../ios/App/App/WatchLink.swift` | iPhone app | Builds the snapshot from the stored reading and hands it to the kit's `WatchKitPhoneLink`, which sends it. |

Hooks in the iPhone app (one line each): `AppDelegate` activates `WatchLink` at launch; `Companion.store`
calls `briefingStored`; `Companion.forget` (sign-out or another account) calls `signedOut`;
`ShellModel.receive` passes the menu's «تغييرات الجدول» count with `changesBadge`.

## Data flow (no App Group, no network on the watch)

```
page (signed in) ── /api/dashboard ──▶ Companion.store(briefing) ──▶ keychain (iPhone widgets, Live Activity)
                                              │
                                              ▼
                                     WatchLink (iPhone)
            snapshot = today's items (course, code, hall, start, end) + «تغييرات الجدول» count
                       + what moved today; never the instructor, the account, a cookie or a token
                                              │
          updateApplicationContext ─ always (only the newest is ever delivered)
          transferCurrentComplicationUserInfo ─ only when what the face shows now would change
          reply to the watch's sendMessage ─ when the watch app opens (from the stored reading)
                                              │
                                              ▼
                          WatchReceiver (watch) ── newest wins ──▶ WatchVault
                     keychain item in `$(AppIdentifierPrefix)com.dralfailakawi.schedule.watch`
                                              │
                      ┌───────────────────────┴───────────────────────┐
                      ▼                                               ▼
              TodayView (the app)                         ScheduleWatchWidgets (complications,
                                                          Smart Stack: reads the same item)
```

* Why the keychain: the watch app and its widget extension are two processes. Without an App Group the
  only store both can read is a keychain access group listed in both entitlements. Groups under
  `$(AppIdentifierPrefix)` are covered by the team prefix that every automatic profile carries, so nothing
  is registered in the developer portal. The item is `AfterFirstUnlockThisDeviceOnly`: it never leaves the
  watch and complications can refresh while it is locked. The iPhone app already shares its widget data
  the same way (`ScheduleSharedKeychainGroup`).
* Why not a widget-side network call: the watch has no session and must not get one. The iPhone sends a
  reading it already showed the person.
* Freshness: the snapshot is as fresh as the iPhone app's last reading. Within the day the watch moves on by
  itself (the next lecture, the countdown); on a later day it says so («لم يصل جدول اليوم بعد») with the time
  of the last update, until the iPhone app is opened.
* Change marks: the iPhone compares each reading of the day with the one before (`WatchChangeLedger`). A
  lecture whose hour or hall moved, or that appeared, is marked for the rest of the day; removed ones are
  counted. With the menu's «تغييرات الجدول» count, this lights the chip on the watch.
* Long days (an administrator sees the whole university): at most 60 items cross, chosen around the moment
  of sending; the watch says when the rest of the day is only on the iPhone.

## Targets (in `ios/App/App.xcodeproj`)

| | Watch app | Watch widget extension |
| --- | --- | --- |
| Target | `ScheduleWatch` (`com.apple.product-type.application`) | `ScheduleWatchWidgets` (`com.apple.product-type.app-extension`) |
| Bundle ID | `com.dralfailakawi.schedule.watchkitapp` | `com.dralfailakawi.schedule.watchkitapp.widgets` |
| SDK / family | `SDKROOT = watchos`, `TARGETED_DEVICE_FAMILY = 4` | same |
| Minimum | `WATCHOS_DEPLOYMENT_TARGET = 11.0` | same |
| Embedded in | the iPhone app, phase «Embed Watch Content» → `$(CONTENTS_FOLDER_PATH)/Watch` | the watch app, «Embed Foundation Extensions» (PlugIns) |
| Other | `SKIP_INSTALL = YES`; Info.plist: `WKApplication`, `WKCompanionAppBundleIdentifier`, `WKRunsIndependentlyOfCompanionApp = NO`, `WatchKeychainGroup` | `NSExtensionPointIdentifier = com.apple.widgetkit-extension`, `WatchKeychainGroup` |

Both have their own `MARKETING_VERSION` and `CURRENT_PROJECT_VERSION` lines, set to the iPhone app's values.
`MARKETING_VERSION` is bumped by hand, in all three targets (the iPhone app, the watch app and its widgets),
because App Store Connect requires the same version. Build numbers are not bumped by hand: the export sets
them for every target from App Store Connect (`manageAppVersionAndBuildNumber` in `ExportOptions.plist`).
Signing is automatic with team `55V8UB9X3H`; WatchConnectivity needs no entitlement.

watchOS 11 is the floor because it brings `TimelineProvider.relevance()` (Smart Stack suggestions);
`containerBackground` and the rest need watchOS 10. On watchOS 26 the relevance uses
`RelevantContext.date(interval:kind: .scheduled)`. `RelevanceConfiguration` (watchOS 26) is not used: it
needs a configuration intent and gains nothing for a single schedule.

## Icon

The watch uses the iPhone app's own 1024 artwork, copied byte for byte (no redraw, no resize by hand):
`App/Assets.xcassets/AppIcon.appiconset/AppIcon-1024.png`, one universal watchOS slot. The system masks it
to a circle.

## Copying the pattern to another app

Adopt the shared kit first (`../WatchKit/README.md`), then add what is the app's own:

1. Bundle IDs `<iOS bundle id>.watchkitapp` and `.watchkitapp.widgets`, `WKCompanionAppBundleIdentifier`, and the keychain
   group `$(AppIdentifierPrefix)<iOS bundle id>.watch` (Info.plist `WatchKeychainGroup` and both entitlements files).
2. `WatchStyle`: the app's own brand tokens (the values its iPhone widgets use) and symbols; `WatchText`: its nouns and name
   on top of `WatchKitWords`; the icon: its own `AppIcon-1024.png`, copied.
3. The app's `WatchLink.swift`: map the reading its iPhone widgets already store onto `WatchItem` (anything with a title, a code,
   a place, a start and an end) and set `WatchKitPhoneLink.shared.source`; call it from where the reading is stored, where the app
   forgets the account, and (if it has one) where a pending count is read.
4. Add the two targets to the Xcode project as listed above (or copy them from this project's `project.pbxproj`, entries prefixed
   `A7C40B`, with fresh identifiers), the iPhone app's «Embed Watch Content» phase and its dependency on the watch app.
5. Check: `swift test` in `NativeTests` and in `WatchKit`; build `ScheduleWatch` for `generic/platform=watchOS Simulator`;
   archive the iPhone `App` scheme (with `-destination 'generic/platform=iOS'`) and look for `Products/Applications/App.app/Watch/ScheduleWatch.app`.

Apps that are only a web view (no native reading stored on the iPhone) have nothing for `WatchLink` to send
yet: they first need the iPhone app to keep a small reading of the page (the way this app's `Companion`
does), or a token-safe endpoint the iPhone app can call with its own session. See the pull request for the
proposal.

## App Store Connect

* The Apple Watch app ships inside the iPhone build: no separate record. The version page then asks for
  Apple Watch screenshots (required once a build with a watch app is attached).
* Archiving (`-allowProvisioningUpdates` with the API key) signs both new targets with the team's wildcard
  development profile, so it needs nothing registered first. The explicit App IDs
  `com.dralfailakawi.schedule.watchkitapp` and `.watchkitapp.widgets` and their App Store profiles are
  created by automatic signing at export/upload, the same way as the iPhone app's own extensions.
* In the archive the watch build carries the iPhone app's version and build number (1.0.7 (9)). On upload,
  the export assigns the build number to every target.

## Phase 2: the wrist by role

- Pages (vertical TabView): role page (committee chair, head, registrar, dean only), today, tomorrow. Advisor, demo and administrator accounts get today and tomorrow only.
- Data: the phone reads the role from the page's account key and the role numbers from the approvals inbox it already reads (foreground, at most once per 10 minutes). Role facts cross as marker items (`source "wr"`, epoch 0/1) in the kit snapshot, so the kit's focus, timeline and relevance ignore them.
- Halls: sent only to roles on `WatchRoles.roomRoleIDs` (allow list, fail closed). Instructor-type and unknown roles never get a hall; tests check the encoded bytes.
- Haptics: pre-lecture call (5/10/15 min, quiet hours 22-07 via the kit), one reminder when today's event changes, chair: returned with notes / approved, head: file arrived for signature. Once per event id.
- Section 4.5 (silent push to wake the phone): not implemented. It needs a server `background` push type plus a deploy and a native refresh path; none exists today. The watch shows how old the reading is instead.
- Gaps: professor-request counts, advisor section-request track and the registrar student-phase screen have no phone-held data; Focus/Sleep detection is not available; a background haptic is up to the system.

### Phase 2 follow-up notes

- Halls: the allow-list `WatchRoles.roomRoleIDs` is the eight staff roles (dean, viceDean, registrarDean, registrarHead, collegeRegistrar, registrarStaff, departmentHead, committeeChair). The advisor, the plain user (`standard`) and the administrator see their lectures on the wrist without a hall.
- Best effort: the pre-lecture call and the change reminder are only reliable while the watch app is on screen. When it is suspended they depend on `WKApplication.scheduleBackgroundRefresh`, which the system budgets (a few wakes an hour, at a time it chooses), and a haptic from the background is not guaranteed. A mirrored iPhone local notification for a reliable call is a possible later phase.
- Old watch, new phone: the role markers count in `items.count` and the kit's decode sets `total = max(total, items.count)`, so a watch build older than this one shows a slightly inflated lecture total (and an undercounted phone-only count) until the embedded watch app updates with the phone app. Transient; documented, not worked around, because the kit is not edited. This build counts lectures only (`lectureTotal`).
- The kit's on-screen arrival reminder fires on any new snapshot content, not per event id; "once per event id" applies to this phase's own events.
- The badge on «الجدول» is hall swaps; the chair's count is the menu's «تغييرات الجدول» badge, shown as «تغييرات: N». Head and registrar «افتح على الآيفون» open the schedules list (`page.schedules`); the exact signing screen was not confirmed, so the label stays neutral.
- Handoff: the iPhone declares the activity type in its `NSUserActivityTypes` (receiving side). The watch only advertises the activity, which needs no plist entry.
