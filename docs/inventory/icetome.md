# IceTome inventory (Phase 0)

- **App:** IceTome, a fork of Grimmory (Angular 22 frontend, Tailwind CSS 4, Java backend)
- **Receiver kind:** web
- **Repository:** `icetome` (Grimmory fork)
- **Ref read:** `origin/develop`, short hash `a8016e106`
- **Method:** only `git show`, `git ls-tree`, `git grep` against that ref. Counts below were taken by `grep`/`sort -u` on the files as read from the ref (method noted per count). Nothing was checked out, built or run, so no computed (resolved) colour values were observed; palettes are Tailwind variable references.

## 1. Where theming lives

| Concern | File (repo-relative) |
| --- | --- |
| Palette definitions, tokens, Tailwind `@theme` | `frontend/src/assets/styles/tailwind.css` (665 lines) |
| Palette registry (13 names, 17 custom accents, defaults) | `frontend/src/app/shared/model/theme-registry.ts` |
| App state model (`AppState`) | `frontend/src/app/shared/model/app-state.model.ts` |
| Theme engine (state, localStorage, DOM attributes, custom accent, system scheme listener) | `frontend/src/app/shared/service/app-theme.service.ts` |
| Component-library bridge ("Optimus UI", an Aura-derived PrimeNG-style preset) | `frontend/src/app/shared/layout/theme/theme-palette-extend.ts` |
| Light/dark/system options | `frontend/src/app/shared/layout/theme/appearance-options.ts` |
| Favicon recolouring | `frontend/src/app/shared/layout/theme/favicon-service.ts` |
| Semantic alias layer (`--text-color`, `--control-*`, radius, space, ...) | `frontend/src/assets/styles/compat.scss` |
| Control tokens | `buttons.scss`, `text-fields.scss`, `overlays.scss`, `utilities.scss` in `frontend/src/assets/styles/` |
| Reader chrome tokens | `frontend/src/app/features/readers/shared/styles/_reader-chrome.scss` |
| Reader page themes | `frontend/src/app/features/readers/ebook-reader/state/themes.constant.ts` |
| Stats chart colours | `frontend/src/app/features/stats/component/shared/stats-chart-theme.service.ts` |
| Settings UI | `frontend/src/app/features/settings/view-preferences-parent/display-preferences/` |
| Per-user storage | `backend/.../model/entity/BookLoreUserEntity.java`, migration `V141__Add_user_locale_theme_and_accent.sql` |
| Startup sync | `frontend/src/app/shared/service/startup.service.ts` |

Theming is therefore **pure CSS custom properties switched by a `data-app-theme` attribute on `<html>`**, plus a `.dark` class, with a thin JS bridge that points the component library's preset at the same CSS variables.

## 2. Token model

