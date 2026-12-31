#!/usr/bin/env python3
# SPDX-License-Identifier: MIT
"""Starts IceFin Player for capture.mjs: signed in to the test server, Plaza on, DevTools open. Lab guests only.

Uses IceFin's own lab harness (tests/icefin/web/labhost.py) from the source folder the build came from. Runs until
Enter is pressed or it is stopped, then closes the app.
Usage: python3 start-icefin.py <icefin-source> [--app ~/build/src/icefin-player] [--server jf12] [--port 9391] [--log icefin.log]
"""
import argparse, os, sys

ap = argparse.ArgumentParser()
ap.add_argument("source")
ap.add_argument("--app", default="~/build/src/icefin-player")
ap.add_argument("--server", default="jf12")
ap.add_argument("--port", type=int, default=9391)
ap.add_argument("--log", default="icefin.log")
a = ap.parse_args()
source = os.path.abspath(os.path.expanduser(a.source))
sys.path.insert(0, os.path.join(source, "tests", "icefin", "web"))
from labhost import LabHost  # noqa: E402

host = LabHost(os.path.join(source, "themes"), a.port, a.log, app=a.app, server=a.server)
try:
    host.use_theme("plaza")
    host.page.ws.close()  # capture.mjs connects next
    print(f"ready on port {a.port}; press Enter to close the app", flush=True)
    sys.stdin.readline()
finally:
    host.close()
