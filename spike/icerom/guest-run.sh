#!/usr/bin/env bash
# Phase 3 spike: build IceRom's patched front end from a git archive in the icetheme web guest (never in the
# app's repo), serve it with romm-themeable's own preview server (nginx, stub API), and run shoot.mjs.
# Usage (in the guest): [REBUILD=0] [API_PORT=8090 ROMM_SERVER=romm54] bash guest-run.sh   — expects ~/romm.tar (git archive of origin/main) and,
# in ~/spike, compiled.json, icerom.json, ice-receiver.iife.js and shoot.mjs. REBUILD=0 reuses the last build.
set -euo pipefail
export DEBIAN_FRONTEND=noninteractive
command -v /usr/sbin/nginx >/dev/null || sudo apt-get install -y -qq --no-install-recommends nginx-light >/dev/null
sudo systemctl stop nginx 2>/dev/null || true; sudo systemctl disable nginx 2>/dev/null || true
export PATH="$PATH:/usr/sbin"   # preview.mjs runs nginx, which Debian keeps out of a user's PATH
cd ~
if [ "${REBUILD:-1}" = 1 ]; then rm -rf romm-themeable && tar xf romm.tar; fi
cd romm-themeable

# The front end pins Node by frontend/.nvmrc and requires npm >= 11.10; the web image's Node 24 is older.
# Fetch that Node from nodejs.org with its published checksum, as the lab images do, into ~/.node-<ver>.
ver="v$(cat frontend/.nvmrc).0"; nd="$HOME/.node-$ver"
if [ ! -x "$nd/bin/node" ]; then
  t="$(mktemp -d)"; f="node-$ver-linux-x64.tar.xz"
  curl -fsSLo "$t/$f" "https://nodejs.org/dist/$ver/$f"
  curl -fsSLo "$t/SHASUMS256.txt" "https://nodejs.org/dist/$ver/SHASUMS256.txt"
  (cd "$t" && grep " $f\$" SHASUMS256.txt | sha256sum -c --quiet -)
  mkdir -p "$nd" && tar -xJf "$t/$f" -C "$nd" --strip-components=1 && rm -rf "$t"
fi
export PATH="$nd/bin:$PATH"; echo "node $(node -v), npm $(npm -v)"

if [ "${REBUILD:-1}" = 1 ]; then
  node themeable/scripts/apply-source.mjs --root . --only frontend --force >/tmp/apply.log 2>&1 || { tail -n 20 /tmp/apply.log; exit 1; }
  t0=$(date +%s)
  (cd frontend && npx -y npm@11.10 ci --no-audit --no-fund >/tmp/npm.log 2>&1 && npm run build >/tmp/build.log 2>&1) \
    || { tail -n 30 /tmp/npm.log; tail -n 30 /tmp/build.log; exit 1; }
  echo "front end built in $(( $(date +%s) - t0 )) s"
  (cd frontend && npx playwright install chromium >/dev/null 2>&1) || true
fi

pkill -f themeable/dev/preview.mjs 2>/dev/null || true; sleep 1
# With a RomM backend on API_PORT (the lab's servers/romm/up.sh), nginx proxies /api to it instead of the stub.
nohup node themeable/dev/preview.mjs --dist frontend/dist --port 8099 ${API_PORT:+--api-port "$API_PORT"} >/tmp/preview.log 2>&1 &
for _ in $(seq 60); do curl -fs -o /dev/null http://127.0.0.1:8099/login && break; sleep 1; done
node ~/spike/shoot.mjs ~/romm-themeable http://127.0.0.1:8099 ~/spike/compiled.json ~/spike/icerom.json ~/spike/ice-receiver.iife.js ~/icerom-glacier \
  ${API_PORT:+"$HOME/servers/creds.json" "$ROMM_SERVER"}