- **Format:** CSS custom properties, declared in a Tailwind 4 `@theme static` block (so every token is also a Tailwind utility colour, e.g. `bg-primary-500`, `text-text-muted`), then re-declared per palette in plain CSS rules. No JSON, no build-time tokens.
- **Palette = two scales + a tint.** A palette is (a) an 11-stop primary scale, `--color-primary-{50,100,...,950}`, each a `var()` reference to one Tailwind hue (`--color-orange-500` etc.); (b) a 12-stop surface scale, `--color-surface-{0,50,100,...,950}` (stop 0 is white, 50 to 950 reference a Tailwind neutral hue); (c) an optional `--app-primary-tint` percentage that mixes a little primary into the app background. A 13th surface stop, `--color-surface-150`, is derived in `@theme` and in the `[data-app-theme]` base rule as `color-mix(surface-100 70%, surface-200)`.
- **Semantic layer is derived, not per-palette.** Role tokens (`--color-app/page/card/border/text*/primary*`) are defined once for light in `[data-app-theme]` and overridden once in `.dark`, always as references to scale stops. Palettes only choose the scales.
- **Light mapping:** app = surface-150 (+ tint of primary-200), page = surface-50, card = surface-0, border = surface-200, text = surface-950, secondary = surface-600, muted = surface-500, strong = surface-950, primary = primary-600, hover = 700, active = 800, contrast = surface-0, primary-text = primary-700, logo gradient 400 to 600.
- **Dark mapping:** app = surface-950 (+ tint of primary-800), page = surface-900, card = surface-800, border = surface-700, text = surface-50, secondary = surface-300, muted = surface-500, strong = surface-0, primary = primary-400, hover = 300, active = 200, contrast = surface-950, primary-text = primary-400, logo gradient 300 to 500.
- **Alias layer (`compat.scss`, `:root`):** 69 more properties (measured: lines of `--x:` declarations inside that `:root` block) that re-name the above for older components (`--primary-color`, `--text-color`, `--border-color`, `--card-background`, `--ground-background`, `--overlay-background`, ...), derive control colours with `color-mix`, and add size, radius, space, shadow, transition and file-type colours.
- **Component library bridge:** `applyOptimusTheme()` builds an Aura-derived preset (`definePreset`), with every rem value multiplied by 0.875 (`PRIME_REM_SCALE`), maps the library's `primary` palette and `surface` palette to `var(--color-primary-<stop>)` and `var(--color-surface-<stop>)` (so the library follows the app's scales, with no per-palette JS), sets semantic primary colours, highlight (primary mixed 16% / 24% with transparent), content and overlay backgrounds (`--color-page`, `--color-card`), input focus border (`--control-focus-border`) and outlined button borders (fixed Tailwind hues for success/info/warn/danger/help). The library emits its own `--p-*` variables (562 distinct `var(--...)` names are read in the app overall; many `--p-*` are library tokens such as `--p-primary-color`, `--p-content-border-color`, `--p-red-500`). The app's CSS layer order is `theme, base, optimus, components, utilities`.
- **How the theme is applied (`AppThemeService.applyThemeAttributes`):** sets `data-app-theme=<name>` and `data-oled-dark-mode=true` on `<html>`, toggles `.dark`, sets inline `color-scheme`, and for `custom` writes `--color-primary-<stop>: var(--color-<accent>-<stop>)` inline for the 11 stops. Then `applyOptimusTheme()` runs and the favicon is regenerated.
- **Counts (measured with `grep -oE '^\s+--[a-z0-9-]+'`, unique, per block):** `@theme static` 61 names; `:root` in `tailwind.css` 16; `compat.scss :root` 69; reader chrome 12 (`--reader-chrome-*`, unique across `frontend/src`); OLED override 8. See section 4.

## 3. Modes and scopes

- **Appearance:** `light | dark | system` (`AppearancePreference`), default `system`. `system` reads `matchMedia('(prefers-color-scheme: dark)')`, falls back to dark when unavailable (e.g. server render), and a listener re-applies the theme when the OS scheme changes.
- **Dark implementation:** `@custom-variant dark (&:where(.dark, .dark *))`, a `.dark` class on `<html>`; there are no separate token files per mode, only `.dark { ... }` overrides.
- **OLED dark mode:** a separate boolean (`oledDarkMode`), only effective in dark; sets `data-oled-dark-mode="true"` and overrides app/page/card to `#000000`, border and card outline to a mix of text colour, stronger active surface, and heavier shadows.
- **Palette:** `themePreference` (13 names) is orthogonal to appearance; every palette has light and dark through the shared mapping.
- **Dark exceptions per palette:** `grimmory` uses `stone` surfaces in light but `neutral` in dark; `rose`, `meadow`, `fuchsia` set the tint to 0% in dark; `slate` redefines the primary role colours for dark (near-white primary).
- **Scopes:** document-level only (on `<html>`). No per-component or per-page theme scope apart from the reader (own page themes) and `.p-dialog` re-pointing `--card-background` to `--color-page`.
- **Second axis:** `data-ui-font="atkinson"` on `<html>` switches `--font-ui` to Atkinson Hyperlegible Next (default Inter). Per-user setting (`uiFont`), not part of palettes.

## 4. Token catalogue by category

### 4.1 Declared in `tailwind.css` `@theme static` (61)

