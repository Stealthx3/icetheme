# What each pack needs before it can leave draft

_Theme thread · 31 December 2026 · measured with `icetheme check --state submitted` and `icetheme fit --state submitted` on spec 0.2 · for refinement pass R1 in the apps_

A pack leaves draft when three things are done: the checker accepts it as submitted, it has been compared on screen with the app, and anything the owner has to decide is decided. No pack waits for the format any more.

**A proposed colour for every pair below, with before and after pictures, and what each piece of music needs:** [contrast-proposals.md](contrast-proposals.md).

**Contrast fixes happen in the app, not in the pack.** The packs reproduce what each app draws today, so the app's colours change first and the pack is converted again from that commit.

| Pack | The checker, as submitted | Who acts next | What proves it's done |
| --- | --- | --- | --- |
| Glacier | passes, also as published | **Theme thread:** nothing before the freeze | `test/packs.test.ts` checks it as `published`. No app theme to compare it with |
| IceRom: Signal | passes | **Theme thread:** the screen comparison | the comparison (below) |
| IceRom: High Contrast Dark, High Contrast Light | pass; converted from IceRom 2.0.6 | **IceRom:** a way to switch style sheets off (A), and the sign-in text (D). Then **theme thread:** the screen comparison | the comparison, on both screen sets |
| IceRom: default, Aurora, Phosphor, Cabinet, Ember, Neon, Carbon | 4 errors each: the light status colours | **IceRom:** stock status colours (B). Then **theme thread:** convert all seven again | 0 errors as submitted; the comparison |
| IceRom: Handheld | the same 4 errors, lower values | **IceRom:** Handheld's own light colours (C). Then **theme thread:** convert again | 0 errors as submitted, muted text at 4.5:1 and the focus ring at 3:1 on every ground; the comparison |
| IceFin: Plaza | 5 contrast and 16 loudness errors | **IceFin:** colours (E) and music (F). Then **theme thread:** convert again | 0 errors as submitted, audio included; the comparison |
| IceFin: Almanac | 2 loudness errors; 4 contrast pairs the checker can't see | **IceFin:** colours (E2) and music (F). Then **theme thread:** convert again | 0 errors as submitted, audio included, and the four pairs in E2 measured again; the comparison |
| IceFin: Arcade, Baseline, Harbor, Mosaic, Orbit | 2 or 3 contrast and 2 to 4 loudness errors each, and the pairs in E3 | **IceFin:** colours (E3) and music (F). Then **theme thread:** convert again | 0 errors as submitted, audio included, and the pairs in E3 measured again; the comparison |
| IceBreaker: default | 4 contrast errors | **IceBreaker:** colours (G), after its v3.5.0 merge. Then **theme thread:** convert again | 0 errors as submitted; the comparison on desktop and Android |

The owner also sees the new colours of B, C, E and G before they ship (last section). After every new conversion, `npm test` compares the pack with the app's values at the new commit.

**Signal is closest:** it needs only the screen comparison.

IceRom's packs also give a `font-files` warning for "Twemoji Country Flags", which IceRom supplies itself, and Cabinet one for Impact, which stays unshipped as in IceRom today. Neither holds a pack back.

## IceRom

**A. Classic screens, both high-contrast themes** (exchange rows 20 and 24). IceRom 2.0.6 has the fix, and both packs are converted from it. Part of it is a style sheet, which IceRom may only use through IceTheme once it has a way to switch sheets off (receiver rule R8). Then `web-css` goes into `profiles/icerom.json`.

**B. Stock status colours in light mode** (row 4). One change fixes seven packs. Lowest contrast on any ground across the seven, raised panels on a card included: success 2.55, warning 2.28, error 3.74, info 4.00. Phosphor's raised panels set the limit. The proposed set, with pictures, is in [contrast-proposals.md](contrast-proposals.md). It replaces the one that stood here, which missed raised panels on a card and reached only 4.36 to 4.42 there. Signal's own set would pass too, but its hues are chosen for colour blindness.

**C. Handheld's light mode** (row 19, agreed). Its page is a mid green, so it needs its own colours:

- **Status colours**, 1.57 to 2.77 today; the proposed set is on the same page.
- **Focus ring**, 2.97 on its panels, needs 3: 46% instead of 45%.
- **Muted text** needs 4.5: 79% instead of 74%. The checker doesn't test muted text, so this one is a promise to keep, not an error it reports.

