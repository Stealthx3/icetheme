#!/usr/bin/env bash
# Phase 3 spike: IceBreaker's start time (Phase 0 baseline), measured from outside the app in the kotlin guest.
# One start per call, appended to ~/icebreaker-start-<label>.tsv, so builds can be interleaved round by round.
# Times from launch: (a) window: X reports the IceBreaker window mapped (xev on the root window, no polling);
# (b) content: the window first shows more than 32 distinct colours in a 25% screenshot (polled every ~50 ms;
# that is the animated "Preparing home" loader); (c) ready: the first of five identical full-size screenshots
# in a row after content (the loader's spinner moves, so only the next screen, the first-run welcome in a
# fresh guest, holds still).
# Usage (in the guest): APP=path/to/bin/icebreaker bash icebreaker_start.sh LABEL   (env reaches the app,
# e.g. ICETHEME_PACK=…; SHOT=1 keeps a screenshot of the ready screen as ~/icebreaker-<label>.png)
set -uo pipefail
label="${1:-baseline}"
export DISPLAY=:98 LC_ALL=C.UTF-8
pgrep -f "Xvfb :98" >/dev/null || { Xvfb :98 -screen 0 1920x1080x24 -nolisten tcp >/tmp/xvfb98.log 2>&1 & sleep 1; }
app="${APP:?set APP to the app launcher}"
now() { date +%s%N; }
out=~/icebreaker-start-$label.tsv; [ -f "$out" ] || printf 'run\twindow_ms\tcontent_ms\tready_ms\n' > "$out"
i=$(( $(wc -l < "$out") ))
pkill -f "$app" 2>/dev/null; sleep 2
ev=$(mktemp)
( xev -root -event substructure 2>/dev/null | while IFS= read -r line; do
    case "$line" in MapNotify*) echo "$(now)" >> "$ev";; esac
  done ) & spy=$!
sleep 0.3
t0=$(now)
"$app" >"/tmp/ib-$label-$i.log" 2>&1 & pid=$!
wid=""; lim=$(( t0 + 90000000000 ))
while [ -z "$wid" ] && [ "$(now)" -lt "$lim" ]; do
  wid=$(xdotool search --onlyvisible --name '^IceBreaker$' 2>/dev/null | head -1); [ -n "$wid" ] || sleep 0.25
done
t2=""; t3=""
if [ -n "$wid" ]; then
  end=$(( $(now) + 90000000000 ))
  while [ "$(now)" -lt "$end" ]; do
    n=$(import -silent -window "$wid" -resize 25% png:- 2>/dev/null | convert png:- -format %k info: 2>/dev/null)
    if [ "${n:-0}" -gt 32 ]; then t2=$(now); break; fi
    sleep 0.05
  done
  last=""; same=0; ts=""; end=$(( $(now) + 60000000000 ))
  while [ -n "$t2" ] && [ "$(now)" -lt "$end" ]; do
    tn=$(now); h=$(import -silent -window "$wid" rgb:- 2>/dev/null | md5sum | cut -c1-16)
    if [ "$h" = "$last" ]; then same=$((same + 1)); else same=0; ts=$tn; last=$h; fi
    if [ "$same" -ge 4 ]; then t3=$ts; break; fi
    sleep 0.1
  done
  [ "${SHOT:-0}" = 1 ] && import -silent -window "$wid" ~/icebreaker-$label.png 2>/dev/null
fi
# the window's own MapNotify: the last map event before content showed (the splash maps first)
t1=$(awk -v c="${t2:-99999999999999999999}" '$1 <= c' "$ev" | tail -1)
kill "$pid" "$spy" 2>/dev/null; pkill -f "xev -root" 2>/dev/null; wait "$pid" 2>/dev/null; rm -f "$ev"
ms() { [ -n "$1" ] && echo $(( ($1 - t0) / 1000000 )) || echo NA; }
printf '%s\t%s\t%s\t%s\n' "$i" "$(ms "$t1")" "$(ms "$t2")" "$(ms "$t3")" | tee -a "$out"
grep -h "icetheme:" "/tmp/ib-$label-$i.log" 2>/dev/null
