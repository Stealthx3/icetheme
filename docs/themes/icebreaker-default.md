# IceBreaker's default pack

_Theme thread · third of the three proof themes (plan §9) · status: converted, compared by values; the screen comparison and the start-time check wait for the Compose receiver_

**What it is.** IceBreaker's own look with its default settings, so that applying the pack changes nothing.

**Source, pinned.** `icebreaker-client` `main` at `6756ee9386dc42c9445fa65a3c583e6d5183dd01`, read from a separate download of that commit, never from a working folder. The token file, the theme code and the token generator haven't changed since Phase 0's inventory (`493eea52e`, [docs/inventory/icebreaker.md](../inventory/icebreaker.md)), so this note adds only what the conversion needs.

**The upstream merge (`icebreaker-client#8`, checked at `13c77d5`) doesn't change these values.** Of the token file's 726 values, one changes (whether the video wallpaper is muted), 14 are removed (component details and one backdrop blur) and 513 are added. The surface and text formulas give the same results. Its additions are a follow-up (below).

## What the default look is made of

IceBreaker's palette is part token file, part code. The pack must carry what is drawn, not what the file says:

| What is drawn | Dark | Light | Where it comes from |
| --- | --- | --- | --- |
| Accent, and the **secondary** colour | `#40C6D6` | `#007C91` | `primary`. With no user colour the secondary *is* the accent; the file's `secondary` (`#26A69A`, `#00766C`) is never drawn |
| Background, surface, raised, overlay | `#050507` `#13141A` `#1C1E26` `#262834` | `#FBFBFD` `#F3F4F8` `#E9EBF0` `#DEE1E9` | tokens; the user's surface tint is off by default |
| Text | `#E6E8EC` | `#1C1B1F` | `onSurface` |
| Secondary text, two strengths | 80% and 70% | 80% and 70% | code: Material's `onSurfaceVariant` and IceBreaker's `textDim` |
| Faint text | 45% | 55% | code: `textMute` |
| Lines | white at 12% and 6% | black at 12% and 6% | tokens |
| Destructive red | `#F27569` | `#E53935` | code: `difficulty`, in dark a quarter of the way to white. Compose mixes colours in OKLab; its own `lerp`, run on the JVM, gives this value. (The first version of this note assumed a plain RGB mix and said `#EB6A67`) |
| Material's `error` | `#F2B8B5` | `#B3261E` | never set, so Material's default: a second, different red (81 uses). Read from the compiled Compose Material 3 1.7.3 that IceBreaker pins |
| Text on the accent | white | white | hard-coded |
| Success, warning, info, progress | `#66BB6A` `#FF7043` `#5C6BC0` `#3FD9A8` | `#388E3C` `#C63F17` `#26418F` `#189C76` | tokens |
| Containers | from the colour by hue and brightness | the same | code; a role derivation can't express it, but the result can be carried as a value |

- **Light or dark** follows the system by default, so the profile's `scheme` comes from the app.
- **The user's settings stay on top** (R4): an accent of their own, the surface tint, font files and sizes, the UI scale and the box-art look. IceBreaker recomputes the containers and the glow from the accent the user picks.
- **Type:** 15 Material styles in Roboto. The four type roles take `headlineSmall` 24, `titleMedium` 16, `bodyMedium` 14 and `labelSmall` 11. Each is the most used of its kind except body, where `bodySmall` 12 is slightly ahead (362 uses to 346) but `bodyMedium` is the reading size. The other 11 stay the app's. In the TV layout IceBreaker raises small sizes itself.
- **Radii:** 4, 8 and 12, read through `Dimens` (525 uses), which takes a generated constant times the UI scale. Another 115 corners are fixed numbers.
- **Motion:** nine durations and three springs, all generated constants.

## What a pack can reach today