**D. Sign-in text** (row 18). IceRom fixes it as white at 75%, 45% and 25%. On the high-contrast themes' black card that is 11.45, 4.41 and 2.02:1. The checker can't see it, because no pack controls it. It doesn't stop submission, but it does limit what the two themes may claim.

## IceFin Player

**E. Plaza's colours** (row 10), focus ring first, because it affects everyone on a remote or gamepad:

| Pair | Today | Needs |
| --- | --- | --- |
| Focus ring on background / surface, light | 1.83 / 2.16 | 3 |
| White on the accent, light | 2.16 | 4.5 |
| Error on surface, light / dark | 3.86 / 3.59 | 4.5 |
| Secondary text on surface, light (not tested by the checker) | 3.90 | 4.5 |
| Strong accent on surface, light / dark (not tested by the checker) | 3.53 / 3.92 | 4.5 |

**E2. Almanac's colours** (row 22). The checker passes it, since these pairs are in its stylesheet and not in shared roles:

| Pair | Place | Today, light / dark | Needs |
| --- | --- | --- | --- |
| White on the "now" colour `#ff5a3c` | `themes/almanac/styles.css` line 241 | 3.10 / 3.10 | 4.5; its own dark text `#0a1a33` would give 5.61 |
| Lyrics not yet sung | line 203 | 4.06 / 4.14 | 4.5; a strength of 0.5 instead of 0.45 would give 4.71 / 4.88 |
| Second line of a song already played | lines 213 and 214 | 2.88 / 3.11 | 4.5 |
| Now line and recording dot on `live` | lines 410 and 411 | 2.68 / 4.20 | 3 |

**E3. Arcade, Baseline, Harbor, Mosaic and Orbit** (row 23). Two are more than a weak pair, so they come first:

1. **Mosaic's dark mode can't be read on its panels.** The panels are hard-coded `#ffffff`, and the text turns to `#f2f3f3`: **1.11**. It affects lists, buttons, the guide, search, the player's queue and the forms on stock pages (`styles.css` lines 682 to 910, 22 places). The patch gives them one name, `mosaicPanel`, so one dark value for dark mode fixes them all.
2. **Baseline's dark mode doesn't reach its own screens.** Its colours are fixed at the top of `styles.css`, lines 6 and 7, and it reads none of the theme's. It can be read, but choosing Dark changes only the stock pages.

The checker reports the pairs marked ✓. The rest are in the stylesheets, measured with each theme's own variables and its later rules taken into account.

| Theme | Pair | Place in `themes/<theme>/styles.css` | Today, light / dark | Needs |
| --- | --- | --- | --- | --- |
| Arcade | White on the accent ✓ | lines 627, 689, 876 and 908 | 2.82 / 2.82. The theme's own text on the accent is dark in dark mode (6.70), but these lines hard-code white | 4.5 |
| Arcade | Focused buttons and menu entries of the stock pages, and three small buttons: dark text on the dark band `panelEdge`, which dark mode leaves as it is | lines 269, 451, 488, 493 and 518 | 9.81 / **1.93** | 4.5 |
| Arcade | First button of the details page: white on green | line 727, under the pointer 736 | 2.35, under the pointer 1.93 | 4.5 |
| Arcade | Error on surface ✓ | the token | 4.10 / 4.48 | 4.5 |
| Baseline | White on the accent | lines 120, 222 and 279; at 80% in line 309 | 2.86; 2.32 | 4.5; the theme's own dark text on accent gives 6.52 |
| Baseline | Lyrics not yet sung | line 338 | 3.20 | 4.5 |
| Baseline | A button under the pointer | line 81 | 4.00 | 4.5 |
| Baseline | Error on surface ✓ | the token | 2.90 / 3.33 | 4.5 |
| Baseline | White on a card without a picture, large and bold | `kit.js` line 234: `#00455c`, `#44bae1`, `#00a4db`, `#1c4c5c`, `#007ea8` | 2.24 on `#44bae1`, 2.86 on `#00a4db`; the others pass | 3 |
| Harbor | White on the cyan accent and focus ✓ | every focused entry, 42 rules | 4.27 / 4.27 | 4.5 |
| Harbor | Focus on the middle of the backdrop | the tokens `focus` and `backdropTop` | 2.77 / 2.77 | 3 |
| Mosaic | White on green ✓ | played marks, focused entries, the skip button | 3.74 / 3.74 | 4.5; `#007a00` gives 5.55 |
| Mosaic | Error on surface ✓ | the token | 5.20 / 3.05 | 4.5 |
| Orbit | Text straight on the sky's light band | the ground in lines 18 to 20, and lines 489, 548 and 591 | **1.40** / 11.99 | 4.5 |
| Orbit | Initials on the dark end of their tile | lines 107 and 330 | 2.36 / 2.36 | 4.5 |
| Orbit | Recording mark on what is on now | lines 617 and 624 | 2.15 / 2.15 | 3 |
| Orbit | Error on surface ✓ | the token | 2.51 / 3.65 | 4.5 |

