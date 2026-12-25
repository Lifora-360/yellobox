#!/usr/bin/env bash
# The test iPhone for .github/workflows/ios-simulator-tests.yml.
#   start:  boots a simulator on India time, installs the three apps and checks each one opens in dark mode
#   reopen: closes and reopens the signed-in apps in dark mode and checks they stay open
set -u
out=e2e-results; mkdir -p "$out"
apps="customer partner station"

# Opens an app, waits, takes a picture, and fails if the app is no longer running.
look() { # app, picture name, seconds
  xcrun simctl terminate booted "app.yellobox.$1" >/dev/null 2>&1 || true
  pid=$(xcrun simctl launch booted "app.yellobox.$1" | awk '{print $NF}')
  sleep "$3"
  xcrun simctl io booted screenshot "$out/$2.png" >/dev/null 2>&1
  if kill -0 "$pid" 2>/dev/null; then echo "$1: open"; else
    echo "$1: closed by itself"; ls -t ~/Library/Logs/DiagnosticReports/*.ips 2>/dev/null | head -1 | xargs -I{} head -c 6000 {}; return 1
  fi
}

fail=0
case "$1" in
  start)
    sudo systemsetup -settimezone Asia/Kolkata >/dev/null 2>&1 || true
    xcrun simctl list devices available | grep iPhone | head -20
    udid=$(xcrun simctl list devices available | grep -E "iPhone 1[67]( Pro)? \(" | tail -1 | grep -oE '[0-9A-F-]{36}')
    echo "$udid" > "$out/simulator.txt"
    xcrun simctl boot "$udid" && xcrun simctl bootstatus "$udid" -b
    xcrun simctl status_bar booted override --time 9:41 --batteryState charged --batteryLevel 100 --wifiBars 3 --cellularBars 4 || true
    xcrun simctl location booted set 12.9249,80.1000 || true
    xcrun simctl ui booted appearance dark
    for a in $apps; do
      ditto -x -k "built/yellobox-$a.zip" built/ && xcrun simctl install booted "built/yellobox-$a.app"
      look "$a" "$a-first-open-dark" 15 || fail=1
      xcrun simctl terminate booted "app.yellobox.$a" >/dev/null 2>&1 || true
    done
    xcrun simctl ui booted appearance light
    ;;
  reopen)
    xcrun simctl ui booted appearance dark
    for a in $apps; do look "$a" "$a-dark" 10 || fail=1; done
    ;;
esac
exit $fail