| Group | Count | Variables |
| --- | --- | --- |
| Fonts | 2 | `--font-sans`, `--font-cover-serif` |
| App text sizes | 4 | `--text-app-xs/sm/base/lg` (0.6563, 0.7656, 0.875, 0.9844 rem) |
| Primary scale | 11 | `--color-primary-50` ... `-950` |
| Primary roles | 5 | `--color-primary`, `-hover`, `-active`, `-contrast`, `-text` |
| Surface scale | 13 | `--color-surface-0, 50, 100, 150, 200 ... 950` |
| Surface roles | 7 | `--color-app`, `-page`, `-card`, `-border`, `-card-outline`, `-surface-hover`, `-active-surface` |
| Text | 4 | `--color-text`, `-text-secondary`, `-text-muted`, `-text-strong` |
| Status | 4 | `--color-danger`, `-danger-hover`, `-warning`, `-info` (success has no token; green is used directly) |
| Logo | 3 | `--color-logo-start`, `-logo-end`, `-logo-bookmark` (default `#FF2126`) |
| Skeleton | 2 | `--color-skeleton-base`, `-skeleton-highlight` |
| Shadows | 5 | `--shadow-control`, `-pop`, `-float`, `-card`, `-card-hover` |
| Easing | 1 | `--ease-glide` (`cubic-bezier(0.32, 0.72, 0, 1)`) |
| **Total** | **61** | (2+4+11+5+13+7+4+4+3+2+5+1) |

### 4.2 Declared in `:root` of `tailwind.css` (16, not theme-dependent)

`--font-ui`, `--font-size-root` (16px), `--app-text-xs/sm/base/lg`, `--safe-area-top/right/bottom/left`, `--safe-edge-gap`, `--safe-edge-top/right/bottom/left`, `--safe-edge-panel-bottom`. (Coarse-pointer media queries adjust the safe-edge ones.)

### 4.3 Declared in `compat.scss` `:root` (69)

| Group | Count | Variables |
| --- | --- | --- |
| Colour aliases and derived control colours | 25 | `--surface-app/page/card`, `--primary-color`, `--primary-contrast-color`, `--primary-hover-color`, `--primary-text-color`, `--text-color`, `--text-color-secondary`, `--text-secondary-color`, `--ground-background`, `--overlay-background`, `--card-background`, `--border-color`, `--surface-hover`, then `--control-bg`, `-bg-hover`, `-border`, `-border-hover`, `-primary-bg`, `-primary-bg-hover`, `-primary-border`, `-primary-border-hover`, `-focus-border`, `-focus-ring-color` (control ones use `color-mix`) |
| Control metrics | 9 | `--control-height`, `-height-sm`, `-padding-x`, `-padding-x-sm`, `-icon-size`, `-icon-size-sm`, `-gap`, `-radius`, `-disabled-opacity` |
| Status aliases | 4 | `--danger-color`, `--danger-hover-color`, `--warning-color`, `--info-color` |
| Focus | 1 | `--focus-ring` |
| Font | 1 | `--font-family` |
| Radius | 4 | `--radius-sm` 4px, `-md` 8px, `-lg` 12px, `-pill` 999px |
| Shadow | 2 | `--shadow-overlay`, `--shadow-sm` |
| Space | 6 | `--space-1` ... `--space-6` (0.2188 rem steps) |
| Motion | 2 | `--transition-base` 0.2s ease, `--transition-fast` 0.15s ease |
| File-type colours | 15 | `--book-type-{pdf,epub,cbx,cbz,cbr,cb7,fb2,mobi,azw3,audiobook,m4b,mp3,m4a,opus,physical}-color`, fixed Tailwind hues, not theme-dependent |
| **Total** | **69** | (25+9+4+1+1+4+2+6+2+15; measured as the `--x:` lines in the first `:root` block of `compat.scss`, grouped by meaning) |

### 4.4 Component-level tokens

- `buttons.scss` 9 `--app-button-*`, `text-fields.scss` 8 `--app-text-field-*`, `overlays.scss` 11 `--menu-item-*` (unique names counted per file with `grep`), `utilities.scss` 5 control overrides, `layout/` SCSS partials (sidebar metrics such as `--sidebar-row-*`, `--mobile-topbar-height`).
- Reader chrome: 12 `--reader-chrome-*` (fg, fg-secondary, fg-muted, bg, bg-raised, control-bg, border, strong-border, hover, accent, accent-hover, accent-active). Derived from `--color-surface-900` and `--color-primary-300/400/200`, so they follow the palette.
- Tokens declared in the app overall (assets styles and layout, unique): 238; distinct `var(--...)` names read across `frontend/src` excluding specs: 562 (includes library `--p-*` and Tailwind palette references).

### 4.5 Per-palette values (defining values)

Primary hue = the Tailwind colour all 11 primary stops reference (verified: each palette block has 11 stops of one hue). Surface = the neutral for stops 50 to 950.

