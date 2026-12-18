# Phase 3: the end-to-end spike

_18 December 2026, branch `feat/phase-3-spike`. Throwaway code: nothing here ships, and Phase 4 builds the real receivers. The plan's exit test for Phase 3 is "the pack applies in all three; every gap is listed with options"._

One compiled pack, **Glacier** (`packs/glacier`, compiled by `icetheme compile`, `sha256:116d0028…`), applied in:

| App | Where | Glue | Result | Fit report |
| --- | --- | --- | --- | --- |
| **IceRom** (`romm-themeable` 7122760d5) | Patched web UI on RomM 5.4.1 with test cartridges: sign-in, home, platform library; RomM's dark and light modes | The spike web receiver injected as a page script | Applies in 3–7 ms. Signed-in screens change 72–93% of pixels | [icerom/fit-report.json](icerom/fit-report.json): needs-review, 14 applied, 7 declined |
| **IceFin Player** (`icefin-player` b5229fef) | Its WebEngine page against the lab Jellyfin: home under 5 of its themes, and a stock jellyfin-web page | The same receiver over CDP | Applies in 4–10 ms. Stock pages fully, scripted themes partly | [icefin/fit-report.json](icefin/fit-report.json): needs-review, 8 applied, 1 adapted, 11 declined |
| **IceBreaker** (`argosy-desktop` 0102ade60) | The desktop app headless: first-run welcome | A pure-Kotlin reader plus a two-hunk `Theme.kt` patch in a scratch copy | Loads in 22–31 ms, start time unchanged. 90% of pixels change | [icebreaker/fit-report.json](icebreaker/fit-report.json): needs-review, 7 applied, 1 adapted, 13 declined |

Every gap, with options and a recommendation: **[GAPS.md](GAPS.md)** (G1 to G17).

## The Phase 0 baselines

| Baseline | Result | Where |
| --- | --- | --- |
| IceFin Player theme load time (switch → token sheet in the page, median of 7) | 19–28 ms for the 8 themes that switch live; 342 ms (Media Center) and 378 ms (Tide), which reload the page | [icefin/README.md](icefin/README.md), `baselines/icefin-theme-load*.json` |
| IceBreaker start time (warm, median of 8) | window 1,639 ms, first frame 1,878 ms, first screen ready 2,666 ms; cold 1,889 / 2,152 / 2,935 ms | [icebreaker/README.md](icebreaker/README.md), `baselines/icebreaker-start-*.tsv` |

Both ran in icetheme's own lab guests: 8 vCPUs, software rendering, Xvfb. They are this guest's figures. Phase 6 compares against them on the same guest shape.

## Layout

| Path | What |
| --- | --- |
| `receiver-web/ice-receiver.mjs` | The spike web receiver: R2 (format, spec, hash), variant, overlay, profile, atomic apply. Browser and Node |
| `receiver-web/iife.mjs`, `sheet.mjs` | Wrap it as a page script; write a profile's stylesheet from the command line |
| `receiver-web/receiver.test.mjs` | `npm run spike-test`: hashes agree with the compiler, refusals, every profile target lands |
| `profiles/` | Spike app profiles for IceRom, IceFin Player and IceBreaker, with the extensions listed in G4 and G6 |
| `icerom/`, `icefin/`, `icebreaker/` | Per app: guest scripts, glue, the fit report, values read back, screenshots (stock on the left, Glacier on the right) |
| `baselines/` | The two baseline probes and their raw data |

## Running it again

Guests come from icetheme's lab configs (`lab.env` web, `lab.qt.env`, `lab.kotlin.env`; pool `VMDisks`). Use `icesuite lab up [qt|kotlin]` with `LAB_ENV` set to the config, at most two at once beside other sessions' guests. Each app goes in as a `git archive` of its `origin/main`, never a checkout. The scripts' headers give their usage:

- `icerom/guest-run.sh`
- `icefin/guest-build.sh`, then `baselines/icefin-start.sh`, `baselines/icefin_theme_load.py` and `icefin/apply_glacier.py`
- `icebreaker/guest-build.sh`, then `baselines/icebreaker_start.sh`

The servers come from the apps' and the lab's own scripts (IceFin Player's `servers.sh`, the lab's `servers/romm/up.sh`). Their generated sign-ins stay in the guests.
