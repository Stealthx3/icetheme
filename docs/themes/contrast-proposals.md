# Proposed colours for the weak pairs, and the music's loudness

_Theme thread · 1 January 2027 · **a proposal: no pack and no app has been changed** · for refinement pass R1 in the apps_

The checker refuses 16 packs when they are submitted. This page gives a new value for every weak pair in [leaving-draft.md](leaving-draft.md), and says what the music needs. The colours belong to the apps, so they change there first, and the packs are converted again afterwards. New colours are the owner's to approve.

**How the values were found.** All 16.7 million sRGB colours were tried for each pair. The proposal is the one nearest to today's colour, with the hue kept within 2 degrees, that is readable on every ground the pack gives it: page, card and raised panel. Where the theme already has a fitting colour of its own, that one is used instead.

**How to read the tables**

- **Lowest** is the contrast on the worst of those grounds. Text needs 4.5. Rings, lines, dots and large bold letters need 3.
- **Step** is how far the colour moves, as a distance in OKLab times 100. About 2 is just visible side by side.
- **In brackets:** the nearest value that only clears the checker, which looks at cards alone. It is closer to today, but too weak on raised panels.
- **✓** marks what the checker reports. It can't see the others, which are in the apps' own code.
- **The pictures** are samples drawn from the values, each on the ground where it is weakest today. They are not screens.
- **Light** means a theme's first mode, as in IceFin. In Arcade, Baseline, Harbor and Almanac that one is dark too.

## For the owner: where the look changes most