| Palette | Primary hue | Surface neutral | `--app-primary-tint` (light / dark) | Notes |
| --- | --- | --- | --- | --- |
| grimmory (default) | orange | stone (light), neutral (dark) | 3% / 3% | logo gradient overridden to `#fdba74` to `#f97316` |
| cobalt | blue | slate | none | |
| ember | amber | taupe | 3% / 3% | |
| crimson | red | taupe | 3% / 3% | |
| rose | rose | mauve | 3% / 0% | |
| forest | emerald | mist | 3% / 3% | |
| meadow | lime | olive | 3% / 0% | |
| teal | teal | mist | 3% / 3% | |
| lagoon | cyan | gray | 3% / 3% | |
| violet | violet | zinc | 6% / 6% | |
| fuchsia | fuchsia | mauve | 5% / 0% | |
| slate | gray | gray | none | monochrome: `--color-primary` is gray-900 (light) / gray-100 (dark), hover gray-800 / gray-50, active gray-950 / white, contrast surface-0 / gray-900, logo gray-700 to gray-950 / gray-50 to gray-300 |
| custom | one of 17 accents | zinc | 5% / 5% | primary scale set inline by JS, see below |

The base (non-palette) `@theme` defaults are orange primary and stone surfaces. Resolved colour values live in Tailwind, not in the repo.

### 4.6 Custom accent options (17)

`red, orange, amber, yellow, lime, green, emerald, teal, cyan, sky, blue, indigo, violet, purple, fuchsia, pink, rose`. Default `orange`. Tailwind is told to keep these scales by `@source inline("bg-{...}-{50..950}")`.

## 5. Assets and slots

- **Logo:** inline SVG paths, not image files, in the sidebar, the mobile topbar and the login page; gradient stops use `--color-logo-start`/`--color-logo-end`, the bookmark tab uses `--color-logo-bookmark` (default red, white in dark). So the logo recolours with the palette.
- **Favicon:** `FaviconService` generates an SVG at runtime from `--color-logo-start`/`--color-logo-end` and swaps the `<link rel=icon type=image/svg+xml>` href with a blob URL on every theme change. Static fallbacks: `frontend/public/favicon.ico`, `frontend/src/assets/favicon.svg`, `frontend/public/icons/icon-*.png` (8 sizes) and `icon.svg`, plus `manifest.webmanifest` (static, not themed). Root-level `assets/logo.svg`, `logo-with-text.svg`, `logo-with-text-light.svg` are repository branding files.
- **Backgrounds:** auth pages (`frontend/src/app/shared/styles/_auth-shared.scss`) use gradients built from `--color-logo-start`/`--color-logo-end` and `--color-primary`; no image slot. No page background image.
- **Cover placeholders:** no themed missing-cover asset found; only a `?` placeholder block in bookdrop and a "no cover" block in the metadata picker (CSS only). Serif cover font token `--font-cover-serif` exists.
- **Branding settings:** none found (no admin setting for logo, name or background in the backend `Setting` classes searched).
- **Fonts:** Inter and Atkinson Hyperlegible Next, bundled woff2 under `frontend/src/assets/fonts`.

## 6. Custom code and extension points

- No custom CSS input, no user stylesheet, no admin CSS injection. Themes cannot be added at runtime: `THEME_REGISTRY` is a compile-time constant.
- The only extension point is the Custom palette's accent (one of 17 Tailwind hues).
- Extension for IceTheme therefore means either generating CSS for `[data-app-theme="..."]` rules or setting variables inline on `<html>`; neither exists today.

## 7. User choices and overrides

| Choice | Where stored | Default | Notes |
| --- | --- | --- | --- |
| Palette (`themePreference`) | server: `users.theme` (`BookLoreUserEntity.theme`, VARCHAR(32)); device: `localStorage["appConfigState"]` | `grimmory` | |
| Custom accent (`customPrimary`) | server: `users.theme_accent` (VARCHAR(32), nullable; the frontend only sends it when theme is `custom`); device: localStorage | `orange` | |
| Theme sync | server: `users.theme_sync_enabled` (boolean, default true); device: localStorage (stored only when false) | on | when on, startup applies the server theme and accent; when off the device keeps its own palette and accent |
| Appearance light/dark/system | **device only** (localStorage), not synced | `system` | |
| OLED dark mode | **device only** (localStorage) | off | |
| UI font | server: user profile `uiFont` | Inter | accessible font option |
| Reader theme | server: user settings key `ebookReaderSetting` (`theme`, `isDark`, `fontFamily`, ...); PDF: `is_dark_theme` column | `default` | separate from app theme |

