# Lecture Live Activity (القرار الأكاديمي)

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

## Release note
Release tooling overrides build numbers: the next Apple build must be higher than 2026121103.
