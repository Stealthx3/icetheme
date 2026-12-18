#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Phase 3 spike: apply the compiled Glacier pack to IceFin Player's web layer through the spike web receiver.
# The app runs in the qt guest (icefin-start.sh, lab Jellyfin, signed in). For each IceFin layout theme
# given, it selects that theme (its screens stay app code), screenshots it, injects ice-receiver.iife.js and
# calls IceReceiver.applyCompiled(compiled, {profile}) in the page, waits, checks the values that won, and
# screenshots again. Nothing in the app is changed: the receiver runs as page script over CDP.
# Usage: python3 apply_glacier.py --compiled compiled.json --profile icefin.json --receiver ice-receiver.iife.js
#        [--themes baseline,plaza] [--out dir]
# (Page.eval sends our own fixed expressions to the page through CDP's Runtime.evaluate.)
import argparse
import json
import os
import time

import icefin_theme_load as base

CHECK = """
(() => {
  const cs = getComputedStyle(document.documentElement);
  const v = (n) => cs.getPropertyValue(n).trim();
  const body = getComputedStyle(document.body);
  return { background: v('--icefin-color-background'), accent: v('--icefin-color-accent'), focus: v('--icefin-color-focus'),
           text: v('--icefin-color-text'), cardRadius: v('--icefin-shape-cardRadius'), iceAccent: v('--ice-color-accent'),
           bodyBackground: body.backgroundColor, bodyColor: body.color,
           tokenSheetLast: document.head.lastElementChild && document.head.lastElementChild.id,
           pack: document.documentElement.dataset.icePack, variant: document.documentElement.dataset.iceVariant };
})()
"""


def main():
    a = argparse.ArgumentParser()
    a.add_argument("--compiled", required=True)
    a.add_argument("--profile", required=True)
    a.add_argument("--receiver", required=True)
    a.add_argument("--themes", default="baseline,plaza")
    a.add_argument("--server", default="jf1011")
    a.add_argument("--out", default=os.path.expanduser("~/icefin-glacier"))
    a.add_argument("--route", default="#/home", help="the screen to shoot, such as #/mypreferencemenu (a stock jellyfin-web page)")
    o = a.parse_args()
    os.makedirs(o.out, exist_ok=True)
    compiled = open(o.compiled).read()
    profile = open(o.profile).read()
    receiver = open(o.receiver).read()
    page = base.sign_in(o.server)
    report = {}
    route_tag = "" if o.route == "#/home" else "-" + o.route.strip("#/").split(".")[0].replace("/", "-")
    for tid in o.themes.split(","):
        # start each theme from the app's own look: drop what the receiver applied for the previous theme
        page.eval("document.getElementById('ice-theme')?.remove(); delete document.documentElement.dataset.icePack; "
                  "delete document.documentElement.dataset.iceVariant; true")
        page.eval("(async(id)=>{const api=await window.apiPromise; await new Promise(r=>api.theme.setActiveTheme(id,'',r));})(%s)" % json.dumps(tid))
        time.sleep(5)
        page, _ = base.connect()  # a theme with screen scripts may have remounted the page
        page.eval("location.hash = %s; true" % json.dumps(o.route), await_promise=False)
        time.sleep(4)
        before = page.eval(CHECK)
        page.screenshot(os.path.join(o.out, f"{tid}{route_tag}-before.png"))
        page.eval(receiver + "; true")
        result = page.eval("IceReceiver.applyCompiled(%s, { profile: %s })" % (compiled, profile))
        time.sleep(3)  # let tokenEngine's observer re-append its own sheet: specificity must still win
        after = page.eval(CHECK)
        page.screenshot(os.path.join(o.out, f"{tid}{route_tag}-glacier.png"))
        report[tid] = {"before": before, "apply": result, "after": after}
        print(tid, json.dumps({"ok": result.get("ok"), "ms": round(result.get("ms", 0), 1), "after": after}))
    json.dump(report, open(os.path.join(o.out, f"report{route_tag}.json"), "w"), indent=1)


if __name__ == "__main__":
    main()
