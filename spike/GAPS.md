# Phase 3 spike: the gaps

_18 December 2026, branch `feat/phase-3-spike`. The owner decides how each gap is resolved; the decisions lead to spec 0.2 (plan §9, Phase 3 gate). Evidence is in `spike/<app>/README.md`. "Routes to" names the session that owns the change, through the coordinating session._

Each gap lists options; **the recommendation is option (a)** unless it says otherwise.

## Gaps Phase 0 already expected

### G1. IceFin Player's scripted themes take a pack's colours only partly

**Seen:** a pack recolours jellyfin-web's own pages completely (84–100% of pixels). Over the themes' own screens the effect is partial: Plaza 52%, Mosaic 39%, Harbor 26%, Baseline 0%.

- Each theme's CSS reads 11–29 `--icefin-*` variables. The profile can set 7–18 of them. The rest are each theme's private palette: `backdrop*`, `panel*`, `tile*`, `bar`, `glow*` and so on.
- The themes' CSS also holds 8–459 colour literals each.
- Under Plaza, Glacier's light text lands on Plaza's own light bar and can't be read.

**Options:**
- **(a)** Screens stay IceFin Player's app code, chosen by the pack's `app.icefin.layout`. In Phase 6 each built-in theme's private palette and literals are rewritten to read shared roles or new `app.icefin.*` tokens, with the theme's current values as its defaults. Until a theme is converted, the fit report says "adapted: partial" over it.
- **(b)** The same as (a), without converting the themes: packs only ever recolour partly, and the fit report says so.
- **(c)** Packs apply only over the stock look (the engine's adapter), never over a scripted theme.

**Recommendation:** (a). Routes to the IceFin session in Phase 6, as part of "IceFin Player's ten themes converted in a test build".

### G2. IceBreaker reads generated constants directly

**Seen:** one hook in `ALauncherTheme` reaches `MaterialTheme` (at least 3,463 lines), `LocalArgosyTheme` (678) and `LocalLauncherTheme` (140), and Glacier changes 90% of the welcome screen. Out of reach:

- the generated objects: `ColorTokens` 150 lines in 40 files (the footer, `FrostedSurface.kt:96`), `ComponentDefaults` 477 in 101, `DimensionTokens` 142 in 15, `MotionTokens` 37 in 8, `TypographyTokens` 27 in 4;
- 184 `Color.White` lines and 43 `Color(0x…)` literals.

**Options:**
- **(a)** In IceBreaker 2.0, move the `ColorTokens` reads (40 files) behind the existing locals. The generator emits the built-in defaults as the locals' default values. `ComponentDefaults`, `DimensionTokens` and `MotionTokens` stay build-time, since sizes and layout are app business by the role-list decision.
- **(b)** Make the generated `ColorTokens` a facade backed by a composition local, so call sites stay put. This fails at the call sites outside composition.
- **(c)** Leave it: packs reach Material and the two locals only.

**Recommendation:** (a). Routes to the IceBreaker session (2.0).

### G3. Schemas and profiles drift from the apps

**Seen:**
- Spec 0.1's own example profile (`spec/examples/app-profile.icerom.json`) maps `--r-color-favorite`, which doesn't exist in RomM 5.4.1's catalog.
- `icetheme fit` accepted the spike profiles even though they fail the schema (see G8).
- Nothing checks a Compose or QML profile's targets.

**Options:**
- **(a)** An `icetheme profile-check <profile> --catalog <app catalog>` that each app's CI runs against its own data: IceRom's `catalog/tokens.json`, the `--icefin-*` names IceFin Player writes and reads, and a list IceBreaker's generator emits. Fix the example in spec 0.2.
- **(b)** Generate profiles from the apps' catalogs.
- **(c)** Review by hand at each release.

**Recommendation:** (a).

## Gaps the spike found

### G4. The app, not the pack, owns some contexts

**Seen:**
- IceRom and IceBreaker switch dark and light themselves, so the receiver must follow the app's switch. IceFin Player has one dark scheme.
- IceRom's sign-in screen is always dark: with Glacier's light variant it became unreadable.
- IceRom varies the focus-ring width by input mode, and a pack's single value flattened that.
- The fit report declines the pack's `scheme` preference in IceRom even though IceRom honours it.

**Options:**
- **(a)** The app profile gains `contexts`. For each modifier it says how the app selects a context:
  - `app`: the app's own switch. On the web this is a selector per context value, the spike's `contextSelectors`. QML and Compose apps pass their state to the receiver.
  - `preference`: a pack preferences page.
  - `fixed:<value>`.

  It can also pin targets or screens to one variant ("the sign-in screen is always `scheme=dark`"), and mark targets the app varies by input mode, which a pack without input contexts leaves alone. The fit report then reports `scheme` as applied through the app's switch.
- **(b)** Receivers expose only a `setContext()` call. On the web every switch then needs script.
- **(c)** Leave it to app code.

**Recommendation:** (a), in spec 0.2.

### G5. No app can choose a pack's high-contrast preset

**Seen:** Glacier's `contrast` preference is declined in all three apps.

**Options:**
- **(a)** Map `preset=high-contrast` to the platform's own contrast setting through the profile's contexts (G4): `prefers-contrast: more` and `forced-colors` on the web, the accessibility settings in Qt and Compose.
- **(b)** Each app adds a pack preferences page (registry family `preference-pages`) in its 2.0.
- **(c)** High contrast ships as a separate pack, as IceRom does today.

**Recommendation:** (a) now, (b) later.

### G6. App profiles can't say how a target is written

**Seen:** three things the spike needed that 0.1 profiles can't express:

- **Variant selectors** (G4).
- **One part of a composite.** IceRom's eight font sizes take `fontSize` from a `typography` role, and so does Material's type scale.
- **Colour channel strings.** IceFin Player's `--icefin-*-channel` is `R G B`; IceRom's Vuetify `--v-theme-*` is `R,G,B`.

**Options:**
- **(a)** Spec 0.2's profile targets may be objects as well as strings: `{ "name": …, "part": "fontSize", "format": "rgb-channels" | "rgb-channels-comma" }`, plus the `contexts` of G4. Everything stays data.
- **(b)** Keep app-specific formatting in each receiver's code.
- **(c)** The apps change to read plain values.

**Recommendation:** (a).

### G7. The fit report says "applied" for what the app doesn't draw

**Seen:** the report counts a role group as applied even when the profile maps none of its roles. This happened for IceFin Player's status, shape and type groups. The apps read only their own variables, never `--ice-*`. The report also has no way to say "partly", as over IceFin Player's scripted themes or past IceBreaker's constants.

**Options:**
- **(a)** When a profile maps only some of a group's roles, the item is `adapted`, with `how` naming the roles that are drawn. A profile field says whether the app also reads the `--ice-*` names. A profile can declare a region "partial" (G1), which the report repeats.
- **(b)** Keep group items and add a coverage fraction.
- **(c)** Unchanged.

**Recommendation:** (a).

### G8. `icetheme fit --profile` doesn't validate the profile

**Seen:** profiles with fields the schema refuses, the spike extensions and `$comment`, produced reports without a word.

**Options:**
- **(a)** Validate, and refuse with exit status 2.
- **(b)** Warn only.

**Recommendation:** (a), as a Phase 4 fix.

### G9. On the web, the hash check needs a secure context

**Seen:** the spike checks hashes with Web Crypto, which browsers provide only on https or localhost. Both spike pages were on localhost. A self-hosted IceRom on a LAN address over http has no `crypto.subtle`, and neither does IceFin Player's page loaded from `http://<server>`.

**Options:**
- **(a)** The host verifies: IceRom's start-up compiler (`runtime.mjs`) or IceFin Player's native side checks the hash, and hands the page a pack already checked. Spec 0.2 lets R2 be met by the receiver's host process. A small bundled SHA-256 covers pure-web hosts.
- **(b)** Always bundle a JavaScript SHA-256.
- **(c)** Require https.

**Recommendation:** (a).

### G10. Receivers have no schema validation (R2 step 1)

**Seen:** no spike receiver validated the compiled pack against its schema. ajv is too large for a page, and Kotlin and C++ have nothing.

**Options:**
- **(a)** Each receiver checks the compiled pack's structure by hand. It is small and flat. The conformance suite carries malformed-pack cases that every receiver must refuse.
- **(b)** Generate validators from the schema with `icetheme types`.
- **(c)** Validate once at install time, with tooling, and only compare hashes at load.

**Recommendation:** (a).

### G11. The receiver competes with the app's own theme engine on the web

**Seen:** IceRom's `theme.css` and IceFin Player's `tokenEngine.js` stay active. IceFin Player's engine keeps its sheet last in `<head>`. The spike won only through selector specificity (`[data-ice-pack]` plus the app's classes).

