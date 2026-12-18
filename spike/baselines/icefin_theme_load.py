#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Phase 3 spike: IceFin Player's theme load time (Phase 0 baseline), measured in the qt guest.
# The app runs with CDP on 9333 (icefin-start.sh) against the lab Jellyfin (servers.sh up). For every
# built-in theme, ROUNDS times: switch from the stock look to the theme with window.api.theme.setActiveTheme
# and time (a) the native call's return, (b) the token stylesheet landing in the page and (c) the next paint.
# Usage: python3 icefin_theme_load.py [--rounds 5] [--server jf1011] [--out results.json] [--only id,id]
# (Page.eval sends our own fixed expressions to the page through CDP's Runtime.evaluate.)
import argparse
import json
import os
import statistics
import time

import cdp

WAIT_STYLE = """
(async (id) => {
  const api = await window.apiPromise;
  const el0 = document.getElementById('icefin-theme-tokens');
  const before = el0 ? el0.textContent : '';
  const t0 = performance.now();
  await new Promise((r) => api.theme.setActiveTheme(id, '', r));
  const tCall = performance.now();
  await new Promise((res, rej) => {
    const end = t0 + 10000;
    const chk = () => {
      const el = document.getElementById('icefin-theme-tokens');
      const now = el ? el.textContent : '';
      if (now !== before) return res();
      if (performance.now() > end) return rej(new Error('stylesheet never changed'));
      setTimeout(chk, 1);
    };
    chk();
  });
  const tApplied = performance.now();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  const tPaint = performance.now();
  return { call: tCall - t0, applied: tApplied - t0, painted: tPaint - t0,
           background: getComputedStyle(document.documentElement).getPropertyValue('--icefin-color-background').trim() };
})(%s)
"""


AFTER_RELOAD = """
(async (t0) => {
  const end = Date.now() + 20000;
  while (Date.now() < end) {
    const el = document.getElementById('icefin-theme-tokens');
    if (el && el.textContent) break;
    await new Promise((r) => setTimeout(r, 1));
  }
  const tApplied = Date.now();
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
  return { call: null, applied: tApplied - t0, painted: Date.now() - t0, reloaded: true,
           background: getComputedStyle(document.documentElement).getPropertyValue('--icefin-color-background').trim() };
})(%d)
"""


def measure(page, tid):
    """One switch from the stock look to `tid`. A theme whose switch reloads the page is timed on the
    guest's wall clock from just before the call to its tokens landing in the new page."""
    t0 = int(time.time() * 1000)
    try:
        return page, page.eval(WAIT_STYLE % json.dumps(tid))
    except Exception as e:
        if "context was destroyed" not in str(e) and "Inspected target navigated" not in str(e):
            raise
    for _ in range(40):
        time.sleep(0.25)
        try:
            page, _ = connect()
            return page, page.eval(AFTER_RELOAD % t0)
        except Exception:
            continue
    raise RuntimeError(f"{tid}: page never came back after reload")


def connect(page_url_part=None):
    ws, url = cdp.page_ws(9333, page_url_part)
    return cdp.Page(ws), url


def sign_in(server):
    jf = os.path.expanduser("~/jf")
    cred = json.load(open(os.path.join(jf, "creds.json")))[server]
    port = {"jf1011": 8096, "jf12": 8097}[server]
    page, url = connect()
    if "find-webclient" in url:
        page.eval(f"document.getElementById('address').value = 'http://127.0.0.1:{port}'; "
                  "document.getElementById('connect-form').requestSubmit(); true", await_promise=False)
        time.sleep(6)
        page, url = connect()
    for _ in range(40):
        try:
            if page.eval("!!(window.ApiClient && window.apiPromise)"):
                break
        except Exception:
            page, url = connect()
        time.sleep(0.5)
    ok = page.eval(f"window.ApiClient.authenticateUserByName({json.dumps(cred['user'])}, "
                   f"{json.dumps(cred['password'])}).then(r => !!r.AccessToken)")
    if not ok:
        raise SystemExit("sign-in failed")
    page.eval("location.hash = '#/home'; location.reload(); true", await_promise=False)
    time.sleep(6)
    page, url = connect()
    return page


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--rounds", type=int, default=5)
    a.add_argument("--server", default="jf1011")
    a.add_argument("--out", default="icefin-theme-load.json")
    a.add_argument("--only", default="")
    o = a.parse_args()
    page = sign_in(o.server)
    themes = page.eval("(async()=>{const api=await window.apiPromise; return await new Promise(r=>api.theme.themes(r));})()")
    ids = [t["id"] for t in themes if t.get("ok")]
    if o.only:
        ids = [i for i in ids if i in o.only.split(",")]
    results = {}
    for tid in ids:
        runs = []
        for _ in range(o.rounds):
            try:
                page.eval("(async()=>{const api=await window.apiPromise; await new Promise(r=>api.theme.setActiveTheme('', '', r));})()")
            except Exception:
                pass  # leaving a theme may reload the page too
            time.sleep(3.0)
            page, _ = connect()
            try:
                page, r = measure(page, tid)
                runs.append(r)
            except Exception as e:
                print(f"{tid}: {e}")
                time.sleep(4)
                page, _ = connect()
            time.sleep(1.0)
        if runs:
            med = {k: round(statistics.median(r[k] for r in runs if r[k] is not None), 1) if any(r[k] is not None for r in runs) else None for k in ("call", "applied", "painted")}
            results[tid] = {"median_ms": med, "runs": runs}
            print(f"{tid:14s} {json.dumps(med)} reloaded={any(r.get('reloaded') for r in runs)} (n={len(runs)})", flush=True)
    page.eval("(async()=>{const api=await window.apiPromise; await new Promise(r=>api.theme.setActiveTheme('', '', r));})()")
    json.dump({"rounds": o.rounds, "server": o.server, "themes": results}, open(o.out, "w"), indent=1)


if __name__ == "__main__":
    main()