- **Flow:** `StartupService` reads the logged-in user; if sync is on it calls `applySyncedTheme`, else it uses the stored device theme. Changing the palette in Display Preferences calls the profile update (`UserProfileUpdateRequest`: `theme`, `themeAccent`, `themeSyncEnabled`) and then `applySyncedTheme`/`applyDeviceTheme`.
- **Legacy migration:** stored state containing `preset`, `primary` or `surface` (old PrimeNG-era shape) is reset to defaults and rewritten.
- **Admin controls:** none found. No server-wide default theme, no per-library theme, no forced theme.

## 8. Checks, validation and trust

- Tests (specs on `origin/develop`): `app-theme.service.spec.ts`, `theme-palette-extend.spec.ts` (4 tests: surface bridging, input focus bridging, light outlined button tokens, palettes defined from CSS tokens), `favicon-service.spec.ts`, `themes.constant.spec.ts` (3 tests: unique names, default and AMOLED exist, light/dark and link colours for every theme).
- **No contrast or WCAG checks** in the theme tests; a search for `contrast|wcag|axe` found only unrelated matches (the `contrast` hits are token names such as `--primary-contrast-color`). Contrast is set by hand per palette; the code carries hand fixes for contrast (e.g. outlined buttons use 400 borders and 600 text; slate uses a near-black or near-white primary).
- **Trust:** palette names validated against the registry (`resolveThemePreference`), custom accent validated against the 17 options; invalid values fall back to defaults. No sanitising is needed because no free-form values are accepted.

## 9. Built-in themes

### 9.1 App palettes (13)

The 13 palettes in 4.5 differ only in colour: primary hue, surface neutral and tint (`slate` additionally changes the primary role mapping). All share the same layout, radius, spacing, type and motion. Labels are i18n keys `layout.theme.options.<name>`.

### 9.2 Reader page themes (13, out of scope for packs)

`themes.constant.ts` defines 13 reader themes, each with light and dark `fg`, `bg`, `link`: default, gray, sepia, crimson, meadow, rosewood, azure, dawnlight, ember, aurora, ocean, mist, amoled (hex literals, not CSS variables). They are applied to book content by the reader (foliate), stored in the user's `ebookReaderSetting.theme`, and stay Grimmory's own: IceTheme packs do not touch them. The reader chrome (`--reader-chrome-*`) is separate and does follow the app palette.

Names clash with app palettes (crimson, meadow, ember exist in both lists with unrelated colours); the profile must not conflate them.

## 10. Layout, motion and sound

- **Radius:** `--radius-sm/md/lg/pill` and `--control-radius`, `--menu-item-radius` are fixed in CSS, not theme-dependent; the library preset has its own radius.
- **Space:** `--space-1..6`, control paddings, safe-area insets (themable by the pack in principle, not by the app today).
- **Type:** sizes `--text-app-*` and `--font-size-root`; the library preset rem values are scaled by 0.875 in JS.
- **Motion:** `--transition-base/fast`, `--ease-glide`, utilities `animate-in` (120 ms ease-out), `animate-in-sheet` (250 ms), skeleton shimmer (2 s linear), `control-transition-pending`. No reduced-motion handling was looked for.
- **Elevation:** five `--shadow-*` in `@theme` (differing light and dark) plus `--shadow-overlay`, `--shadow-sm` in compat.
- **Sound:** none.
- **Density/UI font:** `data-ui-font` is the only non-colour user choice that changes appearance.

## 11. Mapping onto the candidate roles

