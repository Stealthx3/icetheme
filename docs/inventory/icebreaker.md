# Inventory: IceBreaker (Argosy desktop port)

| | |
| --- | --- |
| App | IceBreaker, a Kotlin Compose Multiplatform desktop port of the Argosy Android launcher |
| Receiver kind | Compose (pure Kotlin, Material 3) |
| Repository | `argosy-desktop` |
| Ref read | `origin/main`, short hash `493eea52e` |
| Method | Read-only: `git show origin/main:<path>`, `git ls-tree -r`, `git grep`. No checkout, build or run. Counts below were measured on `design-system-docs/tokens.json` with a short script over a copy of the file made outside the repository, or with `git grep -c` / `ls-tree`. |

## 1. Where theming lives

| What | Path (repository-relative) |
| --- | --- |
| Token source | `design-system-docs/tokens.json` (820 lines), `design-system-docs/tokens.schema.json` (259 lines), prose in `design-system-docs/04-theming.md` |
| Generator | `scripts/gen-tokens.mjs` (480 lines, Node, no dependencies) |
| Generated Kotlin (6 files) | `shared/src/commonMain/kotlin/com/nendo/argosy/ui/theme/generated/{ColorTokens,DimensionTokens,TypographyTokens,MotionTokens,InputTokens,ComponentDefaults}.kt`, committed to git |
| Theme code, common | `shared/src/commonMain/kotlin/com/nendo/argosy/ui/theme/` : `Theme.kt`, `ThemeState.kt`, `ThemeViewModel.kt`, `ArgosyTokens.kt`, `Color.kt`, `Typography.kt`, `CustomFonts.kt`, `TvTypography.kt`, `Dimensions.kt`, `UiScale.kt`, `Motion.kt`, `AccentHue.kt`, `GripReserve.kt`, `backdrop/*` |
| Theme code, per platform | `shared/src/desktopMain/.../ui/theme/CustomFontLoader.desktop.kt`, `.../backdrop/*.desktop.kt`; Android twins under `shared/src/androidMain/` |
| Preferences | `shared/src/commonMain/kotlin/com/nendo/argosy/data/preferences/` (`UserPreferences.kt`, `DisplayPreferencesRepository.kt`, `PreferenceEnums.kt`, `SurfaceBackdrop.kt`, `FontSlot.kt`) |
| Fonts | `desktopApp/src/main/resources/fonts/roboto/` and `desktopApp/src/main/kotlin/.../desktop/Roboto.kt` |
| Sound, haptics | `shared/src/commonMain/.../ui/input/{SoundPresets,HapticWaveform,HapticPatterns,HapticCues,SoundFeedbackManager}.kt`, `.../core/input/SoundConfig.kt`; desktop actuals in `shared/src/desktopMain/.../ui/input/` |
| Tests | `app/src/test/kotlin/com/nendo/argosy/ui/theme/` |
| Contributor guidance | `.claude/skills/design-tokens/SKILL.md`, `scripts/ci/smell-rules.json` (rule that bans colour and text-size literals) |

`spikes/compose-desktop-library/` holds older copies of the theme files from an earlier spike. It is not the live code and is ignored below.

## 2. Token model

**Source format.** One JSON file, seven top-level groups, checked by a JSON Schema that is used only for editor autocomplete (see section 8):

- `color` : `scheme` (dark, light, `debugOverrides`), `semantic` (dark, light), `domain` (a free-form tree), `accentPresets` (an empty list).
- `dimension` : `spacing`, `radius`, `border`, `icon`, `dot`, `avatar`, `layout`, `elevation`, `uiScale`.
- `typography` : the 15 Material 3 text styles.
- `motion` : `spring`, `tween`.
- `input` : `debounce`, `scrollPaddingPercent`.
- `enums` : 19 named option sets, each with a `type` tag (`marker`, `dp`, `px`, `alpha`, `aspectRatio`, `alpha+shadow`).
- `components` : 49 named groups of per-component defaults.

**Value types.**

- Colours: `"#RRGGBB"` or `"#RRGGBBAA"`; or `{ "color": "#RRGGBB", "alpha": 0.12 }`; or a mode pair `{ "dark": ..., "light": ... }`.
- Spacing: `{ "base": 4, "floor": 2 }` (the floor is the minimum after UI scaling).
- Numbers carry their unit in the key name (`...Dp`, `...Ms`, `...Alpha`, `...Ratio`, `...Sp`) or in the group (`radius` is dp). There is no unit field.
- Typography: `{ fontFamily, fontSize, lineHeight, fontWeight, letterSpacing? }`; the only family used is the string `"SansSerif"`.
- Springs: `{ dampingRatio, stiffness }`. Tweens: integer milliseconds.
- Strings in `components` (for example `"STANDARD"`, `"MEDIUM"`) name members of the `enums` groups; the generator checks that the member exists.

**References.** There are none. No token refers to another token; the same value is repeated (for example `modal.blurRadius` 8 against `Motion.blurRadiusModal`, `completion.playing` against `semantic.info`). Derived values (containers, tints, hover, text dimming) are computed in Kotlin, not in JSON.

**Modes.** Dark and light only, as sibling objects (`scheme.dark` / `scheme.light`) or as `{dark, light}` pairs inside `domain`. Details in section 3.

**Counts (measured).** Method: count every scalar leaf of `tokens.json` except `$schema`; treat `{color, alpha}` and `{base, floor}` objects as one leaf; treat an array as one leaf; count a `{dark, light}` pair as two leaves (one per mode). Total **714** leaves; per group in section 4. Enum members are counted separately (70 members in 19 enums) and are already part of the 714 where they are scalar values. The ~680 in the brief is close but low; the measured figure is 714.

**Generator.** `scripts/gen-tokens.mjs`:

