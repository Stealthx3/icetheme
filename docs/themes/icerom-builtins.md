# IceRom's built-in themes

_Theme thread · one PR per two or three themes · each stays a draft until H1's additions are in and its contrast is settled_

**Source, pinned.** `romm-themeable` at `e1ca4a757`, `themeable/packs/<id>/`, read only with `git show`. Each becomes `packs/icerom-<id>` through the same converter and profile as [IceRom's default pack](icerom-default.md):

```bash
npm run convert -- icerom --repo ../romm-themeable --ref e1ca4a757 --profile profiles/icerom.json --pack aurora --out packs/icerom-aurora --license AGPL-3.0-only --license-file LICENSE --expected test/fixtures/icerom-aurora-e1ca4a757.json
```

**Licence.** AGPL-3.0-only, as romm-themeable. The art (logo, wordmark, loading logo, sign-in backgrounds, six covers) is original: the commits that added it say it was drawn for the project. Each pack has the licence text and a notice naming every file's source.

| Theme | Status | Why it was chosen, what it taught |
| --- | --- | --- |
| Aurora | converted (batch 1) | A typical theme: both modes, larger corners, its own art. Taught that the loading logo needs a slot |
| Phosphor | converted (batch 1) | Its own display font list and CRT glow. Both already fit |
| Signal | converted (batch 1) | Focus-ring widths by input mode. The converter now writes an `input` modifier when a theme sets them |
| High Contrast Dark, High Contrast Light | converted (batch 2) | One palette in both modes, and every text colour at 7:1. Showed that no theme reaches the sign-in screen's text (row 18) |
| Cabinet | converted (batch 3) | Its display font is Impact, which it names but doesn't ship; IceRom has the same behaviour today, so nothing changes |
| Handheld | converted (batch 3) | A coloured light page, where stock status colours fail badly (row 19) |
| Ember | converted (batch 3) | Leaves much of its light mode to IceRom's stock values, which the converter fills in |
| Neon, Carbon | next | Convert today with nothing new to add |

## Results

- **Fidelity (by values, not yet on screen):** all 81 targets give each theme's own value in every mode, six for the three accessibility themes. A few per theme are also read by hand from its `theme.json`. Converting again gives identical files.
- **Waiting for H1**, listed as `pending` in each fixture. Until then IceRom's own shows instead:
  - tab and app icons, 7 files each (row 5);
  - the browser-bar colour (row 6);
  - Aurora's and Phosphor's avatar gradient (row 7). The accessibility themes have none.
- **The sign-in screen:** only the text fields' background differs from today, in light mode (row 17). In the two high-contrast themes nothing differs, because their modes are the same.

## Contrast

Measured with the surfaces composited over the background, as the checker does from H1 on:

| Pair, on surface | Aurora dark / light | Phosphor dark / light | Signal dark / light |
| --- | --- | --- | --- |
| Text | 15.89 / 15.01 | 16.69 / 13.47 | 14.30 / 16.90 |
| Focus (needs 3) | 4.46 / 3.25 | 4.48 / 3.24 | 12.11 / 18.80 |
| Success | 10.07 / **2.76** | 10.41 / **2.70** | 6.94 / 6.70 |
| Warning | 10.51 / **2.46** | 10.86 / **2.40** | 12.11 / 6.93 |
| Error | 5.44 / **4.04** | 5.63 / **3.95** | 7.11 / 6.88 |
| Info | 9.73 / **4.32** | 10.05 / **4.23** | 7.43 / 7.07 |
| White on the accent (needs 3 here) | 3.64 / 4.86 | 4.17 / 5.44 | 5.18 / 6.69 |

Aurora and Phosphor don't set status colours, so they show IceRom's stock ones and share its shortfall in light mode (row 4). They come right when IceRom's are fixed. **Signal passes everything**, so contrast doesn't hold it back.

| Lowest on any ground, dark / light | Cabinet | Handheld | Ember |
| --- | --- | --- | --- |
| Text | 17.15 / 14.44 | 12.34 / 7.14 | 16.93 / 16.12 |
| Muted text | 6.75 / 6.64 | 5.32 / **4.09** | 5.94 / 7.52 |
| Faint text | **4.29** / **4.01** | **3.61** / **2.89** | **4.42** / **4.38** |
| Focus (needs 3) | 4.47 / 3.26 | 4.29 / **2.98** | 4.42 / 3.27 |
| Status colours, lowest | 5.63 / **2.49** | 4.92 / **1.59** | 5.25 / **2.52** |
| White on the accent (needs 3 here) | 5.20 / 5.88 | 5.12 / 7.20 | 3.49 / 5.04 |

None of the three sets status colours or a focus colour, so they show IceRom's stock ones. Muted and faint text are Cabinet's and Handheld's own, and IceRom's stock ones in Ember. **Handheld's light mode is the weakest of the ten** (row 19).

### The accessibility themes

Measured on all six grounds a theme draws (page, surface, raised, toast, panel, tooltip), in both modes:

| Lowest value | High Contrast Dark | High Contrast Light | Signal |
| --- | --- | --- | --- |
| Any text or status text | 7.17 | 7.04 | 6.70 |
| Focus ring (needs 3) | 12.64 | 18.80 | 12.11 |
| Strong border (needs 3) | 18.10 | 18.80 | 6.16 |
| White on the accent, its hover and pressed states | 4.56 | 9.17 | 5.18 |

**Every pair passes, and nothing was corrected in the packs.** "AAA text contrast", as IceRom describes the two high-contrast themes, is true of every text colour they control. "No motion" means their sign-in art is still; transitions keep IceRom's normal timing. The one place they fall short is IceRom's own: its sign-in and setup screens fix their own text strengths, 4.41:1 for field labels and 2.02:1 for placeholder text (row 18).