| Candidate role | IceTome / Grimmory variable |
| --- | --- |
| `color.background` | `--color-page` (content canvas), also `--color-app` (shell behind it) |
| `color.surface` | `--color-card` (alias `--card-background`, `--surface-card`) |
| `color.surface.raised` | none dedicated; `--color-card` over `--color-page`, plus `--shadow-card` |
| `color.surface.sunken` | `--color-app` (darker than page in light) or `--control-bg` (derived) |
| `color.surface.overlay` | `--color-card` (library popovers and modals), `--overlay-background` = `--color-page` |
| `color.scrim` | none (hard-coded in overlay styles) |
| `color.text` | `--color-text` (alias `--text-color`) |
| `color.text.muted` | `--color-text-muted`; also `--color-text-secondary` as a middle tier |
| `color.text.disabled` | none (`--control-disabled-opacity` 0.5 is opacity-based) |
| `color.text.on-accent` | `--color-primary-contrast` |
| `color.link` | none (links use `--color-primary-text` / `--color-primary`) |
| `color.accent` | `--color-primary` |
| `color.accent.strong` | `--color-primary-hover` and `--color-primary-active` (two tiers) |
| `color.accent.subtle` | `--color-active-surface`, `--control-primary-bg` (derived mixes) |
| `color.accent.secondary` | none |
| `color.border` | `--color-border` |
| `color.border.strong` | `--control-border-hover`, `--reader-chrome-strong-border` (derived); no base token |
| `color.divider` | none (uses `--color-border`) |
| `color.focus.ring` | `--control-focus-ring-color`, `--focus-ring` |
| `size.focus.ring` | none as token (0.175rem inside `--focus-ring` shadow) |
| `color.state.hover` | `--color-surface-hover` |
| `color.state.pressed` | none (`--color-primary-active` for accent only) |
| `color.state.selected` | `--color-active-surface` |
| `color.status.success` | none (green used directly, e.g. `--color-green-500`) |
| `color.status.warning` | `--color-warning` |
| `color.status.error` | `--color-danger` (+ `--color-danger-hover`) |
| `color.status.info` | `--color-info` |
| `radius.small/medium/large` | `--radius-sm`, `--radius-md`, `--radius-lg` |
| `radius.card` | none (cards use `--radius-lg` or local values) |
| `space.unit` and scale | `--space-1` ... `--space-6` (unit about 0.2188 rem) |
| `font.family.body` | `--font-sans` / `--font-ui` / `--font-family` |
| `font.family.display` | none |
| `font.family.mono` | none |
| Type size scale | `--text-app-xs/sm/base/lg` |
| Weights | none |
| `shadow.low` | `--shadow-control` (also `--shadow-sm`) |
| `shadow.high` | `--shadow-float` (also `--shadow-pop`, `--shadow-overlay`) |
| `motion.duration.short` | `--transition-fast` (0.15s) |
| `motion.duration.medium` | `--transition-base` (0.2s) |
| `motion.duration.long` | none (250 ms in `animate-in-sheet`, hard-coded) |
| `motion.easing.standard` | `ease` inside the transitions |
| `motion.easing.emphasized` | `--ease-glide` |
| `brand.logo` | `--color-logo-start`, `--color-logo-end`, `--color-logo-bookmark` (gradient colours; the shape is inline SVG) |
| `background.app` | `--color-app` (colour only) |
| `background.signin` | none (gradient from logo colours) |
| `cover.missing` | none |
| `wallpaper`, `sound.*`, `music.ambient` | none |

### Theme variables with no candidate role (suggest `app.icetome.*`)

- `app.icetome.surface-scale.{0..950}` (13 stops incl. 150) and `app.icetome.primary-scale.{50..950}` (11 stops): the underlying scales that the library preset and many Tailwind classes read directly.
- `app.icetome.primary-tint` (`--app-primary-tint`): amount of accent mixed into `--color-app`.
- `app.icetome.card-outline` (`--color-card-outline`), `app.icetome.skeleton.{base,highlight}`, `app.icetome.text.strong`, `app.icetome.shadow.{pop,card,card-hover,overlay}`, `app.icetome.oled` (flag).
- Logo colours: `--color-logo-bookmark` (separate from the two gradient stops).
- Per-file-type colours `--book-type-*-color` (15), not theme-dependent today.
- `--reader-chrome-*` (12) if the reader chrome should follow the pack.
- Control metrics (`--control-height`, `-padding-x`, `-icon-size`, `-gap`, `-radius`, `--menu-item-*`, `--app-button-*`, `--app-text-field-*`).
- Library bridge outputs: Optimus UI `--p-*` tokens, not set directly by palettes.
- Light-only vs dark-only values: `--color-skeleton-*`, `--color-warning`, `--color-info`, shadows differ by mode.

### Stats chart colours

