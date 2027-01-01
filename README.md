# IceTheme

**One theme pack, every IceSuite app.** IceTheme is IceSuite's theme pack system: a spec built on the Design Tokens Community Group format, the `icetheme` compiler (TypeScript), a self-hosted web app, and receiver libraries for web, Qt (QML and WebEngine) and Compose apps. Theme authors write one pack; each app shows as much of it as it can and says what it left out.

> **Status:** spec 0.2.0 frozen (1 January 2027). Phase 2 (the compiler) is built and waits on the owner's compiler gate. Nothing is published yet.

## Goals

- One pack format that IceRom, IceTome, IceFin Player and IceBreaker all read, built on 40 shared roles plus per-app namespaces.
- A compiler that checks every pack against a policy (contrast, flash, motion, sanitized CSS and SVG) before any app applies it.
- Receivers that follow one nine-rule standard and pass a shared conformance suite, so a pack looks the same wherever it can.
- Done for 1.0: the spec, the compiler and CLI, the three receivers, the web app container, test integrations in IceRom and IceBreaker, and IceFin Player's ten themes converted in a test build.

## Screenshots

![Mockup: a theme pack and the policy go into the icetheme compiler, which writes a compiled pack with one overlay per receiver; web, QML and Compose receivers in the IceSuite apps apply it](docs/images/architecture-mockup.svg)

*Mockup* of the planned architecture. Real screenshots replace it as features land.

## Features

- Pack format on DTCG 2025.10 with the Resolver module: manifest, tokens, modes, slots and layout presets, extensions *(planned)*
- `icetheme` compiler and CLI: check, resolve, compile, verify, preview, fit reports per receiver, and Kotlin and C++ types
- Converters for IceRom, IceTome and IceFin Player's current theme formats *(planned)*
- Web receiver: its core, not for use yet ([receivers/web](receivers/web/README.md)); QML/WebEngine and Compose receivers *(planned)*
- Motion tokens, keyframe animations as data, and a reduced-motion mode *(planned)*
- Sounds (checked for loudness), fonts (converted per receiver) and haptics; music and ambient lighting *(planned)*
- A required layout preview SVG in every submitted pack, with a generator to start from
- Self-hosted web app container (amd64 and arm64, OIDC sign-in) *(planned)*

## Documentation

- The spec (0.2, frozen): [docs/spec/README.md](docs/spec/README.md), with a reference page per item, the [guide](docs/spec/guide.md) and the [receiver standard](spec/receiver-standard.md); `npm run validate` checks it
- The compiler and its CLI: [docs/compiler/README.md](docs/compiler/README.md); `npm test` runs its tests
- The plan: [docs/plan/IceTheme-1.0-plan.md](docs/plan/IceTheme-1.0-plan.md)
- Decision & action log: [docs/DECISIONS.md](docs/DECISIONS.md)
- Changelog: [docs/CHANGELOG.md](docs/CHANGELOG.md)
- Phase 0 inventory and the shared-role list: [docs/inventory/](docs/inventory/)
- Usage plan: [docs/USAGE-PLAN.md](docs/USAGE-PLAN.md)
- Standards in force: [docs/standards/](docs/standards/)

## Licence

Code: MIT ([LICENSE](LICENSE)). Documentation: CC BY 4.0 ([docs/LICENSE.md](docs/LICENSE.md)).

Each pack in `packs/` states its own licence in its manifest (`license`), with any licence text and notice under `assets/` (`license.txt`, `notice.txt`), which its compiled pack carries too; `packs/icerom-default` ships RomM's art, and IceRom's built-in themes (`packs/icerom-*`) ship IceRom's, under AGPL-3.0. `packs/icefin-plaza` (IceFin Player's sounds and music) and `patches/icefin-player/` (lines of its stylesheet) are GPL-2.0-only. `packs/icebreaker-default` (values from IceBreaker) is GPL-3.0-only.
