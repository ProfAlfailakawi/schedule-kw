# SCHEDULE for macOS

`ScheduleMac.xcodeproj` builds a standalone, sandboxed macOS app (SwiftUI, macOS 13+). It shares the iOS app's bundle ID (`com.dralfailakawi.schedule`) so it is the same App Store record (universal purchase). It does not depend on the iOS Capacitor runtime.

## What is in the window

One window with a `NavigationSplitView`:

- **Sidebar** — the sections the web app itself offers the signed-in role, read from the page's own navigation (the same page script the iOS shell uses, `apple/ios/App/App/ShellCore.swift`). The Mac never decides what a person may open; choosing a row presses the web's own control. Above the list, a brand card shows the lecture running now or the next one; below it, the account row opens the web's own account menu (role switch, account, sign out).
- **Native screens** — the same SwiftUI files the iPhone and iPad app compiles (`apple/ios/App/App/Screens` and `NativeKit`), reading the same endpoints with the same session cookie:
  - الرئيسية — today's lectures, running/next, the numbers of the scope (`/api/dashboard`, `/api/intelligence/living`)
  - الجدول الدراسي — list, week grid, rooms, filters, lecture details (`/api/schedules/workspace`)
  - تغييرات الجدول — approvals inbox and decisions (`/api/approvals*`)
  - الفصول الدراسية and الكليات — catalog with add / edit / delete (`/api/terms`, `/api/colleges`)
  - بحث شامل (`/api/search`) and الإشعارات (`/api/notifications`)
- **Web sections** — every other section is the web app from `https://schedule-kw.com`, in the same window. A native screen can be switched to its web form (toolbar, or ⇧⌘U) and back.
- **Menu-bar extra** — today's lectures from `/api/dashboard` (can be turned off in Settings).

Signed-out, loading, empty, offline and error states are designed states; no demo or placeholder data is shown as real.

## The web container

`MacWebController.swift` gives the page what a browser would:

- `alert()` / `confirm()` / `prompt()` as sheets, and `<input type=file>` through `NSOpenPanel`.
- `window.open` / `target=_blank` as a real child web view in a sheet; `window.print()` and ⌘P through the Mac print panel.
- Downloads (`Content-Disposition: attachment`, types WebKit cannot show, `blob:` exports) through `WKDownload` with a save panel.
- Microphone only for the app's own pages (the dictation button); the camera is never offered.
- Navigation rules in `Logic/MacWebPolicy.swift` (unit-tested): the allowlist applies to **main-frame** navigations only and is exactly `schedule-kw.com` and its subdomains; other `https`, `mailto` and `tel` links open in the default browser; everything else is refused.

## Sign-in

The site signs in with a username and password, a passkey, or the Safari hand-off; there is no Google sign-in.

- Username and password: the site's own form, in the window.
- «ادخل بحسابك» (Safari → app hand-off, `docs/NATIVE-APP-HANDOFF.md`): the app registers the `appHandoff` handler, runs `ASWebAuthenticationSession` with the `schedulekw` callback scheme and hands the one-time code back to the page, which redeems it (PKCE). No credential passes through native code.
- The session cookie lives in the web view's store and is mirrored to `URLSession` for the native screens by `KitSession` (both ways). This target stores nothing else about the account beyond the sealed offline cache (`KitStore`), which is erased when the signed-in person changes.
- Passkeys inside the window are **not enabled**: they need the `webcredentials:schedule-kw.com` associated domain on the Mac target, which has to be added and tried with a signed build.

Debug builds use a non-persistent WebKit data store so local previews never resume a real account; Release builds use the persistent store.

## Keyboard

⌘1…⌘9 sections · ⌘F search · ⇧⌘N notifications · ⌘R refresh · ⌘[ / ⌘] back / forward · ⇧⌘U native ⇄ web form · ⌘P print · ⌘, Settings (theme: تلقائي / نهاري / ليلي) · ⌃⌘S sidebar.

## Build and test

```sh
xcodebuild -project apple/macos/ScheduleMac.xcodeproj -scheme ScheduleMac -destination 'platform=macOS' CODE_SIGNING_ALLOWED=NO build
cd apple/NativeTests && swift test
```

## Release status — do not upload

Mac version `1.0.9` build `16` (the earlier single-web-view build) is the one waiting for App Review. The app described here is newer than that build and has only been verified by compiling and by its unit tests. **Do not archive or upload this target** until the release candidate has been tried on a real Mac (sign-in, file pickers, downloads, printing, dictation, the menu-bar extra) and its version and build numbers have been raised above the build in review. Entitlements: app sandbox, outgoing network, user-selected files (open and save panels), printing, microphone.
