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
  sleep 2
  for language in ar en; do
    adb shell cmd statusbar collapse
    adb shell am force-stop kw.edu.schedule.app
    adb shell run-as kw.edu.schedule.app mkdir -p files
    adb shell run-as kw.edu.schedule.app rm -f files/gallery-ready files/gallery-finish
    log="$RUNNER_TEMP/gallery-${language}-${mode}.log"
    adb shell am instrument -w -e class kw.edu.schedule.app.ScheduleLiveGalleryTest -e language "$language" kw.edu.schedule.app.test/androidx.test.runner.AndroidJUnitRunner > "$log" &
    test_pid=$!
    for attempt in $(seq 1 60); do
      if adb shell run-as kw.edu.schedule.app test -f files/gallery-ready; then break; fi
      if ! kill -0 "$test_pid" 2>/dev/null; then cat "$log"; exit 1; fi
      sleep 1
    done
    adb shell run-as kw.edu.schedule.app test -f files/gallery-ready
    adb shell cmd statusbar expand-notifications
    sleep 4
    adb exec-out screencap -p > "$out/approval-${language}-${mode}.png"
    adb shell run-as kw.edu.schedule.app touch files/gallery-finish
    wait "$test_pid"
    grep -q 'OK (1 test)' "$log" || { cat "$log"; exit 1; }
    test -s "$out/approval-${language}-${mode}.png"
  done
done
adb shell cmd statusbar collapse
adb shell am force-stop kw.edu.schedule.app
