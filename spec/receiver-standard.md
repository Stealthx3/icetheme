# IceTheme receiver standard

_Spec 0.1 draft, 17 December 2026. Normative. The nine rules come from the plan (§6.2); their wording is this draft's and is open to the owner's veto until spec 0.1 is approved._

A **receiver** is the library an app bundles to load IceTheme packs: **web** (IceRom, IceTome), **qml** (IceFin Player, IceTome Reader, with the web receiver for WebEngine views) or **compose** (IceBreaker). This document says what every receiver must do, whatever its platform, so that one pack behaves the same wherever it can and is safe wherever it can't. The conformance suite ([`docs/spec/reference/conformance.md`](../docs/spec/reference/conformance.md)) tests each rule.

## 1. Terms

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** are to be read as in RFC 2119 and RFC 8174 when, and only when, they appear in bold capitals.

| Term | Meaning |
| --- | --- |
| **Compiled pack** | The one JSON document the compiler writes from a pack (`compiled-pack.schema.json`), with the assets it names. Receivers load nothing else. |
| **Variant** | One full, flat token map in a compiled pack, for one combination of the pack's modifier contexts (`scheme=light,preset=high-contrast`). |
| **Overlay** | One receiver's changes on top of a variant (unit conversion, receiver-specific values). |
| **App profile** | The data that maps shared roles, app tokens, slots, options and regions onto one app (`app-profile.schema.json`). |
| **Policy** | `policy/icetheme-policy.json`: trust levels, sanitizers, limits and reserved commands. |
| **Registry** | `spec/registry/capabilities.json`: the 25 capability families, their versions and fallbacks. |
| **Fit report** | What a receiver will do with a compiled pack, part by part (`fit-report.schema.json`). |
| **Trust level** | `untrusted`, `trusted` or `built-in` (policy `trustLevels`). |
| **Reserved command** | A command a pack can never take over or hide: `back`, `home`, `menu`, `quit`, `power`, `accessibility` (policy `reservedCommands`). |
| **Applying** | Making a compiled pack's values the ones the app draws with. |

## 2. Conformance

A receiver **conforms** to spec 0.1 when it publishes a declaration (§3), follows rules R1 to R9 (§4), and passes every conformance case for the families it declares. A receiver **MAY** be stricter than the policy; it **MUST NOT** be looser. Being stricter is declared in `stricter` (§3).

An app that bundles a conforming receiver conforms when its app profile validates against `app-profile.schema.json` and names only roles, slots, sound events, options, presets and families that exist in the spec.

## 3. What a receiver declares

Every receiver build ships a **receiver declaration** that validates against [`schema/receiver.schema.json`](schema/receiver.schema.json). Example: [`examples/receiver.web.json`](examples/receiver.web.json).

| Field | Meaning |
| --- | --- |
| `format` | Always `icetheme-receiver`. |
| `id` | `web`, `qml` or `compose`. |
| `version` | The receiver library's semantic version. |
| `spec` | The spec minor versions whose compiled packs it loads, such as `["0.1"]`. |
| `policy` | The policy version it enforces. |
| `capabilities` | Each capability family it supports, with the family version, such as `{"color": 1, "animations": 1}`. A family left out is unsupported. |
| `effects` | Engine effect names it provides itself; an app profile may add `app.<app>.` effects. |
| `stricter` | Where it is stricter than the policy, in words. |

Rules for the declaration:

- D1. A receiver **MUST** declare every family that the registry marks as expected of it (`expected` includes its id) and does not mark `optional`. `npm run validate` checks this for the examples.
- D2. A receiver **MUST NOT** declare a family version higher than the registry's.
- D3. A receiver **MUST** copy its declared `capabilities` into the `receiver.capabilities` of every fit report it writes, so the report says what it was judged against.
- D4. The compiler reads declarations to fill a compiled pack's coverage and to write build-time fit reports. A receiver's real behaviour **MUST** match its declaration; the conformance suite tests each declared family.
- D5. The capabilities an app uses at run time are the declared families **narrowed by its app profile's** `capabilities`. An app that turns a family off says so in its profile, never by editing the receiver's declaration.

## 4. The nine rules

Each rule has an id (R1 to R9) that fit reports and the conformance suite refer to.

### R1. Compiled packs only

- A receiver **MUST** load only compiled packs (`format: icetheme-compiled`).
- It **MUST NOT** read `theme.json`, token files, resolver documents or action files from a pack source, and **MUST NOT** resolve references (`{…}`), fallbacks, derivations or resolver contexts itself.
- It **MAY** choose among the variants the compiled pack already holds; choosing is not resolving.

_Why:_ the hard work (references, modes, conversion, checks) stays in one place, and every receiver sees the same values.

### R2. Check before apply

Before using any part of a compiled pack, a receiver **MUST**, in this order:

1. validate the document against the compiled-pack schema of a spec minor version it declares; a pack for any other version is refused;
2. recompute the hash (SHA-256 over the RFC 8785 canonical JSON with `hash` removed) and compare it with `hash`; and for each asset it will use, compare the file's SHA-256 with the asset's `hash`; any mismatch refuses the pack;
3. find the pack's trust level: `trusted` only if an administrator bound that level to this exact hash, `built-in` only if the pack ships inside the app or carries its publisher's signature, otherwise `untrusted`.

A refusal is reported as a fit report with `outcome: refused` and at least one entry in `refusals`. A changed pack has a new hash and is a new pack: trust never carries over.

### R3. Ignore and report

