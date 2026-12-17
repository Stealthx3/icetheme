# Shared roles: the proposal for Phase 0's gate

**What the owner approves:** the 40 shared roles below, their names and what each means. Each app's mapping onto them, and what stays in app namespaces, comes with them as evidence. Everything else here is reversible and settles in the spec (Phase 1).

**Recommendation:** approve the 40 roles as listed.

## 1. What a shared role is

A **shared role** is a semantic token every receiver understands and every app profile maps onto its own variables. A pack that sets only the shared roles must look right, if plain, in every app. What only one app has goes in that app's namespace (`app.icerom.*`, `app.icetome.*`, `app.icefin.*`, `app.icebreaker.*`), which may reference shared roles but never the reverse.

Every role has a **fallback** (another role, or a value derived from one), so a receiver never meets a hole and a pack never has to set all 40. The compiler fills fallbacks; receivers load flat values.

## 2. How the list was chosen

1. **Start from what exists.** Each app's themable values were mapped onto a broad candidate vocabulary of 55 roles (the inventory files, section 11).
2. **Keep a role when at least two of the four apps have it,** or when one has it and the others hard-code it in a way that breaks packs. Text on the accent is the clearest case: IceRom and IceBreaker hard-code white, so any pack with a light accent fails today.
3. **Drop a role when only one app has it** and the others need nothing like it. It goes in that app's namespace (for example IceRom's `mono` font and IceBreaker's `divider`).
4. **Don't make density or layout a colour-style role.** Spacing and layout sizes stay with the apps and the layout presets: none of IceRom's ten built-in packs sets a spacing or size token, IceBreaker scales spacing from the user's `uiScale`, and spacing roles that packs could change would break app layouts without a layout preset to match. Density is a **component option** (`density: compact | normal | spacious`), not a token.
5. **Name roles by meaning, not by value.** `text.muted`, not `grey-500`; `status.error`, not `red`. Names follow the Design Tokens format's dotted paths.
6. **Aim for 30 to 40** (the master plan's range): enough that a pack built only on shared roles looks designed in every app, few enough that a creator can set them all by hand.

## 3. The 40 roles

`R` IceRom (`--r-` shown without its prefix), `T` IceTome (Grimmory's CSS variables), `F` IceFin Player, `B` IceBreaker (`scheme.*` from `tokens.json`; Material slots in brackets). "—" means the app has no such value today; the role's fallback fills it.

### Colour: surfaces (5)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `color.background` | The app's backdrop behind everything | — (required) | `color-bg` | `--color-page` (`--color-app` behind the shell) | `color.background` | `scheme.background` [background] |
| `color.surface` | Cards, panels, rows | `background` | `color-surface` (translucent) | `--color-card` | `color.surface` | `scheme.surface` [surface] |
| `color.surface.raised` | Something lifted off a surface: dialogs, menus, focused panels | `surface` | `color-bg-elevated`, `color-panel` | `--color-card` + `--shadow-card` | `color.surfaceRaised` | `scheme.surfaceVariant` [surfaceVariant] |
| `color.surface.overlay` | Floating chrome: toasts, tooltips, popovers | `surface.raised` | `color-toast-bg`, `color-tooltip-bg` | `--color-card` | `color.panel`, `color.glass` (per theme) | `scheme.surfaceElevated`, `domain.frostedSurface` |
| `color.scrim` | Dims what is behind a modal or over media | black at 60% | `color-overlay-scrim-strong` (`-soft` as a mix) | — (hard-coded) | `color.scrim` (3 themes) | `domain.presentationScrim` [scrim] |

### Colour: text (4)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `color.text` | Body and heading text on surfaces | — (required) | `color-fg` | `--color-text` | `color.text` | `scheme.onSurface` [onBackground, onSurface] |
| `color.text.muted` | Secondary text: metadata, captions | `text` at 72% | `color-fg-muted`, `color-fg-secondary` | `--color-text-secondary` | `color.textSecondary` | `textDim` [onSurfaceVariant] |
| `color.text.subtle` | Tertiary text: hints, placeholders, faint labels | `text` at 50% | `color-fg-faint` | `--color-text-muted` | — | `textMute` |
| `color.text.on-accent` | Text and icons on an accent fill | the higher-contrast of white or black against `accent` | — (white hard-coded) | `--color-primary-contrast` | `color.onAccent` (also `onFocus`, `onError`) | — (white hard-coded) [onPrimary, onSecondary] |

### Colour: accent (4)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `color.accent` | The pack's main brand colour: primary buttons, active items, progress | — (required) | `color-brand-primary` | `--color-primary` | `color.accent` | `scheme.primary` [primary] |
| `color.accent.hover` | The accent under a pointer or while pressed | `accent` shifted 8% toward `text` | `color-brand-primary-hover` (`-pressed`) | `--color-primary-hover` (`-active`) | `color.accentStrong` | — (derived in code) |
| `color.accent.subtle` | A quiet accent fill: selected chips, highlighted rows, containers | `accent` at 16% over `surface` | — | `--color-active-surface` | — (`color.focusTint` is neutral) | derived [primaryContainer] |
| `color.accent.secondary` | A second brand colour for highlights and gradients | `accent` | `color-brand-secondary` | — | — (`color.ribbonAlt`, one theme) | `scheme.secondary` [secondary, tertiary] |

### Colour: lines, focus and states (5)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `color.border` | Outlines and dividers | `text` at 12% | `color-border` | `--color-border` | `color.divider`, `color.inputBorder` | `scheme.outline` [outline, outlineVariant] |
| `color.border.strong` | Input outlines, high-emphasis edges | `text` at 30% | `color-border-strong` | `--control-border-hover` (derived) | — (`panelEdge`, `glassEdge` per theme) | — |
| `color.focus` | The focus indicator (ring, glow or outline, as the focus effect draws it) | `accent` | `color-focus` | `--control-focus-ring-color` | `color.focus` (a fill, with `color.onFocus`); `color.focusRing` in 6 themes | `focusAccent` (glow) |
| `color.state.hover` | A neutral layer under a pointer or held focus | `text` at 8% | `color-surface-hover` | `--color-surface-hover` | `color.hover` | `hoverHighlight.fillAlpha` on accent |
| `color.state.selected` | A neutral layer marking the current or chosen item | `accent.subtle` | — | `--color-active-surface` | `color.focusTint` | `quickPanel.selectedFillAlpha` |

### Colour: status (4)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `color.status.success` | Done, verified, healthy | green `#2e9e5b` | `color-success` | — (Tailwind green) | — (`color.positive`, one theme) | `semantic.success` |
| `color.status.warning` | Needs attention | amber `#c98a10` | `color-warning` | `--color-warning` | — | `semantic.warning` |
| `color.status.error` | Failed, destructive | red `#d0433a` | `color-danger` | `--color-danger` | `color.error` | `domain.difficulty` (`destructive`) [error] |
| `color.status.info` | Neutral information | `accent` | `color-info` | `--color-info` | — | `semantic.info` |

Status colours must be readable as text on `surface` (the `contrast` rule checks them). A solid status fill with text on it (IceRom's `status-base-*` and `-fg` pairs) is derived by the receiver, or set in the app namespace.

### Shape, focus size and opacity (6)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `radius.small` | Chips, tags, small controls | `4px` | `radius-sm` | `--radius-sm` | — | `radius.sm` |
| `radius.medium` | Buttons, inputs | `8px` | `radius-md` | `--radius-md` | `shape.pillRadius`, `osd.buttonRadius` | `radius.md` |
| `radius.large` | Panels, dialogs | `12px` | `radius-lg` | `--radius-lg` | `shape.panelRadius`, `osd.panelRadius` | `radius.lg` |
| `radius.card` | Cover and media cards | `radius.medium` | `radius-card` | — | `shape.cardRadius` (required) | user `boxArtCornerRadius` |
| `size.focus.width` | Thickness of the focus indicator | `2px` | `focus-ring-width` (varies by input mode) | 0.175rem inside `--focus-ring` | — | `gameListRow.focusBorderWidth` |
| `opacity.disabled` | Opacity of disabled controls and their text | `0.4` | — | `--control-disabled-opacity` | — | `quickPanel.disabledContentAlpha` |

### Type (6)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `font.body` | The text face for everything but display text | system sans | `font-family-sans` | `--font-ui` | `font.family` (documented, unused; fonts set in CSS) | user Body slot, else Roboto |
| `font.display` | The face for titles and hero text | `font.body` | `font-family-display` | — | — | user Display slot, else Roboto |
| `type.display` | Hero and screen titles (typography: family, size, weight, line height) | `font.display`, 2× body size, bold | `font-size-3xl`/`4xl` | — | — | `displayLarge`…`headlineSmall` |
| `type.title` | Section, card and dialog titles | `font.display`, 1.25× body, semibold | `font-size-xl`/`2xl` | `--text-app-lg` | — (`osd.titleSize`, player title only) | `titleLarge`…`titleSmall` |
| `type.body` | Running text and list rows | `font.body`, 16px, regular | `font-size-md` | `--text-app-base` | — | `bodyLarge`…`bodySmall` |
| `type.label` | Buttons, tabs, captions, badges | `font.body`, 0.875× body, medium | `font-size-sm`/`xs` | `--text-app-sm`/`xs` | — | `labelLarge`…`labelSmall` |

The four type roles are the Design Tokens format's `typography` composite. Apps with finer scales (IceRom's eight sizes, Material's fifteen styles) derive their steps from the nearest role in their profile; the user's font-scale preferences multiply on top.

### Elevation (2)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `shadow.low` | Resting cards and controls | none | `elev-1` | `--shadow-control` | — (in CSS) | `elevation.sm` |
| `shadow.high` | Dialogs, menus, focused cards | `shadow.low` | `elev-3` | `--shadow-float` | — (in CSS) | `elevation.lg` |

### Motion (4)

| Role | Meaning | Fallback | R | T | F | B |
| --- | --- | --- | --- | --- | --- | --- |
| `motion.duration.short` | Hover, focus and state changes | `120ms` | `motion-fast` 150 | `--transition-fast` 150 | — (in CSS) | `tween.fast` 100 / `micro` 120 |
| `motion.duration.medium` | Panels, page content, small moves | `220ms` | `motion-med` 220 | `--transition-base` 200 | — (in CSS) | `content` 180 … `page` 250 |
| `motion.duration.long` | Screen changes, large moves | `400ms` | `motion-slow` 360 | — (250 hard-coded) | — (in CSS) | `drawer` 450 / `medium` 500 |
| `motion.easing.standard` | The default curve | `cubic-bezier(0.2, 0, 0, 1)` | `motion-ease-out` | `ease` | — (in CSS) | `Motion.argosyEase` (hard-coded) |

The reduced-motion mode scales every duration to 0 or to the animation's named reduced alternative. Springs, emphasized curves and keyframe animations live in the motion layer (`$extensions["org.icesuite.animation"]`), not in shared roles.

**Total: 5 + 4 + 4 + 5 + 4 + 6 + 6 + 2 + 4 = 40.**

## 4. Considered and left out

| Candidate | Why it is not a shared role | Where it goes |
| --- | --- | --- |
| `color.surface.sunken` | Only IceTome has something like it | `app.icetome.*`; profiles derive it from `background` |
| `color.text.disabled` | No app has a colour; all use opacity | `opacity.disabled` |
| `color.link` | No app has a link colour; links use the accent | Profiles map links to `accent` |
| `color.accent.pressed` | Two apps have it, always one step past hover | Derived from `accent.hover` |
| `color.divider` | Only IceBreaker separates it from `border` | `app.icebreaker.*`, falling back to `border` |
| `color.state.pressed` | No app has a neutral pressed layer | Derived from `state.hover` |
| `font.mono` | Only IceRom has one | `app.icerom.*` |
| `space.*` and layout sizes | Packs don't set them; changing them breaks layouts | The `density` component option and layout presets |
| `motion.easing.emphasized` | Three different curves, each used for one effect | The motion layer and the IceSuite Motion library |
| Elevation steps 3 to 6 | Only IceRom has six steps | Derived in IceRom's profile |
| Status solid-and-text pairs | Only IceRom has both | Derived by the receiver, or `app.icerom.*` |
| Chart series colours | IceBreaker has eight; IceTome hard-codes its series | A candidate `color.data.1…8` group for spec 1.1 [assumption] |
| `color.text.on-focus` | Only IceFin Player fills the focused item and sets text on it | `app.icefin.*`, derived from `text.on-accent` by contrast |
| Player controls (`osd.*`, 22 names) | Only IceFin Player has a themed player; IceTome Reader may need one | `app.icefin.osd.*`; a candidate `component.player.*` group once a second app needs it |
| `color.text.on-media` (text over cover art) | IceRom has 11 overlay variables, IceBreaker a scrim set | Candidate for spec 1.1; today `scrim` plus `text` on it |

## 5. What stays in app namespaces

| App | Namespace | What goes there (from the inventory) |
| --- | --- | --- |
| IceRom | `app.icerom.*` | Identity colours, metadata-provider colours, favourite and avatar colours, the 11 over-media colours, CRT and shimmer effects, 37 layout sizes, z-index scale, the Vuetify palette (generated from shared roles by the profile) |
| IceTome | `app.icetome.*` | The 11-stop primary scale and 13-stop surface scale (generated from `accent` and `surface` by the profile), the primary tint, logo gradient colours, card outline, skeleton colours, file-type colours, reader-chrome colours if packs reach them |
| IceFin Player | `app.icefin.*` | The player-control group `osd.*` (22 names), `material.<name>.*` glass panels, `parallax.*`, time-of-day `palettes.*`, glow layers, component surfaces (bar, rail, pill, tile), the backdrop gradient field and shader inputs, Live TV guide colours, `color.onFocus` and `color.onError`, `color.inputBackground`, `sound.volume` |
| IceBreaker | `app.icebreaker.*` | Domain colours (rating, difficulty, completion, controller glyphs, achievements, presence, battery), chart series, the box-art look group, per-screen component sizes and alphas, focus scale and saturation, springs, haptic patterns, surface backdrop |

## 6. What the profiles derive

Some apps need more steps than a pack should have to give. Their profiles generate them from shared roles, as data the compiler applies:

- **IceTome:** the 11-stop primary scale from `accent` and the 13-stop surface scale from `background`, `surface` and `text` (Grimmory's palettes are scales; its role tokens are references into them).
- **IceRom:** the Vuetify palette, the `-hover`/`-pressed` steps, the four text grades and the six elevation steps.
- **IceBreaker:** Material's container, `inverse*` and `surfaceContainer*` slots; the accent readability lift and surface tint stay receiver code, run after the user's overrides.
- **IceFin Player:** its 16 required tokens map one-to-one or nearly (`surfaceRaised`, `textSecondary`, `accentStrong`, `onAccent`, `divider`); `onFocus` and `onError` derive from `text.on-accent` by contrast; `inputBackground` from `surface`. Motion, shadows and type stay in the themes' CSS extensions until converted, so for IceFin Player those roles are new inputs its CSS can read as variables.

## 7. What the gate does not decide

- The exact token names inside app namespaces, the profile format and the fallback values above: Phase 1, reversible.
- The slot list (`brand.logo`, `background.signin`, `cover.missing`, …), the combined sound-event list and the layout presets: candidates are in [comparison.md](comparison.md); settled in the spec.
- IceRom's `--ice-` names: each shared role becomes `--ice-<role with dots as dashes>` (for example `--ice-color-text-muted`), and IceRom's profile keeps every `--r-` name as an alias.