- Runs by hand: `node scripts/gen-tokens.mjs`. It is not part of Gradle and not run in CI (the contributor skill says a "regenerate and diff" CI job is aspirational, not built). Its own header says it emits "Kotlin, CSS, and TypeScript", but only Kotlin is written (six files, no CSS or TypeScript output exists).
- Emits six Kotlin `object`s into `shared/.../ui/theme/generated/`, each file starting with an auto-generated header: `ColorTokens` (nested `Scheme.{Dark,Light,DebugOverrides}`, `Semantic.{Dark,Light}`, `Domain` as nested objects with `dark`/`light` members, `accentPresets`, and an `AccentPreset` data class), `DimensionTokens` (Kotlin `const val` Ints, spacing as `base`/`floor`), `TypographyTokens` (15 `TextStyle` vals plus `Material3: Typography`), `MotionTokens` (`const val` ratios, stiffness and milliseconds, plus ready-made `spring(...)` and `tween(...)` `AnimationSpec` vals for Float, Dp and Color), `InputTokens`, `ComponentDefaults` (one nested object per component; enum-typed fields become Kotlin enum references, with a field-name heuristic deciding which numbers get an `f` suffix).
- Colour conversion: hex to `Color(0xAARRGGBB)`; `{color, alpha}` to a byte alpha.
- Validation is light: bad hex throws; an unknown enum member throws. It does not read the JSON Schema and does not read the Kotlin enums (a Kotlin rename that drifts from the JSON fails at compile time).
- Adding an enum needs edits in the generator itself (`fieldEnumMap`, `enumNameMap`, an import list), not only in the JSON.
- The generated tree is checked in; hand edits are overwritten at the next run.

**How the Material theme is filled** (`ui/theme/Theme.kt`, composable `ALauncherTheme`):

- Colour scheme: `darkColorScheme(...)` / `lightColorScheme(...)` built by `createDarkColorScheme` / `createLightColorScheme`. From tokens: `primary`, `secondary`, `background`, `surface`, `surfaceVariant`, `onSurface`, `outline`, `outlineVariant`. Computed in Kotlin: `onPrimary`, `onSecondary`, `onTertiary` (always white); the `*Container` and `on*Container` slots (HSV transforms: saturation scaled by 0.3 dark / 0.2 light, value fixed at 0.22 dark / 0.95 light, `darken` factor 0.6); `tertiary` (copy of `secondary`); `onBackground` (= `onSurface`); `onSurfaceVariant` (= `onSurface` at alpha 0.8). All surface slots pass through `tintSurface(...)`, which tints them toward the accent hue by the `surfaceTintBleed` user setting (0 to 100). On TV layout `onSurfaceVariant` is lifted halfway to `onSurface`.
- Typography: `TypographyTokens.Material3` unchanged when no custom font and both scales are 100. Otherwise `argosyTypography(...)` in `CustomFonts.kt` rebuilds all 15 styles: display, headline and title styles take the Display slot's font and scale, body and label styles take the Body slot's. TV layout floors every size at `components.tvLayout.minTextSp` (14).
- Shapes: **not set.** `MaterialTheme(...)` is called with `colorScheme` and `typography` only, so Material's default shapes apply. Radii exist only as `DimensionTokens.Radius` and `Dimens.radius*`, used by hand-written components.
- Hard-coded Kotlin that overrides the JSON: a second, hand-written `Typography.kt` (`val Typography`) repeats the 15 styles; a search outside `ui/theme/` finds no user of it, so it looks dead. `Color.kt` `ALauncherColors` holds 24 colour literals (measured), several duplicating tokens; the contributor skill calls it legacy.

**What `LocalLauncherTheme` carries.** `LauncherThemeConfig(isDarkTheme, focusGlowColor, overlayLight, overlayDark, semanticColors)`. `focusGlowColor` is the effective primary at alpha 0.4. `overlayLight` and `overlayDark` are black at 0.3 and 0.7 (the matching `launcher.overlayLightAlpha` / `overlayDarkAlpha` tokens exist but the Kotlin repeats the numbers). `semanticColors` is `SemanticColors`: `success`, `warning`, `info`, `progress`, each with a derived `*Container` and `on*Container` (12 colours). The semantic base colours come from `ALauncherColors` literals, not from `ColorTokens.Semantic` (the values match; the link is by convention only).

**Other composition locals set in the same place** (`ProvideArgosyThemeLocals`): `LocalUiScale` (scale, aspect-ratio class, reserved bottom fraction, compact footer), `LocalArgosyTheme` (`ArgosyThemeTokens`: `isDark`, `focusAccent`, `destructive`, `surfaceBase`, `surfaceRaised`, `surfaceElevated`, `hairlineLow`, `hairlineHigh`, `textPrimary`, `textDim`, `textMute`; the "V2" ramp used by most custom components), `LocalBoxArtStyle` (cover-art look, see section 7), `LocalFooterStyle`, `LocalSurfaceBackdrop`, `LocalBackdropStamps`. `LocalMotionTier` (Snappy, Comfortable, Reduced) lives in `Motion.kt`. `LocalActiveGamePalette` (a `List<Color>`) is provided elsewhere.

**Dynamic colour.** No Material You or wallpaper-derived scheme (no `dynamicColorScheme` anywhere in common code). What exists instead:

- Per-game colours: `LocalActiveGamePalette` carries colours taken from the focused game's art (`ui/common/GradientColorExtractor.kt`); focus rings, hover tints and scroll indicators use its first colour, falling back to `focusAccent`. Box-art glow can follow the cover (`GlowColorMode`: AUTO, ACCENT, ACCENT_GRADIENT, COVER) and background gradients follow `GradientPreset`.
- `readableAccent(...)` nudges any user accent to 4.5:1 contrast against the surface (lightness capped at 0.7 dark, 0.4 light).
- Ambient LED colours come from cover art (Android only, `ScreenColorExtractor`).

## 3. Modes and scopes

