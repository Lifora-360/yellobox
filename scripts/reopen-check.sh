#!/usr/bin/env bash
# Closes and reopens each app after the flows have signed it in, the way people use it every day, and
# checks it is still on screen 12 seconds later. Keeps the phone's crash reports, which hold crashes
# in native code that the normal app log leaves out.
# Used by .github/workflows/android-emulator-tests.yml after the Maestro flows.
set -u
out=startup-results; mkdir -p "$out"
adb logcat -b crash -d -v time > "$out/crashes-during-flows.txt" || true
adb logcat -d -v time ActivityTaskManager:I ActivityManager:I DEBUG:V libc:F '*:S' > "$out/activity-during-flows.txt" || true
fail=0
for app in customer partner station; do
  pkg=app.yellobox.$app
  adb shell am force-stop "$pkg"
  adb logcat -c || true
  adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 12
  top=$(adb shell dumpsys activity activities | grep -m1 -E 'topResumedActivity|mResumedActivity')
  adb exec-out screencap -p > "$out/$app-reopened.png" || true
  adb logcat -b crash -d -v time > "$out/$app-reopened-crash.txt" || true
  if echo "$top" | grep -q "$pkg"; then echo "$app: still open after reopening"; else
    echo "$app: NOT on screen after reopening. On top: $top"; head -60 "$out/$app-reopened-crash.txt"; fail=1
  fi
done
# The same signed-in apps in dark mode, to look at.
adb shell cmd uimode night yes || true
for app in customer partner station; do
  adb shell am force-stop "app.yellobox.$app"
  adb shell monkey -p "app.yellobox.$app" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  sleep 9
  adb exec-out screencap -p > "$out/$app-dark.png" || true
done
adb shell cmd uimode night no || true
exit $fail
