# Changelog

All notable changes are recorded here ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).

## [Unreleased]

### Added
- The `icetheme` compiler (Phase 2): pack folders and `.icetheme` archives, DTCG token resolution with the shared roles' fallbacks and derivations, resolver variants and per-receiver overlays, compiled packs hashed over RFC 8785 canonical JSON, the policy checker with rule ids (new: `variants`, `integrity`), EBU R 128 loudness, WOFF2 font conversion, fit reports, `verify`, the layout preview generator, Kotlin and C++ types (`generated/`), and `npm test` / `npm run exit-test`.
- The Glacier pack (`packs/glacier/`), eight more hostile samples, two compiled-pack fixtures, and sounds and a CC0 test font in the full sample.
- The IceTheme 1.0 plan (2nd edition), decision log, vendored standards and the Phase 0 inventory.
- README sections (Goals, Screenshots with an architecture mockup, Features, Documentation).
- Spec 0.1 draft (in progress): JSON Schemas for the manifest, token files, resolver, actions, compiled pack, fit report and app profile; the 40 shared roles as data; the vocabulary; the 25-family capability registry; the policy file; sample packs (minimal, full, 19 hostile) and `npm run validate`.
- Spec 0.1 draft documents: the receiver standard (`spec/receiver-standard.md`, nine rules and the receiver declaration with its schema and example), the spec index (`docs/spec/README.md`), a reference page for each of the 17 spec items and a guide with a started section for each. `npm run validate` now checks declared capability families against the registry.
