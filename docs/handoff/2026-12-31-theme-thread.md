# Handoff: theme thread (2026-12-31)

**Worktree:** `icetheme-wt-themes`, beside the main checkout (never the receiver thread's checkout). One fresh branch from `main` per PR.

**PRs:** #8 to #14, #16 to #19, #21, #23, #25 to #27, #29 to #31, #33, #34, #39, #46, #49, #51, #52, #59 and #60 are merged, and H1 is #15.

**Exchange rows sent:** 2 and 8 (licence files, `licenseFiles` ruled by the coordinator), 3 (contrast on translucent surfaces, a receiver fault), and 5–7 (icons, browser-bar colour, gradient angle; the coordinator agrees with the proposals, pending the receiver thread). Row 4: IceRom's light status colours, an app limit. Coordinator's ruling: fixed in IceRom in R1, then reconvert; the pack stays a draft.

**Now:** all three proof themes are converted, by values: `packs/icerom-default`, `packs/icefin-plaza`, `packs/icebreaker-default`. So are IceRom's ten built-ins and IceFin's Almanac, Arcade, Baseline, Harbor, Mosaic and Orbit. All stay drafts for their apps' own contrast (rows 4, 10, 16, 18 to 20, 22, 23), and all use spec 0.2.
**Proposed, for the owner:** a colour for every weak pair, and the music's levels: `docs/themes/contrast-proposals.md` (written by `scripts/proposals/build.mjs` from `pairs.mjs`). The owner's answer on the colours is awaited; until then no app changes one. Plaza's and Mosaic's focus are measured as drawn (exchange row 25).
**Handed over:** the music's new levels to IceFin's session, work order W1 in `docs/exchange/LOG.md`. When its commit arrives, convert the seven IceFin packs again.
**Next, in order.** Each waits for an app, the owner or the web receiver.
0. After icetheme#56 and #57: read the two high-contrast style sheets against R8 once more.
1. When IceRom can switch style sheets off (exchange row 24): `web-css` in `profiles/icerom.json`. Both high-contrast packs are converted from IceRom 2.0.6 and bring its `classic.css`.
2. After `icebreaker-client#8`: `appComputed` for `accentInk` and `focusLabel`, and its new colours.
3. When the receivers exist: the screen comparisons, with a lab slot from the coordinator. Start with the first round of every pack (`docs/themes/screen-comparison.md`).
4. After IceFin's R1: Lumen (448 hard-coded places, and blur, tint and parallax settings no converted theme has), then all seven converted themes again from IceFin's new commit. Their R1 list is E to F in `docs/themes/leaving-draft.md`; E3 starts with Mosaic's unreadable dark mode.
5. Tide and Media Center wait for IceFin (row 14).

**Notes:**
- After switching branches, `rm -rf dist` before `npm test`: stale `dist/` files from another branch fail the run.
- `romm-themeable` and `icefin-player` sit beside this repository. The reconversion tests use them when present and skip otherwise. `ICEROM_REPO` names another copy of `romm-themeable`; the high-contrast test needs one that holds 052f25002.

**Notes on the tests:**
- The IceBreaker reconversion test needs `ICEBREAKER_REPO` set to a repository that holds 6756ee9; it skips otherwise.
