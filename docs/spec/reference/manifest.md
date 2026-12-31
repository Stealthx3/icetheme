# Manifest (`theme.json`)

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/schema/theme.schema.json`](../../../spec/schema/theme.schema.json) · **Guide:** [Manifest](../guide.md#manifest) · **Layer:** 1 of 5 (plan §4.3)

The manifest says who made a pack, what it targets, and where its other layers are. Every pack has exactly one, at the pack's root.

## Fields

| Field | Required | Type | Meaning |
| --- | --- | --- | --- |
| `spec` | yes | string `0.1.x[-tag]` or `0.2.x[-tag]` | The spec version the pack was written for. The 0.2 compiler reads both. 0.2 adds to 0.1 and refuses a few packs that 0.1 took ([the list](../README.md)) |
| `id` | yes | string | A short id (`glacier`, 3–64 of `a-z0-9-`) or a reverse-domain id (`org.example.glacier`) |
| `name` | yes | string, 1–64 | Display name |
| `version` | yes | semver | The pack's own version |
| `author` | yes | `{name, url?}` | `url` must be `https://` |
| `license` | yes | SPDX expression | Covers the pack and its assets |
| `targets` | yes | `{receivers?, apps?}` | Receivers (`web`, `qml`, `compose`) and apps the pack is made for; at least one key |
| `description` | no | string, ≤500 | |
| `tags` | no | ≤16 of `a-z0-9-` | |
| `extends` | no | `{id, version?}` | A parent pack; this pack's layers override its parent's |
| `imports` | no | ≤8 `{id, version?}` | Motion libraries, referenced as `{<pack id>.<animation>}` ([motion](motion.md)) |
| `tokens` | no | token-file paths | Merged in order when the pack has no resolver; default `tokens/base.tokens.json` |
| `resolver` | no | path `*.resolver.json` | The pack's contexts ([contexts](contexts.md)) |
| `slots`, `sounds`, `haptics`, `fonts` | no | | See [slots and sounds](slots-and-sounds.md). 0.2: a font may name `licenseFile`, its licence text (a `.txt` file under `assets/`), which the compiled pack carries and hashes |
| `licenseFiles` | no | up to 16 | 0.2: the pack's own licence texts and notices, `.txt` files under `assets/`. The compiled pack carries and hashes them, and receivers show them with the pack's details. A licence that wants its text or a notice in every copy needs them (rule `license-files`) |
| `options`, `layout`, `preferences` | no | | See [options and layout presets](options-and-layout.md) |
| `actions` | no | path `*.actions.json` | See [scripted actions](scripted-actions.md) |
| `extensions` | no | `{web, qml, compose, shaders}` | See [extensions](extensions.md) |
| `preview` | for submission | `{layout, layoutByReceiver?}` | See [layout preview](layout-preview.md) |

No other fields are allowed (`additionalProperties: false`).

## Rules

- Every path is relative to the pack root, lower case, with no leading `/`, no `..`, no `//` and no segment starting with `.`; asset paths start with `assets/`.
- **Trust is never set in the manifest.** An administrator sets it, bound to the compiled pack's hash ([policy and trust](policy-and-trust.md)).
- `targets` narrows where a pack is offered; it never lets a pack do more in a receiver.
- `extends` and `imports` take a semver range in `version`. How the compiler finds parent and library packs is Phase 2's (open).

## Checker rules and families

`schema` (the manifest matches its schema), `archive` (paths), `preview-layout`. No capability family of its own.

## Conformance

| Sample | Shows |
| --- | --- |
| `spec/samples/minimal` | The fewest fields a submitted pack needs |
| `spec/samples/full` | Most fields a trusted pack may use (no `sounds`, `fonts`, `extends`, `imports` yet) |
| `hostile/path-traversal`, `hostile/remote-asset` | Unsafe asset paths refused by `schema` and `archive` |

## Open

- Pack discovery for `extends` and `imports` (local folder, archive, registry): Phase 2.
- Whether `targets.apps` should also accept apps outside IceSuite (needs an app-profile registry).

---

_Licence: CC BY 4.0._
