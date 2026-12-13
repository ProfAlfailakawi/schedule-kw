# Android live notification — schedule-kw

## A4 decision

The owner explicitly excluded lecturer and student cards and said parents receive a link only. The iPhone role matrix in `apple/LIVE_ACTIVITY.md` is the source of truth for other roles: committee chair, standard user, department head, registrar staff and leadership roles have app-only approval/deadline cards; advisors, administrators and demo accounts do not. The lecture Live Activity is not copied to Android for lecturers or students.

Android does not yet have the native JS-to-notification state bridge for those approval roles. Its iPhone counterpart reads the authenticated app session only while the app is open and does not use a server push. Recreating it on Android requires a bridge that transfers only the same role-filtered, expiring state from the signed-in page, then tests that sign-out clears it and no sensitive state reaches the public lock-screen version. **Decision for this PR: defer the approval card until that bridge and role-scoped tests are implemented.** No approval state or personal information is sent to Android by this foundation change.

`LiveKit` is linked but displays nothing. There is no lock-screen text or native FCM delivery. No Android device was tested. Rolling back this PR removes the unused shared module.