**A colour that doesn't exist:** Arcade and Harbor use `--icefin-color-tile`, which neither sets, so a browser drops the whole line. A person's initials then have no ground of their own (Arcade 181, Harbor 186), and the rings behind the music aren't drawn (399 and 404).

**F. The music of all seven converted themes** (rows 10, 22 and 23). Start and goodbye pieces, in LUFS: Arcade −11.7 and −11.0, Baseline −10.7 and −10.6, Harbor −11.3 and −11.6, Mosaic −10.9 and −11.0, Orbit −15.3 and −13.9. The guide's piece is −15.5 in Mosaic and −14.9 in Orbit. Baseline's two and Mosaic's start piece also peak above −1 dBTP. Their background pieces pass. Almanac's start piece is −11.7 LUFS and its goodbye −14.1; its background piece passes. For Plaza, 13 of 14 pieces are −10.5 to −14.0 LUFS, and three also peak above −1 dBTP. Lowering the level alone is enough for all 27 pieces. IceFin renders them again at −16 LUFS and −1 dBTP. Its default volume changes only together with that, after every theme's music is measured.

**The named-colours patches.** `patches/icefin-player/` has one for each converted theme. They have to be in IceFin before a pack can change all of those themes' colours. The default looks don't need them.

**Before Tide and Media Center are converted** (row 14): the time-of-day palette switches off while a pack is active, and the native backdrop takes the pack's colours.

## IceBreaker

**G. The default look's colours** (row 16), white on the accent first, since it is the text on every filled button:

| Pair | Today | Needs |
| --- | --- | --- |
| White on the accent, dark | 2.05 | 4.5 |
| Info on surface, dark | 3.78 | 4.5 |
| Success on surface, light | 3.74 | 4.5 |
| Destructive on surface, light | 3.85 | 4.5 |
| Faint text on surface, dark / light (not tested by the checker) | 3.90 / 3.75 | 4.5 |
| Accent as text on surface, light (not tested by the checker) | 4.45 | 4.5 |

White is hard-coded in many places, so it goes with the G14 work after the v3.5.0 merge. `icebreaker-client#8` is meant to fix the accent as text, and adds colours the pack then has to carry.

## On screen

Every pack was compared by values, against the app's source. No one has yet seen one drawn. That needs, in this order:

The recipe and the tools are ready for every IceRom and IceFin pack, with a short first round for all of them: `docs/themes/screen-comparison.md`.

1. **Receiver thread and the apps:** the web receiver for IceRom and Plaza, the Compose receiver for IceBreaker, and a test build of each app that uses it.
2. **Coordinating session:** a slot for one lab guest per app.
3. **Theme thread:** each app's main screens side by side, app theme against pack, in both modes. It's done when the pictures match, or each difference is a row in `docs/exchange/LOG.md`. For IceRom also sign-in in light mode and the classic screens; for IceBreaker a picked accent, and Android, where the computed colours may round differently.

Signal and Plaza are good first ones: Signal needs nothing else, and Plaza uses the most of the format.

## For the owner

1. **IceRom's high-contrast fix (A):** release it now as a small fix version, or let it wait. Already asked by the coordinating session.
2. **The new colours (B, C, E, G):** these change how the apps look today, slightly for IceRom's status colours, more for Plaza's focus ring and IceBreaker's buttons. The proposals and pictures are in [contrast-proposals.md](contrast-proposals.md).