- **Light and dark:** `ThemeMode` = LIGHT, DARK, SYSTEM (default SYSTEM; SYSTEM uses `isSystemInDarkTheme()`). Two parallel token sets. No third mode.
- **AMOLED / true black:** none as a mode. The dark `background` token is `#050507` (near black) and `surface` is `#13141A`; there is no switch.
- **Debug build override:** `scheme.debugOverrides` (primary `#FF7043` dark, `#C63F17` light) replaces the accent when `BuildConfig.DEBUG` is true. A theme pack would need to be told this is a build-time concern, not a user one.
- **Accent presets:** `color.accentPresets` is an empty list; the generator and the `AccentPreset` class support it. Users pick a free colour instead (section 7).
- **Scopes:** one global theme, plus a secondary-display theme (`hardware/SecondaryDisplayTheme.kt`) that rebuilds the same palette from preferences or from a primary colour broadcast by the host. TV layout (`isTvLayout`) applies a text-size floor and a contrast lift. Per-screen and per-component tokens are scoped by name only (`components.*`).
- **Input modes:** no separate theme, but a `MotionTier` (Snappy, Comfortable, Reduced) selects one of three focus springs, and `UiScale` (50 to 200 percent) and an aspect-ratio class (ULTRA_WIDE, WIDE, STANDARD, TALL, ULTRA_TALL) scale or reflow layout.

## 4. Token catalogue by category

Counts are scalar leaves in `tokens.json` (method in section 2). Total **714**.

| Group | Leaves | What |
| --- | ---: | --- |
| `color.scheme` | 20 | 9 dark + 9 light + 2 debug overrides (listed in full below) |
| `color.semantic` | 8 | `success`, `warning`, `info`, `progress` for dark and light |
| `color.domain` | 68 | 47 named colours (21 are `{dark, light}` pairs): `frostedSurface`, `presentationScrim`, `ratingStar`, `difficulty`, `trophyAmber`, `favoriteStar`, and groups `controllerGlyph` (11), `achievementTier` (3), `completion` (5), `ratingTier` (3), `completionBar`, `socialBrand`, `presence` (4), `battery` (2), `code`, `chart` (`series1` to `series8`), `artChecker` (2) |
| `color.accentPresets` | 0 | empty list |
| **colour total** | **96** | matches `grep -c "Color(0x"` on generated `ColorTokens.kt` |
| `dimension.spacing` | 6 | `xs 4/2`, `sm 8/4`, `md 16/8`, `lg 24/12`, `xl 32/16`, `xxl 48/24` (base/floor) |
| `dimension.radius` | 7 | `sm 4`, `md 8`, `lg 12`, `xl 16`, `panel 6`, `control 8`, `pill 999` |
| `dimension.border` | 3 | `thin 1`, `medium 2`, `thick 2` |
| `dimension.icon` / `dot` / `avatar` | 5 / 2 / 5 | icon 14 to 48; dot 10, 14; avatar 32 to 56 |
| `dimension.layout` | 89 | fixed sizes for cards, modals, rails, player chrome, timelines, save screens (for example `gameCardWidth 180`, `gameCardHeight 240`, `buttonHeight 44`, `modalWidth 400`, `navDrawerWidth 252`) |
| `dimension.elevation` | 5 | `none 0`, `sm 2`, `md 4`, `lg 8`, `focused 16` |
| `dimension.uiScale` | 4 | min 50, max 200, default 100, step 10 |
| `typography` | 69 | 15 styles with 4 or 5 properties each |
| `motion` | 15 | 6 spring values (3 springs), 9 tween durations |
| `input` | 4 | 3 debounce values, `scrollPaddingPercent` |
| `enums` | 69 | 19 option sets (70 members counted separately) |
| `components` | 335 | 49 groups (largest: `unlockRecap` 33, `playTimeChart` 30, `launchOverlay` 20, `carousel` 19, `gameListRow` 15, `surfaceBackdrop` 14, `homeLayoutPreview` 13, `boxArt` 13, `frostedSurface` 12) |

**Colour-role tokens in full** (hex values, dark then light):

| Token | Dark | Light |
| --- | --- | --- |
| `scheme.primary` | `#40C6D6` | `#007C91` |
| `scheme.secondary` | `#26A69A` | `#00766C` |
| `scheme.surface` | `#13141A` | `#F3F4F8` |
| `scheme.surfaceVariant` | `#1C1E26` | `#E9EBF0` |
| `scheme.surfaceElevated` | `#262834` | `#DEE1E9` |
| `scheme.background` | `#050507` | `#FBFBFD` |
| `scheme.onSurface` | `#E6E8EC` | `#1C1B1F` |
| `scheme.outline` | white at 0.12 | black at 0.12 |
| `scheme.outlineVariant` | white at 0.06 | black at 0.06 |
| `scheme.debugOverrides.primary` | `#FF7043` | `#C63F17` |
| `semantic.success` | `#66BB6A` | `#388E3C` |
| `semantic.warning` | `#FF7043` | `#C63F17` |
| `semantic.info` | `#5C6BC0` | `#26418F` |
| `semantic.progress` | `#3FD9A8` | `#189C76` |
| `domain.frostedSurface` | `#1C1E26` | `#E9EBF0` |
| `domain.presentationScrim` | `#0E1116` | `#F6F8FB` |
| `domain.difficulty` (used as destructive) | `#E53935` | `#E53935` |
| `domain.battery.low` / `charging` | `#E53935` / `#4CAF50` | same |
| `domain.completion.playing/beaten/completed/retired/never` | `#5C6BC0 / #66BB6A / #FFB300 / #9E9E9E / #757575` | `#26418F / #388E3C / #C77800 / #757575 / #9E9E9E` |
| `domain.presence.online / netplay` | `#22C55E / #22D3EE` | `#15803D / #0E7490` |
| `domain.completionBar.track` | `#2B2D36` | `#D5D8E0` |

There is no `tertiary` token (the schema requires one, see section 8) and no `error` token.

The remaining `domain` colours (rating, trophy, controller-glyph brand colours, chart series, art checker, presence, code background, social brand) are product-specific and are summarised in the table above rather than listed. The 8 chart series each have a dark and a light value.

**Typography scale** (all `SansSerif`): display 57/45/36 (weight 400), headline 32/28/24 (600), title 22/16/14 (500), body 16/14/12 (400), label 14/12/11 (500); line heights 64, 52, 44, 40, 36, 32, 28, 24, 20, 24, 20, 16, 20, 16, 16; letter spacing set on 9 of the 15 styles (for example `displayLarge -0.25`, `bodyLarge 0.5`).

