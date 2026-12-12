#!/usr/bin/env bash
# build-test-apk.sh: a labelled debug APK for testing on a phone.
#
# The label shows as a red badge at the top of every screen
# (src/components/BuildBadge.vue) and in Android's app info as the version
# ("1.0.0-<label>"), so a tester can tell builds apart. Release builds have
# no label and no badge.
#
# Usage: scripts/build-test-apk.sh <label> [out-dir]
#   e.g. scripts/build-test-apk.sh sync-3 ~/apks   -> ~/apks/lp-sync-3.apk
# Needs the Android SDK (android/local.properties) and JDK 21.

set -euo pipefail

LABEL="${1:?usage: build-test-apk.sh <label> [out-dir]}"
OUT_DIR="${2:-dist-apk}"
ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
cd "$ROOT"

BUILD_LABEL="$LABEL" yarn build:app
npx cap sync android
(cd android && ./gradlew assembleDebug -q -PbuildLabel="$LABEL")

mkdir -p "$OUT_DIR"
cp android/app/build/outputs/apk/debug/app-debug.apk "$OUT_DIR/lp-$LABEL.apk"
echo "built $OUT_DIR/lp-$LABEL.apk"
