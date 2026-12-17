# IceRom inventory

| Item | Value |
| --- | --- |
| App | IceRom: RomM (a self-hosted ROM library manager) with the "themeable" module |
| Receiver kind | Web (Vue 3 and Vuetify front end, nginx in front) |
| Repository | `romm-themeable` |
| Ref read | `origin/main`, short hash `7122760d5` |
| Module version / RomM version | `2.0.5` / `5.4.1` (`themeable/package.json`, `themeable/ROMM_VERSION`) |
| Method | Read only, with `git show origin/main:<path>`, `git ls-tree -r` and `git grep` against `origin/main`. The working tree was not read. Counts below were measured by parsing the committed files named next to each count; a few helper tables were computed from `themeable/catalog/tokens.json` with a short script. |

Wording note: "IceRom" is the product name; the code, the cookie and every identifier still say "RomM" and "themeable". Nothing in the repository uses an `--ice-` name (checked with `git grep -e '--ice-'` over `themeable/` and `frontend/src/v2/styles/`: no matches).

## 1. Where theming lives

- `themeable/` holds everything the module owns. Upstream RomM files are changed only through three anchored patches in `themeable/patches/` (`10-backend-register-router.mjs`, `20-frontend-administration-tab.mjs`, `30-frontend-cover-art.mjs`) and one anchored rewrite of the nginx `location /assets` block (`themeable/lib/nginx.mjs`). New files are added from `themeable/overlay/` (Branding tab, API client, backend router).
- **Token source of truth is upstream's**, not the module's: `frontend/src/v2/styles/tokens.css` (generated from `src/v2/tokens/index.ts`, "do not hand-edit"). The module snapshots it into `themeable/catalog/tokens.json` (`npm run catalog`) and validates pack token names against that snapshot. The catalog is regenerated for each RomM release; renames are recorded in `themeable/catalog/token-aliases.json` (currently `{}`).
- **Pack format**: `themeable/schema/theme.schema.json` (JSON Schema 2020-12), enforced in code by `validatePack` in `themeable/lib/pack.mjs`; authoring guide `themeable/docs/creating-a-theme-pack.md`; full example `themeable/docs/theme.example.json` (generated).
- **Compiler** (Node 20, no dependencies): `themeable/lib/pack.mjs` (`compilePack`), `compile.mjs`, `zip.mjs` (own zip reader), `packfiles.mjs`, `nginx.mjs`, `html.mjs`, `sw.mjs`, `cssrefs.mjs`. Start-up entry `themeable/scripts/runtime.mjs`; image build `themeable/docker/Dockerfile`.
- **Runtime**: `themeable/loader/loader.js` (a classic script added to `index.html`), the standalone picker `themeable/picker/index.html` (served at `/themeable/`), nginx rules, and an admin Branding API (`themeable/overlay/backend/endpoints/themeable.py`, mounted at `/api/themeable/`).
- Ten built-in packs in `themeable/packs/<id>/` (folders; the image build zips them).

## 2. Token model

**Pack format.** A pack is a `.zip` named `<id>.zip` holding `theme.json` (at the archive root or inside one top-level folder) plus the files it names. Compiled output per pack: one `theme.css`, copied artwork under `/themes/<id>/`, tab icons under `/themes/<id>/root/`, and an entry in a manifest that the loader, picker and Branding read.

**`theme.json` fields** (schema `additionalProperties: false` at top level):

| Field | Required | Type and checks |
| --- | --- | --- |
| `$schema` | no | string |
| `id` | yes | `^[a-z0-9][a-z0-9-]{0,63}$`; reserved: `none`, `default`, `random`, `index`, `stock`; must equal the archive's file name without `.zip` |
| `name` | yes | 1 to 80 characters, no control characters |
| `version`, `author`, `description` | no | free strings (version is not semver-checked; compiled default `0.0.0`) |
| `tags` | no | up to 8 unique words `^[a-z][a-z0-9-]{0,31}$`; only `accessibility` has an effect |
| `tokens` | no | object of scopes `common`, `dark`, `light`, `input-key`, `input-pad`; each a map of `--r-[a-z0-9-]+` to a string without `{ } ; < > \` |
| `vuetify` | no | `dark` and/or `light`: map of lowercase colour name to `#rgb` or `#rrggbb` |
| `assets` | no | map of stock `/assets/...` URL to a file inside the pack with the same extension |
| `rootFiles` | no | map of 8 allowed root URLs (favicons and app icons) to pack files |
| `fonts` | no | list of `{family, src, weight?, style?, display?}`; `src` is `.woff2/.woff/.ttf/.otf` |
| `pwa.themeColor` | no | hex colour for `<meta name="theme-color">` |
| `covers` | no | `{colors:{base,shade,warm,icon}, missing:[...], unmatched:[...]}`; colours hex; 1 to 8 images per list |
| `extraCss` | no | path of one CSS file in the pack |

**What the schema and validator check** (`theme.schema.json` plus `validatePack`): id/name/tags rules above; every token name exists in the current catalog (otherwise an error "does not exist in this RomM release", except renames, which `applyAliases` rewrites with a warning); unsafe characters in values; Vuetify colour names and hex; asset keys match `^/assets/[A-Za-z0-9._/ -]+$`, no `..`, not under excluded player folders (`emulatorjs`, `ruffle`, `jsdos`, `pico8`, `easyrpg`, `gme`, `patcherjs`, `romm`), extension in an allow list (images, fonts, `.css`), source exists and has the same extension; an asset key that is not a stock file is a warning only; rootFiles keys limited to the 8 names; fonts and cover files exist; SVG safety (section 6); `extraCss` has no `<style>` tag. The JSON schema is stricter on shape, the code adds existence, catalog and SVG checks, and a unit test asserts the two agree on tags (`themeable/test/themeable.test.mjs`).

**How `--r-` variables are declared upstream.** `frontend/src/v2/styles/tokens.css` has five blocks:

| Scope name in packs | Upstream selector | Declarations |
| --- | --- | --- |
| `common` | `.r-v2` | 149 |
| `dark` | `.r-v2.r-v2-dark` | 24 |
| `light` | `.r-v2.r-v2-light` | 36 |
| `input-key` | `html[data-input="key"] .r-v2` | 1 |
| `input-pad` | `html[data-input="pad"] .r-v2` | 1 |

