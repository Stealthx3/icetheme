# IceRom's default pack

_Theme thread · first of the three proof themes (plan §9) · status: converted, compared by values; the screen comparison waits for the web receiver_

**What it is.** IceRom's own look, with no themeable pack applied: RomM 5.4.1 with romm-themeable 2.0.5. Applying `packs/icerom-default` must change nothing on any screen.

**Source, pinned.** `romm-themeable` at `e1ca4a757`, read only with `git show`:
- `themeable/catalog/tokens.json`: the 173 `--r-` variables and their stock values per scope. The token source hasn't changed since Phase 0's inventory (`7122760d5`).
- `frontend/src/styles/themes.ts`: Vuetify's dark and light palettes, which drive RomM's v1 screens.
- `frontend/assets/auth_background.svg` and `auth_background_static.svg`: the sign-in art, animated and still.

## How it maps (`profiles/icerom.json`)

| Kind | Count | What |
| --- | --- | --- |
| Shared roles | 37 targets | Surfaces, text, accent, lines and focus, status, the four radii, focus width, the two font families, the four type sizes (as `fontSize` parts), two shadows, three durations and the standard easing |
| `app.icerom.*` tokens | 44 targets | 32 `--r-` variables only IceRom has (headings, panel, tooltips, overlays on art, brand states, cover placeholders, CRT glow, extra radii, focus offset), the Vuetify palette (10, written as `R,G,B`) and the cover colours (4) |
| Left to the app | 116 variables | Layout sizes, spacing and stacking. None of IceRom's ten built-in packs changes them, and spacing stays app-side (owner, 17 Dec) |
| Slots | 2 | `background.signin` and `background.signin.still`, IceRom's own art. The logo isn't shipped, because the app's logo always stays (G13) |

The profile covers every token any of the ten built-ins changes (57), so the same profile serves their conversions. Most app tokens have a fallback drawn from the roles, so a pack made elsewhere (Glacier) still reaches IceRom's own variables. Eight have none: the four Vuetify status colours and the four cover colours. Stock IceRom doesn't set those either, so they stay IceRom's own unless a pack sets them.

## Converting

```bash
npm run convert -- icerom --repo ../romm-themeable --ref e1ca4a757 --profile profiles/icerom.json --out packs/icerom-default --license AGPL-3.0-only --license-file LICENSE --expected test/fixtures/icerom-stock-e1ca4a757.json
```

The converter (`src/convert/`) reads the profile backwards. For each target it takes the value IceRom shows in each scheme: the theme's own, else IceRom's stock value. It refuses when a role's targets disagree, or when a value can't be written exactly. The stock look converts with no problems. It writes `tokens/base` (values both schemes share), `tokens/dark` and `tokens/light` with a `scheme` resolver (dark is the default, as in RomM), and records the value IceRom draws for every target in the fixture.

## Licence

The pack ships two of RomM's files, its sign-in art, so it is AGPL-3.0-only. Beside it are `license.txt`, the AGPL-3.0 text from RomM's repository, and `notice.txt`, which names the files, their source (romm-themeable at the full commit, RomM upstream) and RomM's credit. The converter takes the licence as an input (`--license`, and `--license-file` for the text) and refuses to run without it, because an IceRom theme's licence is not always RomM's. It writes the notice from the files it actually copies. The compiled pack doesn't carry these two files yet (exchange row 8, with row 2).

## Results

- **Fidelity (by values, not yet on screen):** compiled with IceRom's profile, all 81 targets give IceRom's own value in both schemes, within half an 8-bit colour step (`test/convert-icerom.test.ts`). The recorded values are read with the converter's own parser, so 13 more are written by hand from IceRom's sources and checked without it: a translucent colour in each scheme, hex colours, `transparent`, a shadow, the easing, a duration, the font list, a type size, a radius and two Vuetify colours as `R,G,B`. No stock target has a two-layer shadow, so the parser's handling of one has its own test. Converting again from romm-themeable gives the same files byte for byte (the test runs when the repository sits beside this one).
- **Fit report** (`icetheme fit … --profile profiles/icerom.json`): `needs-review`, with 8 groups applied and 5 adapted. Each adapted group is a role IceRom has no variable for: `color.scrim`, `color.text.on-accent`, `color.accent.subtle`, `color.state.selected`, `opacity.disabled`. IceRom also keeps its own focus-ring width per input mode. No fixed-pair findings: white on the accent is 3.89:1 (dark) and above 3 (light).
- **Checker:** 0 errors at `draft`, 12 `contrast` warnings, all measured against IceRom's translucent surfaces as if they were opaque (exchange row 3, a checker fault). Composited over the background:
  - every dark-scheme pair passes (text 17.58:1, focus 4.48:1, status 5.46–10.53:1);
  - in light, text (16.04:1) and focus (3.27:1) pass;
  - but IceRom's own light status colours fall short of 4.5:1: success 2.81, warning 2.50, error 4.12, info 4.41 (row 4, an app limit). The checker misses the first two today because of the same fault. They are kept as IceRom draws them.
  Until row 3 is fixed and row 4 is decided, the pack stays a draft.

## Not yet proven

- **The screen comparison in a lab guest**, screen by screen. It needs the web receiver (after spec 0.2 part 2 and the conformance core). The value comparison above checks what the receiver will be given; how it writes CSS is the receiver's conformance.
- **The input contexts:** the pack doesn't vary `input`, so IceRom keeps its own focus-ring widths for keyboard and gamepad (`keepAppValues`). That is right for this pack, but a receiver has yet to show it.
- **The sign-in screen's text fields in light mode.** IceRom fixes eight of that screen's colours itself and lets the rest follow the mode. The profile keeps two more dark there: the card (one value in both modes, so no change) and the text fields' background, which today is black at 2.5% in light mode and becomes white at 4.5%. Without that, a pack made elsewhere can put white text on a white field. It is the one known visible change, until a pin can take a pack's own value (exchange row 17). An earlier version of the profile pinned five colours; three were wrong or did nothing.
