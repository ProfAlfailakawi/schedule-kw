# Lecture Live Activity (القرار الأكاديمي)

### Between nearby lectures

When the timetable has a positive gap of at most 30 minutes, the next lecture card
shows «بين المحاضرتين» after the previous scheduled end. The room and countdown
belong to the next lecture. The label describes the schedule, and does not confirm
that a lecture actually took place. The server rechecks after ending the previous
activity so it can start the next one. Older clients ignore the optional field.

One card per lecture. It opens one hour before the lecture, counts down to the start, turns into "running" at the start
by its own dates (no push needed), and ends at the end of the lecture.

## What the card shows (and never shows)
- Shows: course CODE, room, start and end times, a countdown, a bar, how many lectures follow, a changed-room or cancelled notice.
- Never shows: course name, instructor, term, grades, student names. Code and room are `privacySensitive` (hidden on a locked device when the person chose that).
- Numbers are Latin digits in both languages and roll with `numericText`. Text uses Dynamic Type styles capped at the first accessibility size. The Always-On display uses dimmed colours and drops the bar. One VoiceOver sentence reads the whole card.
- Families: Dynamic Island (compact, minimal, expanded with a link per region), Lock Screen, and the small family for Apple Watch Smart Stack and CarPlay.
- A stale card (`isStale`) keeps showing the right mode from its own dates; a cancelled card says so until it is dismissed.

## How it runs
1. The page (ShellCore script) posts the row ids of today's lectures it just showed, with the web session, to `POST /api/live-lecture/plan`. The server stores the plan per device and returns a device key once (kept in the Keychain).
2. Everything after that uses the device key: card token registration (`/card`, `/card/remove`), push-to-start token (`/start-token`, `/start-token/remove`), `/pause` ("hide for today") and `/dismissed` (swipe).
3. The server re-reads exactly those rows, so room/time/cancellation always match what the home screen showed. It starts a card an hour before (push-to-start, iOS 17.2+), updates it on a change, and ends it. Everything is silent by rule: start, update, heartbeat and normal end go at priority 5 with no alert and no sound. Only a room change and a cancellation go at priority 10 with a short alert (no course name, no room in the text). No push carries a sound. The one exception to "no alert": the remote start carries an alert text (still no sound) because Apple shows a push-started card with one.
4. Wake-ups are Cloud Tasks with OIDC (`/api/live-lecture/wake`) calling the service's own run.app address (also the token audience): exact service account plus audience host, fail closed, 204 at once when a run is already queued, rate-limited (refused calls count per address; verified calls have a ceiling). A run stops at about 20 s and defers the remaining devices by 20 s. If the next wake cannot be booked the run fails with 503 and the queue retries (8 attempts, 30 s to 5 min backoff, 1 h). Task names are per minute, never in the past; a name already used by an executed task gets a suffix. User-facing routes never wait on card dispatch.
5. At launch the app reconciles: ends cards that no longer match, re-registers tokens, retries unregisters (kit outbox, no WebView needed).

## Server env and deploy (nothing is run by this PR)
Env: `LIVE_TRIGGER_SA`, `LIVE_WAKE_HOSTS`, `LIVE_WAKE_QUEUE`, `LIVE_WAKE_URL`. APNs keys are the existing push ones.
Run once by the owner: `scripts/setup-live-lecture-wakeups.sh --check` (read-only), then without `--check` (creates or updates the queue with the retry settings above). Free tier only (Cloud Tasks).
Firestore collections: `liveLectureDevices`, `liveLectureCards`, `liveLectureLedger`.

## Limits, said honestly
- Remote start covers the weekdays of the rows in the last plan, and only a plan up to 14 days old (rows recur weekly). Open the app once a fortnight.
- Admin and demo accounts get no remote plan.
- A card whose row is not in the plan is only ended at its end time.
- Cancellation needs two reads at least 3 minutes apart before the card says cancelled (no false alarms).
- The kit's outbox keeps the queued request bodies (which include the device key) in UserDefaults. LiveActivityKit is shared with other apps and must stay byte-identical, so this is a known limitation; the key only authorises this device's card routes and expires after 30 days of inactivity.
- Real APNs delivery and on-device rendering were not exercised here (no device, no real pushes in tests).

