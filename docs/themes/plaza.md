# Plaza (IceFin Player)

_Theme thread · second of the three proof themes (plan §9) · status: converted, compared by values; one value waits for H1, and the clone test waits for the web receiver_

**Source, pinned.** `icefin-player` at `d7d0fb44`, read only with `git show`: `themes/plaza/` (theme.json, tokens.json, styles.css, 14 scripts, 5 sounds, 14 music files).

## Licence and source of its assets

- **No fonts and no images.** Its library illustrations are drawn in code (`art.js`).
- **Sounds** (`sounds/*.wav`, 5): synthesised by `scripts/icefin/theme-sounds.py` from oscillator recipes. In its own words: "no recorded or sampled audio", "no sounds from a target". Its `--check` mode proves the files byte for byte.
- **Music** (`music/*.ogg`, 14, about 1.9 MB): original compositions rendered by `scripts/icefin/theme_music/plaza.py` and `synth.py`, with hashes in `plaza.lock.json`.
- **Licence:** IceFin Player is GPL-2.0 ("as inherited from Jellyfin Desktop") and its repository is public. Because the audio is generated, its source is the recipes. The pack ships the GPL-2.0 text as `license.txt`, and a `notice.txt` naming each file and the recipe that makes it at the pinned commit. The expression is GPL-2.0-only, since the README and LICENSE give no "or later" (coordinator, 31 Dec).

## Contrast (Plaza's own colours, measured first)

| Pair | Light (Plaza's default) | Dark |
| --- | --- | --- |
| Text on background / surface / bar | 8.76 / 10.35 / 6.80 | 14.62 / 12.11 / 12.79 |
| Secondary text on surface | **3.90** | 6.76 |
| Focus (`#34bdf2`) on surface / background | **2.16 / 1.83** (needs 3) | 6.39 / 7.72 |
| Text on accent | **2.16** | 7.42 |
| Strong accent on surface | **3.53** | 3.92 |
| Error on surface | **3.86** | **3.59** |

These are Plaza's own design: converted as it looks, logged as an app limit, fixed in IceFin in refinement R1 (as IceRom's row 4; coordinator, 31 Dec). The focus ring comes first: at 2.16:1 in the default scheme it affects everyone on a gamepad or remote. Glacier's spike failure was different: light text on Plaza's private light bar `#d0d1d8`, which no pack reached.

## Inventory

- **Tokens:** `tokens.json` has a light palette (6), 17 colours, `shape.cardRadius` and 11 OSD values. `theme.json` adds a dark scheme with 12 colours. IceFin's engine writes each token to the page as `--icefin-<group>-<name>`, and each colour's R G B as `…-channel`.
- **Styles:** `styles.css` reads 15 of those colours (surface 95 times, accent 70, secondary text 66, text 58 …), defines its own `--pz-*` variables, and holds 229 colour literals. 16 are `#000` in masks, which are opacities. The other **213 are 50 different colours**, nearly half of them black shadows.
- **Scripts:** no colour tokens; two drawn icons in `plaza.js` use `fill="#fff"`, which a CSS variable can't reach there. They stay as they are.
- **The `osd.*` tokens** are read only by scripts in the page, not by a native QML player.

## What the conversion gives

- **`profiles/icefin.json`**, IceFin's real profile for its page: 13 roles, 16 `app.icefin.*` tokens and 61 `app.icefin.plaza.*` tokens. Every target is a name IceFin has at the pinned commit (`test/fixtures/catalog.icefin.txt`) or one the patch adds. The nine themes not yet converted are marked `adapted: partial`, and so is Plaza until IceFin carries the patch.
- **`packs/icefin-plaza`:** Plaza's colours in light (the default) and dark, 5 sounds, 14 pieces of music (2.7 MB in all, limit 20 MB), and `app.icefin.layout.plaza` to keep IceFin's own screens.
- **`patches/icefin-player/plaza-named-colours.patch`:** the 213 literals as 61 named tokens with today's values.

```bash
npm run convert -- icefin --repo ../icefin-player --ref d7d0fb44 --theme plaza --profile profiles/icefin.json --out packs/icefin-plaza --license GPL-2.0-only --license-file LICENSE --expected test/fixtures/icefin-plaza-d7d0fb44.json --patch patches/icefin-player/plaza-named-colours.patch
```

## Results

- **Fidelity (by values, not yet on screen):** all 168 targets give Plaza's own value in light and dark, or are left alone so that IceFin's own theme keeps drawing them, with one exception below. 15 values are checked by hand against Plaza's files, without the converter. Converting again gives identical files.
- **The patch changes no colour:** with the tokens' values put back, every changed line equals the original.
- **Not exact yet:** `shape.cardRadius` is 1.1em and the pack says 1.1rem, the same only where the text is at the page's base size (row 9, agreed for H1). Three OSD radii (1.6em, 1.2em, 50%) and the OSD header's gradient (row 7) are left to IceFin's own theme, so they don't change.
- **Fit report:** `needs-review`. IceFin has no variables for some roles, and the 14 music slots and 5 sounds are declined because the web receiver has no audio yet (row 11). Plaza on IceFin still plays its own today.
- **Checker:** 0 errors at `draft`. Submitted, it would be refused for Plaza's own contrast and for its music's loudness (row 10), so it stays a draft.

## Where a pack's colours don't win

The pack's `:root[data-ice-pack]` outranks the plain `:root` IceFin's engine writes its tokens under. Two parts of IceFin go around it. **Plaza uses neither**, but the themes that do need IceFin's help (exchange row 14):

- **Time-of-day palettes** (`ui.timePalette`) set `--icefin-*` as inline styles on the root element, which beat any stylesheet. Only Tide uses them.
- **The native backdrop** takes its colours from the theme in C++, not from the page. Only Tide and Media Center have one.

## Not yet proven

- **The clone test in a guest**, with timing within 10%. It needs the web receiver.
- **The patch on a running IceFin.** It is proven line by line, not on screen.
- **Glacier on Plaza's screens.** The bar it couldn't reach (`color.bar`) now has a fallback from the pack's own colours, which should fix the unreadable text the spike found.
