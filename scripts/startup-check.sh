#!/usr/bin/env bash
# Fresh-installs each app in dark mode and checks it reaches its sign-in screen within a minute,
# so a build that opens to a blank screen fails before it reaches a phone.
# Used by .github/workflows/android-emulator-tests.yml. Expects APKs in ./apks and a running emulator.
set -u
out=startup-results; mkdir -p "$out"
adb wait-for-device
adb shell cmd uimode night yes || true
adb shell am broadcast -a android.intent.action.CLOSE_SYSTEM_DIALOGS || true
fail=0
for app in customer partner station; do
  pkg=app.yellobox.$app
  adb uninstall "$pkg" >/dev/null 2>&1 || true
  adb install "apks/yellobox-$app.apk"
  adb logcat -c || true
  # Same intent the installer's "Open" button and the launcher use.
  adb shell monkey -p "$pkg" -c android.intent.category.LAUNCHER 1 >/dev/null 2>&1
  found=no
  for i in $(seq 1 30); do
    sleep 2
    adb shell uiautomator dump /sdcard/ui.xml >/dev/null 2>&1
    adb shell cat /sdcard/ui.xml > "$out/$app-ui.xml" 2>/dev/null
    if grep -q 'Continue with Google' "$out/$app-ui.xml"; then found=yes; break; fi
  done
  adb exec-out screencap -p > "$out/$app.png" || true
  adb logcat -d -v time > "$out/$app-logcat.txt" || true
  grep -E 'ReactNativeJS|AndroidRuntime|FATAL|ReactNative' "$out/$app-logcat.txt" | head -80 > "$out/$app-js.txt" || true
  echo "$app: sign-in screen shown = $found (after ~$((i*2))s)"
  cat "$out/$app-js.txt" | head -40
  [ "$found" = yes ] || fail=1
  adb shell am force-stop "$pkg"
done
adb shell cmd uimode night no || true
exit $fail