**Options:**
- **(a)** In the 2.0 integrations the app's own engine stands down while an IceTheme pack is active: IceFin Player already has a stand-down path for its plugin runtime, and IceRom's loader would skip `theme.css`. Profile selectors are only the bridge.
- **(b)** Specificity by profile selectors, permanently.
- **(c)** Cascade layers (`@layer`).

**Recommendation:** (a). Routes to the IceRom and IceFin sessions with the Phase 6 integrations.

### G12. User preferences that always hold a value hide the pack

**Seen:** IceBreaker's box-art corner radius and its relatives are user preferences with stored defaults. Under R4.5 the user wins, so a pack's `radius.card` (12 dp in Glacier's compose overlay) never shows.

**Options:**
- **(a)** Such preferences gain an unset "theme default" state, which becomes the new default.
- **(b)** The pack wins until the user changes the preference.
- **(c)** Packs never set what a preference covers.

**Recommendation:** (a). Routes to the IceBreaker session (2.0); spec 0.2 states it in R4.5.

### G13. Slot fallbacks show the app's own brand art

**Seen:** Glacier fills no slot, so IceRom keeps RomM's purple logo and sign-in art around Glacier-coloured cards.

**Options:**
- **(a)** IceSuite's packs (Glacier first, in Phase 6) fill the brand and sign-in slots. Spec 0.2's slot fallback becomes the app's neutral art, recoloured from roles where the app can (as IceRom's generated covers are), before its brand art.
- **(b)** Accept the clash.