## Android
Deferred. A lecture notification needs the page's session to read today's rows; the WebView cookie is not reachable from a JobService, so it needs a JS bridge (page posts today's lectures to a native store, an alarm per boundary, hide receiver) plus device testing. Not shipped half-done. Existing Android local reminders are unchanged.

## Watch
The small family puts the card on the Smart Stack with no Watch code. The existing Watch app and complications are unchanged.

## Tests
- `npm run test:live-lecture-logic` (compares the committed `apple/NativeTests/Fixtures/live-lecture-contract.json` with what the server builds now and fails on a difference; `UPDATE_LIVE_CONTRACT=1` rewrites it on purpose), `npm run test:live-lecture-service`, `npm run test:live-lecture-widget` (source checks of the card's views: Latin digits in every timer, every region present).
- `swift test` in `apple/NativeTests` (`LiveLectureContractTests` decodes that JSON as ActivityKit does) and in `apple/LiveActivityKit`; `node apple/LiveActivityKit/verify.mjs`.

## Approval and deadline cards (phase 9, plan section 6.2 and phase 8)

A second Live Activity type, `JadwalMomentAttributes` (`apple/ios/App/Moments`), for the roles that really use the app. The lecture card above is unchanged except for the sync-trust fixes listed below. **App only: no server part** (see "What app-only means").

### Who gets a card
Committee chair and standard users (the deadline, the path), department head (what waits for their signature, the deadline, the path), registrar head / college registrar / registrar staff (what waits for review, delivery; extension requests for the first two only), registrar dean and dean / vice dean (delivery, follow-only). **Professors and students get no card** (they receive links and do not enter the app; owner answer, section 8.1). Advisors, administrators and the demo account get none either.

### Cards
| Kind (`kind` label) | What it shows | Priority class |
| --- | --- | --- |
| `path` | where the department's file is: committee, head, registrar, approved | returned: needs you; in progress: follow only, and only for 6 hours after the file last moved (`updatedAt`; none, no card); approved: a final «تم الاعتماد», 10 minutes at most, only if a card was already up |
| `deadline` | the day count to the schedule deadline (a day, not an hour), shown from 7 days before until 3 days after | within 3 days or passed: ends soonest; earlier: follow only |
| `inbox` | how many schedules wait for your signature (head) or review (registrar), warm after 1 day, hot after 3 | needs you |
| `extension` | how many departments asked for more time (registrar head, college registrar) | needs you |
| `delivery` | how many departments delivered, and how many are late, as the term's deadline comes | registrars: ends soonest; deans: follow only |

One card per person: the kit's `LivePriorityEngine` picks one; the rest are the chip «و N غيرها» / «+N more». **A live lecture card outranks every one of these** (a moment card is never up while a lecture card is; the app watches the lecture card's activities for this). A hide is remembered per event (the event key changes when something new happens, for example a new round or a new deadline) and the third hide of a kind asks once whether to stop it; the answer «stop» also switches the kind off on the settings page, which is the way back. Hero numbers are whole days or counts; nothing counts seconds, so nothing can read 0:00. Roles, deadlines and counts come from `/api/approvals/inbox` (read through the app's native session); the card never carries a department, college, person, phone, address or amount.

### Every lock-screen string (Arabic first, English second; Latin digits in both)
- Deadline: «موعد تسليم الجدول» / "Schedule deadline"; hero «اليوم» / "Today", «غداً» / "Tomorrow", «يومان» / "2 days", «N أيام» / "N days", «N يوماً» / "N days", «انتهى الموعد» / "Past due"; footnote «لم يُسلَّم بعد» / "Not delivered yet"; state word «قريب» / "Near", «متأخر» / "Late".
- Path: stations «اللجنة، رئيس القسم، التسجيل، الاعتماد» / "Committee, Head, Registrar, Approved"; «عند» / "At"; «المحطة N من 4» / "Station N of 4"; «أُعيد بملاحظات» / "Returned"; «تم الاعتماد» / "Approved" (the kit's pattern words).
- Inbox: «بانتظار توقيعك» / "Waiting for your signature", «بانتظار مراجعتك» / "Waiting for your review"; hero the count; footnote «الأقدم منذ يوم / يومين / N أيام / N يوماً» / "Oldest N days" (only from one day); state words «عاجل» / "Urgent", «يطول انتظاره» / "Waiting longer" (the kit's).
- Extension: «طلبات تمديد بانتظارك» / "Extension requests waiting"; the count.
- Delivery: «أقسام سلّمت جدولها» / "Departments delivered"; hero «X من Y» / "X of Y"; footnote «N متأخرة» / "N late", or «الموعد اليوم / غداً / بعد يومين / بعد N أيام» / "Deadline today / tomorrow / in N days"; state word «متأخر» / "Late".
- Every card: the chip «و N غيرها» / "+N more"; the button «أخفِ» / "Hide"; when old: «آخر تحديث قديم، افتح التطبيق» / "Last update is old, open the app" with a dash in the island instead of the value.
- Settings page «شاشة القفل» (one row in «المزيد» and the sidebar; the kit's `LiveScreenPage`): a main switch, the lecture card and the approval kinds with their titles and one-line details (`JadwalCardWords`), are marked old if time passes, make no sound and carry no names; the one question after a third hide.

### What app-only means (honest limits)
- A card starts, updates and ends only while the app runs: when it comes to the front (one read at most every 10 minutes), at the first sign-in of a launch (the shell turning signed in) and with the first changes badge, when the badge then moves (at most once a minute), and when a lecture card has gone (a real read, never an old reading). Reads and new cards happen in the foreground only; a card is never requested from the background. **A closed app cannot update or end a card.** Every card therefore carries a stale date (90 minutes, never later than the next Kuwait midnight, or the next heat change) and an old card is drawn old (muted, «آخر تحديث قديم»), never as current; the system's own limit (8 hours) ends it. A card whose subject is over (the file was delivered on the web) can stay up, marked old, until the app is opened or the system ends it. The same holds for a lecture card that is already over: it no longer holds these cards back (the test is its own end time, not its state), and when no fresh reading arrives it can stay up, bounded by the server's end push and the system's limit. A cached reading older than its own stale window never starts a card.
- No alert, no sound: an app that is closed cannot make one, and one while it is open adds nothing. So there is no alert switch and no quiet hours here, and the kit's control-centre page is not mounted (its alerts, quiet-hours and fallback sections have nothing to control). The ordinary notifications keep their own settings.
- No push-to-start, no update tokens, nothing registered at any server (`registration` and `startRegistration` return nil, so the kit posts nothing). A server part (a per-role feed, approval-event hooks, a wake chain) is a follow-up; it was not built here because it is a large, separate change to a 12,000-line server and costs a scheduler or always-on service.
- Not built: a card for advisors' section requests (the data is not read natively), instructors' request counts, a long import job card (page only), a pending room-swap request card (`/api/hall-barter/inbox`, nothing reads it natively), Android (phase 11). No payment-adjacent card exists in this app.

### Review round (what changed after the first review)
- The one «stop this card?» question: when the third hide happens on the Lock Screen it stays pending and is asked when the app next comes to the front or when the cards page opens; an alert that goes away with no button is asked again later.
- Sign-out: an answer already on the wire when the person signs out is dropped (a generation counter), and the read flag is reset.
- If the lecture end is skipped for an old reading, no second lecture card is started either: never two at once offline.
- Card link: `schedulekw://open/scheduleChanges` only for roles that have the changes screen (`ScheduleMe.opensChanges`: committee chair, department head, registrar roles and the registrar dean). The plain maker (`standard`) and the dean and vice dean only open the app.
- Not new permission gates, and on by default: the new card kinds are ON for existing role holders with no first-need question (owner rule 8); the switches on the cards page turn any of them off.
- Duplicates with the web push: returned, submitted and approved very likely already have ordinary web pushes (`notificationsRoutes`). The cards are a second, calmer surface for the same event, shown only while the app has been open; they carry no sound.
- A cancelled lecture the reading lists again (reinstated) is not kept cancelled; a «room changed» notice is kept while it is the same lecture.

### Sync trust (queued nits, lecture card)

The deadline clock rejects impossible calendar dates (such as 31 April) instead of letting
Foundation normalize them into another day. An invalid date cannot start a deadline card.
`LiveSyncTrust` now also gates ending a card on reading age (a reading older than 10 minutes never ends a lecture card; «إخفاء لليوم» still does), a rewrite keeps the server's «changed» notice while it is the same lecture, and a reading time up to 5 minutes ahead of the phone's own clock counts as now (the reading time is the phone's `Date()` when the read finished, not the page's clock) (further ahead is not trusted).

### Tests and gallery
`JadwalMomentTests` (rules, roles, the section-10 scenarios with the real `jadwal.live.calm.*` keys, the string audit) and `JadwalLiveGalleryTests` in `apple/NativeTests`. Gallery: `LIVE_GALLERY_DIR=<scratch> swift test --filter JadwalLiveGalleryTests` through `heavy.sh` (every state, light and dark, Arabic and English, accessibility sizes, compact, minimal, Always-On, stand, small).

### Not verified
No device, no Dynamic Island hardware, no real Live Activity update from the app, no VoiceOver pass, no Always-On display hardware; the card's «أخفِ» button is drawn in the gallery as a plain label (the system draws the real `Button(intent:)`); the inbox's `updatedAt` field and the role ids were read from the server code, not from a live response; push-to-start cannot be tested because there is none.

## Release note
Release tooling overrides build numbers: the next Apple build must be higher than 2026121103.

## Phase 10 (beauty): what the approval and deadline cards got
- **Ramadan**: a small moon and a tint on the leading glyph, computed on the device (kit `LiveSeasonCalendar`, no network, no server field). Switch: `JadwalBeauty.seasonsEnabled` (compile-time kill flag; there is no per-person switch because the card is drawn by the widget extension, which shares no App Groups with the app).
- **Tinted and clear**: `LiveRenderStyleReader` around every region (`JadwalBeauty.tintedEnabled`). Best effort and unverified on a device (Apple documents the mode for widgets, not confirmed for Live Activities).
- **No celebration**: «تم الاعتماد» and the other endings of these cards are not among the four happy endings of charter 4.4, so nothing celebrates and no server field was added. **No exam or competition season**: the card knows a schedule deadline, not an exam window.
- Watch and Mac targets do not compile the kit and are unchanged.
