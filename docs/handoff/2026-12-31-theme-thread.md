# Handoff: theme thread (2026-12-31)

**Worktree:** `icetheme-wt-themes`, beside the main checkout (never the receiver thread's checkout). One fresh branch from `main` per PR.

**PRs:** #8 to #14, #16 to #19, #21, #23, #25 to #27, #29 to #31 and #33 are merged, and H1 is #15. Almanac is `feat/almanac`.

**Exchange rows sent:** 2 and 8 (licence files, `licenseFiles` ruled by the coordinator), 3 (contrast on translucent surfaces, a receiver fault), and 5–7 (icons, browser-bar colour, gradient angle; the coordinator agrees with the proposals, pending the receiver thread). Row 4: IceRom's light status colours, an app limit. Coordinator's ruling: fixed in IceRom in R1, then reconvert; the pack stays a draft.

**Now:** all three proof themes are converted, by values: `packs/icerom-default`, `packs/icefin-plaza`, `packs/icebreaker-default`. So are IceRom's ten built-ins and IceFin's Almanac. All stay drafts for their apps' own contrast (rows 4, 10, 16, 18 to 20, 22), and all use spec 0.2.
**Next, in order:**
1. When IceRom carries the high-contrast fix: convert those two packs again from that commit, and remove `AHEAD` from `src/convert/cli.ts`.
2. After `icebreaker-client#8`: `appComputed` for `accentInk` and `focusLabel`, and its new colours.
3. When the receivers exist: the screen comparisons, with a lab slot from the coordinator.
4. IceFin's other themes, one pull request each, once the coordinator has answered the estimate given after Almanac: Arcade, Baseline, Harbor, Mosaic and Orbit; Lumen (448 hard-coded places) perhaps only after IceFin's R1. Each needs a colour table (`src/convert/icefin-colours/README.md`), its own tokens in the profile, a line in `THEMES` in `test/convert-icefin.test.ts`, and its contrast in `leaving-draft.md`. The table format was tried on all six with draft names: no hard-coded colour is left in a stylesheet, and no mode changes. Baseline also has five card colours in `kit.js`, which a table doesn't reach.
5. Tide and Media Center wait for IceFin (row 14).

**Notes:**
- After switching branches, `rm -rf dist` before `npm test`: stale `dist/` files from another branch fail the run.
- `romm-themeable` and `icefin-player` sit beside this repository. The reconversion tests use them when present and skip otherwise.

**Notes on the tests:**
- The IceBreaker reconversion test needs `ICEBREAKER_REPO` set to a repository that holds 6756ee9; it skips otherwise.
