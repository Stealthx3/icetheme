# Conformance

_Spec 0.1 draft · reference · status: started_

**Defined by:** [`spec/samples/`](../../../spec/samples/), [`scripts/validate-spec.mjs`](../../../scripts/validate-spec.mjs) (`npm run validate`) · **Guide:** [Conformance](../guide.md#conformance) · plan §6.4

One suite, run against all three receivers. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

## What the suite holds

| Part | Where | Status |
| --- | --- | --- |
| Sample packs: `minimal`, `full` (with sounds and a font), 27 `hostile/*` | `spec/samples/` | in place |
| Each sample's expectation: pack state, trust level, rule ids that must fail | `spec/samples/*/expect.json` | in place |
| The spec's own data checked against its schemas and against itself | `npm run validate` | in place |
| Compiled packs made from the samples | `icetheme compile` (the tests compile `minimal` and `full`; compiled packs are not committed, they are rebuilt) | in place |
| Compiled-pack fixtures receivers must refuse (`hash-mismatch`, `asset-mismatch`) | `spec/samples/compiled/*` with `expect.json` `{refuses}` | in place |
| Expected applied values per receiver | per sample, per receiver | Phase 4 |
| Expected fit reports per receiver and test profile | per sample, per receiver | Phase 4 |
| Expected refusals per receiver | per hostile sample | Phase 4 |

## `expect.json`

`{state, trust, fails}`: the pack state the checker judges it in (`draft`, `submitted`, …), the trust level, and the exact list of rule ids that must report an error. A good sample has `fails: []`.

## `npm run validate` today

1. Every schema compiles (JSON Schema 2020-12, strict).
2. Roles, vocabulary, registry, policy and examples match their schemas and agree with each other: 40 roles in 9 groups, acyclic fallbacks, option and modifier defaults in range, 25 families, trust levels and `minTrust` agree, examples name only known roles and families, the example receiver declares every non-optional family expected of it.
3. Every sample pack is checked by the compiler's checker; the errors must equal `fails`.

`npm test` runs the same sample checks plus the compiled fixtures, compilation, fit reports and the compiler's unit tests. The sample assets are rebuilt by `scripts/make-sample-assets.mjs` (sounds) and `scripts/make-sample-font.py` (the CC0 test font).

## Receiver harnesses (Phase 4)

| Receiver | Harness |
| --- | --- |
| web | A browser in a lab guest, reading computed styles and `data-ice-command` elements |
| qml | Qt Quick Test |
| compose | JVM tests |

Each harness loads every compiled sample with a test profile that maps every role, compares applied values and the fit report, and checks the nine rules: refusals for bad hashes and versions (R2), declines without failure (R3), layer order (R4), fallbacks (R5), reduced motion (R6), no code and re-sanitizing (R7), reserved commands still visible and operable (R8), and the last good pack kept after a failed apply (R9).

## Open

- Expected applied values and fit reports per receiver come with the receivers (Phase 4).

---

_Licence: CC BY 4.0._