**Hard-coded outside tokens:** `Motion.argosyEase` = cubic Bezier (0.2, 0.7, 0.2, 1); a few `Color.Black` / `Color.White` literals in `Theme.kt`; the HSV container constants listed in section 2; haptic waveform numbers (section 10).

## 5. Assets and slots

| Kind | What exists | How bundled |
| --- | --- | --- |
| Fonts | Roboto in 9 weights, upright and italic = **18 TTF files** (measured) in `desktopApp/src/main/resources/fonts/roboto/`, cut from the platform variable font by `scripts/desktop/fonts/instance-roboto.py`; a custom `FontFamily.Resolver` (`RobotoFontResolver`) maps `FontFamily.SansSerif` to it so text never depends on host fonts | Jar resources of the desktop app |
| User fonts | Two slots (`FontSlot.DISPLAY`, `BODY`): path and display name stored in preferences; loaded by `CustomFontLoader` (desktop: Skia `FontMgr` validates, Compose `Font(file)` loads); a bad file is cleared from the preference | Files copied to `<filesDir>/fonts` |
| App icon and brand | Flatpak icon set (PNG sizes 16 to 512, a scalable SVG, a symbolic SVG); `shared/src/desktopMain/resources/brand/` (2 files) | Resources |
| Platform icons | 85 SVG files for game systems (`shared/src/androidMain/assets/platforms/`), 88 files in that folder in total | Android assets folder (desktop access not checked, see section 13) |
| Icon packs | Android launcher icon packs through `IconPackRepository` (expect/actual, `data/iconpack/`); preference `icon_pack` | Installed packs, not bundled |
| Backgrounds | Game art as background (`use_game_background`, blur 40, saturation 100, opacity 100), custom image path, home background mode, video wallpaper (off, delay 3 s, muted off), generated surface backdrop (patterns: DOTS, SCANLINES, HEX, ICON_GRID, PLATFORMS) drawn by code | User files, cache, or code-drawn |
| Sounds | **15 OGG files** (measured) in `shared/src/androidMain/res/raw/`, listed in `SoundPreset` (19 entries: the 15 files plus SILENT, CUSTOM, ROMM_MUSIC, DEFAULT); 17 `SoundType` events; per-event choice is a `SoundConfig(presetName, customFilePath)` | Android raw resources; the desktop manager decodes to PCM (`PcmClip`) and plays through PulseAudio (`PulseOutput`) |
| Ambient / music | `AmbientAudioManager` (expect/actual), `BgmPlaylistCoordinator`, `GameThemeAudioCoordinator`; background music comes from the game library, not from a theme | Streamed |
| Haptics | 11 `HapticPattern`s turned into amplitude/duration waveforms; on desktop played as gamepad rumble through SDL | Code |

No cover placeholder, sign-in background or logo slot is wired to a theme; the brand files are fixed resources.

## 6. Custom code and extension points

Expected none for a pack, and confirmed: there is no run-time theme loading, no plug-in point, and no theme file format. Theming is compiled in.

What does exist, and what a pack would have to replace or coexist with:

- Kotlin code that is theme logic rather than data: `tintSurface` (surface tinting), the container derivation (`toContainerDark/Light`, `darken`), `readableAccent`, the TV floor and contrast lift, `trackGradientEnd`, `argosyTypography` slot logic, `Dimens` scaling and floors, `Motion` tier selection. These would stay in the receiver or become pack-declared parameters.
- `expect`/`actual` points (the receiver must work on both): `CustomFontLoader`, `SurfaceBackdrop`, `BackdropStampProvider`, `AmbientAudioManager`, `SoundFeedbackManager`, `HapticFeedbackManager`, `IconPackRepository`, `PlatformColor`.
- Android-only theme pieces not ported: `PageThemePlayer.kt`, `ScreenColorExtractor.kt`.

## 7. User choices and overrides

All stored in a DataStore (Preferences) file, read by `UserPreferencesRepository` / `DisplayPreferencesRepository`, mapped to `ThemeState` by `UserPreferences.toThemeState()`, exposed as a `StateFlow` by `ThemeViewModel`. Defaults for enum-typed fields come from the `enums` and `components` groups in `tokens.json`.

**`ThemeState` fields = 30 (measured by reading the data class).** 29 are persisted preferences (one of them, `surfaceBackdrop`, groups 12 more persisted keys, section below); 1 is derived at run time (`gripAutoControllerConnected`).

