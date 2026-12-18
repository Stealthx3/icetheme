#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
# Phase 3 spike: a minimal Chrome DevTools Protocol client (python3-websocket) for Qt WebEngine pages.
import json
import time
import urllib.request

import websocket


def page_ws(port, want=None, timeout=60):
    """The websocket URL of the first page target (optionally whose URL contains `want`)."""
    end = time.time() + timeout
    while time.time() < end:
        try:
            targets = json.load(urllib.request.urlopen(f"http://127.0.0.1:{port}/json", timeout=2))
            pages = [t for t in targets if t.get("type") == "page" and (not want or want in t.get("url", ""))]
            if pages:
                return pages[0]["webSocketDebuggerUrl"], pages[0].get("url")
        except OSError:
            pass
        time.sleep(0.5)
    raise TimeoutError(f"no page target on port {port}")


class Page:
    def __init__(self, ws_url):
        self.ws = websocket.create_connection(ws_url, timeout=120, suppress_origin=True)
        self.n = 0

    def call(self, method, **params):
        self.n += 1
        self.ws.send(json.dumps({"id": self.n, "method": method, "params": params}))
        while True:
            msg = json.loads(self.ws.recv())
            if msg.get("id") == self.n:
                if "error" in msg:
                    raise RuntimeError(msg["error"])
                return msg.get("result", {})

    def eval(self, expr, await_promise=True):
        r = self.call("Runtime.evaluate", expression=expr, awaitPromise=await_promise, returnByValue=True)
        if "exceptionDetails" in r:
            raise RuntimeError(r["exceptionDetails"].get("exception", {}).get("description") or r["exceptionDetails"])
        return r.get("result", {}).get("value")

    def screenshot(self, path):
        import base64
        data = self.call("Page.captureScreenshot", format="png")["data"]
        with open(path, "wb") as f:
            f.write(base64.b64decode(data))
