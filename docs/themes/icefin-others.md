# Arcade, Baseline, Harbor, Mosaic and Orbit (IceFin Player)

_Theme thread · 31 December 2026 · status: converted, compared by values; drafts until IceFin's R1_

**Source, pinned.** `icefin-player` at `d7d0fb44`, the commit Plaza and Almanac come from, read only with `git show`. The full commit is in each pack's notice, colour table and patch. How a conversion works is in [almanac.md](almanac.md); this page says what was different.

**Licence and assets:** as for Plaza ([plaza.md](plaza.md)), GPL-2.0-only, with generated sounds and music whose recipes the notice names. Each theme also has a drawing, `icefin-mark.svg`, with an editor's own data in it. Only the theme's script uses it, so no pack carries it.

| Theme | Version | Targets | Hard-coded places | Now the theme's own colours | New names | Checker, as submitted |
| --- | --- | --- | --- | --- | --- | --- |
| Arcade | 0.3.1 | 134 | 187 | 2 | 35 | 3 contrast, 2 loudness |
| Baseline | 2.0.1 | 78 | 81 | 6 | 13 | 2 contrast, 4 loudness |
| Harbor | 0.3.1 | 150 | 221 | 31 | 38 | 2 contrast, 2 loudness |
| Mosaic | 0.3.1 | 138 | 236 | 14 | 39 | 3 contrast, 4 loudness |
| Orbit | 0.3.1 | 120 | 183 | 2 | 33 | 2 contrast, 3 loudness |

![The layout previews of the five themes, light above dark](icefin-others.svg)

Drawn by `icetheme preview`'s own code from each pack's colours. In all but Mosaic the first mode is dark as well. These are not screens: hard-coded colours, such as Mosaic's white panels, don't show here.

To convert one again, with its name for `<theme>`:

```bash
npm run convert -- icefin --repo ../icefin-player --ref d7d0fb44 --theme <theme> --profile profiles/icefin.json --out packs/icefin-<theme> --license GPL-2.0-only --license-file LICENSE --expected test/fixtures/icefin-<theme>-d7d0fb44.json --patch patches/icefin-player/<theme>-named-colours.patch
```

## What was new for all five

- **Colours these themes share with each other or with IceFin's stock pages** (panels, the drawn backdrop, buttons, messages) are now in the profile as `app.icefin.color.*`. Most fall back to a shared role, so another pack stays readable on these screens. A coloured tile and the text on it have no fallback: they stay the theme's own.
- **Where IceFin's own default is that same role**, the pack says nothing. That keeps Plaza's and Almanac's packs byte-identical.
- **`color.scrim`** now has a target in IceFin.
- **Four themes share one set of drawing rules** (Arcade, Harbor, Mosaic, Orbit), so their tables use the same names, each under its own prefix.

## What was different in each

- **Arcade:** nothing beyond the pattern.
- **Baseline:** its stylesheet reads none of IceFin's colours. It sets its own at the top, so its dark mode only changes the stock pages, not its own screens. The names for its page, panels and text fall back to the pack's own colours, so once IceFin carries the patch, any pack works there. Five colours are in a script, which a table doesn't reach: `themes/baseline/kit.js` line 234.
- **Harbor:** text on a focused entry is the theme's own `onFocus` in both modes, so it follows a pack.
- **Mosaic:** its white panels are hard-coded, and they have a name of their own, apart from the washes of white. The player's title is in lowercase, which the format can't hold; it stays with IceFin's own theme.
- **Orbit:** its card corners are `0.3vh`, a length by the height of the screen. The pack says 3.24px, which is the same at 1080p and differs at other heights. Its `guide` colour is read by nothing, so it is left out.

## Results

- **By values, not yet on screen:** every target gives the theme's own value in both modes, apart from Orbit's corners and Mosaic's title above. Some values of each are also checked by hand without the converter.
- **The patches change no colour in either mode:** with the values put back, every changed line equals the original.
- **Contrast:** the findings are in [leaving-draft.md](leaving-draft.md), E3.

## Not yet proven

The comparison on screen, and the patches on a running IceFin. Both wait for the receiver and a lab slot.
