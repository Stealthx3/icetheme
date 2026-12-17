# Inventory: IceFin Player

| | |
| --- | --- |
| App | IceFin Player, a Qt/QML desktop Jellyfin client whose screens are jellyfin-web in a WebEngine view |
| Receiver kind | QML and WebEngine (the web side carries almost all theming; QML only draws a backdrop shader) |
| Repository | `icefin-player` |
| Ref read | `origin/main` at short hash `cd9b1694` |
| Method | `git show`, `git ls-tree`, `git grep` on that ref only. Counts below come from parsing the files at that ref with small throwaway scripts (flattening `tokens.json`, counting regex matches in `styles.css` and `*.js`), not from estimates. |

Terms: "built-in" means the 10 packages under `themes/` (Plaza, Media Center, Tide, Almanac, Baseline, Orbit, Mosaic, Arcade, Harbor, Lumen). "Held back" means the 3 under `themes-later/` (Spark, Marquee, Plum), which are not bundled.

## 1. Where theming lives

| Area | Files (repository-relative) |
| --- | --- |
| Format docs | `themes/TOKENS.md` and `themes/PACKAGE.md` (newer), `docs/themes/TOKENS.md` and `docs/themes/PACKAGE.md` (older copies, see section 13) |
| JSON schemas | `docs/themes/schema/theme.schema.json`, `docs/themes/schema/tokens.schema.json` |
| Engine, native (C++) | `src/icefin/theme/`: `Tokens.cpp` (flatten, resolve, validate, CSS output), `ThemePackage.cpp` (package load, hash), `ThemeScheme.cpp` (the `icefin-theme://` URL scheme and what it serves), `CssSanitizer.cpp`, `ThemeComponent.cpp` (selection, trust, sounds, music state, backdrop state), `ThemeInstall.cpp`, `Backdrop.cpp`, `UiSounds.cpp` |
| Engine, web (JS, injected into jellyfin-web) | `native/icefin/tokenEngine.js` (applies the generated stylesheet), `themeEngine.js` (router, focus engine, music, asset loading), `capabilities.js` (the `ui.*` library), `playerControls.js`, `osdLayout.js`, `detailsScreen.js`, `itemActions.js`, `settingsHub.js`, `themeManager.js` (picker UI), `themeSync.js` (per-user choice synced to the server), `wallpaper.js`, `jellyfin-web.css` (the adapter from tokens to jellyfin-web's own markup) |
| Engine, QML | `qml/icefin/Backdrop.qml` (a ShaderEffect under the page), `qml/icefin/Compositor.qml`. There is no QML token singleton and no QML theme palette. |
| Built-in themes | `themes/<id>/` with `theme.json`, `tokens.json`, `styles.css`, `*.js`, `sounds/`, `music/`, optional `fonts/`, `backdrop/`, `icefin-mark.svg` |
| Held-back themes | `themes-later/<id>/` (same layout; 4 keyframes and 5 `animation:` declarations in total, see section 10) |
| Checks and pipeline | `scripts/icefin/theme-contrast.py`, `theme-contrast-allow.json`, `theme-lint.sh`, `theme-schemas.py`, `theme-sounds.py`, `theme-music.py`, `theme_music/`, `theme-coverage.py`, `theme-pass.sh`, `theme-pipeline.json`; docs `docs/themes/PIPELINE.md`, `docs/themes/CHECKLIST.md`, `docs/themes/passes/`, `docs/themes/coverage/`, `docs/themes/references/` |
| Tests | `tests/icefin/unit/test_theme.cpp`, `tests/icefin/web/theme_*.py` (29 files), `tests/icefin/web/clone_layout.py`, `tests/icefin/web/later/` (3), fixtures `tests/icefin/themes/lab-*` (5 packages) |
| Security review | `docs/security/THEME-TRUST-REVIEW.md` |

The engine is theme-agnostic by rule and by CI: `theme-lint.sh` fails if engine code names a theme id, contains a colour literal, or if shipped theme files name another product, and it fails theme scripts that use host globals (rule 4).

Engine facts that shape the design: tokens become CSS custom properties on the jellyfin-web page; jellyfin-web is the only real UI surface. The QML layer receives exactly one thing from a pack: the optional backdrop shader and its parameters (resolved from tokens).

## 2. Token model (format, naming, references, how many)

**Pack layout.** A theme is a folder. Lookup order: `ICEFIN_THEME_PATH` (development), bundled themes, the user's `themes` data folder. The first package with a given id wins.

**Manifest: `theme.json`** (schema 1; unknown top-level keys are refused). Fields:

| Field | Required | Meaning |
| --- | --- | --- |
| `schema` | yes | constant `1` |
| `id` | yes | `^[a-z0-9][a-z0-9-]{1,47}$` |
| `name` | yes | 1 to 80 characters |
| `version` | yes | 1 to 32 characters (free text, not enforced as semver) |
| `description` | no | free text (used as the layout description in the picker) |
| `styles` | no | one relative path to a CSS file |
| `scripts` | no | array of relative paths, loaded in order |
| `fonts` | no | array of `{family, file, weight, style}`; family `^[A-Za-z0-9 _-]{1,64}$`, style `normal`, `italic` or `oblique`, weight integer or string such as `"100 900"` |
| `sounds` | no | map from event name to file; the only legal keys are `focus`, `select`, `back`, `navigate`, `error` |
| `music` | no | `{startup, ambient, jingles{key: file}}`; Ogg Vorbis, Opus or WAV; jingle keys `^[a-z0-9][a-z0-9-]{0,31}$` |
| `backdrop` | no | `{shader, params, fps}` (section 5) |
| `presets` | no | map of preset name to a token overlay (nested token group) |
| `schemes` | no | map of scheme id (`^[a-z][a-z0-9-]{0,23}$`) to `{name, tokens, presets}` |

Every declared file must exist inside the package; paths cannot contain `..`, be absolute, or be symlinks leaving the package. There is no author, licence, or capability list in the manifest.

**Tokens: `tokens.json`.** Nested groups of leaves. A leaf is a string or a number, or `{"$value": ..., "$description": ..., "$type": ...}`. Group keys starting with `$` are ignored. Names are letters and digits only, starting with a letter (`color.accentStrong`), flattened with dots. The JSON schema allows `$type`, but nothing reads it. Measured: no built-in theme uses the `{ "$value" }` object form (0 occurrences of `$value` in the 10 files); all leaves are plain strings, with one number (`sound.volume` in Media Center).

**Value types in practice.** Colours (`#rgb`, `#rrggbb`, `#rrggbbaa`, `rgb()`, `rgba()`; anything under `color.` must be one of these, and the engine derives an `r g b` channel string), CSS lengths as strings in `em` or `%` (`shape.cardRadius: "0.2em"`, `osd.buttonRadius: "50%"`), CSS fragments (`osd.progressHeight`, `material.*.blur`), and one bare number. There are no dimension or duration objects, and no typed token system. A value may not contain `;`, `{`, `}`, `<`, `>`, `url(`, `expression(` or `@import` (checked case-insensitively).

**References.** A string containing `{group.name}` is replaced by that token's resolved value (regex over the whole string, so a reference may sit inside a longer value). Unknown references and cycles are errors. Measured across the 10 built-in packs: 101 values contain a reference (Almanac 8, Arcade 15, Baseline 0, Harbor 18, Lumen 10, Media Center 7, Mosaic 10, Orbit 16, Plaza 13, Tide 4). References are mostly to a private `palette.*` group, to `color.*` from `osd.*`, and from `osd` to `material`.

**Resolution order** (`Package::resolved`): base `tokens.json`, then the selected preset, then the selected scheme's `tokens`, then the scheme's override for that preset, then runtime overrides; then references are resolved; then `validate()` (16 required names present and non-empty, no unsafe characters, colour values parse). A package is refused at load unless it resolves and validates standing alone, with every preset, and with every scheme on top of the default and of every preset.

**How tokens reach the receivers.**
- CSS: `toCss()` writes `:root { --icefin-<name with dots as hyphens>: value; }` (for example `color.accent` becomes `--icefin-color-accent`), and for each `color.*` token a second `--icefin-color-accent-channel: R G B`. The result goes in a `<style id="icefin-theme-tokens">` kept last in `<head>`. `html.icefin-themed` and `html[data-icefin-scheme="<id>"]` mark the state. Switching applies live with no reload.
- QML: not as tokens. `ThemeComponent::backdrop()` resolves the backdrop's declared param token names to values and hands them to `Backdrop.qml` as shader uniforms (floats and `vec4` colours). Colour params cross-fade when the web side sends new values. `sound.volume` is read by C++ for interface sounds.
- Bridge: QWebChannel object `theme` (`stylesheet`, `activePackage`, `selection`, `select`, `previewTokens`, `setBackdropState`, `playSound`, `wallpaper`, ...).

**Counts.** See section 4: 128 distinct token names are used across the 10 built-in packs; 16 are required; 16 names are present in all 10.

**Hash-based trust.** `hashDirectory()` computes a SHA-256 over every file in the package folder (hidden files included), in sorted relative-path order, hashing the relative path, a NUL, the bytes and a NUL. `ThemeComponent::trusted()` is true for bundled and `ICEFIN_THEME_PATH` packs; for user-installed packs it is true only if the stored `icefin_theme_trust` map has `"<id>": "<hash>"` equal to the current hash. Any file change therefore drops trust; installing an update (`ThemeInstall.cpp`) resets it; the user must re-confirm after a warning text. See section 8.

## 3. Modes and scopes (light and dark, input modes, presets, schemes)

- **Schemes** (colour modes): `theme.json` `schemes.<id>` with `name`, `tokens` and optional per-preset overrides. The user's choice is a scheme id that carries across themes ("Dark"): a theme without that scheme shows its own colours. The page gets `html[data-icefin-scheme="dark"]` for CSS that goes beyond tokens. Measured: every one of the 10 built-in themes and all 3 held-back themes defines exactly one scheme, `dark`. Number of token overrides in each `dark`: Almanac 4, Arcade 14, Baseline 6, Harbor 9, Lumen 8, Media Center 6, Mosaic 15, Orbit 10, Plaza 12, Tide 41. No built-in theme defines a `light` scheme. The default colours are the theme's own look, and are light or dark per theme (Plaza and Orbit have light fields).
- **Presets**: colour overlays declared in `theme.json` `presets`. Measured: only one preset exists in the whole built-in set, Media Center's `teal` (4 colour tokens: `accent`, `onAccent`, `focus`, `focusGlow`).
- **Colours from another theme** (`@<theme>` or `@<theme>/<preset>`): the picker offers "From other themes"; that theme's resolved `color.*` tokens (with the chosen scheme) go over this theme's own, while this theme's other colours stay.
- **Time-of-day and month palettes**: `palettes.<name>.<token path>` in `tokens.json`, driven by `ui.timePalette` (section 6). Only Tide uses it: 16 named sets (`m1` to `m12` with 3 tokens each, `dawn`, `day`, `dusk`, `night` with 1 token each) = 40 token entries.
- **Input modes**: not part of the theme format. Pointer, keyboard and controller are handled by one input pipeline ("themes cannot remap input"). A theme may call `ui.pointerFirst(true)` (hover moves focus, large hit targets; used by Plaza 32 call sites) and the engine sets `html[data-icefin-couch]` for Couch Mode so themes can show controller hints. The unified `[data-icefin-focus]` focus engine is the same for all input.
- **Motion modes**: `ui.motion.cap('low')` is a theme-level cap, separate from the user's OS reduced-motion setting (section 10).
- **Scopes**: global per user (the choice is per signed-in user on a device, optionally synced to the server's DisplayPreferences, key `icefin.theme` with `{schema, theme, preset, scheme, timestamp}`, newest timestamp wins). There is no per-screen or per-library scoping and no per-component override. A separate device wallpaper (one per device, any theme) can show behind a theme.

## 4. Token catalogue by category

**Documented base set** (`themes/TOKENS.md`, `Tokens.cpp`, `osdLayout.js`, `ThemeComponent.cpp`): 49 fixed names, plus a 4-name pattern per material, plus open-ended `palettes.*`.

| Category | Count | Names |
| --- | --- | --- |
| Required `color` | 15 | `color.background`, `color.surface`, `color.surfaceRaised`, `color.text`, `color.textSecondary`, `color.accent`, `color.accentStrong`, `color.onAccent`, `color.focus`, `color.onFocus`, `color.hover`, `color.divider`, `color.error`, `color.onError`, `color.inputBackground` |
| Required `shape` | 1 | `shape.cardRadius` |
| Optional `color` | 7 | `color.button`, `color.buttonHover`, `color.focusTint`, `color.inputBorder`, `color.errorSoft`, `color.toast`, `color.toastText` |
| Optional `font` | 1 | `font.family` (documented, but no built-in theme sets it; fonts are declared in `theme.json` and applied by the theme's CSS) |
| `osd` (player controls) | 22 | `osd.barBackground`, `osd.headerBackground`, `osd.panelBackground`, `osd.panelRadius`, `osd.panelBlur`, `osd.buttonRadius`, `osd.buttonSize`, `osd.buttonBackground`, `osd.focusFill`, `osd.focusText`, `osd.focusRing`, `osd.progress`, `osd.progressTrack`, `osd.progressHeight`, `osd.marker`, `osd.titleSize`, `osd.titleWeight`, `osd.titleTransform`, `osd.text`, `osd.textSecondary`, `osd.menuBackground`, `osd.menuRadius`; all optional, defaulting from the colour tokens |
| `parallax` | 2 | `parallax.highlight`, `parallax.lift` (defaults none and `1.08`) |
| `sound` | 1 | `sound.volume` (a number 0 to 1, read by C++; not in `TOKENS.md`) |
| `material.<name>` | 4 per name | `.tint`, `.blur`, `.saturate`, `.opaque` (defaults: `color.surface`, `20px`, `1.4`); name is the theme's choice (Lumen: `bar`, `panel`) |
| `palettes.<name>.<path>` | open | token sets for `ui.timePalette` |

Total: 16 required + 8 optional (7 colour + `font.family`) + 22 osd + 2 parallax + 1 sound = 49 fixed names. Fixed names by group: `color` 22, `shape` 1, `font` 1, `osd` 22, `parallax` 2, `sound` 1.

**Measured use in the 10 built-in packs** (distinct names, excluding the `palettes.*` time-of-day sets): 128, of which `color` 55, `osd` 19, `palette` 40 (a private group each theme uses for its own references, not an engine token), `material` 8, `shape` 3, `parallax` 2, `sound` 1. Without the private `palette.*` group: 88 names.

How many themes define each name: 16 names are in all 10 (the 15 required colours plus `shape.cardRadius`); 21 names in at least 9 themes; 29 names in at least 5; 59 names in at least 2; 69 names in exactly 1.

Names in at least 5 themes beyond the 16 required: `osd.buttonRadius` (9), `osd.focusFill` (9), `osd.focusText` (9), `osd.menuRadius` (9), `osd.progress` (9), `osd.progressHeight` (7), `osd.titleWeight` (5), `color.backdropTop`, `color.backdropMid`, `color.backdropBottom`, `color.floor`, `color.panelLo` (5 each: Arcade, Harbor, Lumen, Mosaic, Orbit), `palette.white` (6, private).

Other colour tokens used by 2 to 4 themes: `color.focusRing` (6 themes: Arcade, Harbor, Lumen, Media Center, Plaza, Tide), `color.bar` 4, `color.panel` 4, `color.panelEdge` 3, `color.pill` 3, `color.scrim` 3, `color.tile` 3, `color.glow` 2, `color.glowEdge` 2, `color.glowMid` 2, `color.rail` 2, `color.railEdge` 2.

Single-theme colour tokens (examples of per-theme vocabulary): `color.button`, `color.buttonHover`, `color.focusTint`, `color.inputBorder`, `color.errorSoft`, `color.toast`, `color.toastText` (Baseline, mirroring stock jellyfin-web), `color.focusGlow`, `color.glass`, `color.glassEdge`, `color.guide`, `color.live`, `color.nowLine`, `color.onTile`, `color.positive`, `color.ribbon`, `color.ribbonAlt`, `color.shade`, `color.shelfScrim`, `color.tileEmpty`, `color.waveBottom`, `color.waveLine`, `color.waveTop`.

**Per-theme counts** (leaf tokens in `tokens.json`; "extra" = names beyond the 16 required, excluding Tide's palettes):

| Theme | Total | Required present | Extra | By group (`color` / `shape` / `osd` / `material` / `parallax` / `sound` / private `palette`) | `palettes.*` |
| --- | --- | --- | --- | --- | --- |
| Almanac | 29 | 16 | 13 | 17 / 1 / 6 / 0 / 0 / 0 / 5 | 0 |
| Arcade | 47 | 16 | 31 | 26 / 1 / 9 / 0 / 0 / 0 / 11 | 0 |
| Baseline | 23 | 16 | 7 | 22 / 1 / 0 / 0 / 0 / 0 / 0 | 0 |
| Harbor | 49 | 16 | 33 | 31 / 1 / 7 / 0 / 0 / 0 / 10 | 0 |
| Lumen | 61 | 16 | 45 | 34 / 3 / 9 / 8 / 2 / 0 / 5 | 0 |
| Media Center | 37 | 16 | 21 | 20 / 1 / 10 / 0 / 0 / 1 / 5 | 0 |
| Mosaic | 42 | 16 | 26 | 22 / 1 / 14 / 0 / 0 / 0 / 5 | 0 |
| Orbit | 45 | 16 | 29 | 22 / 1 / 7 / 0 / 0 / 0 / 15 | 0 |
| Plaza | 35 | 16 | 19 | 17 / 1 / 11 / 0 / 0 / 0 / 6 | 0 |
| Tide | 69 | 16 | 13 | 19 / 1 / 8 / 0 / 0 / 0 / 1 | 40 |
| Spark (held back) | 34 | | | | 0 |
| Marquee (held back) | 35 | | | | 0 |
| Plum (held back) | 41 | | | | 0 |

Observations: the vocabulary beyond the required 16 is almost entirely colour; there are no spacing, type-scale, shadow, duration or easing tokens anywhere. Shape is one radius (Lumen adds `shape.panelRadius` and `shape.pillRadius`). Baseline carries the stock web client's own values, so it shows what a "no design opinion" pack looks like (23 tokens, no `osd`).

## 5. Assets and slots

| Slot | Declared where | Details |
| --- | --- | --- |
| Stylesheet | `theme.json` `styles` | one file per theme; sanitized for untrusted packs (section 6) |
| Fonts | `theme.json` `fonts` | served over `icefin-theme://<id>/<path>`, emitted as `@font-face` with `font-display: swap`. Measured: only Lumen ships one (Inter, `.woff2`, weight `100 900`, with its licence file). No theme uses `font.family`; CSS in each theme names the families. |
| Interface sounds | `theme.json` `sounds` | exactly 5 events, see below. 48 kHz, 16-bit, mono, short, not clipped (checked). All 13 themes provide all 5. |
| Music | `theme.json` `music` | `startup` (plays once per run of the app), `ambient` (loops while nothing plays; fades out for any playback and returns a few seconds after), `jingles` (named, played by `ctx.music.jingle(key)`). Ogg Vorbis 48 kHz stereo (checked). Measured jingle counts: Plaza 12, Arcade 2, Harbor 2, Lumen 2, Mosaic 2, Orbit 2, Almanac 1, Baseline 1, Tide 1, Media Center 0 (25 in total). Music files in the repository: 14 (Plaza), 4 each (Arcade, Harbor, Lumen, Mosaic, Orbit), 3 each (Almanac, Baseline, Tide), 2 (Media Center). |
| Backdrop shader | `theme.json` `backdrop` | `shader`: a GLSL fragment body `.frag` (built-in and development packs only) or a precompiled `.qsb`. `params`: up to 16 entries, name `^[a-z][A-Za-z0-9]{0,23}$` (reserved: `time`, `resolution`, `main`, plus Qt's own), each a number or the name of a token (a colour becomes `vec4`, a number becomes `float`). `fps`: integer 10 to 60 (default 30). Engine uniforms: `time`, `resolution`, `qt_Matrix`, `qt_Opacity`; no textures. Two built-in themes use it: Media Center (`backdrop/ribbons.frag`, 24 fps, params `surface`, `background`, `ribbon`, `ribbonAlt`, `speed`) and Tide (`backdrop/wave.frag`, 30 fps, params `colorTop`, `colorBottom`, `lineColor`, `shade`, `speed`). |
| Images | referenced from CSS `url()` or scripts | There is no manifest slot for images. 6 themes ship `icefin-mark.svg` (a brand mark used by the theme's own screens: Arcade, Baseline, Harbor, Lumen, Mosaic, Orbit). Library illustrations are drawn in code (Plaza `art.js`) rather than shipped. |
| Device wallpaper | user setting, not the pack | one file per device (image, GIF, WebP or MP4/WebM), served by `icefin-theme://wallpaper/<name>`; behind any theme |
| Brand/logo | `ui.brand()` and `icefin-mark.svg` | no manifest slot; no sign-in background or "missing cover" slot (themes draw empty states in CSS and script) |

**Sound events (5): `focus`, `select`, `back`, `navigate`, `error`.** `navigate` is played by the engine on every themed screen mount; `focus` on spatial focus moves (`ctx.move`, the focus engine); `select`, `back` and `error` by theme scripts through `ctx.sound(name)` (957 call sites across built-in scripts). Interface sounds are muted during passthrough and exclusive audio playback and when the `theme.sounds` setting is off. Base volume comes from `sound.volume` (default 1.0). The held-back themes also provide the same 5.

The sounds and music of every built-in theme are synthesized from recipes in `scripts/icefin/theme-sounds.py` and `scripts/icefin/theme_music/<id>.py` (no sampled audio); `--check` in CI compares hashes.

## 6. Custom code and extension points

### CSS sanitizer (`CssSanitizer.cpp`)

Applied only to stylesheets of user-installed, untrusted packs (bundled and trusted packs get their CSS verbatim). Rules:
1. Refuse the whole stylesheet if any CSS escape decodes to an ASCII character that could spell `url(`, `@import` or `expression(`.
2. Strip comments.
3. Remove `@import` rules.
4. Replace `image-set()` and `-webkit-image-set()` with `none`.
5. Neutralise `expression(`, `-moz-binding` and `behavior:`.
6. Rewrite every `url()` that stays inside the package (relative, no scheme, no leading `/`, no `?`, no `..` escape) to `icefin-theme://<id>/<path>`; any other `url()` becomes `none`.
7. Refuse the whole stylesheet if a `url(` remains that the parser could not read safely.
Everything else is allowed, including any selector, `@keyframes`, `@media`, `@font-face`, `position: fixed`, `:has()`, custom properties. It does not limit what the CSS can hide or restyle. Token values go through a separate check (no `;{}<>`, `url(`, `@import`, `expression(`).

Untrusted packs may serve only declarative file types (`png jpg jpeg webp woff2 woff ttf otf wav ogg opus json css`); scripts and SVG need trust. A `.frag` backdrop in a user pack is refused outright; a user pack needs a precompiled `.qsb`, and (trust-gated) a user backdrop needs trust too.

### Screen scripts (`theme.json` `scripts`)

Trust: bundled, development-path or user-trusted (hash-bound) packs only. The web runtime exposes `window.icefinTheme`. Scripts load in declared order, and while loading call `registerScreen(route, {mount(root, ctx), unmount?, onBack?, levelBack?, declines?, beforeSignIn?})`. Routes are jellyfin-web routes without query (`#/home`, `#/details`, `#/movies`, `#/queue`, ...); any route a theme does not register stays jellyfin-web's own page. A mounted screen builds DOM in an overlay root above jellyfin-web, marks focusable elements with `data-icefin-focus`, and the engine does spatial focus (arrows by position, Enter clicks, Back asks the screen).

**These are not small effect scripts. They are whole front-ends.** Measured: the 10 built-in packs contain 154 script files and 41,976 lines of JavaScript (Plaza 14 files / 4,929 lines, Arcade 16 / 4,588, Harbor 17 / 4,731, Lumen 17 / 4,733, Orbit 16 / 4,419, Mosaic 16 / 4,580, Media Center 18 / 3,912, Almanac 15 / 3,850, Tide 14 / 3,514, Baseline 11 / 2,720); the 3 held-back packs add 3 files / 928 lines. Compare with 8,423 lines of CSS across the 10 built-in stylesheets. Each theme draws home, libraries, details, search, item menu, player controls, settings, sign-in, account, music queue and now playing. A script-free pack (CSS and tokens only) is possible, but then it is a skin on stock jellyfin-web, which is what the engine's `jellyfin-web.css` adapter provides.

**`ctx` API** (passed to `mount`; also `window.icefinTheme.ctx`):
- Navigation and focus: `navigate(hash)`, `focus(el)`, `focused()`, `move(dir, within)`.
- Sound and music: `sound(event)`, `music.jingle(key)`, `music.hold(on)`, `music.has(key)`.
- Server data: `apiClient()` (jellyfin-web's `ApiClient`; the escape hatch; 40 call sites).
- Playback: `play(options)`, `canPlay()`, `nowPlaying()`, `queue(options, {next})`, `instantMix(item)`.
- Queue and mode: `queueItems()`, `playQueueAt(id)`, `moveInQueue(id, index)`, `removeFromQueue(ids)`, `clearQueue()`, `saveQueueAsPlaylist(name)`, `playMode()`, `setRepeat(mode)`, `setShuffle(on)`.
- Remote targets: `playTargets()`, `setPlayTarget(...)`, `syncPlay` (60 call sites).
- Account and app: `servers()`, `connect(idOrAddress)`, `forgetServer(id)`, `publicUsers()`, `signIn(name, password)`, `quickConnect()`, `signOut()`, `selectServer()`, `exit()`.
Measured: 34 distinct `ctx.*` member names are used by built-in scripts (the 40 hits of `apiClient` and 957 of `sound` dominate).
Scripts must use only `ctx` and `window.icefinTheme`; `theme-lint.sh` rule 4 rejects host globals.

**Distinct kinds of thing the scripts do** (this is what IceTheme would have to turn into declarative scripted actions, or leave in an extension): (1) build and lay out screens from library data (grids, rows, hero, tabs, details, lists); (2) move focus and handle Back; (3) play interface sounds on events; (4) play and queue media, resume, instant mix; (5) edit the queue, repeat and shuffle; (6) open the item menu and its dialogs; (7) switch servers, sign in, quick connect, sign out, exit; (8) pick a remote play target and SyncPlay; (9) fire music jingles and hold ambient music; (10) draw player controls from a playback snapshot; (11) draw settings/preferences pages; (12) fetch and render library data (Next Up, latest, user views, guide data); (13) animate items (cycling tiles, carousels, parallax) with script; (14) draw custom art in a canvas (one theme: Plaza `art.js`). These are application logic, not theme logic.

### Engine capabilities: `window.icefinTheme.ui.*`

26 members: the 19 exported by `capabilities.js` plus `player`, `details`, `items`, `osd` (and `osdSize`), `settings`, `brand`, `serverWait`.

| Capability | Parameters (as read) | Built-in themes that call it |
| --- | --- | --- |
| `motion` | `cap('normal' or 'low')`, `reduced()`, `duration(ms)` (clamps to 80 ms under low motion) | all with scripts (97 call sites) |
| `pointerFirst` | `(on)` | Plaza (32), others 1 to 3 |
| `chrome` | slots `{top, rail, collapsedWidth, onChange, ...}`; the expanding side rail | Harbor (2); held-back Marquee, Plum, Spark |
| `stockChrome` | a frame (title, bar) around jellyfin-web's own pages; `html[data-icefin-stock="<route>"]` | 9 themes (not Baseline) |
| `pivot` | `(el, sections, {ms, onChange})` | Mosaic |
| `overlay` | global panel opened by a long press on View | 9 themes |
| `pagedGrid` | `(el, items, {cols, rows, gap, render})`; arrows past the edge turn the page | no built-in call found |
| `carousel3d` | `(el, items, {perspective, render, ...})` | Orbit |
| `liveTile` | `(el, {fetch, render, interval (default 6000)})`; frozen under low motion | Mosaic, Plaza |
| `mutedPreview` | `(el, {itemId \| src, live, loop})`; page `<video>`, SDR, never mpv | 10 themes |
| `userViews`, `nextUpQuery` | the user's libraries; Next Up with the user's settings | all |
| `parallax` | `(el, {tilt (8), nudgeMs (260), transform})`; tokens `parallax.highlight`, `parallax.lift` | Lumen |
| `material` | `(el, name)` using `material.<name>.*`; `force('opaque' or 'translucent' or 'auto')`; falls to opaque under 50 fps | Lumen |
| `cardExpand` | `(el, {dwell (900), item, render, preview})` | none in built-in scripts |
| `guideGrid` | `(el, {channels, fetch, rows (6), span (120 min), slot (30 min), start, now, render})` | all 9 themes with a guide |
| `keyboard` | `enable()`; docked on-screen keyboard for text fields | 9 themes |
| `timePalette` | `({schedule: [[time, name], ...], months: [12 names], fadeMs})`; `at(date)` | Tide |
| `backdrop` | `show()`, `hide()`, `available()` | Tide |
| `player` | `set({mount, unmount, onAction, onBack})`; snapshot with chapters, tracks, segments, archive of plugin overlays; web fallback | 10 themes (125 call sites) |
| `osd` | `set({layout: 'bar' or 'panel' or 'minimal', align: 'left' or 'center' or 'right'})` plus `osd.*` tokens | 10 themes |
| `details` | `screen({layout: 'hero' or 'poster' or 'banner' or 'panel'})` | 10 themes |
| `items` | item menu, dialogs, edit, images, identify, subtitles | 9 themes |
| `settings` | `screen({layout: 'tiles' or 'list'})` | all |
| `brand`, `serverWait` | server brand, wait-for-server | several |

Held back and test fixtures: `tests/icefin/themes/lab-capabilities`, `lab-player`, `lab-screens` exercise these.

### Stand-down and plugin runtime

If the server injects the separate theme-plugin runtime (`window.icefinPluginRuntime`), the native runtime stands down and offers only tokens and sounds through `attachNative`. The theme format and `theme.schema.json` are described as "shared with the server-plugin plan".

## 7. User choices and overrides

Settings (`src/icefin/resources/settings_description.json`, section `theme`):

| Setting | Default | Meaning |
| --- | --- | --- |
| `active` | off (stock look) | the theme id (per user, per device) |
| `sounds` | true | interface sounds |
| `jingles` | true | startup jingle and named jingles |
| `ambientMusic` | true | background music |
| `musicVolume` | 60 | 20, 40, 60, 80, 100 percent |
| `wallpaper`, `wallpaperName` | none (hidden) | device wallpaper |
| `sync` | false | sync theme, preset and scheme with the account |

Picker UI (`themeManager.js`): a theme list; one "Colour scheme" list that combines this theme's presets, its schemes and every other theme's colours ("From other themes"); a live preview drawn from the chosen theme's tokens; Apply; a trust toggle for user-installed packs; device wallpaper. Other related client settings: Player Controls Size percentage, Couch Mode and Detect Couch Displays (scale the OSD by `--icefin-osd-scale`). "Classic View" is jellyfin-web with the engine off. There is no per-token user override and no custom-CSS box.

The per-user choice record: `{theme, preset, scheme, timestamp}`.

## 8. Checks, validation and trust

**Load-time validation** (`ThemePackage.cpp`, `Tokens.cpp`): schema number, id pattern, unknown keys refused, declared files exist, 16 required tokens, colour parse, unsafe characters, reference errors and cycles, every preset and every scheme resolves on its own and combined, backdrop param typing (a param token must be a colour or a number), `.qsb` uniform block check, user pack constraints. A package with errors is refused and the current theme stays.

**CI and local hooks** (`icefin-hooks`):
- `theme-schemas.py`: every `themes/*` and `tests/icefin/themes/*` package against the two JSON schemas.
- `theme-contrast.py`: resolves tokens as the engine does for every theme, every preset and every scheme (top-level theme x preset x scheme), with translucent colours composited over what they sit on, WCAG 2 thresholds: `text` on `background` 4.5, `text` on `surface` 4.5, `textSecondary` on `background` 3.0, `onAccent` on `accent` 3.0, `onFocus` on `focus` 3.0, `focus` against `background` 3.0. Known misses of a clone's default colours are listed with a reason in `theme-contrast-allow.json` (Arcade 2 pairs, Orbit 1, Plaza 3, Tide 1); only the default scheme can be allow-listed, every other scheme must pass. Only these 6 pairs; there are no other rule IDs.
- `theme-lint.sh`: 4 rules (no theme ids in engine code, no colour literals in engine code, no other product names in shipped theme files, no host globals in theme scripts).
- `theme-sounds.py --check`, `theme-music.py --check`: the sound and music files match their recipes or hash lock, with format limits (music: startup 2 to 8 s, ambient 20 to 180 s, jingle 1.5 to 8 s).
- `theme-coverage.py --check`: generated coverage files in step.
- Unit and host tests: `test_theme.cpp` (trust rules, content hash, validation), 29 `theme_*.py` host tests, 3 held-back tests.

There is no photosensitivity or flash check in the repository (searched `scripts`, `tests/icefin`, `docs/themes`, `docs/SPEC.md`).

**Trust** (`docs/security/THEME-TRUST-REVIEW.md`): bundled and `ICEFIN_THEME_PATH` themes are trusted; user-installed ones are not until the user accepts a warning (it states that script access equals access to the user's server token), and trust is the SHA-256 of the package. Untrusted: sanitized CSS, fonts, images, sounds, JSON; no scripts, no SVG, no GLSL. The URL scheme `icefin-theme://` refuses paths that leave the package and resolves symlinks to a canonical prefix check. GLSL bodies are baked to `.qsb` by the engine, which writes the header and uniform block and refuses a body that declares `#version` or a uniform.

**Refinement pipeline** (`docs/themes/PIPELINE.md`, `theme-pipeline.json`, `theme-pass.sh`): one theme at a time. 9 stages: Start (worktree), Walk (every inventory screen, 50 entries in `tests/icefin/web/screens.json`, recording whether each is drawn by `theme`, `framed`, `restyled`, `stock`, `dashboard`, `missing` or `skipped`), Mock-ups, Gate 1 (human review), Build, Verify (0 gaps, 0 failing checks), Gate 2 (human review), Merge, Done. The measure is `docs/themes/CHECKLIST.md`: 8 sections (themed elements, input, animations, special effects, sounds and music, look, robustness, tests) with 143 checklist items; each pass copies it to `docs/themes/passes/<theme>.md`. QA/QC passes add an element crawl with mouse, keyboard and controller. The queue file records all 10 built-in themes as `done` and 3 as `later`; QA passes done so far: Plaza 3, Media Center 3, Tide 3, Almanac 3, Baseline 3, Orbit 3, Mosaic 3, Arcade 2, Harbor 2, Lumen 1.

**Clone tests** (`tests/icefin/web/clone_layout.py`, specs `docs/themes/references/<theme>.json`): for each state the checker drives the theme with engine actions, measures element boxes (scaled to 1920x1080) against the reference within `tolerancePx` (default 12 to 14), checks that boxes are painted (not covered), and compares CSS transitions and animations the spec names with reference timings within 10% (`timingTolerance` 0.1) and easings. Measured spec content: Almanac 2 states / 0 timings, Arcade 3 / 2, Harbor 4 / 7, Lumen 1 / 0, Media Center 2 / 0, Mosaic 1 / 0, Orbit 2 / 1, Plaza 2 / 1, Tide 1 / 0 (16 states and 11 timing checks in total); Baseline has no spec (it is the control for plugin compatibility). Specs keep measurements and links only, no target assets.

## 9. Built-in themes

Layout types are summarised from each `theme.json` description. The public product each clone follows is named in IceFin Player's `docs/themes/references/`, not here: like IceFin Player's shipped files, this inventory leaves product names out.

| Theme (version) | Layout | Tokens | CSS | Scripts | Capabilities beyond the common set | Backdrop shader | Sounds / music |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Plaza (0.9.1) | paged grid of rounded channels, three rows, curved bottom bar with clock | 35 | 1,479 lines | 14 files | `liveTile`, `pointerFirst` heavy, art drawn in script | no | 5 + 14 files (12 jingles) |
| Media Center (0.6.1) | ten-foot start strip, poster wall, details with backdrop | 37 | 830 | 18 | 1 preset (`teal`); `sound.volume` | `ribbons.frag`, 24 fps | 5 + 2 |
| Tide (0.3.1) | horizontal category icons crossing a vertical list at a fixed focus point | 29 (+40 palette entries) | 436 | 14 | `timePalette` (16 sets), `backdrop` | `wave.frag`, 30 fps | 5 + 3 |
| Almanac (0.3.1) | info pane over rows like channels, tab strip, guide with now line | 29 | 426 | 15 | none special | no | 5 + 3 |
| Baseline (2.0.1) | stock layout re-implemented with the engine | 23 | 415 | 11 | none; no screens registered by `registerScreen` literals (uses a kit) | no | 5 + 3 |
| Orbit (0.3.1) | channels as vertical stack of receding tile rings | 45 | 640 | 16 | `carousel3d` | no | 5 + 4 |
| Mosaic (0.3.1) | pivot headers over a tile grid, live tiles | 42 | 919 | 16 | `pivot`, `liveTile` | no | 5 + 4 |
| Arcade (0.3.1) | controller-first top and bottom bars, hero, pill tabs, capsule grid | 47 | 939 | 16 | `chrome` slots in held-back themes only | no | 5 + 4 |
| Harbor (0.3.1) | persistent left menu, poster shelves over fanart, media window | 49 | 1,077 | 17 | `chrome` (rail) | no | 5 + 4 |
| Lumen (0.3.1) | frosted sidebar, paging hero, lifting and tilting cards | 61 | 1,262 | 17 | `parallax`, `material` (2 materials), a bundled font | no | 5 + 4 |

Held back (not bundled): Spark (hero carousel with muted previews, rows of 16:9 tiles), Marquee (top bar, focused row tall with widened card and preview), Plum (classic home with header band, 4:3 tiles, info panel); each 34 to 41 tokens, 1 script file, 64 to 108 CSS lines, 5 sounds, no music, `dark` scheme only.

What each theme "uses": every built-in theme is tokens + CSS + scripts (none is tokens-only or CSS-only); all 10 use `ui.player`, `ui.osd`, `ui.details`, `ui.settings`, `ui.keyboard`, `ui.overlay`, `ui.guideGrid`, `ui.mutedPreview`, `ui.userViews`, `ui.nextUpQuery`; only 2 use a shader, 1 a bundled font, 1 time palettes, 1 materials, 1 parallax, 1 a preset.

## 10. Layout, motion and sound

**Layout.** Not a token. Layout is the theme's scripts and CSS (section 9). Engine-level layout options are small enums: details `hero|poster|banner|panel`, settings `tiles|list`, OSD `bar|panel|minimal` and alignment `left|center|right`, chrome slots, pivot, paged grid and carousel. A shared set of structural class names (`icefin-details`, `icefin-d-*`, `icefin-s-*`) is styled by each theme's CSS.

**Motion, measured** (regex counts over `styles.css`, built-in themes):

| Theme | `@keyframes` | `transition:` declarations | `animation:` declarations |
| --- | --- | --- | --- |
| Almanac | 8 | 25 | 16 |
| Arcade | 18 | 38 | 28 |
| Baseline | 3 | 19 | 6 |
| Harbor | 20 | 40 | 31 |
| Lumen | 23 | 60 | 34 |
| Media Center | 13 | 29 | 24 |
| Mosaic | 21 | 36 | 34 |
| Orbit | 17 | 35 | 28 |
| Plaza | 22 | 34 | 67 |
| Tide | 10 | 26 | 20 |
| **Total (10)** | **155** | **342** | **288** |

Held-back themes: 4 keyframes, 18 transitions, 5 animations. Theme scripts add 3 `transition` assignments and 6 `.animate(` calls (built-in, measured). `transition-property` appears twice. The "about 150 keyframes and 360 transitions" figures from the brief match (155 and 342 as `transition:` declarations).

**Motion tokens: none.** No duration or easing tokens exist. Durations, easings and keyframes are written inline in CSS (and referenced by the reference specs, which record e.g. a page turn "about 450 ms, ease-out"). The pipeline's motion guide says most moves are 120 to 450 ms and that entries decelerate and exits accelerate. Nothing declares per-theme motion intent in the manifest.

**Reduced and low motion.** `ui.motion.reduced()` is true if the theme capped to `low` (`ui.motion.cap('low')`) or if the OS `prefers-reduced-motion: reduce` matches. The engine sets `html[data-icefin-motion="low|normal"]`. Themes handle it in CSS: measured 174 occurrences of `data-icefin-motion` across the 10 built-in stylesheets (on 77 lines), against only 2 uses of `@media (prefers-reduced-motion)` (Baseline, Plaza). `ui.motion.duration(ms)` clamps to 80 ms. Engine capabilities freeze under low motion: live tiles, parallax and glare (flat), card expand (no grow animation, no trailer), time palettes (instant), backdrop shader time (stands still). The checklist item states "Every animation has a still version". There is no automated check that a theme has one.

**Frame-rate safeguards.** Backdrop `fps` 10 to 60 (default 30; Media Center 24, Tide 30) sets the shader's timer; `Backdrop.qml` reports drawn and window fps every 2 seconds for tests; the layer hides while video is up. Materials (`ui.material`) sample the page frame rate while any is on screen; under 50 fps all materials switch to their `.opaque` colour (`html[data-icefin-materials=opaque]`) until the theme changes. There is no user-facing frame-rate setting beyond the backdrop `fps` the theme declares.

**Sound and music.** Sections 5 and 7.

**Player and preference screens.** `ui.player.set(...)` lets a theme draw its own controls from a playback snapshot; if a plugin injects UI the archive cannot satisfy, the session falls back to jellyfin-web's controls restyled by `ui.osd` and the `osd.*` tokens. `ui.settings.screen(...)` draws the preferences area with three fixed entries (Client settings, Classic View, Server Settings). Everything a stock page offers must remain reachable (the checklist's "every function stays" rule).

## 11. Mapping onto the candidate roles

Names are IceFin tokens. Many candidate roles have a close IceFin token but not an identical meaning. "Derived" means IceFin has no token but a converter could compute one.

| Candidate role | IceFin token(s) | Notes |
| --- | --- | --- |
| `color.background` | `color.background` | page, dialogs, drawer |
| `color.surface` | `color.surface` | cards, lists, form headers |
| `color.surface.raised` | `color.surfaceRaised` | header bar, raised buttons, toasts |
| `color.surface.sunken` | none (derived) | nearest: `color.inputBackground` (field only) |
| `color.surface.overlay` | `color.panel`, `color.glass`, `material.<name>.tint`, `osd.panelBackground` | per theme, not required |
| `color.scrim` | `color.scrim`, `color.shelfScrim`, `color.shade` | 3 themes; `osd.*` scrims are dark by convention |
| `color.text` | `color.text` | |
| `color.text.muted` | `color.textSecondary` | |
| `color.text.disabled` | none | |
| `color.text.on-accent` | `color.onAccent` | also `color.onFocus`, `color.onError`, `color.onTile` for other fills |
| `color.link` | none | |
| `color.accent` | `color.accent` | |
| `color.accent.strong` | `color.accentStrong` | hover state of the accent |
| `color.accent.subtle` | none (derived) | `color.focusTint`, `color.hover` are neutral tints |
| `color.accent.secondary` | none | `color.ribbonAlt`, `color.positive` single-theme |
| `color.border` | `color.divider`, `color.inputBorder` | `divider` is the only border colour |
| `color.border.strong` | none | `color.panelEdge`, `color.glassEdge`, `color.railEdge` per theme |
| `color.divider` | `color.divider` | |
| `color.focus.ring` | `color.focus` (fill), `color.focusRing` (6 themes), `osd.focusRing` | IceFin's focus is a fill with `color.onFocus` text rather than only a ring |
| `size.focus.ring` | none | |
| `color.state.hover` | `color.hover` | translucent |
| `color.state.pressed` | none | |
| `color.state.selected` | `color.accent`, `color.focusTint` | selected menu entry uses accent |
| `color.status.success` | none | `color.positive` (1 theme), `color.live` |
| `color.status.warning` | none | |
| `color.status.error` | `color.error` (+ `color.onError`, `color.errorSoft`) | |
| `color.status.info` | none | |
| `radius.small` | none | |
| `radius.medium` | `osd.buttonRadius`, `osd.menuRadius`, `shape.pillRadius` | per theme |
| `radius.large` | `osd.panelRadius`, `shape.panelRadius` | |
| `radius.card` | `shape.cardRadius` | the only required shape token |
| `space.unit` and scale | none | |
| `font.family.body` | `font.family` (documented, unused) | fonts are set in CSS; the font file is declared in `theme.json` `fonts` |
| `font.family.display`, `font.family.mono` | none | |
| size scale, weights | `osd.titleSize`, `osd.titleWeight`, `osd.titleTransform` | player title only |
| `shadow.low`, `shadow.high` | none | shadows live in CSS |
| `motion.duration.*`, `motion.easing.*` | none | all motion is in CSS |
| `brand.logo` | none as a slot | `icefin-mark.svg` is a file the theme's own CSS and scripts use |
| `background.app` | `backdrop` (shader), device wallpaper | `color.backdropTop/Mid/Bottom`, `color.floor` are the gradient colours in 5 themes |
| `background.signin` | none | |
| `cover.missing` | none | |
| `wallpaper` | user setting `wallpaper` (device) | not a pack slot |
| `sound.*` | `sounds` map: `focus`, `select`, `back`, `navigate`, `error`; `sound.volume` | 5 events |
| `music.ambient` | `music.ambient`, `music.startup`, `music.jingles.<key>` | |

**Tokens with no candidate role (suggest `app.icefin.*`):**
- `osd.*`: `barBackground`, `headerBackground`, `panelBackground`, `panelBlur`, `buttonSize`, `buttonBackground`, `focusFill`, `focusText`, `progress`, `progressTrack`, `progressHeight`, `marker`, `text`, `textSecondary`, `menuBackground` (the player-control group; 22 names; a separate role family `component.player.*` might be worth considering)
- `material.<name>.{tint,blur,saturate,opaque}`: translucent glass panels (Lumen; the idea is general and the opaque fallback is a safeguard)
- `parallax.highlight`, `parallax.lift`
- `palettes.<name>.*` (time-of-day and month sets)
- `color.focusGlow`, `color.glow`, `color.glowEdge`, `color.glowMid` (glow layers)
- `color.bar`, `color.rail`, `color.pill`, `color.tile`, `color.tileEmpty`, `color.panelLo`, `color.panel` (component surfaces)
- `color.backdropTop`, `color.backdropMid`, `color.backdropBottom`, `color.floor` (gradient field)
- `color.guide`, `color.nowLine`, `color.live` (Live TV guide)
- `color.ribbon`, `color.ribbonAlt`, `color.waveTop`, `color.waveBottom`, `color.waveLine` (shader inputs)
- `color.button`, `color.buttonHover`, `color.toast`, `color.toastText`
- `color.focusTint`, `color.hover` family (state layers: `hover` maps; `focusTint` has no role)
- `palette.*` (private named colours used for references; 40 names; not engine tokens)
- `sound.volume`

## 12. What a converter has to handle

**Reading an IceFin pack into an IceTheme pack**
1. `theme.json` to pack metadata: `id`, `name`, `version`, `description`. There is no author, licence or compatibility field in IceFin; IceTheme must supply defaults.
2. `tokens.json` to roles: map the 16 required to roles (section 11); keep everything else under `app.icefin.*`; flatten nested groups; keep `{ref}` strings as references (the syntax is close to DTCG, `$value` objects are allowed but unused), but convert `{group.name}` paths to role paths; preserve references into `palette.*` as named palette entries or inline values.
3. Types: values are untyped strings. The converter must type them: colours (`#hex`, `rgb()`, `rgba()`, including alpha), lengths in `em` and `%` (`radius`), CSS fragments (blur strings such as `20px`, `0.45em`), numbers (`sound.volume`, `parallax.lift`), and font weights.
4. `presets`: IceFin presets are overlays of arbitrary tokens (only 1 exists). `schemes` are a second overlay layer (the `dark` mode, with its per-preset override). Both must map to IceTheme's mode and variant mechanism, and the "scheme overrides preset" order must be reproduced. The "colours from another theme" (`@theme/preset`) is a runtime feature with no pack equivalent.
5. Time-of-day and month palettes: map to a declarative "token set by schedule" feature if IceTheme has one (Tide only); otherwise an extension.
6. `sounds` (5 events) to `sound.*` slots; `music` to `music.ambient`, a `music.startup` slot (no candidate role yet) and named jingles (keyed, theme-specific, up to 12).
7. `fonts` to font slots (family, file, weight range, style); `font.family` is documented but unused.
8. `backdrop`: shader file, `fps`, and params that name tokens. Converter must carry the shader source (`.frag` body, with an engine-written header) or precompiled `.qsb`, and the typed param binding (token name or number).
9. `styles.css` (8,423 lines across 10 themes): IceTheme cannot express layout and motion declaratively in a shared role set; this CSS is the real theme. It depends on `--icefin-*` custom properties, `.icefin-*` classes and `data-icefin-*` attributes.
10. Trust: IceFin's SHA-256 of the whole folder is the trust identity; a converted pack will have a different folder and hash. The converter must recompute it, and the user must re-trust.
11. Constraints to keep: id pattern, 16 required tokens must resolve, no unsafe characters in values, files inside the package.

**What would stay in the QML/web extensions** (not convertible to roles):
- All screen scripts (154 files, 41,976 lines): they are the application's UI, not effects. At most a few behaviours could become declarative scripted actions (play interface sound on event, focus style, jingle on screen open, motion cap), but the screens themselves cannot.
- The `ui.*` capabilities and their parameters (guide grid, carousel, parallax, materials with the 50 fps fallback, live tiles, card expand, paged grid, keyboard, pivot, chrome, time palettes) and the player, details, settings and item-menu screens.
- The CSS sanitizer and the trust flow: receiver-side policy.
- The QML backdrop: `Backdrop.qml` and the `ShaderEffect` binding with a per-theme `fps`. This is the only QML receiver part, and it takes a shader plus params.
- The `jellyfin-web.css` adapter, which maps tokens to jellyfin-web's own markup (changes with each jellyfin-web update).
- Clone fidelity tests, which are theme-specific.

IceFin's two receiver halves are therefore web (CSS custom properties plus extensions) and QML (shader only).

## 13. Open points

1. **Two copies of the format docs.** `themes/TOKENS.md`, `themes/PACKAGE.md` and `docs/themes/TOKENS.md`, `docs/themes/PACKAGE.md` differ: the `themes/` copies document `osd.*`, `material.*`, `parallax.*`, `palettes.*`, schemes and music; the `docs/themes/` copies are older. The JSON schemas and checklist point at `docs/themes/`. Need to confirm which is authoritative before converting.
2. **Which "base token set" counts.** `themes/TOKENS.md` marks 16 as required and lists the rest as optional with defaults. `sound.volume` is read by the engine but undocumented. The measured set (128 names with the private `palette.*` group, 88 without) is larger than the documented 49.
3. **Private `palette.*` names are not tokens in spirit.** 40 distinct names across the themes, used only for references. A converter can inline them or promote them to a palette scale. Decision for IceTheme: keep a `palette` concept or drop it.
4. **`$type` and `$description` allowed by the schema, unused by the engine.** Whether IceTheme wants typed leaves (DTCG) is open; IceFin values are untyped strings.
5. **Focus model.** IceFin's focus is a filled state (`color.focus` with `color.onFocus`), often combined with glows and scale, while other apps use a ring. The `color.focus.ring` and `size.focus.ring` roles may need a fill-and-text variant or `color.focus.fill`.
6. **Motion has no tokens at all.** 155 keyframes, 342 transitions and 288 animation declarations are inline. Shared `motion.*` roles can only be mapped from reference specs, not from packs. A hint: the reduced-motion handling is by `data-icefin-motion` attribute (174 uses) rather than a media query (2 uses), which is a receiver-level behaviour.
7. **Only one scheme (`dark`) and one preset exist.** The mode model (light/dark/auto) is not exercised; there is no `light` scheme and the default is the theme's own look.
8. **Typography and spacing are not tokenised.** Fonts only appear in `fonts`; sizes and spacing live in CSS; only the OSD title has size and weight tokens. A converter cannot produce `space.*` or a type scale from IceFin.
9. **Script-as-code versus declarative.** The brief asks to turn screen scripts into "scripted actions". The scripts are whole screens (about 4,200 lines per theme on average). Only the interactions in section 6 (sound, music, focus, motion cap) are candidates; the rest is application code. Decide the boundary with IceFin's owner.
10. **No manifest slot for images, logos, empty-state art or sign-in background.** Themes draw these in code; `icefin-mark.svg` is a loose file.
11. **No contrast rule IDs.** The checks are 6 fixed pairs with fixed thresholds; no flash or photosensitivity check; no check that low-motion variants exist.
12. **Trust identity.** The hash covers hidden files and relative path names, so a converter or a packer that adds metadata files changes it. Decide if IceTheme packs carry their own signature and how IceFin's trust store maps to it.
13. **Version drift.** Pack versions range from 0.3.1 to 2.0.1, and the manifest has no minimum engine version; `apiVersion: 1` exists in the web runtime but a pack cannot declare it.
14. **Clone-test dependence.** Reference specs and tests are tied to target products; converted packs would not carry them. Which parts of the clone method are generic (box and timing specs) is open.
15. **Held-back themes.** Three are finished but excluded from builds and pipeline; whether the inventory for IceTheme should include them as test input is undecided. They are lighter (1 script file, 34 to 41 tokens).
16. **Public product names.** The clone targets are named in `docs/` (not in shipped theme files). The inventory repeats them for context; this may not belong in shared role documents.
