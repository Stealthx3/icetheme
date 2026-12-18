# Spike: Glacier in IceBreaker's Compose UI

_Phase 3, 18 December 2026. Source: `argosy-desktop` `origin/main` at `0102ade60`, built from a `git archive` in the icetheme kotlin guest, with the `sigil` submodule archived at the commit `main` records. The app's repository and checkout were not touched._

IceBreaker has no UI testbed module: `testbed/` is a RomM server compose file. The spike's "testbed" is therefore a scratch copy of the desktop app, run headless on Xvfb, with two changes.

## What was done

1. **Build.** `guest-build.sh` runs `./gradlew -Pargosy.desktopOnly=true :desktopApp:createDistributable` with JDK 21 in `lab-icetheme-kotlin`. The app's `gradle.properties` gives the Kotlin daemon `-Xmx8g`, so the guest needs 16 GB. At 10 GB the daemon died and the in-process fallback spent its time in full GCs. A clean build took 258 s and an incremental one about 250 s.
2. **Glue** (scratch copy only):
   - `IceThemeSpike.kt` (249 lines) goes in `shared/src/commonMain/.../ui/theme/`. It is a pure-Kotlin reader with its own JSON parser, RFC 8785 canonical JSON and SHA-256 (R2), plus the variant for light or dark, the compose overlay, and a Material `ColorScheme`, `LauncherThemeConfig` and `ArgosyThemeTokens` built from the shared roles. It loads the compiled pack named by `ICETHEME_PACK` once.
   - `theme-kt.patch` (2 hunks, +19 −6) changes `ALauncherTheme` in `Theme.kt` in two places. The pack's accent replaces the built-in default but never the user's own accent (R4.5). Then `MaterialTheme`, `LocalLauncherTheme` and `LocalArgosyTheme` come from the pack.
3. **Baseline and cost.** `../baselines/icebreaker_start.sh` times starts from outside the app (below). The unmodified build, the patched build without a pack, and the patched build with Glacier were measured interleaved, round by round.

## Baseline: start time (Phase 0 item)

Times are from launch to:

- **window**: X maps IceBreaker's window, read from `xev` events, not polled.
- **content**: the window first shows the animated "Preparing home" loader.
- **ready**: the first screen after the loader holds still. In a fresh guest that is the first-run welcome.

Guest: 8 vCPUs, 16 GB, Xvfb, software rendering.

| Build | Runs | Window, median ms (range) | Content, median ms | Ready, median ms (range) |
| --- | --- | --- | --- | --- |
| Unmodified, cold (after dropping caches) | 1 | 1889 | 2152 | 2935 |
| **Unmodified, warm (the baseline)** | 8 | **1639** (1597–1658) | **1878** | **2666** (2649–2791) |
| Patched, no pack | 8 | 1633 (1597–1839) | 1882 | 2665 (2644–2922) |
| Patched, Glacier | 8 | 1677 (1645–1698) | 1885 | 2681 (2645–2787)¹ |

¹ From the 5 runs where "ready" came after the loader. In 3 runs the loader held still long enough to count as ready; their window and content times are in line with the rest.

**Loading Glacier costs 22–31 ms** (the app's own log line: read, parse, canonicalize, hash, build). The start is about 40 ms later to the window and 15 ms later to ready, within the noise of the other two builds. A tampered pack is refused (`hash does not match`) in about 20 ms and the built-in look is kept. Raw data: `../baselines/icebreaker-start-*.tsv`.

An earlier pass with `xdotool search --sync` gave a window time of about 2.01 s. That figure was a polling artefact: xdotool tries every 0.5 s. Polling every 20 ms instead slowed the start itself. The event-based figures above replace both.

## Result: the pack applies

`shots/welcome-stock-glacier.jpg` (stock on the left, Glacier on the right): 90% of pixels change. The background and surfaces become Glacier's `#001922`, the title and button take Glacier's accent, and text takes Glacier's text colours. The Kotlin hash agrees with the compiler's, so the RFC 8785 number formatting holds on the JVM for this pack.

What stays IceBreaker's, measured on `origin/main`:

| What | Where | Why the pack can't reach it |
| --- | --- | --- |
| The footer bar | `ui/components/FrostedSurface.kt:96` | Reads `ColorTokens.Domain.FrostedSurface.dark/light`, a generated constant |
| Button text on the accent | `ui/screens/firstrun/FirstRunScreen.kt:2088` | `Color.White` is hard-coded: white on Glacier's `#2dd7ff` is 1.71:1 (gap G14) |
| Generated constants read directly | `ColorTokens` 150 lines in 40 files; `ComponentDefaults` 477 in 101; `DimensionTokens` 142 in 15; `MotionTokens` 37 in 8; `TypographyTokens` 27 in 4 | Compile-time objects, not composition locals (gap G2) |
| Hard-coded colours | `Color.White` 184 lines in 84 UI files; `Color(0x…)` 43 in 12 | Literals |

What the patch reaches, from one hook point: `MaterialTheme.` (at least 3,463 lines in 300 files), `LocalArgosyTheme` (678 lines) and `LocalLauncherTheme` (140 lines in 57 files). Phase 0 asked how big the refactor is (comparison §4.2). In short:

- The hook covers most colour.
- `ColorTokens` reads (150 lines in 40 files) and white-on-accent literals need moving to locals.
- Sizes, shapes and motion (`ComponentDefaults`, `DimensionTokens`, `MotionTokens`) stay build-time, as the shared-role list decided for spacing and layout.

## Fit report

`fit-report.json` is the compiler's build-time report for the compose receiver with `../profiles/icebreaker.json`: **needs-review**, 7 applied, 1 adapted (`focus.effect`: glow instead of ring), 13 declined. The declined items are shape, type, elevation and motion (the spike fills colour only), density, card title, navigation, material, the shelf layout, both animations and both preference pages. What was seen in the app adds:

- Colour is "applied", yet the footer and the button text don't change (gaps G2, G7, G14).
- `radius.card` (12 dp in Glacier's compose overlay) would land in `BoxArtStyleConfig`. That is a user preference that always holds a value, so a pack can never show through it (gap G12).
- The light variant was not exercised: the guest runs in dark mode, and switching needs the app's preferences.

## Not done

- Typography, shapes, motion, sounds and haptics.
- Run-time pack switching (the pack loads once, at start).
- A run-time fit report.
- The Android build.
