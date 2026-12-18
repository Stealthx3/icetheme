#!/usr/bin/env bash
# Phase 3 spike: start IceFin Player headless in the qt guest with CDP on 9333 (fresh config dir).
# Usage (in the guest): bash icefin-start.sh [extra app args]
set -euo pipefail
export DISPLAY=:99 QT_QPA_PLATFORM=xcb LC_ALL=C.UTF-8
pgrep -x Xvfb >/dev/null || { Xvfb :99 -screen 0 1920x1080x24 -nolisten tcp >/tmp/xvfb.log 2>&1 & sleep 1; }
pkill -f build/src/icefin-player 2>/dev/null || true; sleep 0.5
cfg=$(mktemp -d /tmp/icf.XXXX)
nohup ~/build/src/icefin-player --config-dir="$cfg" --windowed --desktop --disable-gpu \
  --remote-debugging-port=9333 --log-level=info "$@" >/tmp/icefin.log 2>&1 &
echo "started pid $! config $cfg"
