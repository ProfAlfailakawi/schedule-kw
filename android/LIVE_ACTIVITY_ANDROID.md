# Android and Windows approval cards

The authenticated app reads the same role-filtered approval inbox used by the iOS
moment cards. The native client reads the WebView's session cookie only for the
fixed HTTPS origin. Redirects are disabled. No names, department labels, room
identifiers, messages, grades or amounts are placed in a notification. The bridge
accepts no inbox data from the page.

## Roles and events

Committee chairs and standard users receive their approval path and submission
deadline. Department heads also receive signatures waiting. Registrar roles receive
the review queue and delivery progress. Only registrar heads and college registrars
receive extension requests. Deans and vice deans receive delivery progress.
Students, lecturers, advisors, administrators and demo accounts receive no cards.

The fixed lock-screen phrases are «تحديث الاعتماد», «موعد تسليم الجدول»,
«أُعيد بملاحظات», «مسار الاعتماد», «اعتُمد الجدول», «توقيع ينتظرك»,
«مراجعة تنتظرك», «طلبات تمديد» and «تسليم الجداول». Secondary text contains only
fixed station words, a count, a day count, or a delivery fraction. English equivalents
are provided. The public notification contains only «تحديث الاعتماد» / “Approval update”.

## Behaviour and limits

One notification ID is used. A returned file or a waiting signature takes priority
over a deadline, and a deadline near its end takes priority over a follow-only path.
Other eligible moments are counted. Hiding remembers the event for the account.
After three hides the notification settings offer to disable that kind once.
Settings can restore individual kinds. The ongoing channel is quiet. Permission is
requested when an eligible card first exists.

Android 16 may promote an ongoing notification if the system and user permit it.
Path and delivery progress use the system progress style. Older versions use an
ordinary ongoing notification. A successful foreground refresh occurs on sign-in,
return to the app and every ten minutes while visible. Signing out clears the card.
A card expires after at most 90 minutes without a successful refresh. There is no
background polling or server push for these role cards. Force-stop, Doze and an
offline device can delay updates. The existing lecture card is not added to Android.

## Windows

The Windows shell shows a native, dismissible information bar using the same
role-filtered inbox. Hiding is remembered per account and event. The web view
clears the bar on sign-out and navigation. The bar is available while the app
is open; Windows background toast delivery is not enabled.

## Verification and rollback

The shared audience fixture is checked by Swift and Java tests. Java tests cover
priority, hiding, new events, date boundaries, ineligible roles and expiry. CI builds
and lints the Android app. Real notification promotion, lock screen, AOD, permission
denial, offline behaviour and multiple devices require device testing. No real
notification is sent by tests.

Rollback by reverting the Android plugin and web hook. Existing ordinary
notifications and server permissions are unchanged. The new permissions are
POST_NOTIFICATIONS for Android 13+ and POST_PROMOTED_NOTIFICATIONS for Android 16+.
Platform references checked 2026-12-16
[Live Updates](https://developer.android.com/develop/ui/views/notifications/live-update)
and [NotificationCompat.Builder](https://developer.android.com/reference/androidx/core/app/NotificationCompat.Builder).
