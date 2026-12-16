#!/usr/bin/env bash
set -euo pipefail
: "${RUNNER_TEMP:?Run this script on the CI emulator runner}"
out="$RUNNER_TEMP/schedule-live-gallery"
mkdir -p "$out"
adb install -r google/android/app/build/outputs/apk/debug/app-debug.apk
adb install -r google/android/app/build/outputs/apk/androidTest/debug/app-debug-androidTest.apk
adb shell pm grant kw.edu.schedule.app android.permission.POST_NOTIFICATIONS
for mode in light dark; do
  if [[ "$mode" == dark ]]; then adb shell cmd uimode night yes; else adb shell cmd uimode night no; fi
  for language in ar en; do
    adb shell cmd statusbar collapse
    adb shell am force-stop kw.edu.schedule.app
    result=$(adb shell am instrument -w -e class kw.edu.schedule.app.ScheduleLiveGalleryTest -e language "$language" kw.edu.schedule.app.test/androidx.test.runner.AndroidJUnitRunner)
    echo "$result" | grep -q 'OK (1 test)' || { echo "$result"; exit 1; }
    adb shell cmd statusbar expand-notifications
    sleep 3
    adb exec-out screencap -p > "$out/approval-${language}-${mode}.png"
    test -s "$out/approval-${language}-${mode}.png"
  done
done
adb shell cmd statusbar collapse
adb shell am force-stop kw.edu.schedule.app