`StatsChartThemeService` reads five CSS variables at runtime (via a probe element and `getComputedStyle`): `--color-text`, `--color-text-secondary`, `--color-text-muted`, `--color-border` (also used as the grid) and `--color-card` (as the surface). It refreshes through a `MutationObserver` on `<html>` (`class`, `data-app-theme`, `style`). **There is no categorical series palette in this service**: series colours are chosen in the chart components (hard-coded Tailwind hues and `--color-*` references, not inventoried here). A pack therefore controls chart chrome (text, grid, tooltip) but not series colours unless a data-viz role is added.

## 12. What a converter has to handle

**Grimmory palette to IceTheme pack**

- A palette is not a set of colour values but two references to Tailwind hue names (primary hue, surface neutral) plus a tint; a converter must resolve those to actual colours (Tailwind 4 palette values, not in the repo) or keep them symbolic and let the web receiver emit references.
- The surface scale has 12 explicit stops plus a derived 150; light and dark use the same stops mapped differently, so a pack's light and dark must be expressed as two role-to-stop assignments, not two scales. `grimmory` is the exception (stone in light, neutral in dark).
- `slate` changes the primary role mapping (monochrome accent), so "accent equals primary-600 light / primary-400 dark" is not universal.
- `--app-primary-tint` differs by palette and by mode (rose, meadow, fuchsia go to 0 in dark): a pack needs a shell tint value per mode or a decision to drop it.
- `logo-start/end` default to primary 400 to 600 (light) and 300 to 500 (dark) except for `grimmory` (fixed hex values) and `slate`; the favicon follows them.
- Appearance (light/dark/system) and OLED are device-local and independent of the palette; a pack should supply light and dark, and OLED should be derived (black page/card/app) or an explicit extra.

**What the IceTome profile must generate**

- From one accent colour: the **11-stop primary scale** (50 to 950) so that `--color-primary-<stop>` are defined for the library preset (which reads all 11), Tailwind utilities (`bg-primary-500`) and the derived roles (primary = 600 light / 400 dark, hover = 700 / 300, active = 800 / 200, text = 700 / 400, logo 400 to 600 / 300 to 500, app tint = 200 / 800). The 17 custom accents show the target shape (Tailwind-like lightness ramp per hue).
- From a surface or neutral choice: the 12-stop surface scale (0 to 950), plus the derived 150 mix, for light and dark role assignments.
- Contrast text: `--color-primary-contrast` (surface-0 light, surface-950 dark) must be chosen for legibility on the generated primary; no checking exists in the app today.
- Delivery: a `[data-app-theme="<id>"]` rule (and `.dark[data-app-theme="<id>"]` where needed) or inline custom properties on `<html>`, because the registry (`THEME_REGISTRY`, `AppTheme` type, i18n label) and the stored value validation are compile-time; an IceTome fork change is needed to accept pack ids, or the pack could target the existing `custom` slot and override scale variables inline (the current mechanism for the Custom palette).
- The Optimus bridge needs no change if the 11 + 12 variables are set, since it reads `var(--color-primary-*)` and `var(--color-surface-*)`.
- Reader page themes are untouched.

## 13. Open points

- How a pack reaches the app: new registry entries (code change, i18n labels, backend `theme` column is a free VARCHAR(32), so ids up to 32 chars are storable), or a runtime injection that reuses the `custom` palette. Decide which, and whether `users.theme_accent` (limited to the 17 names by the frontend) should hold a pack id or a colour.
- Whether appearance (light/dark/system) and OLED should become synced per-user settings; today only palette, accent and sync flag are server-side.
- Success status colour is missing as a token; decide whether the shared role maps to a new `--color-success` or to Tailwind green.
- The stats series colours (categorical) were not inventoried; read the chart components before deciding on a data-viz role.
- Exact resolved colour values (Tailwind 4 palette) were not read; the converter needs a source of truth for them (the Tailwind package, not this repo).
- Whether scrim, link, text-disabled, divider, pressed and `radius.card` roles are worth adding as app tokens in the profile or left to derive from existing ones.
- Branding: logo shape is inline SVG in three templates; recolouring works through the three `--color-logo-*` variables, but replacing the logo shape would need template changes. No admin branding setting exists; static PWA icons and `manifest.webmanifest` are not themed.
- Whether the Aura-derived library preset (rem scaled by 0.875) should receive pack radius and font-size values, since those are in the preset and not in CSS variables the pack can set.
- Motion: no reduced-motion support was checked.
