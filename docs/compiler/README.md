# The `icetheme` compiler

_Phase 2, extended for spec 0.2 in Phase 4 · status: compiler gate approved 18 Dec_

The compiler turns a pack source (a folder or a `.icetheme` zip) into one **compiled pack**: every reference, fallback, derivation and context resolved, one token map per variant, one overlay per receiver, every asset bound by its own SHA-256, and the document hashed over its RFC 8785 canonical JSON. Receivers load compiled packs only (receiver rule R1). The checker runs first, with the policy's rule ids; errors stop compilation and warnings are printed. The compiled pack depends only on the pack's bytes and the compiler's version.

## Build and test

Node 22 or later. The compiler is TypeScript built with `tsc` to `dist/`.

| Command | Does |
| --- | --- |
| `npm run build` | Builds `dist/` |
| `npm test` | Builds, then runs every `node:test` suite: RFC 8785 vectors, colour, loudness, fonts, archives, sanitizers, previews, generated types, all samples, compilation and fit reports, and the exit test |
| `npm run exit-test` | Phase 2's exit test only: Glacier compiles for all three receivers, and every sample fails with exactly its expected rule ids |
| `npm run validate` | The spec's own checks, with the compiler's checker for the samples |

The tests need no services and run on the host. `scripts/make-sample-assets.mjs` and `scripts/make-sample-font.py` (fontTools) rebuild the samples' generated sounds and font.

## Commands

`icetheme <command>`, or `npm run icetheme -- <command>` in this repository. Exit status: 0 clean, 1 errors (or a refused pack), 2 bad usage.

| Command | Does |
| --- | --- |
| `check <pack> [--state draft\|submitted\|published\|built-in] [--trust untrusted\|trusted\|built-in] [--json] [--no-audio]` | Runs every checker rule; severities follow the state (default `draft`) |
| `resolve <pack> [--variant <key>] [--receiver web\|qml\|compose]` | Prints one variant's resolved tokens with a receiver's overlay applied |
| `compile <pack> --out <dir> [--state …] [--trust …]` | Checks, then writes `compiled.json` and the assets it binds (fonts converted per receiver). For a pack with parts that need trust, one more line says what users get until an administrator trusts it; `fit --trust trusted` says it too, on stderr |
| `fit <compiled.json> --receiver <declaration.json> [--profile <app-profile.json>] [--state …] [--trust …] [--out <file>]` | Writes the build-time fit report for one receiver and, optionally, one app. The profile must be valid (exit 2 if not). Its fixed pairs are checked with rule `contrast-app` at `--state`, and an error exits 1 |
| `profile-check <app-profile.json> [--catalog <names>]` | Validates an app profile beyond its schema and, with a catalog of the app's own names (JSON or one per line), checks every target exists |
| `verify <compiled.json>` | Checks the schema, spec version, hash and every asset's hash (rule `integrity`) |
| `preview <pack> [--out <file>] [--app <app>]` | Draws a first layout preview from the layout preset, options and default colours |
| `types --out <dir>` | Writes Kotlin and C++ types from the spec's data (committed under `generated/`) |

`--state` and `--trust` change only the checker's severities. The compiled pack is the same bytes at every trust level, so an administrator trusts one hash; receivers decline what a lower trust level does not allow.

## What it does to a pack

1. **Reads** the files, refusing symlinks, hidden files, unsafe paths and archive bombs (rule `archive`), and validates every file against its schema (rule `schema`).
2. **Plans contexts** from the resolver: one variant per combination of modifier contexts (at most 64, rule `variants`), keyed `default` or by the contexts that differ from their defaults (`scheme=light,preset=high-contrast`). The `receiver` modifier becomes overlays.
3. **Resolves** each variant: aliases followed (cycles and missing targets are rule `refs`), then every shared role not set by the pack filled from `spec/roles.json` (`copy`, a fixed value, or `alpha`, `over`, `mix` in OKLab, `contrast-pick`).
4. **Checks** contrast in every variant, motion (flash, reduced alternatives, cost), loudness (EBU R 128), trust, reserved commands, the way back, CSS and SVG, and the layout preview.
5. **Writes overlays**: web keeps the pack's units; qml gets px at 1× (1rem = 16px); compose gets dp, and sp for type sizes; qml and compose get colours outside sRGB converted to sRGB. Fonts: WOFF2 for web, TTF or OTF for qml and compose.
6. **Hashes** the document (RFC 8785, `hash` removed); assets carry their own hashes.

## Not in this phase

- `convert`: the IceRom, IceFin Player and IceBreaker converters, with their no-visible-change tests, are Phase 6 (plan §8).
- `extends` and `imports` need a pack library; packs that use them are refused for now.
- The web app wraps these commands in Phase 5.

## The Glacier pack

`packs/glacier/` is IceSuite's own look from the Glacier palette (dark, light and a high-contrast preset, a receiver context for Compose), and Phase 2's exit-test pack. It moves to `icesuite-theme-profiles` with the suite's profiles in Phase 6.

---

_Licence: CC BY 4.0._