| # | Name | Type | Default | What it changes |
| ---: | --- | --- | --- | --- |
| 1 | `themeMode` | `ThemeMode` (LIGHT, DARK, SYSTEM) | SYSTEM | Picks the dark or light scheme and semantic set |
| 2 | `primaryColor` | `Int?` (ARGB) | none (token primary) | Accent: `primary` and everything derived from it, focus glow, surface tint hue; passed through `readableAccent` |
| 3 | `secondaryColor` | `Int?` | none (falls back to primary) | `secondary`, `tertiary`, glow secondary |
| 4 | `tertiaryColor` | `Int?` | none | Stored and carried in state but **not read** when the scheme is built (tertiary copies secondary) |
| 5 | `surfaceTintBleed` | `Int` 0 to 100 | 0 | Tints background, surface, outline slots toward the accent hue |
| 6 | `surfaceBackdrop` | `BackdropConfig` | disabled | Pattern drawn behind surfaces; expands to the 12 keys below |
| 7 | `boxArtShape` | enum TALL (2:3), STANDARD (3:4), SQUARE, plus a native-ratio mode | STANDARD | Cover aspect ratio |
| 8 | `boxArtCornerRadius` | enum NONE 0, SMALL 4, MEDIUM 8, LARGE 12, EXTRA_LARGE 16 (dp) | MEDIUM | Cover corner radius |
| 9 | `boxArtBorderThickness` | enum NONE 0, THIN 1, MEDIUM 2, THICK 4 (dp) | MEDIUM | Cover border width |
| 10 | `boxArtBorderStyle` | enum SOLID, GLASS, GRADIENT | SOLID | Cover border look |
| 11 | `glassBorderTintAlpha` (pref `GlassBorderTint`) | enum OFF 0, 5, 10, 15, 20, 25 percent | OFF | Tint of the glass border |
| 12 | `boxArtGlowStrength` | enum OFF, LOW 0.2, MEDIUM 0.4, HIGH 0.6, SHADOW_SMALL 0.15, SHADOW_LARGE 0.25 | MEDIUM | Glow alpha, or shadow mode |
| 13 | `boxArtOuterEffect` | enum OFF, GLOW, SHADOW, SHINE | GLOW | Effect outside the cover |
| 14 | `boxArtOuterEffectThickness` | enum THIN 8, MEDIUM 16, THICK 24 (px) | MEDIUM | Size of that effect |
| 15 | `glowColorMode` | enum AUTO, ACCENT, ACCENT_GRADIENT, COVER | AUTO | Where the glow colour comes from |
| 16 | `boxArtInnerEffect` | enum OFF, GLOW, SHADOW, GLASS, SHINE | SHADOW | Effect inside the cover |
| 17 | `boxArtInnerEffectThickness` | enum THIN 6, MEDIUM 16, THICK 24 (px) | MEDIUM | Size of that effect |
| 18 | `gradientPreset` | enum VIBRANT, BALANCED, SUBTLE, CUSTOM | BALANCED | Strength of cover-colour background gradients |
| 19 | `systemIconPosition` | enum OFF, TOP_LEFT, TOP_RIGHT | TOP_LEFT | Platform icon on covers |
| 20 | `systemIconPadding` | enum SMALL 4, MEDIUM 8, LARGE 12 (dp) | MEDIUM | Its inset |
| 21 | `platformIndicatorStyle` | enum OFF, TAB, SPINE | TAB | Platform marker style |
| 22 | `platformIndicatorContent` | enum NAME, ICON, NAME_AND_ICON | NAME | Platform marker content |
| 23 | `useAccentColorFooter` | `Boolean` | false | Footer uses accent colour |
| 24 | `compactFooter` | `Boolean` | false | Footer height 30 instead of 52 |
| 25 | `uiScale` | `Int` percent 50 to 200, step 10 | 100 | Scales spacing (with floors), radii and layout dimensions |
| 26 | `gripReserveMode` | enum OFF, ON, AUTO | OFF | Reserves screen bottom for hand grips |
| 27 | `gripReservePercent` | `Int` | 35 | Size of that reserve |
| 28 | `gripAutoControllerConnected` | `Boolean` (derived, not stored) | false | Turns AUTO grip reserve on |
| 29 | `displayFontScale` | `Int` percent | 100 | Size of display, headline, title text |
| 30 | `bodyFontScale` | `Int` percent | 100 | Size of body, label text |

**The 12 `surfaceBackdrop` keys** (inside row 6): `backdropEnabled` false; `backdropPreset` (DOTS, SCANLINES, HEX, ICON_GRID, PLATFORMS) DOTS; `backdropCellSize` 104 (range 16 to 120, step 8); `backdropScatter` 200; `backdropScaleJitter` 100; `backdropStrength` 20; `backdropEdgeStyle` (NONE, SOLID, DASHED, FADED, CONNECTIONS) NONE; `backdropVertexIcons` (NONE, DOTS, PLUS, DIAMOND) NONE; `backdropSeed` 0; `backdropMotion` (OFF, DRIFT, SWAY) OFF; `backdropMotionSpeed` 75; `backdropDriftAngle` 45. Note: `BackdropConfig`'s own constructor defaults differ (PLATFORMS, CONNECTIONS, SWAY); the preference defaults win in practice.

**Font preferences feeding the theme but not in `ThemeState`:** display font path and name, body font path and name (4 string keys, null by default).

**Other theme-adjacent preferences (not counted in the 30):** `backgroundBlur` 40, `backgroundSaturation` 100, `backgroundOpacity` 100, `useGameBackground` true, `customBackgroundPath`, `homeBackgroundMode`, `presentationStyle`, `presentationBackgroundBlur`, `iconPack`, video wallpaper (3 keys), `libraryLayout` (GRID default), `libraryListStyle`, `libraryBoxArt3d`, `uiDensity`, `displayProfile`, `safeAreaPercent`, `defaultView` (HOME), `gridDensity` (token default NORMAL), `newBadgePlacement` (RIGHT), `screenDimmer*` (3 keys: on, 2 min, level 50), `homeLayoutConfig`, ambient LED (11 keys, Android hardware), per-event sound choices (17 events) and sound volume and enable flag, haptic enable and strength (default 0.5). I counted the 30 as the typed values that reach `ThemeState`; the persisted theme-related keys in total are 29 minus `surfaceBackdrop` (28) plus 12 backdrop keys plus 4 font keys = **44** (derived count from the tables above, not from a single list in the source).

**How overrides layer today.** Token default, then user preference, then derivation. The user colour replaces the token primary and secondary outright; every container, glow, tint and focus colour is then recomputed from it. Spacing and radius tokens are multiplied by `uiScale`. There is no "preferences override a pack" step because there is no pack.

## 8. Checks, validation and trust

- **Tests on theme** (all in `app/src/test/kotlin/com/nendo/argosy/ui/theme/`, JVM unit tests): `ReadableAccentTest` (5 tests, imports `ColorTokens`), `GripReserveFractionTest` (9), `AccentHueTest` (3). Total **17** (`@Test` counted). Related, outside the theme folder: `HapticCuesTest`, `HapticWaveformsTest`, `ShowcaseMotionDurationsTest`, `ShowcaseMotionCoordinatorTest`, `LaunchBreathColorTest`, `LibretroSettingTokensTest` (not a theme test despite the name). The shared module's `desktopTest` has no theme test.
- **No test** loads `tokens.json`, compares it to the generated Kotlin, or checks contrast of the shipped colours.
- **Generation check:** none in CI. The contributor skill states it is "aspirational, not built". The commit history notes the generator was edited but not run on one machine because Node was missing, and a wrong output path reached a pushed state; the project's own post-mortem lists "run every generator in the gate" as an action.
- **Schema:** `tokens.schema.json` has `additionalProperties: false` and required lists. It has drifted from the data: it requires `tertiary` in `color.scheme` (the data has none) and allows only `success`, `warning`, `info` in `color.semantic` (the data adds `progress`). Nothing in scripts or CI references it, so it validates nothing and the data would fail it today.
- **Lint rule:** `scripts/ci/smell-rules.json` rejects colour and text-size literals in UI code, telling contributors to use tokens or `MaterialTheme`.
- **Trust:** none needed today; all theme data is compiled in. User fonts are checked by loading them (Skia) and cleared if invalid. Custom sound files are decoded at use.

