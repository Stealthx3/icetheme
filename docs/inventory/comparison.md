# Phase 0 comparison: four apps side by side

Summarises [icerom.md](icerom.md), [icetome.md](icetome.md), [icefin-player.md](icefin-player.md) and [icebreaker.md](icebreaker.md). Counts are theirs, measured at the commits each file names. The shared-role proposal built on this is [shared-roles.md](shared-roles.md).

## 1. At a glance

| | IceRom (web) | IceTome (web) | IceFin Player (QML and WebEngine) | IceBreaker (Compose) |
| --- | --- | --- | --- | --- |
| **Source read** | `romm-themeable` `7122760d5` | `icetome` `a8016e106` | `icefin-player` `cd9b1694` | `argosy-desktop` `493eea52e` |
| **Format** | Pack folder or archive: `theme.json` plus `tokens.css` of `--r-*` variables, assets, optional `extraCss` | No pack format: palettes are CSS rules (`[data-app-theme]`) compiled into the app | Pack folder: `theme.json`, `tokens.json` (`$value`, `{references}`), `styles.css`, scripts, sounds, music, shader | One `design-system-docs/tokens.json`, generated into Kotlin at build time |
| **Tokens** | 173 variables (211 declarations) | 61 `@theme` + 16 + 69 compat + 12 reader chrome; a palette is an 11-stop primary and a 12-stop surface scale | 49 documented names, 16 required; 128 distinct across the 10 themes (88 without private `palette.*`) | 714 values: 96 colour, 89 layout, 335 component, 69 type, 69 enum, 15 motion |
| **References** | Almost none (one `calc(var())`) | Role tokens reference scale stops | Yes (`{…}`), with cycle checks | None: values repeated |
| **Modes** | `common`, `dark`, `light`, `input-key`, `input-pad` | Light, dark, system; OLED; UI font | One `dark` scheme; presets (one used); time-of-day palettes (Tide) | Light and dark |
| **Assets** | Asset map: logos, login backgrounds (animated and still), covers for missing and unmatched, icons | Logo recoloured by three variables; favicon generated | Fonts, 5 interface sounds, music (startup, ambient, 25 jingles), backdrop shader | Fonts, 17 sound events, 11 haptic patterns, backdrop pattern: all built in |
| **Custom code** | `extraCss` (no sanitizer); SVG scripts refused; sandboxing CSP on pack files | None | Sanitized CSS for untrusted packs; screen scripts for trusted packs (154 files, ~42,000 lines); 26 engine capabilities | None |
| **User choices** | Picker per browser; server theme; Random pool | Palette, custom accent and sync flag per user; light/dark and OLED per device | Theme, preset, scheme, device wallpaper, sounds on/off | 30 typed preferences (44 stored keys): accent, mode, UI scale, fonts, box-art look, backdrop |
| **Checks** | Schema; 52 unit tests; contrast for built-ins only; a visual check in CI | 7 unit tests; no contrast checks | Schema, load-time validation, contrast (6 pairs, every preset and scheme), lint, sound and music hashes, clone tests; no flash check | 17 unit tests; a schema that has drifted from the data; generator not run in CI |
| **Trust** | Admin-only upload, passive types, sandboxed pack files | Nothing to trust | SHA-256 of the pack; untrusted = sanitized CSS, fonts, images, sounds, JSON | Nothing to trust |
| **Built-ins** | 10 packs, colours and art only | 12 palettes plus Custom; 13 reader page themes (out of scope) | 10 clone themes (+3 held back): every one is tokens + CSS + scripts | One look, light and dark |
| **Motion** | 6 tokens, unused by packs; animation lives in login SVGs | 2 transition tokens and one easing | No tokens; 155 `@keyframes`, 342 transitions in CSS; `data-icefin-motion` for reduced motion | 15 tokens (springs, tweens), one hard-coded easing; sequences as flat numbers |
| **Shared roles covered today** (of 40) | 36 | 33 | 19 | 37 (several derived in code) |

## 2. What the four have in common

- **Every app already thinks in semantic colour roles.** Background, surface, raised surface, text, muted text, accent and border exist in all four under different names. That core is the shared-role list's backbone.
- **Every app has light-on-dark as its main look.** IceFin Player has no light scheme at all; the others have both.
- **Status colours are partial everywhere.** IceRom has all four; IceTome lacks success; IceFin Player has only error; IceBreaker uses a "difficulty" colour as its error. Fallbacks matter.
- **Text on the accent is a known hole.** IceRom and IceBreaker hard-code white; IceTome and IceFin Player have a token. Packs with light accents break in two of four apps today.
- **Focus is drawn three ways:** a ring (IceRom, IceTome), a fill with its own text colour (IceFin Player), a glow with scale and saturation (IceBreaker). One `color.focus` role plus a **focus effect** component option covers all three.
- **Spacing and layout sizes are app business.** IceRom's packs never set them, IceFin Player has none, IceBreaker scales them from the user's UI scale.

## 3. Where they differ most

