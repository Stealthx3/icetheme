#!/usr/bin/env bash
# Phase 3 spike: build IceFin Player from a git archive in the icetheme qt guest (never in the app's repo).
# Usage (in the guest): bash guest-build.sh   — expects ~/icefin.tar and ~/mpvqt.tar (git archive of origin/main
# and of the mpvqt submodule at the commit main records). Packages: the native-build block of the app's
# scripts/provision.sh, nothing else.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
cd ~ && rm -rf icefin-player && tar xf icefin.tar && tar xf mpvqt.tar
sudo apt-get update -qq
sudo apt-get install -y -qq --no-install-recommends \
  build-essential cmake ninja-build pkg-config git curl unzip python3 meson \
  libasound2-dev libcec-dev libegl1-mesa-dev libgl1-mesa-dev libpulse-dev libsdl2-dev \
  libva-dev libvdpau-dev libx11-dev libxrandr-dev libicu-dev libmpv-dev \
  qt6-base-dev qt6-base-private-dev qt6-declarative-dev qt6-webengine-dev qt6-webengine-private-dev \
  qt6-webchannel-dev qt6-wayland qml6-module-qtqml-workerscript qml6-module-qtquick-controls \
  qml6-module-qtquick-templates qml6-module-qtquick-window qml6-module-qtwebchannel \
  qml6-module-qtwebengine qml6-module-qtwebengine-controlsdelegates qml6-module-qtwebview \
  xvfb xauth x11-utils xdotool python3-websocket python3-pil imagemagick qt6-multimedia-dev qt6-shadertools-dev libsdl3-dev >/dev/null
t0=$(date +%s)
cmake -S icefin-player -B build -G Ninja -DUSE_STATIC_MPVQT=ON >/tmp/cmake.log 2>&1 || { tail -30 /tmp/cmake.log; exit 1; }
ninja -C build >/tmp/ninja.log 2>&1 || { tail -40 /tmp/ninja.log; exit 1; }
echo "build: OK in $(( $(date +%s) - t0 )) s ($(qmake6 -query QT_VERSION))"; ls -la build/src/icefin-player