## 9. Built-in themes

- One theme with a dark and a light variant (`scheme.dark`, `scheme.light`), accent cyan (`#40C6D6` dark, `#007C91` light) with teal secondary. This is "the current look" that would ship as the default pack.
- No AMOLED variant, no named themes, no accent presets (empty list). The user picks any accent colour.
- A debug-build orange accent (`debugOverrides`) distinguishes development builds; not user-facing.
- Inconsistency to note: the ambient-LED code in `ThemeViewModel` takes its default accent from `ALauncherColors` (indigo, or orange in debug), not from the token primary (cyan). The look and the LED default therefore differ.

## 10. Layout, motion and sound

**Motion tokens (`motion`):**

- Springs: `focus` (damping 0.6, stiffness 400), `focusSnappy` (0.55, 700), `focusReduced` (1.0, 1200). Selected by `MotionTier`. Each is emitted as Float, Dp and Color specs.
- Tweens (ms): `micro` 120, `fast` 100, `content` 180, `slide` 200, `page` 250, `drawer` 450, `medium` 500, `long` 1200, `shimmer` 2000.
- Easing: one curve, `Motion.argosyEase` = cubic Bezier (0.2, 0.7, 0.2, 1), hard-coded in Kotlin, not in the tokens. No named "emphasized" curve.
- Input timing (`input`): `transitionMs` 200, `focusScrollMs` 60, `selectDoubleTapMs` 300, `scrollPaddingPercent` 0.2.
- Focus look (`components.focus`): scale 1.1 focused / 1.0 default; alpha 1.0 / 0.85; saturation 1.0 / 0.3; glow alpha 0.4 / 0.0.
- Keyframe-like sequences are expressed as flat millisecond and dp numbers, not as keyframe tracks: `gameShowcase` (enter 320, exit 120, cover delay 60, text delay 120, drift 8 dp, rise 12 dp, float slide 2400, hold 1600), `launchOverlay` (fade 300, veil 700, arrival 400, audio rise 1000, breath 4000 at peak alpha 0.18, 20 values), `unlockRecap` (33 values, per-tile 2500, border draw 450, pop 120 at scale 1.1), `progressBar` sweep 1400, `collectionShowcase`, `homeLayoutPreview` dwell times, `autoGrid` entry (start scale 0.6, 200 ms, 20 ms step), `surfaceBackdrop` sway (period 24 s) and drift.
- Blur: `modal.blurRadius` 8, `drawer.blurRadius` 24, `background.blur` 40.

**Layout options:**

- `GridDensity` COMPACT, NORMAL, SPACIOUS (default NORMAL); `DefaultView` HOME, LIBRARY; library layout GRID or list; custom home layouts (`homeLayoutConfig`); dual-screen role and input focus (AUTO, STANDARD or TOP, SWAPPED or BOTTOM); UI scale 50 to 200; grip reserve; safe-area percent; display profiles; TV layout (sidebar ratio 0.25, text floor 14, glow radius 8).
- Fixed dimensions: 89 `layout` values, for example card 180 by 240, modal widths 280, 400, 520, 575, footer 52 (30 compact), header 72 (140 large). Breakpoints: `menuBreakpointWide` 600, `carousel.compactWidthDp` 600.

**Sound:** 17 `SoundType` events (SILENT, NAVIGATE, BOUNDARY, SECTION_CHANGE, SELECT, BACK, OPEN_MODAL, CLOSE_MODAL, FAVORITE, UNFAVORITE, DOWNLOAD_START, DOWNLOAD_COMPLETE, DOWNLOAD_CANCEL, ERROR, VOLUME_PREVIEW, TOGGLE, LAUNCH_GAME). Each can be set to a bundled preset, a custom file, a "RomM Music" source, or silence; a master enable and volume exist; boundary sounds are rate-limited in code.

**Haptics:** 11 patterns (FOCUS_CHANGE, SELECTION, BACK, OPEN, TOGGLE_ON, TOGGLE_OFF, BOUNDARY_HIT, DOWNLOAD_START, DOWNLOAD_COMPLETE, ERROR, STRENGTH_PREVIEW), each a list of (duration ms, amplitude 1 to 255) segments with pauses and a priority (ambient 0, cue 1, alert 2); for example FOCUS_CHANGE is one 14 ms pulse at 140, ERROR is 35 ms at 255, a 60 ms pause, 35 ms at 255. A user strength 0 to 1 (default 0.5) scales amplitudes; 0 disables. `SoundType.hapticCue` maps each sound event to a pattern. The waveform numbers are hard-coded in Kotlin (`HapticWaveform.kt`), not in tokens.

## 11. Mapping onto the candidate roles

**Material 3 colour-scheme slots (Compose `ColorScheme`)** and what IceBreaker does with them. I list the Material 3 slot set from general knowledge of the library (the exact library version was not verified; the project pins Compose Multiplatform 1.7.3). Slots marked "default" are never passed, so Material fills them with its stock palette.

