# Patches for IceFin Player

`plaza-named-colours.patch` gives every colour Plaza's stylesheet hard-codes a name (decision G1, option (a)). Its 213 colour literals become 61 tokens in `themes/plaza/tokens.json`, each holding today's value, so nothing looks different. The 16 `#000` values inside masks are opacities, not colours, and stay.

`almanac-named-colours.patch` does the same for Almanac: 28 literals, of which 10 become colours the theme already has and 18 become 8 new tokens, all starting with `almanac`. Arcade, Baseline, Harbor, Mosaic and Orbit follow the same pattern; their numbers are in `docs/themes/icefin-others.md`.

- **Written by the converter** from the tables in `src/convert/icefin-colours/`, never by hand.
- **Applies to:** the `icefin-player` commit in each patch's `Applies-To` line.
- **Never applied from here.** It is the starting point for IceFin Player's own change in refinement R1, and until then for scratch copies in the lab.
- **Check it against another commit:** `npm run convert -- icefin-patch-check --repo ../icefin-player --ref <commit> --patch patches/icefin-player/<name>.patch`. It says whether the patch still applies, and exits 1 when it doesn't.
- **Plaza's names:** `channel<Kind>` and `channel<Kind>Deep` are the two tints of each library channel; `record*` and `disc*` the drawn discs; `shadow`, `artShade`, `gloss` and `onArt` the blacks and whites, whose strengths stay in the stylesheet through the engine's `-channel` form.
- **Licence:** the patches contain lines of IceFin Player, so they are GPL-2.0-only ([LICENSE](LICENSE)), unlike the rest of this repository's code.
