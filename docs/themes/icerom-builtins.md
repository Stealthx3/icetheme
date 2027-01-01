# IceRom's built-in themes

_Theme thread · one PR per two or three themes · each stays a draft until its contrast is settled in IceRom_

**Source, pinned.** `romm-themeable` at `e1ca4a757`, and for the two high-contrast themes at `052f25002` (IceRom 2.0.6, which changed only those two), `themeable/packs/<id>/`, read only with `git show`. Each becomes `packs/icerom-<id>` through the same converter and profile as [IceRom's default pack](icerom-default.md):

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
| Neon, Carbon | converted (batch 4) | Nothing new needed. All ten built-ins are now converted |

## Results

- **Fidelity (by values, not yet on screen):** all 90 targets give each theme's own value in every mode, six for the three accessibility themes. A few per theme are also read by hand from its `theme.json`. Converting again gives identical files.
- **Nothing waits for the format any more.** With spec 0.2 each pack also carries its tab and touch icons, browser-bar colour, avatar gradient, licence text and notice.
- **The sign-in screen** draws today's colours in both modes, tested by values (row 17).
- **The two high-contrast packs bring a style sheet,** the only ones here that do. It is IceRom's `classic.css`, byte for byte, for what colours can't reach on the classic screens: text on covers and on the login picture, links, notes, and the edges of sign-in fields and buttons. It has no animation, so it never needs the `motion` answer. It passes the check at every trust level. Where the pack is untrusted, each person is asked before it is used.
- **IceRom can't use that sheet through IceTheme yet.** The app needs a way to switch style sheets off first (receiver rule R8), so `profiles/icerom.json` doesn't turn on `web-css` (row 24). Until then the packs' colours do most of the work: body, secondary, red, green and grey text on the page, cards and top layer stay at 7:1, as the test checks without the sheet. The strength of secondary text is a token as well, read from the sheet.

## Contrast

Measured with the surfaces composited over the background, as the checker does:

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

| Lowest on any ground, dark / light | Neon | Carbon |
| --- | --- | --- |
| Text | 16.25 / 14.76 | 17.28 / 15.21 |
| Muted text | 6.36 / 7.14 | 6.70 / 7.18 |
| Faint text | **4.03** / **4.25** | **4.21** / **4.25** |
| Focus (needs 3) | 4.46 / 3.26 | 4.47 / 3.25 |
| Status colours, lowest | 5.78 / **2.46** | 5.82 / **2.43** |
| White on the accent (needs 3 here) | 4.90 / 6.48 | 4.36 / 5.80 |

Both use IceRom's stock status and focus colours; muted and faint text are their own.

### The accessibility themes

**On IceRom's new screens, the default.** The classic screens are an exception, below. Measured on all six grounds a theme draws there (page, surface, raised, toast, panel, tooltip), in both modes:

| Lowest value | High Contrast Dark | High Contrast Light | Signal |
| --- | --- | --- | --- |
| Any text or status text | 7.17 | 7.04 | 6.70 |
| Focus ring (needs 3) | 12.64 | 18.80 | 12.11 |
| Strong border (needs 3) | 18.10 | 18.80 | 6.16 |
| White on the accent, its hover and pressed states | 4.56 | 9.17 | 5.18 |

**Every pair passes on the new screens, with nothing corrected for them.** "AAA text contrast", as IceRom describes the two high-contrast themes, is true there of every text colour they control. "No motion" means their sign-in art is still; transitions keep IceRom's normal timing. There they fall short only where IceRom fixes the colours itself: its sign-in and setup screens fix their own text strengths, 4.41:1 for field labels and 2.02:1 for placeholder text (row 18).

**On the classic screens the two high-contrast themes failed until IceRom 2.0.6** (row 20). This is IceRom 2.0.5, dark / light mode, worked out from IceRom's and Vuetify 4.2.2's source, not yet seen on screen:

| On the classic screens | High Contrast Dark | High Contrast Light | Signal |
| --- | --- | --- | --- |
| Body text on the page | 21.00 / **1.00** | **1.00** / 16.07 | 18.92 / 16.07 |
| Text on cards | 18.73 / **1.11** | **1.00** / 16.07 | 17.12 / 16.07 |
| `toplayer`'s own text | 15.76 / 17.21 | 15.76 / 17.21 | 15.76 / 17.21 |
| `text-medium-emphasis` on `toplayer` | 8.37 / 5.40 | 8.37 / 5.40 | 8.37 / 5.40 |
| `text-romm-red` on `toplayer` | **3.42** / **3.78** | **3.42** / **3.78** | **3.42** / **3.78** |
| `text-romm-green` on `toplayer` | 6.20 / **2.08** | 6.20 / **2.08** | 6.20 / **2.08** |

Bold is under 4.5:1; the two high-contrast themes aim for 7:1, which medium-emphasis text misses in light mode. The `toplayer` rows are the same as stock IceRom's, because no accessibility theme changes any colour in them. The other seven built-ins keep readable body text there, since none turns a dark mode light or a light one dark.

Since 2.0.6, the lowest values in the two packs are 13.69:1 for body text, 8.13:1 for secondary text and 7.06:1 for the red, green and grey. High Contrast Dark keeps the stock green, because the classic library table draws fixed white text on it. A test holds them all at 7:1, and every other IceRom pack's text there at 4.5:1.