| M3 slot | IceBreaker | Closest candidate role |
| --- | --- | --- |
| `primary` | `scheme.primary` or user accent | `color.accent` |
| `onPrimary` | white, hard-coded | `color.text.on-accent` |
| `primaryContainer` | derived from primary (HSV) | `color.accent.subtle` |
| `onPrimaryContainer` | primary (dark) or darkened primary (light), derived | `color.accent.strong` (weak match) |
| `inversePrimary` | default | none |
| `secondary` / `onSecondary` | `scheme.secondary` or user colour / white | `color.accent.secondary` / `color.text.on-accent` |
| `secondaryContainer` / `onSecondaryContainer` | derived | none (container pair) |
| `tertiary` and its three companions | copy of secondary, derived | none |
| `background` / `onBackground` | `scheme.background` / `scheme.onSurface` | `color.background` / `color.text` |
| `surface` / `onSurface` | `scheme.surface` / `scheme.onSurface` | `color.surface` / `color.text` |
| `surfaceVariant` | `scheme.surfaceVariant` | `color.surface.raised` |
| `onSurfaceVariant` | `onSurface` at 0.8 alpha | `color.text.muted` |
| `surfaceTint` | default (follows primary) | none |
| `inverseSurface`, `inverseOnSurface` | default | none |
| `error`, `onError`, `errorContainer`, `onErrorContainer` | **default (not set)**; the app uses `domain.difficulty` via `LocalArgosyTheme.destructive` instead | `color.status.error` |
| `outline` | `scheme.outline` (white or black at 0.12) | `color.border` |
| `outlineVariant` | `scheme.outlineVariant` (0.06) | `color.divider` |
| `scrim` | default | `color.scrim` (not mapped; the app uses its own scrim tokens) |
| `surfaceBright`, `surfaceDim`, `surfaceContainer`, `surfaceContainerLow`, `surfaceContainerHigh`, `surfaceContainerHighest`, `surfaceContainerLowest` | default (not set); the app's own surface ramp is `LocalArgosyTheme` instead | `color.surface.sunken`, `color.surface.overlay` (not mapped) |

**Role table.**

| Candidate role | IceBreaker token(s) / slot | Notes |
| --- | --- | --- |
| `color.background` | `scheme.background`; M3 `background` | |
| `color.surface` | `scheme.surface`; M3 `surface`; `ArgosyThemeTokens.surfaceBase` | |
| `color.surface.raised` | `scheme.surfaceVariant`; `ArgosyThemeTokens.surfaceRaised` | |
| `color.surface.sunken` | none | |
| `color.surface.overlay` | `scheme.surfaceElevated` (`surfaceElevated`); `domain.frostedSurface` (fill alpha 0.8) | `surfaceElevated` has no M3 slot |
| `color.scrim` | `domain.presentationScrim`; `launcher.overlayLight/DarkAlpha` (0.3, 0.7); `launchOverlay.scrimAlphaDark/Light` (0.8, 0.55); `mediaBackdrop` scrim alphas | Several, alpha only for most |
| `color.text` | `scheme.onSurface`; `ArgosyThemeTokens.textPrimary` | |
| `color.text.muted` | `textDim` (onSurface 0.7); M3 `onSurfaceVariant` (0.8); `textMute` (0.45 dark, 0.55 light) | Three levels of dimming, all derived |
| `color.text.disabled` | `quickPanel.disabledContentAlpha` 0.38 (alpha only) | |
| `color.text.on-accent` | white, hard-coded in Kotlin | Not a token |
| `color.link` | none | |
| `color.accent` | `scheme.primary` | |
| `color.accent.strong` | none (derived `darken`, light mode only) | |
| `color.accent.subtle` | M3 `primaryContainer` (derived) | |
| `color.accent.secondary` | `scheme.secondary` | |
| `color.border` | `scheme.outline`; `hairlineHigh` | |
| `color.border.strong` | none | |
| `color.divider` | `scheme.outlineVariant`; `hairlineLow` | |
| `color.focus.ring` | `ArgosyThemeTokens.focusAccent` (= primary); `focus.glowAlphaFocused` 0.4 | Focus is glow, scale 1.1 and saturation, not a ring |
| `size.focus.ring` | `gameListRow.focusBorderWidth` 3 (one component only); `border.medium` 2 | |
| `color.state.hover` | `hoverHighlight.fillAlpha` 0.18 on the accent (alpha only) | |
| `color.state.pressed` | none | |
| `color.state.selected` | `quickPanel.selectedFillAlpha` 0.108 (alpha only) | |
| `color.status.success` | `semantic.success` | |
| `color.status.warning` | `semantic.warning` | same value as the debug accent |
| `color.status.error` | `domain.difficulty` (`destructive`); `battery.low` | not a Material `error` |
| `color.status.info` | `semantic.info` | |
| (extra status) | `semantic.progress` | has no candidate role |
| `radius.small` / `medium` / `large` | `radius.sm 4` / `md 8` / `lg 12` | scaled by `uiScale`; not applied to Material shapes |
| `radius.card` | user `boxArtCornerRadius` (default 8); `radius.panel 6`, `radius.control 8` | |
| `space.unit` | none (base 4 is `spacing.xs`) | |
| `space.1`..`space.n` | `spacing.xs..xxl` = 4, 8, 16, 24, 32, 48 (each with a floor) | 6 steps; the floor is a rule a plain list cannot hold |
| `font.family.body` | user Body slot, else Roboto (as `SansSerif`) | |
| `font.family.display` | user Display slot, else Roboto | |
| `font.family.mono` | none | |
| size scale, weights | 15 Material styles (sizes 11 to 57, weights 400, 500, 600) | Line height and letter spacing per style |
| `shadow.low` / `shadow.high` | `elevation.sm 2` / `lg 8` (also `md 4`, `focused 16`) | dp only, no colour or blur |
| `motion.duration.short` / `medium` / `long` | `tween.fast 100` or `micro 120`, `content 180` to `page 250`, `medium 500` or `drawer 450`, `long 1200` | names do not line up; nine values |
| `motion.easing.standard` | `Motion.argosyEase` (hard-coded) | |
| `motion.easing.emphasized` | none | |
| `brand.logo` | fixed resources in `shared/src/desktopMain/resources/brand/` | not themeable today |
| `background.app` | user custom background path, game art as background, surface backdrop | |
| `background.signin` | none | |
| `cover.missing` | none found | |
| `wallpaper` | video wallpaper settings; custom background path | |
| `sound.*` | 17 `SoundType` events with per-event preset or file | |
| `music.ambient` | `AmbientAudioManager`, game soundtrack | from the library, not from a theme |