- **How far packs go beyond tokens.** IceRom and IceTome packs are colour and art. IceBreaker's look is compiled in. IceFin Player's themes are whole front-ends: their screen scripts lay out every screen, play media and sign in, and carry far more code than CSS.
- **Scales versus roles.** IceTome's palettes are colour scales whose role tokens point into them; the others set roles directly. The IceTome profile has to generate scales from roles.
- **Translucency.** IceRom's surfaces, borders and focus are translucent overlays; IceBreaker's states are alpha values on the accent; IceTome and IceFin Player use solid colours. The compiler has to composite before checking contrast (IceFin Player's contrast check already does).
- **Who owns the user layer.** IceBreaker has a large typed user layer (box-art look, accent, scale, fonts); IceTome stores palette and accent per user; IceRom stores a choice per browser; IceFin Player per device. All four become the final override layer.

## 4. Findings that change or sharpen the plan

1. **IceFin Player's screen scripts can't all become scripted actions.** They are complete screen implementations (data loading, playback, sign-in), not effects. Only interface sounds, focus moves and animation triggers fit declarative steps. Recommendation for the spec (Phase 1) and the spike's gap list (Phase 3): keep each theme's screens as **app code in IceFin Player**, selected by the pack's layout preset (`app.icefin.layout: "plaza"`), and let packs carry tokens, CSS, sounds, music and backdrops. That matches the master plan's "the ten built-in themes stay app code until they are converted" and keeps "no executable scripts in packs" true for every pack a user can add. This is the largest spike gap Phase 0 can already see.
2. **IceBreaker reads generated constants directly.** Most of its UI reads compile-time objects, not composition locals, so the Compose receiver means refactoring how IceBreaker reads its theme, not only adding a reader. The spike should measure that refactor's size before Phase 4.
3. **No app has a flash check, and only IceFin Player checks contrast for every theme.** The compiler's `flash` and `contrast` rules are new for all four.
4. **Two token schemas have drifted from their data** (IceBreaker's; IceFin Player's two diverging copies of its format docs). The converters should read the data, not the schemas, and the spike should treat schema drift as a known risk.
5. **The layout preview has no source anywhere today.** No app draws one; every converted pack gets its first from `icetheme preview`.

## 5. Candidates for the other Phase 0 items

These are inputs to the spec, settled in Phase 1, not part of the role-list gate.

### Slots (asset places)

| Slot | IceRom | IceTome | IceFin Player | IceBreaker |
| --- | --- | --- | --- | --- |
| `brand.logo` (and `brand.mark`) | isotype, wordmark, loading mark | logo colours only | `icefin-mark.svg` used by theme CSS | built in |
| `background.app` | — | colour only | backdrop shader, gradient field | custom background, game art |
| `background.signin` (+ still alternative) | animated and still pair | — | — | — |
| `cover.missing`, `cover.unmatched` | lists of up to 8 | — | — | — |
| `wallpaper` | — | — | device setting | video wallpaper setting |
| `font.*` files | yes (none shipped) | — (Inter, Atkinson built in) | yes (Lumen ships Inter) | user font slots |
| `sound.*`, `music.*` | — | — | yes | sounds built in, user-replaceable |

### Combined sound-event list (first cut)

IceFin Player's five (`focus`, `select`, `back`, `navigate`, `error`) are a subset of IceBreaker's seventeen. Proposed shared events: `navigate`, `focus`, `boundary`, `select`, `back`, `open`, `close`, `toggle`, `favorite`, `unfavorite`, `error`, `download.start`, `download.complete`, `download.cancel`, `launch`, plus `volume.preview` for settings. App-only events go under `app.<app>.sound.*`. Each event names a haptic cue in receivers with haptics.

### Extension types

`extensions/web/` (CSS, sanitized for untrusted packs), `extensions/qml/` (built-in only), `extensions/compose/` (data only, such as IceBreaker's box-art look defaults), backdrop shaders (precompiled, trusted and above), IceRom's SVG artwork with SMIL or CSS animation (sanitized).

### Receiver commands and reserved commands

From IceFin Player's `ctx` API and IceBreaker's input handling: `back`, `home`, `menu`, `navigate(route)`, `focus(target)`, `move(direction)`, `play-sound(event)`, `play-animation(token, target)`, `set-state(name)`. Reserved (never taken over by a pack): back, home, menu, quit, power, and the accessibility switches.

### Scripted-action steps

`play-animation`, `play-sound`, `play-music`/`hold-music`, `set-state`, `move-focus`, `show`/`hide` region, `wait`. Data loading, playback, queue editing and sign-in stay app code (finding 1).

### Layout presets (depth 1)

Shelf (rows: IceRom, Harbor, Arcade, IceBreaker's home), grid (IceRom library, Plaza, Mosaic, IceBreaker's library), hero (Lumen, Arcade, IceBreaker's showcase), detail (every app). IceFin Player's clone layouts (Plaza, Orbit, Tide …) are app-specific presets under `app.icefin.layout`.

### Baselines

IceBreaker's start time and IceFin Player's theme load time need lab guests; they are measured before the spike (Phase 3), not before this gate.
