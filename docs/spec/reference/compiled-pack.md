# Compiled pack

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/schema/compiled-pack.schema.json`](../../../spec/schema/compiled-pack.schema.json) · **Example:** [`spec/examples/compiled.minimal.json`](../../../spec/examples/compiled.minimal.json) · **Guide:** [Compiled pack](../guide.md#compiled-pack) · plan §4.5

The compiler resolves every reference, fallback, derivation and context in a pack and writes one JSON document, `format: icetheme-compiled`. **Receivers load compiled packs only** (receiver rule R1).

## Fields

| Field | Meaning |
| --- | --- |
| `format` | `icetheme-compiled` |
| `spec` | The lowest spec version the pack needs: `0.1.0-draft` unless it uses something new in 0.2 (today only licence files, the pack's or a font's, relative lengths, an effect parameter that names a token, and anything else 0.1's own schema refuses, such as a digit in the name of an `app.*` modifier), then `0.2.0`. (0.1's packs always said `-draft`, so its stamp stays as it was; a pack stamped `0.2.0-draft` before the freeze still loads.) `coverage.given` goes only into a pack stamped 0.2, and never raises the stamp. Recompiling a 0.1 pack therefore keeps 0.1 receivers able to load it. A receiver that declares only an older minor refuses a newer pack under R2, on purpose. A 0.2 receiver declares both minors and checks every pack against the 0.2 schema, the stricter one; `spec/schema/frozen/` keeps 0.1's, with the token and fit-report schemas it refers to |
| `compiler` | `{name, version}` that made it |
| `pack` | `{id, name, version, author?, license?, extends?}`; `extends` names the parent already merged in |
| `hash` | `sha256:<64 hex>` (below) |
| `modifiers` | Each modifier the pack uses: `{contexts, default}`. The order of the members means nothing. 0.2: at most 64, with at most 64 contexts each |
| `variants` | 1–64 full token maps (every pack token and all 40 roles), keyed `default` or by the contexts that differ from their defaults, `modifier=context,…`, exactly one for every combination. The key leaves out a modifier at its default, and is `default` when all are. 0.2: a receiver finds one by its set of pairs, whatever their order (receiver standard R4). The compiler writes the pairs in resolution order, and the key with the most pairs gives the order that decides ties |
| `overlays` | Per receiver (`web`, `qml`, `compose`), per variant key: the tokens whose value differs for that receiver |
| `animations`, `effects` | Flattened motion ([motion](motion.md)). 0.2: each `reduced` and `fallback` is `none` or something in the pack (receiver standard R2), and there are at most 1024 of each |
| `slots`, `sounds`, `fonts` | Assets, each `{path, hash, bytes, media?}`. 0.2: an asset's `path` follows the manifest's rule (lowercase, relative, no scheme, no segment that starts or ends with `.`, no Windows device name), and its file is read only from beside `compiled.json`. Each place takes only its own kinds of file: a slot the vocabulary's formats (an app's slot a picture or audio), a sound audio, a licence `.txt` with no `media`, an extension its receiver's type. `media` is one of the types the compiler writes, always the one the file's extension means, and never one a browser would run as a page. Slot, sound, haptic and option names follow the manifest's patterns (below). Fonts have one file per receiver; from 0.2 also `licenseFile` (the licence text, an asset) and `license` (the licence id). `license` is carried only in a pack that needs 0.2 for another reason, so it never locks out a 0.1 receiver |
| `licenseFiles` | 0.2: the pack's licence texts and notices, as assets. Shown as plain text with the pack's details; nothing is drawn from them |
| `haptics` | Sound event → cue name |
| `options`, `layout`, `preferences` | As the manifest gave them, checked again by the compiled-pack schema with the manifest's rules, as `actions` is with the actions schema |
| `actions` | Checked scripted actions; receivers decline them below trusted |
| `extensions` | Assets per receiver key |
| `preview` | The layout preview asset(s) |
| `coverage` | `roles` (how the default variant got each shared role: `set` by the pack, `fallback` (a copy or fixed value) or `derived` (computed)), `given` (required in a pack stamped 0.2, refused in one stamped 0.1: for each of the three receivers, the shared roles the pack gives itself in any variant), `families` (each family used and the version it needs), `minTrust` (the lowest level that can apply all of it) |
| `checks` | Only ever an empty list, which the 0.1 compiler wrote. Warnings are not part of a pack: they depend on the pack state, trust level and installed tools, so they would change the hash; `icetheme check` shows them |

## Names

`spec/schema/names.schema.json` (0.2) holds one pattern for each kind of name: app id, an app's own name, role, modifier, context, variant key, slot, sound event, option and layout preset. The manifest, the resolver, actions, app profiles and compiled packs all refer to it, so a name one of them takes is taken by all. Names may hold digits after their first letter, and an app's id anywhere. **No schema lists the apps for a compiled pack**, so a new app needs no new spec version; the compiler checks the manifest's `targets.apps` and `layout.byApp` against [`spec/apps.json`](../../../spec/apps.json), which isn't frozen, so adding an app there is no spec change.

## Token maps

A token map goes from a dotted path (with `$root` dropped: `color.text`) to `{type, value}`. 0.2: a `dimension` may also have `relative` (`{value, unit}` with `em` or `%`), which only the web receiver draws; the `qml` and `compose` overlays leave it out. Colours keep the DTCG object, whose components decide what is drawn, never `hex`; dimensions and durations keep `{value, unit}`. The `compose` overlay gives `dp` and `sp`; the `qml` overlay gives `px` at 1×.

## The hash

`hash` is SHA-256 over the document's canonical JSON (RFC 8785, JSON Canonicalization Scheme) with `hash` removed. Each asset carries its own SHA-256, so the document's hash binds every file. Trust binds to this hash: a changed pack is a new pack.

## Variants and the 64 cap

One variant per combination of the pack's modifier contexts, except `receiver` (overlays). With `scheme` (2) × `preset` (3) × `input` (5) a pack already needs 30. Over 64, the compiler refuses the pack and names the modifiers to trim.

## Checker rules

All of a pack's rules run before compiling; errors stop it, and warnings are printed, not written into the pack.

## Conformance

The conformance suite holds the compiled pack of each good sample and the expected applied values per receiver (Phase 4). `spec/examples/compiled.minimal.json` is the compiler's output for the `minimal` sample; `npm test` compiles `minimal`, `full` and Glacier and checks them against the schema.

## Open

- RFC 8785 for the canonical form is this draft's choice, logged for the owner's veto.
- A compact binary form for IceBreaker's start time is not planned; measure first (Phase 6 baseline).

---

_Licence: CC BY 4.0._