**Tokens with no candidate role** (suggest `app.icebreaker.*`): all of `color.domain` except the two scrim and surface entries above (rating, difficulty tiers, completion states, controller glyphs, achievement tiers, presence, battery, chart series 1 to 8, art checker, code background, social brand, trophy and favourite stars); `semantic.progress`; the box-art look group (`boxArt.*`, 13 values, and the 12 box-art, glow, border, system-icon and platform-indicator enums); `components.*` as a whole (335 values; per-screen sizes and alphas); `dimension.layout` (89); `dimension.icon`, `dot`, `avatar`; `focus.*` scale, alpha and saturation; spring parameters; haptic patterns; `surfaceBackdrop.*` and the backdrop preferences; `gradientPreset`; grip reserve; input debounce; sound-event names. Haptics and keyframed sequences have no candidate role at all.

## 12. What a converter has to handle

**Turning `gen-tokens.mjs` into IceTheme's converter.**

- Input shape: it must accept either the existing JSON dialect (so the current file converts into the default pack) or a pack that already follows IceTheme's format; the mode pairs, `{color, alpha}`, and `{base, floor}` forms need a defined equivalent. A JSON Schema is needed for real, because the current one is out of date.
- Resolve what is implicit today: units live in key names (`...Dp`, `...Ms`, `...Sp`, `...Alpha`), enum string values link `components` to `enums`, and Float-versus-Int typing is guessed from field names. A pack needs explicit types and units.
- No references exist, so reference support (and the duplicated values it would replace, for example scrim alphas and semantic colours) is new work.
- Output: today it writes six Kotlin objects with compile-time constants and ready-made `AnimationSpec`s. A run-time receiver needs a data file (colour, dimension, typography, motion maps) read at start, plus a generated Kotlin fallback with the same shape for the built-in defaults (as the plan says). The converter should emit both from one source so they cannot drift.
- The generator must stay deterministic and runnable in CI, which it is not today (no regenerate-and-diff check; Node was missing on one machine).
- Open dialect pieces: colours as hex with alpha; mode pairs; spacing floors; enum-typed component values (box-art look); array tokens (`glassRingBlursDp`); per-component groups; the debug override block.
- Things that are code today and would need a home in the pack or the receiver: container derivation, `readableAccent`, surface tint, TV adjustments, easing curve, haptic waveforms, sound-to-haptic mapping.
- It also has to carry assets: fonts (Roboto set), sound files and the preset-to-event mapping, backdrop pattern choice.

**What the Compose receiver must fill.**

- `MaterialTheme(colorScheme, typography)`: the 8 token-backed slots plus the derived ones. It should also fill, or knowingly leave to default, `error`, `scrim`, `surfaceContainer*`, `inverse*`. `shapes` is not set today and would be a new fill.
- `LocalLauncherTheme`: `isDarkTheme`, `focusGlowColor`, `overlayLight`, `overlayDark` and the 12 semantic colours.
- `LocalArgosyTheme` (11 fields; the real working palette), `LocalBoxArtStyle`, `LocalFooterStyle`, `LocalUiScale`, `LocalSurfaceBackdrop`, `LocalMotionTier`, and `Dimens`, `Motion`, `ComponentDefaults`, `ColorTokens.Domain` readers, which today read compile-time constants directly (they are not composition locals). Most of the app reads these constants, so a run-time receiver means either turning them into locals or generating the constants from the active pack at start.
- Fonts: register the pack's fonts with the font resolver before first composition; the existing Display and Body user slots are the override layer.
- Keep the user layer last: accent colours, `themeMode`, `uiScale`, font scales, font files, box-art enums, surface tint and backdrop settings override the pack; derived colours must be recomputed after an override.
- Sound, haptics and keyframes: not in the theme path today; sound and haptic managers read their own preferences and bundled resources.

## 13. Open points

1. **In-flight upstream merge branch.** `git diff --stat origin/main feat/phase-6-step-8` over `design-system-docs/`, `scripts/gen-tokens.mjs`, the common and desktop `ui/theme/` folders, `data/preferences/` and `app/src/test/.../ui/theme/` printed **no changes**. The branch (head `d94070f88`, whose merge base with `origin/main` is `origin/main` itself, so it is ahead only) touches 32 files across the whole repository (1388 insertions, 55 deletions): docs, emulator launch and install code, hardware readers, input, tests. None is theming. Re-check after the v3.5.0 merge lands, since the diff only reflects what is on that branch today.
2. **Token count.** The brief said about 680; the measured count is 714 by the method in section 2. A different counting rule (for example counting `{dark, light}` pairs as one) gives a lower figure, so the comparison file should state its rule.
3. **Hard-coded duplicates.** Semantic colours in `Theme.kt` come from `ALauncherColors` literals, not the tokens; `Typography.kt` duplicates `TypographyTokens` and looks unused; `launcher.overlay*Alpha` tokens are repeated as literals. A receiver reading only `tokens.json` would miss these.
4. **`tertiaryColor` is dead.** It is persisted and carried in `ThemeState` but never used.
5. **Material `error` and `scrim` unset.** The app's destructive colour is a separate token with a different path; mapping `color.status.error` onto Material needs a decision.
6. **Compile-time constants.** Most code reads `ColorTokens`, `DimensionTokens`, `ComponentDefaults` directly (not through composition locals), so run-time loading is a real refactor, not just a new reader. Counting the reading sites was not done.
7. **Shapes** are not part of the Material theme; radius is applied by components.
8. **Defaults disagree in places:** backdrop defaults (preferences versus `BackdropConfig`), LED default accent (indigo) versus token accent (cyan).
9. **Assets on desktop not confirmed:** the 85 platform SVGs and the 15 OGG files sit under `androidMain`; how the desktop build reaches them (through a shared resource mapping, `AndroidResourceIds`, was seen) was not traced.
10. **No keyframe format** exists; sequences are flat numbers in `components`. Mapping IceTheme keyframes onto them (launch overlay, recap, showcase) needs per-component design.
11. **Per-event sound and haptics** are user preferences, not theme data; a pack's sounds would be a default layer beneath those choices.
12. **Ownership of the generated files:** they live in `shared/`, shared with the Android app code that is merged from upstream. Upstream changes to `tokens.json` (the project tracks an upstream Android launcher) would need to keep flowing through the same converter.
13. **Material 3 version** not verified; the slot list in section 11 is from general knowledge.
