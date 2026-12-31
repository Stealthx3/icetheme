# Changelog

All notable changes are recorded here ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).

## [Unreleased]

### Added
- Spec 0.2, part 1: app profiles and fit reports (spike gaps G1, G3, G4, G5, G6, G7, G8, G15).
  - **App profiles:** target objects with `part` and a colour `format`; `readsPrefix`; `contexts` with web `values` and `web.scopes`; `pins`; `keepAppValues`; `fixedPairs`; `partial`.
  - **Fit reports:** per-role coverage, `context` and `region` items, and `findings`.
  - **Rule `contrast-app`.**
  - **Commands:** `icetheme fit` validates the profile and takes `--state`; new `icetheme profile-check`.
  - **Example profile:** rewritten for IceRom 5.4.1 and checked against its names.
- The conformance suite's core (G10, G17).
  - **Canonical-JSON vectors** (`spec/conformance/jcs-vectors.json`).
  - **23 load cases** that receivers must apply or refuse (`spec/conformance/load/`).
  - **The harness protocol** (JSON lines: `hello`, `canonicalize`, `load`), the runner `npm run conformance`, and the reference harness; CI runs it.
  - **Strict JSON** for compiled packs and pack sources: no duplicate names, UTF-8, no lone surrogates.
  - **Compiled-pack schema:** token values must have their type's resolved shape.
- Spec 0.2, part 2: the receiver standard and fonts (spike gaps G5, G9, G10, G12, G13, G16).
  - **Receiver standard:** R2 step 1 by a structural check, and steps 1–2 by the host process; R4's "theme default"; R5's neutral art, with the logo kept; §5 platform settings, recorded from each platform's documentation.
  - **Receiver declarations:** `systemFonts` and `platformSettings`.
  - **Profiles:** `neutralArt`, and fit-report slot items for empty art slots.
  - **Rule `font-files`.**
  - **Versions:** the compiler writes spec `0.2.0-draft` and reads packs written for 0.1 or 0.2.
- The Phase 3 spike (`spike/`), the Phase 0 baselines and the gap list; GitHub CI.
- The `icetheme` compiler (Phase 2): pack folders and `.icetheme` archives, DTCG token resolution with the shared roles' fallbacks and derivations, resolver variants and per-receiver overlays, compiled packs hashed over RFC 8785 canonical JSON, the policy checker with rule ids (new: `variants`, `integrity`), EBU R 128 loudness, WOFF2 font conversion, fit reports, `verify`, the layout preview generator, Kotlin and C++ types (`generated/`), and `npm test` / `npm run exit-test`.
- The Glacier pack (`packs/glacier/`), eight more hostile samples, two compiled-pack fixtures, and sounds and a CC0 test font in the full sample.
- The IceTheme 1.0 plan (2nd edition), decision log, vendored standards and the Phase 0 inventory.
- README sections (Goals, Screenshots with an architecture mockup, Features, Documentation).
- Spec 0.1 draft (in progress): JSON Schemas for the manifest, token files, resolver, actions, compiled pack, fit report and app profile; the 40 shared roles as data; the vocabulary; the 25-family capability registry; the policy file; sample packs (minimal, full, 19 hostile) and `npm run validate`.
- Spec 0.1 draft documents: the receiver standard (`spec/receiver-standard.md`, nine rules and the receiver declaration with its schema and example), the spec index (`docs/spec/README.md`), a reference page for each of the 17 spec items and a guide with a started section for each. `npm run validate` now checks declared capability families against the registry.
