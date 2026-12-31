# Conformance

_Spec 0.2 draft · reference · status: started (the core is in place; per-receiver cases come with each receiver)_

**Defined by:** [`spec/samples/`](../../../spec/samples/), [`spec/conformance/`](../../../spec/conformance/), [`scripts/conformance.mjs`](../../../scripts/conformance.mjs) (`npm run conformance`), [`scripts/validate-spec.mjs`](../../../scripts/validate-spec.mjs) (`npm run validate`) · **Guide:** [Conformance](../guide.md#conformance) · plan §6.4

One suite, run against all three receivers. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

**The suite covers only part of the standard.** [§2 of the receiver standard](../../../spec/receiver-standard.md#2-conformance) lists what it covers and what has no cases yet. Of effects and scripted actions, which are provisional in 0.2, it tests only the frozen part: which packs are refused or accepted. Nothing in it says where an effect shows or how an action's steps follow each other.

## What the suite holds

| Part | Where | Status |
| --- | --- | --- |
| Sample packs: `minimal`, `full` (with sounds and a font), 27 `hostile/*` | `spec/samples/` | in place |
| Each sample's expectation: pack state, trust level, rule ids that must fail | `spec/samples/*/expect.json` | in place |
| The spec's own data checked against its schemas and against itself | `npm run validate` | in place |
| Compiled packs made from the samples | `icetheme compile` (the tests compile `minimal` and `full`; compiled packs are not committed, they are rebuilt) | in place |
| Compiled-pack fixtures receivers must refuse (`hash-mismatch`, `asset-mismatch`) | `spec/samples/compiled/*` with `expect.json` `{refuses}` | in place |
| **Canonical-JSON vectors** (G17): RFC 8785's number examples and more, string escapes, member order, a compiled pack's hash input, the deepest nesting allowed, and what must be refused: lone surrogates, a number too large for a double, deeper nesting; numbers too small, or with more digits than a double holds; each with its canonical form and SHA-256 | `spec/conformance/jcs-vectors.json` | in place (0.2) |
| **Load cases** (G10): compiled packs a receiver must accept (`ok-*`) or refuse | `spec/conformance/load/` | in place (0.2) |
| **Profile cases** (0.2): app profiles a receiver must accept (`ok-*`) or refuse. The web's cover CSS in a name, condition, media query, scope or selector, one target written twice, scopes that can't tell contexts apart, and full motion fixed; QML and Compose have a few each | `spec/conformance/profile/` | in place (0.2) |
| **Length cases** (0.2, web): a pack, a profile and the text the web receiver writes into each dimension target: a relative length as given, `relative: false` on a target, and `relative: false` under a pin | `spec/conformance/lengths/`, `expect.json` `{receiver, checks: [{contexts, pin?, lengths}], why}` | in place (0.2) |
| **Colour cases** (0.2, every receiver): a pack and the colours drawn for some of its tokens: variants found by their set of contexts, the receiver's own overlay, components drawn instead of `hex`, and colours outside sRGB (QML and Compose) | `spec/conformance/colors/`, `expect.json` `{checks: [{receiver?, contexts, colors}], why}` | in place (0.2) |
| **Sanitizing cases** (0.2, SVG for every receiver, CSS for the web): packs with many small drawings, pictures or style sheets, each wrong in one way or in none, and which of them are declined | `spec/conformance/sanitize/`, `expect.json` `{files: {<path>: {declines, why}}, why}` | in place (0.2) |
| The suite's version and the SHA-256 of every file in it | `spec/conformance/suite.json` | in place (0.2) |
| Expected applied values per receiver | per sample, per receiver | Phase 4 |
| Expected fit reports per receiver and test profile | per sample, per receiver | Phase 4 |
| Expected refusals per receiver | per hostile sample | Phase 4 |

The load cases that must be refused cover:

- **The bytes:** a document cut short, not UTF-8, with a byte-order mark, over the size limit, with a name twice (plain and escaped), with a lone surrogate, with a number too large for a double, or nested thousands of levels deep.
- **The shape:** the wrong root or format, a percentage or a negative length where none may be, a missing hash or variants, a malformed hash or variant key, an unknown member, tokens of the wrong shape or type, a reference left in, an unknown option value, `coverage.given` missing from a 0.2 pack or present in a 0.1 one.
- **Text that would reach CSS** (`css-*`) in each place a receiver might write it, and five strings that end in a line feed (`newline-*`), which `$` in some regular expressions lets through.
- **Names that lead nowhere** (receiver standard R2): `reduced` (missing, or moving in any of the four ways), `fallback` (missing, or in a circle, at the start, later, or through an id that an animation has too), an action's animation, a modifier's default, an overlay's key, an animation or effect called `none`, and variants missing, too many, with their pairs in mixed order or with a context at its default spelled out. Packs that must be accepted show where the list ends: an animation named in braces, a sound, a music slot or a preference's modifier the pack doesn't have, an alternative at rest, a fallback that moves.
- **The caps** on modifiers, variants, animations and effects, each at the limit (accepted) and one over, and one role too many in `coverage.given`.
- **The spec version and the hash.**
- **Assets:** a path that leaves the pack or breaks the path rule, a wrong `media`, and a file that is missing, linked (itself or its folder), of another size, or of the right size with one byte changed. In the cases for the three limits (one asset, all together, their number, the last two also with one file named again and again), every file is there with the size and hash its entry gives, so only the limit can refuse the pack.

Each has one fault, with its hash made right again where that is possible. For a path that breaks the rule, the right file lies where a receiver would look that joins the path to the pack's folder. So a receiver that lacks the check accepts the pack, except for a document that no reader can finish or whose hash can't be made right (`allows` in `expect.json` marks most of these).

## The suite's version

The suite has a version of its own (`version` in `suite.json`), apart from the spec's. While it is a draft, `scripts/make-conformance.mjs` rebuilds the cases from the current compiler, and a test checks that the committed copy matches. **Once it is no draft, no file in the suite changes**: a test checks every file against its SHA-256 in `suite.json`, and CI compares that list with the commit before, so changing a case together with its line there fails too. The generator then only adds what the suite doesn't hold yet, raises the version (1.0.0 to 1.1.0), and puts new vectors into a file of their own (`jcs-vectors-1.1.0.json`). A case found wrong stays in place: `withdrawn` in `suite.json` maps it to the reason (`conformance/load/<case>`, or `jcs/<id>` for a vector), and the corrected case gets a new name ([versions and corrections](../README.md#versions-and-corrections)). A case that tests a rule already in the spec may be added, with a new suite version, under the same spec version (receiver standard §2).

## `expect.json` of a case

| Member | Meaning |
| --- | --- |
| `accepts` | `true`: the pack or profile must be accepted |
| `refuses` | The rule a refusal must name |
| `allows` | Another rule a right receiver may name as well, each with the reason. Without it, `refuses` must be the only one |
| `receiver` | The receiver, or receivers, the case is for; also on one entry of `checks` |
| `since` | `0.2`: a rule that a receiver which declares only 0.1 needn't know. Written by hand, for vectors too |
| `make`, `link` | What the runner puts beside the case (see below) |
| `checks` | For lengths and colours: what to ask and what to expect |
| `why` | What the case is about |

## `expect.json` of a sample pack

`{state, trust, fails}`: the pack state the checker judges it in (`draft`, `submitted`, …), the trust level, and the exact list of rule ids that must report an error. A good sample has `fails: []`.

## `npm run validate` today

1. Every schema compiles (JSON Schema 2020-12, strict).
2. Roles, vocabulary, registry, policy and examples match their schemas and agree with each other: 40 roles in 9 groups, acyclic fallbacks, option and modifier defaults in range, 25 families, trust levels and `minTrust` agree, examples name only known roles and families, the example receiver declares every non-optional family expected of it.
3. Every sample pack is checked by the compiler's checker; the errors must equal `fails`.

`npm test` runs the same sample checks plus the compiled fixtures, compilation, fit reports and the compiler's unit tests. The sample assets are rebuilt by `scripts/make-sample-assets.mjs` (sounds) and `scripts/make-sample-font.py` (the CC0 test font).

## The harness protocol (0.2, protocol 1)

Every receiver ships a **harness**: a command that loads compiled packs the way the receiver does and answers questions about the result. The runner, `node scripts/conformance.mjs --harness "<command>"`, starts it and talks to it over stdin and stdout, **one JSON object per line** each way. Each request has an `id` that the response repeats, and requests are answered in order.

**What a harness author must know:**

- **Only answers go to stdout.** Logs go to stderr; one log line on stdout fails a case.
- **Flush after every line.** Output to a pipe is usually buffered, and an answer that stays in the buffer looks like a hang.
- **UTF-8 both ways,** whatever the system's locale says.
- **Ignore members you don't know,** in every request. Later versions of the runner may add some without a new protocol version.
- **Finish reading before you answer.** The files of a case are deleted right after.
- **Answer every request.** When there is no result to give, send `{"id", "error": "<why>"}`: for an `op` you don't know, or `lengths` or `colors` for a pack you would refuse. The case fails with your reason, and the run goes on with the same harness.
- **Keep nothing from one request to the next.** The order differs from run to run.

**A line ends at a line feed (0x0A) and nowhere else.** JSON may hold U+2028 and U+2029 unescaped, and some line readers end a line there too (Node 24's `readline` does), which cuts a request in half. One vector (`string-controls`) holds both characters, so a harness that reads lines that way fails.

| Request | Response |
| --- | --- |
| `{"id", "op": "hello"}` | `{"id", "protocol": 1, "receiver": "web" \| "qml" \| "compose", "spec": ["0.1", "0.2"], "files"?: false}`. `spec` lists the minors the receiver declares, always with `"0.1"`. `files: false` says that it reads packs over HTTP and sees no file system; only `web` may say it. (The reference harness says `"receiver": "reference"`.) |
| `{"id", "op": "canonicalize", "json": "<JSON text>"}` | `{"id", "canonical": "<RFC 8785 form>"}`, or `{"id", "refused": "<why>"}` for a text that isn't strict JSON. **Any JSON value may come,** and most vectors are bare numbers or strings: the rules for strict JSON (receiver standard R2) hold, but the root needn't be an object. Some JSON readers take only an object or array at the root (Qt's `QJsonDocument`; `QJsonValue::fromJson` takes any, from Qt 6.9) |
| `{"id", "op": "load", "compiled": "<absolute path to compiled.json>", "trust": "untrusted"}` | `{"id", "outcome": "accepted" \| "refused", "refusals": ["<rule id>", …]}`. It is `accepted`, not `applied`, because nothing is drawn |
| `{"id", "op": "profile", "profile": "<absolute path to profile.json>"}` | As for `load`: `accepted` when the profile may be used, else `refused`. A receiver whose app checks its profile at build time answers with that check (`icetheme profile-check`) |
| `{"id", "op": "lengths", "receiver": "web", "compiled": "<path>", "profile": "<path>", "contexts": {"scheme": "light"}, "pin"?: 0}` | `{"id", "lengths": {"--card": "50%", …}}`: the text the receiver writes into each target of a `dimension` token for these contexts, or, with `pin` (an index into the profile's `pins`), inside that pin. Web only, **provisional** |
| `{"id", "op": "colors", "receiver": "qml", "compiled": "<path>", "contexts": {"scheme": "light"}, "tokens": ["color.background", …]}` | `{"id", "colors": {"color.background": "#0033ff", …}}`: what the receiver draws for each of these tokens in these contexts, as lowercase `#rrggbb` in sRGB. Every receiver, **provisional**. `receiver`, here and in `lengths`, is the one whose values are meant. It is always the harness's own, except for the reference harness, which stands for all three |
| `{"id", "op": "sanitize", "compiled": "<path>", "trust": "untrusted"}` | `{"id", "declined": ["assets/a2.svg", …]}`: the paths of the pack's SVGs, other pictures and web style sheets that R7 declines, whether or not the app would use them. The harness answers by the policy, not by stricter rules of its own (`stricter` in the declaration): one that declines more fails the good files. Every receiver, **provisional** |

A `load` reads the file's bytes itself, the way the receiver would (assets sit beside `compiled.json`), and runs R2. A case passes when:

- `accepts` cases come back `accepted`, with no refusals;
- `refuses` cases come back `refused`, and `refusals` holds the expected rule id. Another one fails the case, since each pack has one fault (receiver standard R2 says which check names which rule), unless `allows` names it;
- every vector's `canonical` matches, and the runner checks its SHA-256; a vector to refuse comes back with `refused` and its reason;
- `lengths` come back exactly as expected, no target more or less;
- `sanitize` declines a file where the case says so and no other; each file is a result of its own, and so is "no others";
- `colors` name the tokens asked for, no more or fewer, each channel within one step (of 255) of the expected value.

**What `lengths` holds.** The targets of the profile's roles and app tokens that take a `dimension` value from the pack or from the profile's fallback. Numbers are written as RFC 8785 writes them, with the unit right after (`0.5em`). It leaves out:

- derived targets, aliases and the `--ice-` names;
- targets the app keeps (`keepAppValues`);
- with `pin`, the targets the pin doesn't list.

**How `colors` is written.** As receiver standard R4 says for a receiver that draws in sRGB: convert the components to gamma-encoded sRGB, limit each channel to 0–1, multiply by 255 and round to the nearest whole number. One step of difference is allowed. Every colour in the cases is opaque. The case with colours outside sRGB (`outside-srgb`) is for QML and Compose only, since a browser may use its own mapping; the web receiver isn't asked.

**`lengths`, `colors` and `sanitize` are provisional in protocol 1.** One operation for all applied values, on every receiver, may replace them in protocol 2. The cases stay.

**Each case runs in a folder of its own** whose name says nothing, without its `expect.json`, so a harness can't tell what is expected. The runner makes there what doesn't belong in a repository: `make` in `expect.json` copies a file, once or many times, and pads it with spaces to a size, and `link` replaces an asset with a symbolic link.

**Only the runner skips a case, and it always says why.** It prints each skipped case with its reason and counts them beside the passes. There are four reasons:

- `receiver` in `expect.json`: the case, or one of its checks, is for another receiver, or for those in a list. The reference harness answers for all of them;
- `since`: the case tests a rule of 0.2, and the harness declares only 0.1;
- `link`: the harness says `files: false`;
- `withdrawn` in `suite.json`: the case was found wrong, so nobody is asked it.

A harness can't skip: an answer without the result fails.

**The order is another one each time,** so that nothing a harness keeps from one pack to the next goes unseen. The runner prints its seed, and `--seed <n>` repeats that order.

**What fails, and what stops the run:**

- No answer within 30 seconds (`--timeout`), a crash, a line that isn't JSON or the wrong `id` fails that case. The harness is started again for the next one. If it doesn't start again, every case left fails.
- **The runner needs Linux or macOS.** Some cases have file names that Windows forbids. A case whose files can't be written fails and says so.
- `hello` has three minutes, since a browser or a JVM may have to start. Without a valid `hello` nothing is tested, and the runner ends with exit code 2. It does the same for an argument it doesn't know or one without a value, so `--harness "$UNSET"` never tests the reference harness by mistake, and for a suite whose files aren't the ones `suite.json` lists: a changed copy shows nothing about the version it names. `--receiver qml` also checks that the harness says it is that receiver.
- When the cases are done, the runner closes the harness's input, waits ten seconds and stops what is still running. It notes a harness that had to be stopped or ended with an error.

`--only <text>` runs the cases whose id holds that text, for work on one of them. That says nothing about conformance, and the runner notes it.

Later protocol versions add operations for applied values, fit reports and reserved commands.

`scripts/harness-reference.mjs` is the **reference harness**: the compiler's own R2 behind this protocol. `npm test` and CI run the whole core against it, so the suite itself is proven before any receiver meets it. Other tests break its answers on purpose and check that the runner fails them.

**Strict JSON.** A compiled pack must be UTF-8 with no byte-order mark, and must hold no member name twice in one object, compared after unescaping, and no number too large for a double. Parsers disagree about duplicate names (JSON.parse keeps the last), so one document could mean two things to two readers. It must also hold no lone surrogate and nest no deeper than 32 levels. The compiler reads pack sources the same way.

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
