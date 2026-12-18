#!/usr/bin/env bash
# Phase 3 spike: build IceBreaker's desktop app from a git archive in the icetheme kotlin guest (never in the
# app's repo). Usage (in the guest): bash guest-build.sh [src-dir]  — expects ~/argosy.tar and ~/sigil.tar (git archive of
# origin/main, and of the sigil submodule at the commit main records) unless a source folder is given. Desktop only (-Pargosy.desktopOnly=true): no Android SDK.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
src="${1:-}"
if [ -z "$src" ]; then cd ~ && rm -rf argosy-desktop && tar xf argosy.tar && tar xf sigil.tar; src=~/argosy-desktop; fi
sudo apt-get update -qq
sudo apt-get install -y -qq --no-install-recommends xvfb xauth x11-utils xdotool imagemagick fontconfig fonts-dejavu-core libgl1 libgtk-3-0t64 >/dev/null
cd "$src"
t0=$(date +%s)
./gradlew --no-daemon -q -Pargosy.desktopOnly=true :desktopApp:createDistributable >/tmp/gradle.log 2>&1 || { tail -40 /tmp/gradle.log; exit 1; }
echo "build: OK in $(( $(date +%s) - t0 )) s"; find desktopApp/build/compose/binaries -maxdepth 4 -type d -name bin | head