**Recommendation:** (a).

### G14. Text on the accent is hard-coded white

**Seen:** IceRom draws white on `--r-color-brand-primary`. IceBreaker has `Color.White` on its accent buttons (`FirstRunScreen.kt:2088`) and 184 such lines in all. Glacier's dark accent `#2dd7ff` gives 1.71:1 with white. Glacier's `color.text.on-accent` (black, 12.3:1) has nowhere to go. Phase 0 found this; the spike shows it on screen.

**Options:**
- **(a)** Both apps read `color.text.on-accent`: a themeable patch in IceRom and `onPrimary` in IceBreaker. Until they do, their profiles declare "white on accent", and `fit` checks the accent against white (G15).
- **(b)** Packs for IceSuite keep dark accents.
- **(c)** Leave it.

**Recommendation:** (a). Routes to the IceRom and IceBreaker sessions.

### G15. Contrast against the app's own fixed colours is invisible to the checker

**Seen:**
- Plaza's light bar under Glacier's text.
- IceRom's always-dark sign-in text on Glacier's light card.
- White on Glacier's accent.

The compiler's `contrast` rule checks pairs of the pack's own tokens. One side of each of these pairs is an app literal.

**Options:**
- **(a)** A profile can declare fixed pairs, "this target is drawn on (or under) this fixed colour", and `fit` checks their contrast at build time. The lab walk adds screenshot checks in the conformance runs.
- **(b)** Receivers sample contrast at run time.
- **(c)** Only lab walks catch it.

**Recommendation:** (a).

### G16. A font named without a file

**Seen:** Glacier names "DejaVu Sans" but ships no file. The web uses the system copy if there is one. The Compose spike left typography alone, because Compose needs a font file.

**Options:**
- **(a)** The checker warns when a `fontFamily`'s first entry is neither a generic family nor a font the pack ships. The fit report marks typography `adapted` (the app's font) on receivers that can't load system fonts by name.
- **(b)** Allow system fonts by name everywhere.

**Recommendation:** (a).

### G17. Every receiver must get RFC 8785 exactly right

**Seen:** the Kotlin spike's own canonical JSON matched the compiler's hash for Glacier, and the JavaScript one matched on Glacier and the compiled fixtures. Number formatting is where implementations differ, and Glacier exercises little of it.

**Options:**
- **(a)** The conformance suite ships a JCS vector file (numbers, strings, key order) that the web, QML and Compose receivers all run, from RFC 8785 and from the compiler's own tests.
- **(b)** Rely on whole-pack hash cases only.

**Recommendation:** (a), in Phase 4.

## What spec 0.2 would change, on the recommendations

- **Profiles:** `contexts` and pinned targets (G4, G5); target objects with `part` and `format` (G6); a flag for reading `--ice-*` names and partial regions (G7); fixed pairs (G15).
- **Fit reports:** group items `adapted` with the roles drawn (G7); typography `adapted` for fonts without files (G16).
- **Receiver standard:** R2 may be met by the receiver's host process (G9); R2 step 1 by the receiver's own structural check (G10); R4.5's unset user preferences (G12); slot fallbacks through neutral app art (G13).
- **Checker and CLI:** `fit` validates profiles (G8); profile-aware contrast (G15); the font warning (G16); `profile-check` (G3).
- **Examples:** fix `app-profile.icerom.json` (G3).
- **Conformance (Phase 4):** JCS vectors (G17); malformed compiled packs (G10).

## Work for the app sessions (Phase 6 and the 2.0s, through the coordinating session)

| Session | Gaps |
| --- | --- |
| IceFin Player | G1 (convert each theme's palette and literals), G9 (native verification), G11 (stand down) |
| IceBreaker | G2 (`ColorTokens` reads to locals), G12 (theme-default preferences), G14 (`onPrimary`) |
| IceRom | G9 (verify at start-up), G11 (skip `theme.css`), G13 (neutral fallback art), G14 (a text-on-brand variable) |