That is 211 declarations (counted with `grep` over `tokens.css` per block) and 173 distinct names (`catalog/tokens.json` `count`; the example pack's token counts, 149/24/36/1/1, agree). The `.r-v2`, `.r-v2-dark` and `.r-v2-light` classes sit on `<html>`. The "about 210" figure is the declaration count; the distinct variable count is 173.

**How a pack's tokens are applied.** `compilePack` emits, per scope, one block under `:root[data-romm-theme="<id>"]` joined with the upstream class, for example `:root[data-romm-theme="x"].r-v2.r-v2-dark, :root[data-romm-theme="x"].r-v2-dark .r-v2 { --r-...: value; }`. The added attribute selector outranks upstream's rules whatever the stylesheet order. Scopes: dark and light win over common; a token may be set in any scope, not only where upstream declares it.

**Do variables reference each other?** Upstream: once (`--r-nav-h: calc(58px + var(--r-safe-t))`; `--r-safe-t` is not in the catalog, so it is not themeable). Everything else is a literal (hex, `rgba()`, lengths, `cubic-bezier()`, one `linear-gradient`). No token is derived from another, so there is no alias layer and no computed state colours: hover, pressed, selected and faint variants are all separate literals. Packs: none of the 10 built-in `theme.json` files contains `var(` (`git grep -c 'var(' ... themeable/packs/*/theme.json` found no matches). The validator would allow `var(--r-...)` in a value (it blocks only `{ } ; < > \`), so references are possible but unused and untested.

**Vuetify palette.** Separate from `--r-` tokens. RomM's older v1 interface uses Vuetify's theme; a pack's `vuetify.dark` / `vuetify.light` become `--v-theme-<name>: r,g,b` (hex converted to a comma triplet by `hexToRgbTriplet`) under `:root[data-romm-theme="<id>"] .v-theme--dark|light`. Any lowercase colour name is accepted; the built-ins use `primary, secondary, accent, background, surface, toplayer` (ember: `primary, secondary, background, surface`; the three accessibility packs: `primary, secondary, background, surface, success, warning, error, info`). The relation to `--r-` is by convention only: the built-in packs repeat the same hex values by hand (brand primary to `primary`, bg to `background`); nothing derives one from the other, and the `--r-` tokens do not reach v1.

## 3. Modes and scopes

- **Light and dark** are two scopes (`dark`, `light`) layered on `common`. RomM toggles `r-v2-dark` / `r-v2-light` on `<html>` from its own `settings.theme` (default dark), not from the browser's colour scheme (visual check comment). The loader does not touch the mode.
- **Input modes**: `input-key` and `input-pad`, selected by `html[data-input="key"|"pad"]` (RomM sets it when keyboard or gamepad drives focus). Stock declares only `--r-focus-ring-width` there (2px common, 2.5px key, 3.5px pad). The three accessibility packs set the width in both scopes.
- **Always-dark login**: the login and setup screen is dark whatever the mode but still reads some light-mode tokens (documented limit).
- **Interface generations**: v2 (tokens) and v1 (Vuetify palette only plus shared artwork).
- **Not scopes**: no per-platform, per-density or per-breakpoint scopes. Several sizes exist as separate named variables per breakpoint instead (`-xs`, `-sm`, `-lg`, `-xl`; `--r-coll-cover-*-xs`).
- Scope usage in the catalog (measured): 136 variables are common-only; 24 are dark and light only (no common value); 12 have a common value plus a light override; 1 (`--r-focus-ring-width`) has common, key and pad values. Sum 173.
- **Server and visitor level** is a separate axis: server theme, per-browser choice, Random (section 7).

## 4. Token catalogue by category

Source: `themeable/catalog/tokens.json` at the ref above. Scope column: `C` = common only; `D/L` = dark and light values only (no common default); `C+L` = common default and a light override; `C+key+pad` = common plus both input scopes. The category split is this inventory's own (the catalogue's `group` field is a name prefix, 30 distinct values); every variable appears exactly once.

| Category | Count |
| --- | --- |
| Surfaces | 8 |
| Text | 6 |
| Borders | 3 |
| Brand and accent | 10 |
| RomM identity colours | 4 |
| Status | 10 |
| Focus | 3 |
| Overlay on media (text and scrims over cover art) | 11 |
| Component and effect colours | 11 |
| Metadata-provider brand colours | 10 |
| Shape (radius) | 11 |
| Spacing | 12 |
| Type | 19 |
| Elevation | 7 |
| Motion | 6 |
| Layout and component sizes | 37 |
| Stacking (z-index) | 5 |
| **Total** | **173** |

### 4.1 Surfaces (8)

| Variable | Scopes |
| --- | --- |
| `--r-color-bg` | D/L |
| `--r-color-bg-elevated` | D/L |
| `--r-color-surface` | D/L |
| `--r-color-surface-hover` | D/L |
| `--r-color-panel` | D/L |
| `--r-color-canvas-bg` | C |
| `--r-color-canvas-bg-deep` | C |
| `--r-color-auth-glass` | D/L |

### 4.2 Text (6)

| Variable | Scopes |
| --- | --- |
| `--r-color-fg` | D/L |
| `--r-color-fg-heading` | D/L |
| `--r-color-fg-secondary` | D/L |
| `--r-color-fg-muted` | D/L |
| `--r-color-fg-faint` | D/L |
| `--r-color-fg-faint-hard` | D/L |

### 4.3 Borders (3)

| Variable | Scopes |
| --- | --- |
| `--r-color-border` | D/L |
| `--r-color-border-strong` | D/L |
| `--r-color-panel-border` | D/L |

### 4.4 Brand and accent (10)

| Variable | Scopes |
| --- | --- |
| `--r-color-brand-primary` | C+L |
| `--r-color-brand-primary-hover` | C+L |
| `--r-color-brand-primary-pressed` | C+L |
| `--r-color-brand-secondary` | C+L |
| `--r-color-brand-secondary-hover` | C |
| `--r-color-brand-secondary-pressed` | C |
| `--r-color-brand-accent` | C+L |
| `--r-color-brand-accent-hover` | C |
| `--r-color-fav` | C |
| `--r-color-avatar-gradient` | C |

### 4.5 RomM identity colours (4)

| Variable | Scopes |
| --- | --- |
| `--r-color-romm-red` | C |
| `--r-color-romm-green` | C |
| `--r-color-romm-blue` | C |
| `--r-color-romm-gold` | C+L |

### 4.6 Status (10)

| Variable | Scopes |
| --- | --- |
| `--r-color-success` | C+L |
| `--r-color-warning` | C+L |
| `--r-color-danger` | C+L |
| `--r-color-info` | C+L |
| `--r-color-warning-fg` | C+L |
| `--r-color-danger-fg` | C+L |
| `--r-color-status-base-success` | C |
| `--r-color-status-base-warning` | C |
| `--r-color-status-base-danger` | C |
| `--r-color-status-base-info` | C |

### 4.7 Focus (3)

| Variable | Scopes |
| --- | --- |
| `--r-color-focus` | D/L |
| `--r-focus-ring-width` | C+key+pad |
| `--r-focus-ring-offset` | C |

### 4.8 Overlay on media (text and scrims over cover art) (11)

| Variable | Scopes |
| --- | --- |
| `--r-color-overlay-border` | C |
| `--r-color-overlay-border-strong` | C |
| `--r-color-overlay-emphasis-bg` | C |
| `--r-color-overlay-emphasis-bg-hover` | C |
| `--r-color-overlay-emphasis-fg` | C |
| `--r-color-overlay-fg` | C |
| `--r-color-overlay-fg-muted` | C |
| `--r-color-overlay-fg-secondary` | C |
| `--r-color-overlay-gold` | C |
| `--r-color-overlay-scrim-soft` | C |
| `--r-color-overlay-scrim-strong` | C |

### 4.9 Component and effect colours (11)

| Variable | Scopes |
| --- | --- |
| `--r-color-toast-bg` | D/L |
| `--r-color-tooltip-bg` | D/L |
| `--r-color-tooltip-border` | D/L |
| `--r-color-switch-knob-on` | D/L |
| `--r-color-shimmer-sweep` | D/L |
| `--r-color-title-shadow` | D/L |
| `--r-color-cover-placeholder` | D/L |
| `--r-color-cover-placeholder-bright` | D/L |
| `--r-color-crt-ghost-cool` | C |
| `--r-color-crt-ghost-warm` | C |
| `--r-color-crt-glow` | C |

### 4.10 Metadata-provider brand colours (10)

| Variable | Scopes |
| --- | --- |
| `--r-color-provider-flashpoint` | C |
| `--r-color-provider-hasheous` | C |
| `--r-color-provider-hltb` | C |
| `--r-color-provider-igdb` | C |
| `--r-color-provider-launchbox` | C |
| `--r-color-provider-moby` | C |
| `--r-color-provider-retroachievements` | C |
| `--r-color-provider-screenscraper` | C |
| `--r-color-provider-steam` | C |
| `--r-color-provider-steamgriddb` | C |

### 4.11 Shape (radius) (11)

| Variable | Scopes |
| --- | --- |
| `--r-radius-art` | C |
| `--r-radius-card` | C |
| `--r-radius-chip` | C |
| `--r-radius-full` | C |
| `--r-radius-lg` | C |
| `--r-radius-md` | C |
| `--r-radius-none` | C |
| `--r-radius-pill` | C |
| `--r-radius-sm` | C |
| `--r-radius-xl` | C |
| `--r-radius-xs` | C |

### 4.12 Spacing (12)

| Variable | Scopes |
| --- | --- |
| `--r-space-0` | C |
| `--r-space-1` | C |
| `--r-space-10` | C |
| `--r-space-12` | C |
| `--r-space-14` | C |
| `--r-space-2` | C |
| `--r-space-3` | C |
| `--r-space-4` | C |
| `--r-space-5` | C |
| `--r-space-6` | C |
| `--r-space-7` | C |
| `--r-space-8` | C |

### 4.13 Type (19)

| Variable | Scopes |
| --- | --- |
| `--r-font-family-display` | C |
| `--r-font-family-mono` | C |
| `--r-font-family-sans` | C |
| `--r-font-size-2xl` | C |
| `--r-font-size-3xl` | C |
| `--r-font-size-4xl` | C |
| `--r-font-size-lg` | C |
| `--r-font-size-md` | C |
| `--r-font-size-sm` | C |
| `--r-font-size-xl` | C |
| `--r-font-size-xs` | C |
| `--r-font-weight-bold` | C |
| `--r-font-weight-extrabold` | C |
| `--r-font-weight-medium` | C |
| `--r-font-weight-regular` | C |
| `--r-font-weight-semibold` | C |
| `--r-line-height-normal` | C |
| `--r-line-height-relaxed` | C |
| `--r-line-height-tight` | C |

### 4.14 Elevation (7)

| Variable | Scopes |
| --- | --- |
| `--r-elev-0` | C |
| `--r-elev-1` | C |
| `--r-elev-2` | C |
| `--r-elev-3` | C |
| `--r-elev-4` | C |
| `--r-elev-5` | C |
| `--r-elev-cover` | C |

### 4.15 Motion (6)

| Variable | Scopes |
| --- | --- |
| `--r-motion-ease-back` | C |
| `--r-motion-ease-in-out` | C |
| `--r-motion-ease-out` | C |
| `--r-motion-fast` | C |
| `--r-motion-med` | C |
| `--r-motion-slow` | C |

### 4.16 Layout and component sizes (37)

| Variable | Scopes |
| --- | --- |
| `--r-alpha-strip-w` | C |
| `--r-bottom-nav-h` | C |
| `--r-bottom-nav-max-w` | C |
| `--r-card-art-h` | C |
| `--r-card-art-h-lg` | C |
| `--r-card-art-h-sm` | C |
| `--r-card-art-h-xl` | C |
| `--r-card-art-h-xs` | C |
| `--r-card-art-w` | C |
| `--r-card-art-w-lg` | C |
| `--r-card-art-w-sm` | C |
| `--r-card-art-w-xl` | C |
| `--r-card-art-w-xs` | C |
| `--r-coll-cover-h` | C |
| `--r-coll-cover-h-xs` | C |
| `--r-coll-cover-w` | C |
| `--r-coll-cover-w-xs` | C |
| `--r-cover-w` | C |
| `--r-hero-h` | C |
| `--r-hero-h-lg` | C |
| `--r-hero-h-sm` | C |
| `--r-hero-h-xl` | C |
| `--r-hero-h-xs` | C |
| `--r-hero-w` | C |
| `--r-hero-w-lg` | C |
| `--r-hero-w-sm` | C |
| `--r-hero-w-xl` | C |
| `--r-hero-w-xs` | C |
| `--r-list-header-h` | C |
| `--r-list-row-detail-h` | C |
| `--r-list-row-h` | C |
| `--r-list-select-w` | C |
| `--r-nav-h` | C |
| `--r-nav-pill-h` | C |
| `--r-page-max-w` | C |
| `--r-row-pad` | C |
| `--r-touch-target` | C |

### 4.17 Stacking (z-index) (5)

| Variable | Scopes |
| --- | --- |
| `--r-z-dialog` | C |
| `--r-z-drawer` | C |
| `--r-z-menu` | C |
| `--r-z-snackbar` | C |
| `--r-z-tooltip` | C |

Measured totals: 173 distinct variables, 211 declarations (149 + 24 + 36 + 1 + 1). Groups the catalogue itself uses (`group` field) are name prefixes, for example `color-surface` (30 entries, which mixes surfaces, text, borders, status and effects, so it was re-split above).

Stock defaults worth knowing for role design (from the catalogue): `--r-color-bg` `#07070f` dark, `#f5f5fa` light; `--r-color-surface`, `--r-color-bg-elevated`, `--r-color-border`, `--r-color-fg-muted`, `--r-color-focus` are translucent `rgba()` overlays (white at low alpha in dark, black or ink in light), not opaque colours; `--r-color-brand-primary` `#8b74e8` common, `#553e98` light; `--r-space-*` is a 4px unit scale with named steps 0 to 8, 10, 12, 14 (4, 8, 12 ... 56px; 9, 11, 13 do not exist); `--r-font-size-*` runs `xs` 10.5px to `4xl` 38px in 8 steps; elevations are full `box-shadow` strings; motion durations are 150, 220, 360 ms with three easings (`ease-out`, `ease-in-out`, and `ease-back`, an overshoot curve); `--r-z-*` 2300 to 2700.

## 5. Assets and slots

**Asset map.** `assets` maps a stock URL to a pack file: `{ "/assets/isotipo.svg": "assets/isotipo.svg", ... }`. Served by nginx: `location /assets` tries `/themes/$themeable_theme$uri` first, then the stock file. The theme id comes from the `romm_theme` URL argument if present, else the `romm_theme` cookie, else the server default, accepted only if it matches the pack-id pattern. Responses are `Cache-Control: no-cache` with `Vary: Cookie`; compiled CSS references files with a content hash query (`?v=<10 hex>`).

**Replaceable set.** `catalog/assets.json` lists 704 stock files under `/assets/` (counted by parsing the file): 493 platform icons, 72 `webrcade`, 56 `console` (`console/default`, `console/neon` themes with `theme.css`, backgrounds, bezels, system icons), 18 `fonts`, 17 `scrappers` (metadata-provider logos), 16 `dashboard-icons`, 15 `logos`, 10 `default` (avatar, etc.), 7 at the `/assets` root. By type: 364 `.svg`, 196 `.ico`, 122 `.png`, 18 `.woff2`, 2 `.css`, 1 `.gif`, 1 `.jpg`. Allowed replacement extensions: `.css .svg .png .jpg .jpeg .gif .webp .avif .ico .woff2 .woff .ttf .otf`; the replacement must keep the original's extension.

**Named slots used by the built-ins** (all 10 packs replace exactly these 5):
`/assets/isotipo.svg` (logo mark: top bar, login card), `/assets/logotipo.svg` (wordmark), `/assets/logos/romm_logo_xbox_one_circle_grayscale.svg` (loading screen logo), `/assets/auth_background.svg` (animated login and setup background), `/assets/auth_background_static.svg` (still version for Firefox and reduced motion). Others documented: `/assets/default/user.svg` (default avatar), `/assets/platforms/<slug>.*`, `/assets/scrappers/*.png`.

**Root files** (`rootFiles`): `/favicon.ico`, `/favicon.svg`, `/favicon-16x16.png`, `/favicon-32x32.png`, `/apple-touch-icon.png`, `/android-chrome-192x192.png`, `/android-chrome-512x512.png`, `/safari-pinned-tab.svg`. nginx serves them from `/themes/<id>/root/` per visitor (cookie or argument), from the server theme for requests with neither, and from a `/themeable/stock` copy when the theme is `none`. The built-ins ship 7 of the 8 (no `safari-pinned-tab.svg`). `pwa.themeColor` sets `<meta name="theme-color">` (the loader changes it per theme; a web-app manifest is not themed).

**Cover art.** Placeholder covers are drawn in code (RomM's `utils/covers.ts`), patched by `30-frontend-cover-art.mjs` to read CSS variables the compiled theme sets: `--themeable-cover-base`, `-shade`, `-warm`, `-icon` (colours) and `--themeable-cover-missing`, `--themeable-cover-unmatched` (space-separated URL lists). Two kinds: `missing` (game identified, no cover: a grid) and `unmatched` (game not identified: a question mark). `covers.colors` recolours the generated art; `covers.missing` / `covers.unmatched` hold 1 to 8 images each (`.svg .png .webp .jpg .jpeg`, 600 x 800 suggested), one picked per game by its name. Files are copied to `/themes/<id>/covers/<kind>-<n>.<ext>`. Every built-in ships 3 `missing` and 3 `unmatched` SVGs. These four colour variables are not `--r-` tokens.

**Backgrounds.** The only background slots are the login background pair. There is no app-wide wallpaper slot; `--r-color-canvas-bg` and `--r-color-canvas-bg-deep` are colours. CSS-inlined artwork (Vite turns small images referenced from CSS into `data:` URIs) is handled by recording such rules in the catalog (`cssReferences`, 3 entries) and emitting a re-pointing rule in the compiled CSS.

**Fonts.** A pack may ship font files and declare them (`@font-face` is generated, `font-display` default `swap`); the family must then be named in `--r-font-family-sans` / `-mono` / `-display` by a token. No built-in ships a font file; they use system stacks (monospace stacks for `phosphor` and `handheld`, an Impact stack for `cabinet`).

**Size and archive limits** (`themeable/lib/zip.mjs`, env-overridable): 2,000 entries, 64 MB uncompressed total, 16 MB per file, compression ratio 100:1 for the archive (`THEMEABLE_ZIP_MAX_ENTRIES`, `_TOTAL_MB`, `_FILE_MB`, `_RATIO`); upload from Branding capped at 20 MB (`THEMEABLE_MAX_UPLOAD_MB`). Stored or deflated entries only; encrypted, split and ZIP64 archives refused; backslashes, `..`, duplicate names and links in paths refused (ignores `__MACOSX` and `.DS_Store`).

## 6. Custom code and extension points

- **`extraCss`**: one CSS file per pack. The compiler wraps it as `:root[data-romm-theme="<id>"] { <file> }` (native CSS nesting; `&` is the root element). Validation: file exists inside the pack; no `<style` tag; a standing warning that it is not checked against new RomM releases. There is no CSS parser or sanitizer: `@import`, `url()` to other origins, `position`/`z-index` and selectors against RomM's `.r-v2-*` component classes are all accepted. None of the 10 built-ins uses it (the pack keys of the built-ins, listed by parsing each `theme.json`, contain no `extraCss` and no `fonts`).
- **SVG refusal**: any SVG a pack uses (assets, rootFiles, covers) is refused if it matches `<script`, `<foreignObject`, `<iframe`, `<embed`, `<object`, `<handler`, `<listener`, `<!ENTITY`, `javascript:`, `data:text/html` or an `on<event>=` attribute (regex `ACTIVE_SVG` in `pack.mjs`). CSS animation and SMIL animation are allowed (the animated login backgrounds use `animate`; 7 of the 10 built-ins have an `auth_background.svg` containing `animate`/`@keyframes`, counted with `git grep -c`).
- **Path and type limits**: packs can only replace passive types (images, fonts, stylesheets); player and library folders cannot be replaced.
- **nginx CSP and sandboxing** (`lib/nginx.mjs`): `/themes/`, themed `/assets/**.svg` and the root icon files are served with `Content-Security-Policy: default-src 'none'; img-src 'self' data:; style-src 'self' 'unsafe-inline'; font-src 'self' data:; sandbox` and `X-Content-Type-Options: nosniff`, so a pack file opened on its own gets no scripts, forms or plugins. This policy applies to those files as documents; it is not an app-wide CSP for RomM's own pages.
- **Compile safety**: a pack that fails validation disables only itself; compile writes a new build and switches by a single rename; archives are inflated only after entry count, size, ratio and path checks.
- **Loader** (`themeable/loader/loader.js`): one script in `index.html` (RomM's service-worker precache revision for `index.html` is updated by `lib/sw.mjs`). It exposes `window.rommThemeable` (manifest, a switch function, and `preview(css)` which injects a `<style id="themeable-preview">`; a `postMessage` of type `themeable:preview` is accepted). Documented as groundwork for a future editor; no editor exists yet.
- **Code in packs**: none. No JavaScript, no hooks, no templates.

## 7. User choices and overrides

- **Server theme**: admin picks in Administration > Branding; stored in `themeable.json` in the themes folder (fields seen in `runtime.mjs`: `theme`, `hidden`, `random`, `names`). Applies to every visitor with no choice of their own. Branding API under `/api/themeable/`: `GET /branding`, `POST /branding/rescan`, `PUT /branding`, `POST /packs` (upload, optional `replace`), `PATCH /packs/{id}` (rename), `DELETE /packs/{id}`, `POST /packs/built-ins/restore`. Reads need the `roms.read` scope; changes need the `platforms.write` scope (the one RomM's server settings use).
- **Per-browser choice**: the picker page `/themeable/` (`themeable/picker/index.html`, self-contained, follows `prefers-color-scheme`). Stored in `localStorage` key `romm-themeable.theme`, mirrored in cookie `romm_theme` (`Path=/; Max-Age=31536000; SameSite=Lax`, plus `Secure` on https) because nginx needs it to pick artwork. Choice values: a pack id, `none` (stock RomM), `random`, or `default` (follow the server).
- **URL parameters** on any RomM URL: `?romm-theme=<id>` (switch this browser; also `random`, `none`, `default`), `?romm-theme-preview=<id>` (this tab only: artwork URLs get `?romm_theme=<id>` appended and the cookie is left alone).
- **Preview**: Branding's Preview button opens RomM with `?romm-theme-preview`; Branding also previews each pack's login background, logo, wordmark on dark and light, tab icon and a placeholder cover, via the `romm_theme` argument.
- **Random**: a choice value that makes the loader draw a pack on every page load from a pool, never repeating the one shown last when another exists (the cookie remembers it). Pool toggles (saved in `themeable.json` `random`): `stock` (RomM default), `built_in`, `accessibility`; packs in the themes folder are always in. The Branding preview cycles every 2,000 ms (`RANDOM_CYCLE_MS`), pauses when the tab is hidden and holds one pack under reduced motion. With an empty pool the stock look is used.
- **Admin pack management**: upload (validated before anything is written), rename (rewrites `theme.json` in the archive for folder packs; for built-ins the name is stored in `themeable.json`), delete (type the id to confirm; deleting a built-in hides it for everyone), restore built-ins, rescan, refresh. Listing: Random first, then RomM default, accessibility packs, other built-ins, folder packs; ten per page.
- **Escape hatches**: `?romm-theme=none`, choose RomM default, empty `themeable.json`.
- **Not present**: per-user (account-level) theme, separate light and dark pack choice, scheduled themes, theme change without reload (all listed as future work in `themeable/README.md`).

## 8. Checks, validation and trust

- **Schema and validator**: section 2. Pack problems are listed per key in Branding, and an invalid pack is "Can't be used".
- **Unit tests** (`themeable/test/themeable.test.mjs`, 52 top-level `test(` calls counted by `git grep -c`): include patches and the nginx rewrite against the real upstream files, compile output, zip limits, Random pools, ordering, rename and delete.
- **Contrast tests (built-in packs only, in the unit tests, using a WCAG ratio function)**: (a) each built-in's wordmark SVG must contain a colour at 3:1 or better on its dark page and its light page background; (b) each built-in's `--r-color-brand-primary` in common, dark and light must be 3:1 or better against white (solid buttons use white text); (c) packs tagged `accessibility` must keep `fg`, `fg-heading`, `fg-secondary`, `fg-muted`, `fg-faint`, `danger-fg`, `warning-fg`, `success`, `danger`, `warning`, `info` at 7:1 against `--r-color-bg` in both modes, and the focus colour at 3:1. Those checks are not run on user packs: contrast checks in the validator are listed as a future improvement, so a user pack only gets the authoring guide's "readable colors" advice (brand primary 3:1 with white and with `--r-color-bg`).
- **Visual check** (`themeable/test/visual/run.mjs`, workflow `themeable-visual.yml`): builds the patched front end, loads the login screen for stock and every built-in (served from archives) and one folder-archive pack, dark and light, and fails if tokens, artwork, inlined artwork or tab icons did not apply, or if fewer than a minimum share of pixels differ from stock (`pixelDiff`); checks Random deals different packs over four loads with matching artwork and icons; screenshots kept 90 days. Logged-out screens only.
- **CI** (`.github/workflows/`): `themeable.yml` (unit tests, compatibility check, source check, visual check, image build and smoke test, publish, post-publish deployment verification, failure report), `themeable-source.yml` (lint, type-check and unit tests of the patched front end; backend API tests against a database), `themeable-visual.yml`, `themeable-upstream.yml` (hourly: adopts each stable RomM release, refreshes catalog and example, opens a pull request with reports, merges if green). `npm run check-upstream` reports added, removed and renamed tokens and assets and any broken patch or hook.
- **Trust**: packs are third-party files served from the app's own origin; mitigations are the passive-type allow list, SVG refusal, sandboxing CSP on pack documents, archive limits, and admin-only upload. `extraCss` is the unreviewed surface.

## 9. Built-in themes

Ten packs (`themeable/packs/`, counted with `ls-tree`). All ten replace the same 5 assets, ship 7 favicon files and 6 placeholder covers (3 `missing`, 3 `unmatched`), set `covers.colors`, `pwa.themeColor` and a `vuetify` palette. None ships a font file or `extraCss`. None sets any space, type-size, weight, elevation, motion or layout token. Token counts below are distinct names across scopes, measured by parsing each `theme.json`.

| Pack | Style | Tokens set (distinct) | Beyond colours | Artwork character |
| --- | --- | --- | --- | --- |
| `phosphor` | Retro | 38 | all 8 radii squared down (1 to 6px); `--r-font-family-display` monospace stack | green CRT, scanlines, animated background |
| `handheld` | Retro | 37 | radii 0 to 4px; display font monospace | four-shade pocket LCD, pixel art |
| `neon` | Arcade | 28 | colours only | synthwave sunset and grid, animated |
| `cabinet` | Arcade | 38 | radii 2 to 8px; display font Impact stack | arcade cabinet red, yellow, black; twinkling starfield |
| `carbon` | Modern | 36 | 8 radii (4 to 24px) | dark console dashboard |
| `aurora` | Modern | 36 | 8 radii (4 to 28px) | glassy teal and violet, drifting aurora |
| `ember` | Warm | 21 | `--r-radius-card`, `--r-radius-md` only | flame icon, rising sparks; the shortest example |
| `contrast-dark` | Accessibility | 42 | `--r-focus-ring-width` (also in key and pad scopes) and `--r-focus-ring-offset`; one palette in both modes | white on black, yellow focus ring, still background in both slots, no motion |
| `contrast-light` | Accessibility | 41 | same as above | black on white, heavy borders |
| `signal` | Accessibility | 41 | same as above | blue for success and orange for danger, so state does not rest on red against green |

Tags: only the three accessibility packs carry `accessibility` (by parsing). Mode handling: the first seven set common, dark and light colours; the accessibility packs set the same values in dark and light. Per-pack scope counts (`common/dark/light`): phosphor 20/18/23, handheld 19/18/23, neon 10/18/23, cabinet 20/18/24, carbon 18/18/23, aurora 18/18/23, ember 11/10/6, contrast-dark 8/34/34, contrast-light 8/33/33, signal 8/33/33; the accessibility packs also set one variable each in `input-key` and `input-pad`.

## 10. Layout, motion and sound

- **Layout**: no layout options in the pack format. Layout sizes exist as tokens (card, cover, hero, list row, nav, bottom nav, page max width, touch target: 37 variables, section 4.16) but no built-in pack changes them. Structural changes (hide an element, move something, show only the logo mark) are possible only through `extraCss` against `.r-v2-*` classes, unchecked across releases. The docs' own example hides `.r-v2-nav__logo-word`.
- **Motion tokens**: 6 (`--r-motion-fast`, `-med`, `-slow` durations; `-ease-out`, `-ease-in-out`, `-ease-back` easings). No built-in changes them. The accessibility packs achieve "no motion" through a still login background, not through motion tokens; the guide does not mention a reduced-motion token.
- **Animation**: lives in the artwork (SVG with CSS or SMIL animation for the login backgrounds). `auth_background_static.svg` is the still alternative (used by Firefox and for reduced motion, which here means the still file chosen in the pack, and the Branding Random preview). Effects such as the CRT look use `--r-color-crt-*` colours and the `color-shimmer-sweep` effect colour; whether the effect itself is shown is decided by RomM's components, not the pack.
- **Transitions between themes**: none; a switch reloads the page (artwork is fetched again under the new cookie). Applying a theme without reload is future work.
- **Sound and music**: none. A case-insensitive `git grep` for `sound`, `audio`, `music` and `haptic` over `themeable/` (excluding plans and packs) found no match. The player canvas has colours baked in JavaScript that themes do not reach (documented).
- **Icons**: platform and provider icons are replaceable assets, not a token set.

## 11. Mapping onto the candidate roles

Fit: **exact** one variable expresses the role; **partial** the variable is close but has different meaning or a translucent value; **none** no variable. The IceRom variables are the `--r-` names without the prefix shown here for brevity (`color-bg` is `--r-color-bg`).

| Candidate role | IceRom variable(s) | Fit and notes |
| --- | --- | --- |
| `color.background` | `color-bg` (D/L) | exact; `color-canvas-bg`, `color-canvas-bg-deep` (common) are the login and canvas backdrops |
| `color.surface` | `color-surface` (D/L) | partial: translucent overlay over the background, not opaque |
| `color.surface.raised` | `color-bg-elevated` (D/L), `color-panel` (D/L), `color-surface-hover` | partial: translucent; `color-panel` likely dialogs and panels (meaning inferred from the name only) |
| `color.surface.sunken` | none | no inset or well surface |
| `color.surface.overlay` | `color-toast-bg`, `color-tooltip-bg`, `color-auth-glass` | partial: three component-specific overlays, translucent |
| `color.scrim` | `color-overlay-scrim-soft`, `color-overlay-scrim-strong` (common) | exact for two strengths |
| `color.text` | `color-fg` (D/L); `color-fg-heading` | exact |
| `color.text.muted` | `color-fg-muted`; also `color-fg-secondary`, `color-fg-faint`, `color-fg-faint-hard` | RomM has four graded steps for what the list calls one role |
| `color.text.disabled` | none (nearest `color-fg-faint-hard`) | not confirmed; no explicit disabled token |
| `color.text.on-accent` | none | solid buttons use white fixed in CSS (guide: "white text on `brand-primary`"); the 3:1 rule exists only as a test and doc, not a variable |
| `color.link` | none | the login link uses the light-mode link colour; no token found in the catalogue |
| `color.accent` | `color-brand-primary` (C+L) | exact |
| `color.accent.strong` | `color-brand-primary-hover`, `color-brand-primary-pressed` | partial: these are interaction states of the accent, not a "stronger accent" |
| `color.accent.subtle` | none | accent tints are not tokens |
| `color.accent.secondary` | `color-brand-secondary` (C+L); `color-brand-accent` | RomM has two: `secondary` (muted violet) and `accent` (warm highlight, "put neon or pastel here"); both have hover (and secondary a pressed) variants |
| `color.border` | `color-border` (D/L) | exact |
| `color.border.strong` | `color-border-strong` (D/L); `color-overlay-border-strong` | exact |
| `color.divider` | none | the same `color-border` is used; `color-panel-border` for panels |
| `color.focus.ring` | `color-focus` (D/L) | exact |
| `size.focus.ring` | `focus-ring-width` (C+key+pad), `focus-ring-offset` | exact, and the only variable that varies by input mode |
| `color.state.hover` | `color-surface-hover`; `color-brand-*-hover`; `color-overlay-emphasis-bg-hover` | partial: per-component hover values, no generic state layer |
| `color.state.pressed` | `color-brand-primary-pressed`, `color-brand-secondary-pressed` | partial |
| `color.state.selected` | none | selection is derived in components |
| `color.status.success` | `color-success` (C+L); `color-status-base-success` | exact; two values (`status-base-*` are mid-tone solids, `color-*` are text-safe) |
| `color.status.warning` | `color-warning`, `color-warning-fg`; `color-status-base-warning` | exact, plus an `-fg` text colour |
| `color.status.error` | `color-danger`, `color-danger-fg`; `color-status-base-danger` | exact (called danger) |
| `color.status.info` | `color-info`; `color-status-base-info` | exact |
| `radius.small` | `radius-sm` | exact |
| `radius.medium` | `radius-md` | exact |
| `radius.large` | `radius-lg` | exact |
| `radius.card` | `radius-card` | exact; RomM also has `xs`, `xl`, `chip`, `art`, `pill`, `full`, `none` |
| `space.unit` and `space.1`...`space.n` | `space-0` to `space-8`, `space-10`, `space-12`, `space-14` | partial: 4px step names, not a single unit; scale has gaps (9, 11, 13) |
| `font.family.body` | `font-family-sans` | exact |
| `font.family.display` | `font-family-display` | exact, but barely used by RomM 5.4.1 (guide) |
| `font.family.mono` | `font-family-mono` | exact |
| size scale | `font-size-xs` to `font-size-4xl` (8) | exact in shape (named, not numeric) |
| weights | `font-weight-regular` to `extrabold` (5) | exact; plus `line-height-tight`, `-normal`, `-relaxed` |
| `shadow.low` | `elev-1` (and `elev-0` none) | exact in intent |
| `shadow.high` | `elev-3`, `elev-4`, `elev-5`; `elev-cover` | partial: RomM has a 6-step ladder |
| `motion.duration.short` | `motion-fast` (150ms) | exact |
| `motion.duration.medium` | `motion-med` (220ms) | exact |
| `motion.duration.long` | `motion-slow` (360ms) | exact |
| `motion.easing.standard` | `motion-ease-out` or `motion-ease-in-out` | partial: which of the two is the default is not confirmed |
| `motion.easing.emphasized` | `motion-ease-back` | partial: an overshoot curve |
| `brand.logo` | asset slots `/assets/isotipo.svg`, `/assets/logotipo.svg` (wordmark), `/assets/logos/romm_logo_xbox_one_circle_grayscale.svg` (loading) | one role in the list, three slots here |
| `background.app` | none | no app background slot (only colours) |
| `background.signin` | `/assets/auth_background.svg` plus `/assets/auth_background_static.svg` | animated and still pair |
| `cover.missing` | `covers.missing[]` and `covers.unmatched[]`, `covers.colors` | RomM has two missing states; variants are lists of up to 8 |
| `wallpaper` | none | |
| `sound.*`, `music.ambient` | none | |

**IceRom variables with no candidate role** (counts from section 4; these suggest `app.icerom.*` tokens or missing shared roles):

| Group | Variables | Count | Suggestion |
| --- | --- | --- | --- |
| Identity colours | `color-romm-red`, `-green`, `-blue`, `-gold` | 4 | app namespace (brand constants) |
| Fav and avatar | `color-fav`, `color-avatar-gradient` | 2 | app namespace; a `color.favorite` role is possible |
| Metadata-provider colours | `color-provider-*` | 10 | app namespace |
| Overlay on media | `color-overlay-*` (11): text, border, emphasis and gold over cover art | 11 | possible shared "on-media" role group (`color.text.on-media`) |
| Effects | `color-crt-*` (3), `color-shimmer-sweep`, `color-title-shadow`, `color-switch-knob-on`, `color-cover-placeholder` and `-bright` | 8 | app namespace; `color-cover-placeholder*` relates to cover slot |
| Component surfaces | `color-tooltip-border`, `color-panel-border` | 2 | component roles |
| Layout sizes | card, hero, collection cover, list row, nav, bottom nav, page max width, touch target, alpha strip, row pad | 37 | app namespace; `size.touch-target` is a candidate shared role |
| Stacking | `z-dialog`, `-drawer`, `-menu`, `-snackbar`, `-tooltip` | 5 | app namespace, or a shared `z` scale |
| Status solids | `color-status-base-*` | 4 | needs a decision whether a shared status role has a "base" and a "text" variant |
| Extra fg/accent steps | `color-fg-faint`, `-faint-hard`, `-fg-secondary`, `color-brand-accent-hover`, `color-brand-secondary-hover` | 5 | may map to numbered steps in a shared role |
| Cover variables (not `--r-`) | `--themeable-cover-*` (6) | 6 | slot data, not tokens |

The rows above sum to 88 variables (4+2+10+11+8+2+37+5+4+5); a few overlap with partial mappings in the table (for example `color-status-base-*` and `color-fg-faint`), so the true count of variables with no role at all is lower. The layout sizes (37) and the app-specific colours dominate, so a shared role set built from the candidate list covers roughly the colour, shape, type, elevation and motion variables (about 90 of 173) and leaves layout, provider, overlay and effect variables to `app.icerom.*`. This is an estimate from the category table, not a measured mapping.

## 12. What a converter has to handle

From an IceRom pack to an IceTheme pack (and the reverse), field by field:

| IceRom field | Converter work |
| --- | --- |
| `id`, `name`, `description`, `author`, `version` | direct. `version` is a free string; IceRom does not enforce semver. `id` must keep IceRom's pattern and avoid the 5 reserved ids on the way back |
| `tags` (`accessibility`) | direct; IceTheme needs an equivalent flag or tag, since Branding and Random behave differently for it |
| `tokens.common/dark/light` | map the roles in section 11 into shared roles; everything else goes to `app.icerom.*`. Values are raw CSS strings (many `rgba()` over a base): a shared role set must either allow alpha colours or the converter must flatten them against `color-bg`, which changes how they look. Scope merge: `dark` wins over `common`; shared roles need the same layering |
| `tokens.input-key`, `input-pad` | only `--r-focus-ring-width` differs in stock; needs an input-mode scope in IceTheme or it is lost |
| Tokens not set by a pack | IceRom keeps upstream's value; the converter must not materialise defaults unless asked |
| Token names | validated against a per-release catalogue; a converted pack must be re-checked per RomM release, with `token-aliases.json` for renames |
| `vuetify.dark/light` | hex colours by Vuetify name for the legacy interface. Could be derived from shared roles (primary, secondary, background, surface, plus status colours for the accessibility packs) or kept in an `app.icerom.*` extension. `toplayer` and `accent` have no shared role |
| `assets` | path map keyed by stock URL; same extension required. Shared slots (`brand.logo`, `background.signin`) map to specific URLs; the other 700 stock files stay IceRom-only (extension data keyed by URL) |
| `rootFiles` | 8 fixed favicon and app icon names; could be generated from a single shared brand icon, with `safari-pinned-tab.svg` optional |
| `pwa.themeColor` | one hex; could derive from `color.background` |
| `covers.colors` (4 hex), `covers.missing[]`, `covers.unmatched[]` | colours map to `cover.*` roles or IceRom-only; the lists (1 to 8 variants) need a list slot type, and each game picks one by name |
| `fonts[]` | `{family, src, weight, style, display}`; map to font-face resources; the family must be referenced by a font token; font files count against the 16 MB per-file and 64 MB total limits |
| `extraCss` | no shared equivalent; keep as an IceRom extension (the compiler wraps it in the theme selector); not portable to other apps; must be dropped or flagged when converting to another receiver |
| Compile output | the IceTheme compiler (TypeScript) would have to produce the same `theme.css` shape (selectors per scope, `@font-face`, Vuetify variables, cover variables, re-pointing rules for inlined artwork) and the manifest the loader reads, or IceRom must adopt a new receiver; the loader, cookie and nginx rules are all IceRom's own and are not generated by a shared compiler today |
| Archive rules | pack archive format and limits (entries, size, ratio, safe paths) are IceRom-specific; the converter output must pass them |

**No obvious home:** `extraCss`; `vuetify` (legacy-UI palette); the cover variant lists; the animated login background plus still pair (IceTheme would need a "motion-safe alternative" notion); `rootFiles` beyond a single icon; the per-input-mode scope; the 37 layout sizes; the translucent colour model; provider colours; Random pool and accessibility tag semantics (server behaviour, not pack content).

## 13. Open points

- **Variable count definitions**: 173 distinct names versus 211 declarations; shared-role work should count distinct names. The catalogue is only as current as the last regeneration (the commit read is RomM 5.4.1).
- **Meaning of several tokens is inferred from names only** (for example `color-panel`, `color-fg-faint-hard`, `color-overlay-emphasis-*`, `elev-3` versus `elev-4`); the upstream component usage was not read. Which easing is the app's default is unknown.
- **No text-on-accent or link token**: white on `brand-primary` is hard-coded; confirm in upstream component CSS before deciding on `color.text.on-accent`.
- **Translucent colour model**: surfaces, borders, focus and muted text are `rgba()` overlays, not opaque colours; contrast cannot be computed from the token alone (it depends on the base). The built-in contrast tests only cover accessibility packs and read hex values.
- **Per-pack reduced-motion behaviour** is a file choice (static SVG), not a token; no `prefers-reduced-motion` handling was found in `themeable/` outside the Branding preview (grep not exhaustive for the front end).
- **`extraCss` risk**: unsanitised beyond the `<style` check; external URLs in CSS are not blocked at pack level, and the module adds no app-wide CSP (only on pack documents). Whether upstream sets one was not checked.
- **`--r-safe-t`** is referenced by `--r-nav-h` but absent from the catalogue; it is declared elsewhere in RomM and is not themeable.
- **Counts of files in the per-pack row** (7 favicon files, 6 covers) come from `ls-tree` of the 10 pack folders; the example `theme.example.json` lists 8 root files and 704 assets, one more root file (`safari-pinned-tab.svg`) than the built-ins ship.
- **Section 11 "no role" tally**: group counts were measured from the catalogue split in section 4; the 88 in the sum above counts each variable once and should be re-derived once the shared role list is fixed (some rows overlap with partial mappings).
- **Version-bound**: tokens and assets change per RomM release (adoption runs hourly in CI); this inventory is a snapshot at the commit above.
- **Upstream names and licences**: RomM is AGPL-3.0; fonts or art in a converted pack carry their own licences (the guide says to check them).