1. **Dark text instead of white on bright buttons** (IceBreaker in dark mode, Plaza's accent, Arcade, Baseline). The accent itself stays. To keep white, the accent would have to get much darker: IceBreaker's `#40c6d6` would become `#1a828f`, Plaza's `#34bdf2` `#117fa9` and Arcade's `#1a9fff` `#0279ce`.
2. **Plaza's focus blue** gets clearly darker in light mode, `#027ea8`, and the text on it stays white. (The first version of this page had `#1292c2` with dark text. That fails on the screen itself, see [Plaza](#plaza).)
3. **Mosaic's focused home tiles** get a thin dark line around their white ring. It shows in light mode only.
4. **Orbit's text gets a panel under it** where it stands on the bright sky. Without one, either the sky or the text would have to turn dark.
5. **IceRom's green and amber** get clearly darker in light mode. No lighter shade of them can be read on its pages.

## IceBreaker

![IceBreaker's weak pairs, today and as proposed](contrast-icebreaker.svg)

<!-- table icebreaker-default -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text on the accent ✓ | dark | `#ffffff` | 2.05 | `#050507` | 9.96 | 88 | The text takes the page's own near-black; the accent stays |
| Info ✓ | dark | `#5c6bc0` | 3.42 | `#6e81d1` (`#6579ce`) | 4.53 | 7 | info |
| Success ✓ | light | `#388e3c` | 3.45 | `#2e792b` (`#337f2f`) | 4.53 | 6 | success |
| Destructive ✓ | light | `#e53935` | 3.54 | `#d40f1e` (`#d92325`) | 4.53 | 6 | difficulty |
| Accent as text | light | `#007c91` | 4.10 | `#107489` (`#087a90`) | 4.54 | 2 | primary |
| Faint text | dark | `#e6e8ec at 45%` | 3.82 | `#e6e8ec at 52%` | 4.63 | 5 | textMute: 52% instead of 45% |
| Faint text | light | `#1c1b1f at 55%` | 3.65 | `#1c1b1f at 63%` | 4.65 | 6 | textMute: 63% instead of 55% |

<!-- end -->

- **White is hard-coded** as the text on the accent, so this goes with the G14 work after the v3.5.0 merge.
- **People pick their own accent.** So IceBreaker should choose between near-black and white by which of the two reads better, rather than take one of them always. The accent of light mode keeps white (4.89 today, more with the new value).
- `icebreaker-client#8` may fix the accent as text in its own way. If so, that row falls away.

## IceFin Player

![IceFin's weak pairs, today and as proposed](contrast-icefin.svg)

**With each lighter error colour goes a dark `onError`.** IceFin's Delete button puts white on the error colour. White would fall to between 2.4 and 3.6 on the new ones. The theme's own dark text on the accent gives at least 4.8 there, in Arcade, Baseline, Orbit and Plaza's dark mode. Mosaic's dark mode has no such colour; its page colour `#111315` gives 6.24.

### Plaza

<!-- table icefin-plaza -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Focus ring ✓ | light | `#34bdf2` | 1.42 | `#027ea8` (`#1292c2`) | 3.03 | 20 | focus, in light mode only |
| Text on the accent ✓ | light | `#ffffff` | 2.16 | `#062433` | 7.42 | 75 | onAccent takes the dark mode's own value; the accent stays |
| Text on the focus colour | light | ground `#34bdf2` | 2.16 | ground `#027ea8` | 4.61 | 20 | nothing more: the text stays white |
| Ring of a focused round button | light | `#34bdf2 at 35%` | 1.16 | `#027ea8` | 3.03 | 35 | lines 130, 451, 562, 927 and 1051 (and 79, at 50%): the ring at full strength |
| Ring of a focused round button | dark | `#34bdf2 at 35%` | 1.90 | `#34bdf2` | 5.54 | 30 | the same lines; the colour stays |
| Ring of a focused or hovered pill, tab or row | light | `#34bdf2` | 2.03 | `#027ea8` | 4.34 | 20 | lines 170, 294, 544, 561, 866, 1127, 1181 and 1402: focus instead of accent |
| Error ✓ | light | `#e0514a` | 3.26 | `#c83031` (`#d5403f`) | 4.53 | 8 | error |
| Error ✓ | dark | `#e0514a` | 3.11 | `#fb7768` (`#f1685d`) | 4.53 | 10 | error, a value of its own for dark |
| Secondary text | light | `#3a4148 at 66%` | 3.61 | `#3a4148 at 76%` | 4.62 | 7 | textSecondary: 76% instead of 66% |
| Strong accent | light | `#1b8fd6` | 2.99 | `#0270ad` (`#007cbf`) | 4.53 | 10 | accentStrong |
| Strong accent | dark | `#1b8fd6` | 3.39 | `#3aa7ee` (`#2b9be1`) | 4.53 | 7 | accentStrong, a value of its own for dark |

<!-- end -->

- **The focus blue, measured as the app draws it** (read from its stylesheet, not from a screen). The first proposal, `#1292c2`, fell below its limits:
  - **The ring** was 3.00 on the plain page colour. But the field has fine darker stripes (2.84), and rings also stand on empty channels (2.83) and the bottom bar (2.33). `#027ea8` is 3.03 on the bar and 3.68 or more elsewhere.
  - **The dark text** was 4.52, but 3.67 where IceFin's shared dialogs draw the second line of a focused row at 85% strength. White on `#027ea8` is 4.61 at full strength, but 3.79 at 85%. So that line (`native/icefin/jellyfin-web.css` 158) has to go to full strength too, for every theme.
  - **Rounding** changes nothing: all values are measured after rounding to whole colour steps, and at 720p the thinnest ring is still over 2 pixels wide.
  - **A better colour alone isn't enough.** Round buttons draw their ring at 35%, which is 1.47 to 1.62 even with the new blue. Pills, tabs and rows draw it in the accent, which stays at 2.16. The pointer shows that same ring (line 544). The three ring rows in the table fix these.
- **One gradient mixes the old and new blues.** Line 514 should use the accent alone under its dark text. Line 759 (focus to strong accent) can stay: white on it is 4.61 to 5.35 in light mode, and the dark text 6.07 or more in dark mode.
- **Line 1065** has white hard-coded on the accent. It takes `onAccent`.

### Almanac

<!-- table icefin-almanac -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Time on the "now" colour | light | `#ffffff` | 3.10 | `#0a1a33` on `#ff704f` | 6.36 | 78 | line 241: the theme's own dark text |
| Now line, recording dot | light | `#ff5a3c` | 2.68 | `#ff704f` | 3.04 | 4 | nowLine; dark mode passes with either |
| Lyrics not yet sung | light | `#eef3ff at 45%` | 4.07 | `#eef3ff at 50%` | 4.74 | 4 | line 203: 50% instead of 45% |
| Lyrics not yet sung | dark | `#eef3ff at 45%` | 4.15 | `#eef3ff at 50%` | 4.91 | 4 | the same line |
| Second line of a played song | light | `#657695` | 2.89 | `#929cb1` | 4.81 | 13 | lines 213 and 214: full text colour in a played row, which stays at 60% |
| Second line of a played song | dark | `#606b81` | 3.12 | `#9095a3` | 5.58 | 14 | lines 213 and 214: full text colour in a played row, which stays at 60% |

<!-- end -->

### Arcade

<!-- table icefin-arcade -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text on the accent ✓ | light | `#ffffff` | 2.82 | `#04121f` | 6.70 | 82 | onAccent and onFocus take the dark mode's own value, in lines 627, 689, 876 and 908 too; the accent stays |
| Focused button, stock pages | dark | `#04121f` | 1.93 | `#ffffff` | 9.81 | 82 | lines 269, 451, 488, 493 and 518: white in both modes, as light mode has it today |
| First button of the details page | both | `#ffffff` | 1.93 | `#04121f` | 5.20 | 82 | line 727: the same dark text; the green stays |
| Error ✓ | light | `#e0453a` | 3.66 | `#f15a47` (`#e75040`) | 4.53 | 5 | error |
| Error ✓ | dark | `#e0453a` | 4.10 | `#f15a47` (`#e1463b`) | 5.08 | 5 | the same value |

<!-- end -->

**The band has to change first, or together with the accent's text.** Its text takes `onFocus`. If light mode's `onFocus` turns dark as well, today's fault in dark mode (1.93) would appear in light mode too.

### Baseline

<!-- table icefin-baseline -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text on the accent | both | `#ffffff` | 2.86 | `#000000 at 87%` | 6.53 | 82 | lines 120, 222, 279 and 309: the theme's own text on the accent |
| Error ✓ | light | `#c62828` | 2.90 | `#e7564e` | 4.53 | 11 | error |
| Error ✓ | dark | `#c62828` | 3.16 | `#e7564e` (`#de473f`) | 4.94 | 11 | the same value |
| Lyrics not yet sung | both | `#ffffff at 35%` | 3.22 | `#ffffff at 45%` | 4.56 | 8 | line 338: 45% instead of 35% |
| Button under the pointer | both | ground `#616161` | 4.02 | ground `#575757` | 4.55 | 4 | line 81: a slightly darker ground |
| Large white letters on a card | both | ground `#44bae1` | 2.24 | ground `#22a0c8` | 3.03 | 8 | kit.js line 234, second colour |
| Large white letters on a card | both | ground `#00a4db` | 2.86 | ground `#009fd6` | 3.03 | 1 | kit.js line 234, third colour |

<!-- end -->

Baseline's dark mode still doesn't reach its own screens (E3). That is work in its stylesheet, not a colour.

### Harbor

<!-- table icefin-harbor -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| White on the accent and focus ✓ | both | ground `#0f85a5` | 4.27 | ground `#1480a1` | 4.53 | 1 | cyan, a shade darker |
| Focus on the middle of the backdrop | light | `#0f85a5` | 2.77 | `#1480a1` on `#023145` | 3.03 | 1 | glow and backdropTop, darker, as the cyan can't get lighter |

<!-- end -->

White on the cyan asks for a darker cyan, and the backdrop asks for a lighter one. No cyan does both, so the middle of the backdrop gets darker. Dark mode's backdrop is dark enough (3.32).

### Mosaic

<!-- table icefin-mosaic -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text on the white panels | dark | ground `#ffffff` | 1.11 | ground `#1f2326` | 14.24 | 75 | mosaicPanel takes the dark mode's own surface (22 places) |
| White on green ✓ | both | ground `#009a00` | 3.74 | ground `#008a00` | 4.53 | 5 | green |
| Text on the focus colour | dark | `#ffffff` | 3.74 | `#111315` | 4.99 | 81 | onFocus takes the page's own near-black; focus keeps #009a00, as a value of its own |
| Focus ring | light | `#009a00` | 1.45 | `#106000` | 3.03 | 18 | focus, in light mode; the rings read focus instead of tile |
| Ring of a focused home tile | light | `#ffffff` | 1.34 | `#1f2326` | 5.80 | 75 | line 543: the white ring stays, with a thin line in the theme's own charcoal outside it |
| Error ✓ | dark | `#c8372d` | 2.60 | `#f16c5b` (`#e45e4e`) | 4.53 | 14 | error, a value of its own for dark |

<!-- end -->

- **Dark mode's focus gets a value of its own: today's `#009a00`.** The new, darker green is only 2.99 on raised panels, where `#009a00` is 3.62. No green is both 3 there and dark enough for white text, so the text on it turns dark (4.99).
- **Focus has to use the focus colour.** Lines 690 to 911 draw most of it with `tile` and a hard-coded white. Those lines take `focus` and `onFocus`, or the value above never reaches the screen. The white text over video can stay as it is.
- **New: light mode's ring is too weak low on the page.** The field darkens from `#ececee` to `#a2a1a4` at 82% of the height. Today's ring falls to 1.45 there, and Mosaic's own darker green `#007a00` to 2.16. `#106000` holds to that point. The last strip below it gets darker still, and only hints stand there.
- **New: a second, thin line around a focused home tile.** Its white ring is 1.34 to 2.73 on the light field, so only the tile's growth and its shadow show the focus. The ring stays, and a dark line goes around it in the theme's own charcoal `#1f2326`: 5.80 or more against the field, 15.83 against the white. In `--ms-lift` (line 543), which also serves the buttons of a title's page:

  ```css
  --ms-lift: 0 0 0 0.35vh #ffffff, 0 0 0 calc(0.35vh + max(0.2vh, 2px)) #1f2326, 0 1.2vh 2.6vh rgb(0 0 0 / 0.28);
  ```

  The line is about 2 pixels wide up to 1080p, and wider on larger screens. In dark mode it nearly vanishes into the field (1.18), and the white ring shows the focus as today.

### Orbit

<!-- table icefin-orbit -->

| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Text straight on the sky | light | ground `#cce18a` | 1.40 | ground `#353d45` | 10.84 | 53 | lines 489, 548 and 591: the text gets the theme's own panel under it; the sky stays |
| Initials on their tile | both | ground `#3f6e0c` | 2.36 | ground `#63a03a` | 4.53 | 16 | lines 107 and 330: a lighter dark end |
| Recording mark on what is on now | both | `#ff7a6b` | 2.15 | `#ffac9e` | 3.03 | 11 | line 624 |
| Error ✓ | light | `#d64541` | 2.51 | `#ff8173` | 4.54 | 15 | error |
| Error ✓ | dark | `#d64541` | 3.65 | `#e7594e` | 4.53 | 5 | error, a value of its own for dark |

<!-- end -->

The error colour is measured on cards only, because Orbit's own stylesheet never uses it: only IceFin's shared dialogs and messages do. On raised panels in light mode it would have to be a pale pink, `#ffb4aa`.

## IceRom

**Only a proposal: these themes are the owner's design, and nothing was changed.** One new set of stock colours fixes seven themes. Handheld's page is a mid green, so it needs a set of its own.

![IceRom's status colours in light mode, today and as proposed](contrast-icerom.svg)

<!-- table icerom -->

| Themes | Colour | Today | Lowest | Proposed | Lowest then | Step |
| --- | --- | --- | --- | --- | --- | --- |
| The seven | success | `#15a34a` | 2.55 | `#09752b` (`#12792f`) | 4.53 | 14 |
| The seven | warning | `#ca8a04` | 2.28 | `#8a5b00` (`#8f5f00`) | 4.55 | 17 |
| The seven | error | `#dc2626` | 3.74 | `#cc0316` (`#d20b1c`) | 4.53 | 4 |
| The seven | info | `#2563eb` | 4.01 | `#2458e4` (`#235de8`) | 4.53 | 3 |
| Handheld | success | `#15a34a` | 1.76 | `#125924` (`#045d21`) | 4.53 | 23 |
| Handheld | warning | `#ca8a04` | 1.57 | `#694600` (`#6e4800`) | 4.54 | 26 |
| Handheld | error | `#dc2626` | 2.58 | `#9f000d` (`#a4020e`) | 4.53 | 14 |
| Handheld | info | `#2563eb` | 2.77 | `#1038ce` (`#123cd1`) | 4.53 | 11 |

| Theme | Success | Warning | Error | Info |
| --- | --- | --- | --- | --- |
| Default | 2.67 → 4.74 | 2.38 → 4.76 | 3.92 → 4.74 | 4.19 → 4.74 |
| Aurora | 2.59 → 4.60 | 2.31 → 4.62 | 3.80 → 4.60 | 4.06 → 4.60 |
| Phosphor | 2.55 → 4.53 | 2.28 → 4.55 | 3.74 → 4.53 | 4.01 → 4.53 |
| Cabinet | 2.65 → 4.69 | 2.36 → 4.71 | 3.88 → 4.69 | 4.15 → 4.69 |
| Ember | 2.69 → 4.76 | 2.39 → 4.78 | 3.93 → 4.76 | 4.21 → 4.76 |
| Neon | 2.61 → 4.62 | 2.32 → 4.64 | 3.82 → 4.62 | 4.08 → 4.62 |
| Carbon | 2.56 → 4.55 | 2.28 → 4.56 | 3.75 → 4.54 | 4.02 → 4.55 |
| Handheld | 1.76 → 4.53 | 1.57 → 4.54 | 2.58 → 4.53 | 2.77 → 4.53 |

<!-- end -->

- **Phosphor sets the limit** for the seven, since its cards are the darkest.
- **These replace the values in leaving-draft B and C.** Those passed on pages and cards, but not on a raised panel that lies on a card (4.36 to 4.42).
- **Handheld also needs** its focus ring at 46% instead of 45%, and its muted text at 79% instead of 74%.
- Signal and the two high-contrast themes pass and stay as they are.
- **The sign-in screen** (leaving-draft D) is fixed in the app, not in a theme. White at 46% would be enough on the black card of the two high-contrast themes, for the labels (45% today) and the placeholders (25%).

## The music

**Turning each piece down is enough, for all 27.** I lowered a copy of each and measured it again: every one came to −16 LUFS or just below, and all peaks fell under −1 dBTP by themselves. Nothing has to be cut, compressed or composed again. The limits are −16 LUFS and −1 dBTP. All button sounds pass, and so do the background pieces and the menu sounds of Arcade and Harbor.

| Theme | Piece | Loudness (LUFS) | Peak (dBTP) | Turn down by (dB) |
| --- | --- | --- | --- | --- |
| Plaza | books | −11.5 | −1.4 | 4.6 |
| Plaza | boxsets | −11.9 | −0.7 ✗ | 4.2 |
| Plaza | folder | −13.4 | −1.3 | 2.7 |
| Plaza | homevideos | −11.3 | −2.1 | 4.8 |
| Plaza | livetv | −10.5 | −0.7 ✗ | 5.6 |
| Plaza | movies | −12.9 | −1.7 | 3.2 |
| Plaza | music | −12.3 | −3.2 | 3.8 |
| Plaza | nextup | −12.7 | −1.8 | 3.4 |
| Plaza | photos | −11.1 | −0.5 ✗ | 5.0 |
| Plaza | playlists | −14.0 | −1.9 | 2.1 |
| Plaza | resume | −11.9 | −1.0 | 4.2 |
| Plaza | startup | −11.3 | −1.0 | 4.8 |
| Plaza | tvshows | −11.8 | −1.0 | 4.3 |
| Almanac | goodbye | −14.1 | −3.9 | 2.0 |
| Almanac | startup | −11.7 | −1.6 | 4.4 |
| Arcade | goodbye | −11.0 | −1.6 | 5.1 |
| Arcade | startup | −11.7 | −1.0 | 4.4 |
| Baseline | goodbye | −10.6 | −0.9 ✗ | 5.5 |
| Baseline | startup | −10.7 | −0.4 ✗ | 5.4 |
| Harbor | goodbye | −11.6 | −1.6 | 4.5 |
| Harbor | startup | −11.3 | −1.0 | 4.8 |
| Mosaic | goodbye | −11.0 | −1.2 | 5.1 |
| Mosaic | guide | −15.5 | −6.6 | 0.6 |
| Mosaic | startup | −10.9 | −0.3 ✗ | 5.2 |
| Orbit | goodbye | −13.9 | −1.3 | 2.2 |
| Orbit | guide | −14.9 | −3.2 | 1.2 |
| Orbit | startup | −15.3 | −1.2 | 0.8 |

- **Render them again from their recipes** rather than lowering the finished files. Those are compressed already, and a second round costs quality. The recipes set each piece's level in one number (`LEVELS` in `scripts/icefin/theme_music/`). The soft limiter then works less, so the amounts above don't fit exactly. The new level of each piece, tried out on the recipes, is in work order W1 in the [exchange log](../exchange/LOG.md#w1-icefins-music-down-to-the-limit).
- **The background pieces stay as they are** (−19.0 to −22.5 LUFS). So the start pieces stand out less from them: by 3 to 7 dB instead of 7 to 10.
- **All pieces get quieter for people at the default volume** of 60%. By the coordinator's ruling the default volume is set again only together with this, after every theme is measured. Raising it lifts the background pieces too.
