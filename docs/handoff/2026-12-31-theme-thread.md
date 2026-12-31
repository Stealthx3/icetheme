# Handoff: theme thread (2026-12-31)

**Worktree:** `icetheme-wt-themes`, beside the main checkout (never the receiver thread's checkout). One fresh branch from `main` per PR.

**PRs:** #8 to #14 and #16 to #18 are merged (eight of IceRom's ten built-ins). Neon and Carbon, the last two, are `feat/icerom-builtins-4`. H1 is #15 (the receiver thread's).

**Exchange rows sent:** 2 and 8 (licence files, `licenseFiles` ruled by the coordinator), 3 (contrast on translucent surfaces, a receiver fault), and 5–7 (icons, browser-bar colour, gradient angle; the coordinator agrees with the proposals, pending the receiver thread). Row 4: IceRom's light status colours, an app limit. Coordinator's ruling: fixed in IceRom in R1, then reconvert; the pack stays a draft.

**Now:** all three proof themes are converted, by values: `packs/icerom-default`, `packs/icefin-plaza`, `packs/icebreaker-default`. All stay drafts for their apps' own contrast (rows 4, 10, 16).
**Next, in order:**
1. IceRom's remaining built-ins, two or three per PR (`docs/themes/icerom-builtins.md`): all ten are converted once `feat/icerom-builtins-4` merges. Then stop and tell the coordinator.
2. When H1 merges, one PR for the packs (H1's final forms, from the receiver thread):
   - **Licences:** manifest `licenseFiles`, `.txt` files under `assets/`, so `license.txt` and `notice.txt` move there in icerom-default, icefin-plaza and icebreaker-default (converters, packs and tests). Glacier needs its CC-BY-4.0 text as well as its fonts' `licenseFile`. Missing files are an error once submitted.
   - **IceRom:** `app.icerom.color.browser-bar` on the target `meta:theme-color` (default pack `#2a0145`); the avatar gradient as `{"format": "linear-gradient", "angle": 135}`; `appFonts` for "Twemoji Country Flags".
   - **IceRom's sign-in fields (row 17):** `app.icerom.color.signin-field` with today's light and dark values in every IceRom pack, named by the pin; test that nothing changes.
   - **Glacier's test** in `test/packs.test.ts` goes back to `published`.
   - **Plaza:** the four relative lengths as `$extensions["org.icesuite.relative"]` beside a `$value` (50% → 9999px), and `osd.headerBackground` as a gradient (no angle means 180). Its sounds and music then apply on the web receiver.
   - **IceBreaker:** `appFonts` for Roboto.
   - **Later, for the built-ins:** `brand.icon` (square SVG, or PNG of 512px or more) and `brand.icon.touch` (180px or more).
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