- A receiver **MUST** ignore, without failing, every part of a valid compiled pack it can't use: a family it does not declare, another app's namespace, another receiver's extensions, a slot, sound, option value or preset its app profile does not list.
- It **MUST** report each such part in the fit report as `declined` with `why`, and each part it uses in a changed form as `adapted` with `how` and `why`. Where the vocabulary or registry names a nearer value (an option value such as `surface.material: glass` → `translucent` → `solid`, a fallback slot), the receiver **SHOULD** adapt to it rather than decline.
- It **MUST NOT** decline the whole pack for a part it can't use. One pack may target all three receivers without failing in any.
- A part above the pack's trust level (for example an engine effect in an untrusted pack) is `declined` with `rule: trust`; the rest of the pack still applies.

### R4. One layer order

A receiver **MUST** build the values it applies in this order, each layer overriding the one before:

1. **Base:** the variant whose key matches the active contexts (`scheme`, `preset`, `input`, `time`, `motion` and any `app.<app>.` modifier the pack uses), or `default` when the pack uses none. A context the pack does not define falls back to the modifier's `default` in `modifiers`.
2. **Receiver overlay:** `overlays.<receiver id>.<variant key>`, if present.
3. **Active run-time contexts** the variant can't express: reduced and low motion (R6) and the input mode's focus behaviour.
4. **App profile:** role targets, app-token fallbacks and `derive` entries, applied to the values above.
5. **User overrides:** the user's own choices (a custom accent, an option value picked on a preference page, density). They win over the pack, never over the policy. A preference page that picks a modifier context (`preset`, `scheme`, `time`) changes the active contexts, so it selects the layer-1 variant instead.

The plan's wording "base, receiver overlay, active contexts" is the same order: the compiler has already folded the pack's contexts into its variants, so the receiver picks the variant first.

### R5. Registry fallbacks

- When a pack uses a family the receiver does not declare, or a version higher than it declares, the receiver **MUST** apply that family's `fallback` from the registry.
- It **MUST** report the family in the fit report (`kind: capability`, status `adapted` with the fallback as `how`, or `declined` when the fallback is to do nothing).
- Slot fallbacks follow the vocabulary (`brand.mark` → `brand.logo`, `cover.unmatched` → `cover.missing`, …), then the app's built-in art.

### R6. Reduced motion

- A receiver **MUST** follow the platform's reduced-motion setting, and **MUST** let the user turn reduced motion on within the app.
- Under reduced motion it **MUST** pick the `motion=reduced` variant when the pack has one, play each animation's `reduced` alternative instead of the animation (or nothing for `none`), and use each engine effect's `fallback`.
- In its own low-power mode (`motion=low`) it **SHOULD** play `heavy` animations' reduced alternatives and `heavy` effects' fallbacks.
- It **MUST NOT** play an animation whose `reduced` is missing; the checker refuses such packs before they are compiled, so meeting one means the compiled pack is invalid.

### R7. No pack code

- A receiver **MUST NOT** execute code from a pack: no script, no expression, no dynamically loaded component, no shader compiled from source.
- Scripted actions run only through the receiver's **policy interpreter**, which accepts only the steps in `actions.schema.json`, enforces the policy's `actions` limits (steps per action, total duration, targets) and requires the pack to be `trusted` or `built-in`.
- Extension CSS **MUST** be sanitized again on load with the policy's rules for the pack's trust level, and every SVG asset with the SVG rules; a file that fails is declined, never partly applied.
- QML extensions load only from `built-in` packs; precompiled shaders (`.qsb`, never source) from `trusted` packs and above. Both load only on the QML receiver.

### R8. Reserved commands

- A receiver **MUST** mark the elements that carry reserved commands (the web receiver with `data-ice-command="<id>"`; QML and Compose with an equivalent property the conformance harness can read).
- After applying a pack it **MUST** re-assert that each reserved command's element is visible, reachable and operable, whatever the pack's CSS, options, layout preset or actions say.
- It **MUST NOT** let a scripted action, layout preset, component option or extension take over, hide, cover, move off screen or disable a reserved command, and **MUST** keep `back` reachable from every screen.

### R9. All or nothing

- A receiver **MUST** apply a pack atomically: the app draws either the whole new pack or the previous one, never a mixture.
- On any failure before the switch (refusal, a missing or corrupt asset, an out-of-memory decode) it **MUST** keep the last good pack, or its built-in default when there is none, and report the failure.
- It **SHOULD** keep the last good compiled pack and its fit report so it can fall back at the next start.

## 5. The load sequence

The rules in the order a receiver meets them:

1. Read the compiled pack (R1).
2. Validate, hash and find the trust level (R2); on failure, write a refused fit report and stop (R9).
3. Sanitize extension CSS and SVG assets again (R7), so a file that fails is in the report.
4. Build the fit report: for each part, applied, adapted (R3, R5) or declined (R3, trust, R7).
5. If the report is not `clean`, show it beside the layout preview and wait for the user (or, at build time, the administrator). An app **MAY** confirm a `clean` pack for the user.
6. Build the values in layer order (R4), with reduced or low motion if active (R6).
7. Apply atomically (R9), then re-assert reserved commands (R8).

## 6. Relation to other documents

- Fields and formats: [`docs/spec/reference/`](../docs/spec/reference/), one page per spec item.
- How to write a pack or a receiver: [`docs/spec/guide.md`](../docs/spec/guide.md).
- The rules' security values: [`policy/icetheme-policy.json`](../policy/icetheme-policy.json).

---

_Licence: this document is CC BY 4.0._
