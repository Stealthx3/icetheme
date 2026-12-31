# Patches for IceFin Player

`plaza-named-colours.patch` gives every colour Plaza's stylesheet hard-codes a name (decision G1, option (a)). Its 213 colour literals become 61 tokens in `themes/plaza/tokens.json`, each holding today's value, so nothing looks different. The 16 `#000` values inside masks are opacities, not colours, and stay.

- **Applies to:** the `icefin-player` commit in the patch's `Applies-To` line.
- **Never applied from here.** It is the starting point for IceFin Player's own change in refinement R1, and until then for scratch copies in the lab.
- **Check it against another commit:** `npm run convert -- icefin-patch-check --repo ../icefin-player --ref <commit> --patch patches/icefin-player/plaza-named-colours.patch`. It says whether the patch still applies, and exits 1 when it doesn't.
- **Names:** `channel<Kind>` and `channel<Kind>Deep` are the two tints of each library channel; `record*` and `disc*` the drawn discs; `shadow`, `artShade`, `gloss` and `onArt` the blacks and whites, whose strengths stay in the stylesheet through the engine's `-channel` form.
- **Licence:** the patch contains lines of IceFin Player, so it is GPL-2.0-only ([LICENSE](LICENSE)), unlike the rest of this repository's code.
