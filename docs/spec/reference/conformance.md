# Conformance

_Spec 0.2 draft · reference · status: started (the core is in place; per-receiver cases come with each receiver)_

**Defined by:** [`spec/samples/`](../../../spec/samples/), [`spec/conformance/`](../../../spec/conformance/), [`scripts/conformance.mjs`](../../../scripts/conformance.mjs) (`npm run conformance`), [`scripts/validate-spec.mjs`](../../../scripts/validate-spec.mjs) (`npm run validate`) · **Guide:** [Conformance](../guide.md#conformance) · plan §6.4

One suite, run against all three receivers. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

## What the suite holds

| Part | Where | Status |
| --- | --- | --- |
| Sample packs: `minimal`, `full` (with sounds and a font), 27 `hostile/*` | `spec/samples/` | in place |
| Each sample's expectation: pack state, trust level, rule ids that must fail | `spec/samples/*/expect.json` | in place |
| The spec's own data checked against its schemas and against itself | `npm run validate` | in place |
| Compiled packs made from the samples | `icetheme compile` (the tests compile `minimal` and `full`; compiled packs are not committed, they are rebuilt) | in place |
| Compiled-pack fixtures receivers must refuse (`hash-mismatch`, `asset-mismatch`) | `spec/samples/compiled/*` with `expect.json` `{refuses}` | in place |
| **Canonical-JSON vectors** (G17): RFC 8785's number examples and more, string escapes, member order, a compiled pack's hash input, and lone surrogates that must be refused; each with its canonical form and SHA-256 | `spec/conformance/jcs-vectors.json` | in place (0.2) |
| **Load cases** (G10): compiled packs a receiver must apply (`ok-*`) or refuse, each with `expect.json` `{applies}` or `{refuses, why}`. The refusals cover a broken document, not UTF-8, a byte-order mark, the wrong root, the wrong format, a missing hash or variants, a bad variant key, a token of the wrong shape, an unknown member, a malformed hash, duplicate names (plain and escaped), a lone surrogate, nesting past 32, an unsupported spec, a hash mismatch, and assets that leave the pack, are missing or changed | `spec/conformance/load/` | in place (0.2) |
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

## The harness protocol (0.2)

Every receiver ships a **harness**: a command that loads compiled packs the way the receiver does and answers questions about the result. The runner, `node scripts/conformance.mjs --harness "<command>"`, starts it and talks to it over stdin and stdout, **one JSON object per line** each way. Each request has an `id` that the response repeats, and requests are answered in order.

| Request | Response |
| --- | --- |
| `{"id", "op": "hello"}` | `{"id", "protocol": 1, "receiver": "web" \| "qml" \| "compose" \| …, "spec": ["0.1", "0.2"]}` |
| `{"id", "op": "canonicalize", "json": "<JSON text>"}` | `{"id", "canonical": "<RFC 8785 form>"}`, or `{"id", "refused": "<why>"}` for input the receiver must refuse |
| `{"id", "op": "load", "compiled": "<absolute path to compiled.json>", "trust": "untrusted"}` | `{"id", "outcome": "applied" \| "refused", "refusals": ["<rule id>", …]}` |

A `load` reads the file's bytes itself, the way the receiver would (assets sit beside `compiled.json`), and runs R2. A case passes when:

- `applies` cases come back `applied`;
- `refuses` cases come back `refused` with exactly the expected rule ids;
- every vector's `canonical` matches, and the runner checks its SHA-256.

Any other answer, or no answer within 30 seconds, fails the case. Later protocol versions add operations for applied values, fit reports and reserved commands, and a harness reports its `protocol` in `hello`.

`scripts/harness-reference.mjs` is the **reference harness**: the compiler's own R2 behind this protocol. `npm test` and CI run the whole core against it, so the suite itself is proven before any receiver meets it. `scripts/make-conformance.mjs` rebuilds `spec/conformance/` from the current compiler, and a test checks the committed copy matches.

**Strict JSON.** A compiled pack must be UTF-8 with no byte-order mark, and must hold no member name twice in one object, compared after unescaping. Parsers disagree about duplicate names (JSON.parse keeps the last), so one document could mean two things to two readers. It must also hold no lone surrogate and nest no deeper than 32 levels. The compiler reads pack sources the same way.

**Token shapes.** From 0.2 the compiled-pack schema ties each token's value to its type: a colour object for `color`; a value and unit (`px`, `rem`, `dp` or `sp`) for `dimension`; no references left anywhere.

## Receiver harnesses (Phase 4)

| Receiver | Harness |
| --- | --- |
| reference | `scripts/harness-reference.mjs`: the compiler's own checks (proves the suite) |
| web | A browser in a lab guest, reading computed styles and `data-ice-command` elements |
| qml | Qt Quick Test |
| compose | JVM tests |

Each harness loads every compiled sample with a test profile that maps every role, compares applied values and the fit report, and checks the nine rules: refusals for bad hashes and versions (R2), declines without failure (R3), layer order (R4), fallbacks (R5), reduced motion (R6), no code and re-sanitizing (R7), reserved commands still visible and operable (R8), and the last good pack kept after a failed apply (R9).

## Open

- Expected applied values and fit reports per receiver come with the receivers (Phase 4).

---

_Licence: CC BY 4.0._
