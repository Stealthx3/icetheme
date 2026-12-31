# Handoff: theme thread (2026-12-31)

**Worktree:** `icetheme-wt-themes`, beside the main checkout (never the receiver thread's checkout). One fresh branch from `main` per PR.

**PRs:** #8 to #12 are merged (Glacier's font, IceRom's default pack, Plaza, its scope fix, IceBreaker's inventory). IceBreaker's default pack is `feat/icebreaker-default`.

**Exchange rows sent:** 2 and 8 (licence files, `licenseFiles` ruled by the coordinator), 3 (contrast on translucent surfaces, a receiver fault), and 5–7 (icons, browser-bar colour, gradient angle; the coordinator agrees with the proposals, pending the receiver thread). Row 4: IceRom's light status colours, an app limit. Coordinator's ruling: fixed in IceRom in R1, then reconvert; the pack stays a draft.

**Now:** all three proof themes are converted, by values: `packs/icerom-default`, `packs/icefin-plaza`, `packs/icebreaker-default`. All stay drafts for their apps' own contrast (rows 4, 10, 16).
**Next, in order:**
1. Glacier's two fonts get `licenseFile`: its own small PR (`fix/glacier-licence-file`), now that #7 is merged.
2. When H1 merges: redo the three packs (`license-files`, `brand.icon`, the browser-bar token, Plaza's lengths and gradient, `appFonts` for IceRom and IceBreaker).
3. When the receivers exist: the screen comparisons, with a lab slot from the coordinator.
4. Then the other built-in themes, one at a time. Tide and Media Center wait for IceFin (row 14).

**Notes:**
- After switching branches, `rm -rf dist` before `npm test`: stale `dist/` files from another branch fail the run.
- `romm-themeable` and `icefin-player` sit beside this repository. The reconversion tests use them when present and skip otherwise.

**Settled with the receiver thread (31 Dec), arriving in H1 after #7 merges:**
- **Row 2:** `fonts[].licenseFile` is in #7. Follow-up PR after #7: Glacier's two fonts get `licenseFile`, and fill in row 2's answer ("spec 0.2 part 2, #7").
- **Row 8:** manifest `licenseFiles`, plus a new rule `license-files` (warning in draft, error once submitted, unless the licence is CC0-1.0, 0BSD or Unlicense). Use it in icerom-default (`license.txt`, `notice.txt`) and Plaza.
- **Row 3:** `contrast` composites translucent surfaces. Recheck icerom-default; the real light status shortfalls should then be the only warnings.
- **Row 5:** `brand.icon` (SVG or PNG of 512px or more) gives favicon.svg, 16, 32, .ico, 192 and 512. `brand.icon.touch` (opaque, 180px or more) is optional and falls back to `brand.icon` over `color.background`, inset 12%. Use both for the IceRom built-ins.
- **Row 6:** `meta:theme-color` follows the active variant. IceRom's profile maps it from `app.icerom.color.browser-bar`, falling back to `color.background`. The converter writes one value in every variant: a built-in's `pwa.themeColor` (its dark background in all 10), and for the **default pack IceRom's stock `#2a0145`** (`frontend/index.html` line 15), which is not its background `#07070f`. Without that token the fallback would change the bar. Add it to the profile, the converter and the fidelity fixture when H1 lands.
- **Row 7:** the gradient target `{format: "linear-gradient", angle}`, with the stops as a DTCG gradient token. IceRom avatar is `app.icerom.color.avatar-gradient` at angle 135; Plaza's `osd.headerBackground` is at 180.
- **Row 9:** `$value` in rem (DTCG-valid), and the exact length in `$extensions["org.icesuite.relative"]`. Plaza: cardRadius 1.1rem, panel 1.6rem, menu 1.2rem; buttonRadius 50% → `$value` 9999px. The `osd.*` tokens are page-only, so nothing here needs `emBase`. `%` is web-only, so elsewhere the `$value` is used.
- The IceBreaker reconversion test needs `ICEBREAKER_REPO` set to a repository that holds 6756ee9; it skips otherwise.
