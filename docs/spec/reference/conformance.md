# Conformance

_Spec 0.1 draft · reference · status: started_

**Defined by:** [`spec/samples/`](../../../spec/samples/), [`scripts/validate-spec.mjs`](../../../scripts/validate-spec.mjs) (`npm run validate`) · **Guide:** [Conformance](../guide.md#conformance) · plan §6.4

One suite, run against all three receivers. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

## What the suite holds

| Part | Where | Status |
| --- | --- | --- |
| Sample packs: `minimal`, `full`, 19 `hostile/*` | `spec/samples/` | in place |
| Each sample's expectation: pack state, trust level, rule ids that must fail | `spec/samples/*/expect.json` | in place |
| The spec's own data checked against its schemas and against itself | `npm run validate` | in place |
| Compiled packs made from the samples | `spec/samples/*/compiled.json` | Phase 2 (compiler) |
| Expected applied values per receiver | per sample, per receiver | Phase 4 |
| Expected fit reports per receiver and test profile | per sample, per receiver | Phase 4 |
| Expected refusals per receiver | per hostile sample | Phase 4 |

## `expect.json`

`{state, trust, fails}`: the pack state the checker judges it in (`draft`, `submitted`, …), the trust level, and the exact list of rule ids that must report an error. A good sample has `fails: []`.

## `npm run validate` today

1. Every schema compiles (JSON Schema 2020-12, strict).
2. Roles, vocabulary, registry, policy and examples match their schemas and agree with each other: 40 roles in 9 groups, acyclic fallbacks, option and modifier defaults in range, 25 families, trust levels and `minTrust` agree, examples name only known roles and families, the example receiver declares every non-optional family expected of it.
3. Every sample pack is checked against the schemas and a reference implementation of the policy's rules; the errors must equal `fails`.

The reference rules move into the compiler's checker in Phase 2; this script then calls the checker.

## Receiver harnesses (Phase 4)

| Receiver | Harness |
| --- | --- |
| web | A browser in a lab guest, reading computed styles and `data-ice-command` elements |
| qml | Qt Quick Test |
| compose | JVM tests |

Each harness loads every compiled sample with a test profile that maps every role, compares applied values and the fit report, and checks the nine rules: refusals for bad hashes and versions (R2), declines without failure (R3), layer order (R4), fallbacks (R5), reduced motion (R6), no code and re-sanitizing (R7), reserved commands still visible and operable (R8), and the last good pack kept after a failed apply (R9).

## Open

- Samples still missing: sounds and fonts in `full` (needs small audio and font assets), `loudness`, `motion-cost`, `way-back`, a 65-variant pack, a hash mismatch, an unsupported spec version, a QML extension in a trusted pack.

---

_Licence: CC BY 4.0._
