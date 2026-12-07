# SCHEDULE for macOS

`ScheduleMac.xcodeproj` builds a standalone macOS application with its own SwiftUI window, native navigation commands, resizable desktop layout, persistent WebKit session, and app sandbox. It shares the existing App Store bundle ID so the macOS platform can be added to the current App Store Connect record. It does not depend on the iOS Capacitor runtime.

The authenticated Schedule experience is rendered from `https://schedule-kw.com` inside the native window. The “جدولي” destination also presents the signed-in person's schedule in a native macOS table, week grid, or room view. It forwards the WebKit session cookie only to the same-origin read-only workspace endpoint; the cookie is not persisted or logged by this target. Sign-in, roles, routes, and schedule data continue to be decided by the existing web app and server. The target also accepts the existing safe `schedulekw://` route and the shared `.browsing` Handoff activity, rejecting query strings and secret-like paths.

Debug builds use a nonpersistent WebKit data store so local previews cannot resume an existing account session. Release builds use a persistent WebKit data store for normal sign-in behavior.

Build locally with:

```sh
xcodebuild -project apple/macos/ScheduleMac.xcodeproj -scheme ScheduleMac -destination 'generic/platform=macOS' CODE_SIGNING_ALLOWED=NO build
```

The Mac target is version `1.0.9` build `16`, selected as the next version after the iOS build currently in App Store review. Do not archive or upload it until the full release candidate is reviewed and the macOS platform metadata has been added in App Store Connect.
