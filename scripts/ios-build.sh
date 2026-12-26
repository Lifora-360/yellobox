#!/usr/bin/env bash
# Builds one app for the iPhone simulator: scripts/ios-build.sh customer
# The result is apps/<app>/out/yellobox-<app>.zip. Needs a Mac with Xcode, after npm ci.
set -euo pipefail
name=$1
cd "$(dirname "$0")/../apps/$name"
npx expo prebuild --platform ios --no-install
cd ios
pod install
ws=$(ls -d *.xcworkspace)
xcodebuild -workspace "$ws" -scheme "${ws%.xcworkspace}" -configuration Release \
  -sdk iphonesimulator -destination 'generic/platform=iOS Simulator' -derivedDataPath build \
  ARCHS=arm64 ONLY_ACTIVE_ARCH=YES COMPILER_INDEX_STORE_ENABLE=NO > ../xcodebuild.log 2>&1 \
  || { grep -nE "error:|BUILD FAILED" ../xcodebuild.log | head -40; tail -40 ../xcodebuild.log; exit 1; }
mkdir -p ../out
mv build/Build/Products/Release-iphonesimulator/*.app "yellobox-$name.app"
ditto -c -k --keepParent "yellobox-$name.app" "../out/yellobox-$name.zip"
# Leaves room on the disk for the next app.
rm -rf build "yellobox-$name.app"