The spike's hook covers `MaterialTheme`, `LocalArgosyTheme` and `LocalLauncherTheme`: about 1,880, 720 and 140 lines of colour use outside the theme code. Out of reach until IceBreaker's own work after its v3.5.0 merge (G2 and G14, owner's decision of 24 December):

- colour constants read directly: 68 lines in 29 files, among them the footer bar, chart colours and achievement tiers;
- `Color.White` (225 lines in 101 files) and other literal colours (76 in 20), including all text on the accent;
- radii, sizes and motion, which are compile-time constants.

For the default pack this is harmless: what a pack can't reach already has the default's value. The profile lists it as `partial` for every other pack.

## Contrast (the default look's own colours)

| Pair | Dark | Light |
| --- | --- | --- |
| Text on surface / raised / overlay | 14.98 / 13.55 / 11.92 | 15.59 / 14.36 / 13.09 |
| Faint text on surface | **3.90** | **3.75** |
| Accent as text on surface | 8.99 | **4.45** |
| White on the accent | **2.05** | 4.89 |
| Success / warning / info on surface | 7.77 / 6.70 / **3.78** | **3.74** / 4.63 / 8.55 |
| Destructive on surface | 6.58 | **3.85** |

White on the dark accent is the serious one: it is the text on every filled button. All are kept as IceBreaker draws them (exchange row 16), so the pack stays a draft. The focus role takes IceBreaker's focus accent (8.99 and 4.45:1), which 346 places use; the glow around a focused item is the same colour at 40%, which IceBreaker derives itself.

## Licence: the pack ships values only

- **No fonts.** IceBreaker already bundles Roboto (18 files, Apache-2.0) and draws it for everyone. The pack names it, and the profile lists it as a font the app provides (`appFonts`, row 13).
- **No sounds.** The app has 15 samples, but the repository doesn't say where they came from or under what terms, and interface sounds are off by default. They stay the app's.
- **No art.** The logo always stays the app's (G13).
- **Licence:** GPL-3.0-only, as IceBreaker's README and LICENSE give v3.0 and no "or later".

## What the conversion gives

- **`profiles/icebreaker.json`**, IceBreaker's real profile for the Compose receiver. It covers all 51 colour slots IceBreaker's theme code fills (`test/fixtures/catalog.icebreaker.txt`, read from that code) and four of the 15 text styles. Every app token has a fallback, so a pack made elsewhere reaches the containers and Material's error red too.
- **`packs/icebreaker-default`:** dark (the default) and light, values only.
- **The converter** repeats the few formulas in IceBreaker's Kotlin exactly, single precision and truncation included.

```bash
npm run convert -- icebreaker --repo ../icebreaker-client --ref 6756ee9 --profile profiles/icebreaker.json --out packs/icebreaker-default --license GPL-3.0-only --license-file LICENSE --expected test/fixtures/icebreaker-default-6756ee9.json
```

## Results

- **Fidelity (by values, not yet on screen):** all 55 targets get IceBreaker's own value in dark and light. 16 are also checked by hand.
- **Containers:** the converter agrees with a separate implementation for seven accents, among them two of IceBreaker's swatches, a grey and a red whose hue wraps round.
- **When the user picks an accent**, exactly 13 slots change and IceBreaker must work them out again: the two `palette.*` accents, `cs.primary`, `secondary` and `tertiary`, their containers and the text on them, the focus accent and the focus glow. The other 38 stay the pack's. A test holds that list.
- **Fit report:** `needs-review`. Shape, elevation and motion are declined, because IceBreaker reads them as constants fixed when it is built. No fixed-pair findings.
- **Checker:** 0 errors at `draft`. Submitted, four contrast findings would refuse it (row 16), so it stays a draft.

## Not yet proven

- **Android.** The computed colours are the desktop's (`PlatformColor.desktop.kt`). On Android, IceBreaker uses the platform's own HSV functions, which may round a step differently, so containers there are to be compared when the Compose receiver runs on Android.
- **The screen comparison in a guest**, and **the start time** within IceBreaker's baseline (1,639 ms to the window, warm). Both wait for the Compose receiver.
- **IceBreaker itself has no hook for a pack yet.** The spike's was a scratch patch; the real one is IceBreaker's work after its v3.5.0 merge.

**What IceBreaker works out itself:** once the user picks an accent, seven slots no longer come from the pack: the six container colours and the focus glow. The profile lists them in `appComputed` as `user-override`, and a test checks the list against IceBreaker's own formula.

**Follow-up when `icebreaker-client#8` merges:** `accentInk` and `focusLabel` (row 15), the surface materials, and the new "now playing", folder and art-scrim colours.
