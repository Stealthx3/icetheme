# Conformance

_Spec 0.2 draft · reference · status: started (the core is in place; per-receiver cases come with each receiver)_

**Defined by:** [`spec/harness-protocol.md`](../../../spec/harness-protocol.md), [`spec/samples/`](../../../spec/samples/), [`spec/conformance/`](../../../spec/conformance/), [`scripts/conformance.mjs`](../../../scripts/conformance.mjs) (`npm run conformance`), [`scripts/validate-spec.mjs`](../../../scripts/validate-spec.mjs) (`npm run validate`) · **Guide:** [Conformance](../guide.md#conformance) · plan §6.4

One suite, run against all three receivers. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

## What the suite covers

**Passing it shows only what it tests;** the rules bind a receiver whether a case exists or not (receiver standard §2). Its core covers:

- canonical JSON (RFC 8785), and with it a pack's hash;
- R2: which compiled packs are accepted and which are refused;
- which app profiles are refused;
- how a variant is found, and that a colour's components are drawn (R4);
- that a receiver's own overlay lies over the variant (R4);
- on the web, the lengths written for a pack and a profile (R4);
- which SVGs and other pictures and, on the web, which style sheets are refused, which wait for a yes, and what is used for each answer, trust level, setting of reduced motion and R8's note (R7, R8);
- how often each of a pack's own animations flashes, which are never played, which wait for a yes, and what plays for each answer, trust level, setting of reduced motion and R8's note; the same for what one hook starts together (R6 to R8);
- which picture of a pack stands in a slot and whether it is shown still, for each answer, trust level, setting of reduced motion, low-power mode, R8's note, and on a marked element; and the exact text of one whose animations were cut out (R7, R8);
- at a start, which pack's values stand there before the check and after it: for the same pack, another one, a stored copy that fails the check, the start after that, a stored value that somebody changed, other contexts, another version, another person and a pack that was taken away (R9). A receiver that always checks first is asked too, and may show nothing before the check.

It can't test the app's own part in R7:

- how its style sheets write animations beside extension CSS;
- what it says when it asks, whether it stores answers for each person, and whether it passes the right ones on when people change or an administrator switches them off.

**It has no clock and sees no screen,** so it can't test what happens over time. It asks what the note of R8 keeps out, but not whether the way out works at once. Nor does it ask whether an animation that is running stops, whether a picture that moves really stands still (for one that a receiver draws still in another way than by cutting its text, nothing but the receiver's own test shows it), or whether a hook that starts again and again stays below three flashes a second. A receiver needs tests of its own for these.

Nor can it test the app's part in R8: the marks, and a way to switch style sheets off on every kind of input. `npm run browser-test` tries the way that R8 recommends for the web, but not an app's own.

**By review only:** that a receiver forgets every answer when another person takes over, that it never asks the user itself, and never takes an answer from a pack, a profile or a stored report.

It has no cases yet for:

- what else overlays carry (R4): the lengths converted for QML and Compose, an overlay for another variant than the default;
- the order of blocks and overrides, which context counts where two hold at once, and the name of the attribute for a context (R4);
- fallbacks and font lists (R5);
- the rest of reduced motion (R6): the `motion=reduced` variant, the app's own switch, a change while the app runs;
- what plays in place of an effect (R4, R5, R6): a missing token, low-power mode, too little trust;
- trust or an answer withdrawn while a pack is applied (R9): the protocol has no operation that changes either for a loaded pack. The suite asks about the same pack again without them, which shows the result but not the switch;
- the rest of R7, the headers of a pack's files too;
- reserved commands (R8);
- keeping the last good pack (R9), and of the values at a start: that durations wait, what happens without a network or with several pages open, and that no cache keeps a host's answer.

For effects, the harness protocol has no operation yet. Of effects and scripted actions, which are provisional in 0.2, the suite tests only the frozen part: which packs are refused or accepted. Nothing in it says where an effect shows or how an action's steps follow each other.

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
| **Sanitizing cases** (0.2, SVG for every receiver, CSS for the web): packs with many small drawings, pictures or style sheets, each wrong in one way or in none, asked about with different trust, answers, reduced motion and low-power mode: which are refused, which wait for a yes and which are used | `spec/conformance/sanitize/`, `expect.json` `{files: {<path>: why}, requests: [{ask, answer, why?}], why}` | in place (0.2) |
| **Animation cases** (0.2, every receiver that plays a pack's animations): one pack with an animation for each thing that counts as a flash or doesn't, and two with a stranger's and a trusted pack's animations under each answer, trust level and reduced motion | `spec/conformance/animations/`, `expect.json` `{animations: {<id>: what it is}, requests: [{ask, answer, why?}], why}` | in place (0.2) |
| **Start cases** (0.2, every receiver): a pack that was used, what changed until the next start, and a token's colour before and after the check | `spec/conformance/start/`, `expect.json` `{start: {change, next?, text?, contexts?, before, after}, why}` | in place (0.2) |
| **Picture cases** (0.2, every receiver): packs with pictures that move, asked about with different trust, answers and settings: which file stands in each slot, still or not. One more, only for receivers that cut, with a drawing for each thing that is cut out. Made from `test/stills.json`, which `test/still.test.ts` reads too | `spec/conformance/pictures/`, `expect.json` `{slots: {<slot>: why}, requests: [{ask, answer, drawn?, none?, why?}], stills?, why}` | in place (0.2) |
| The suite's version and the SHA-256 of every file in it, the protocol and the runner | `spec/conformance/suite.json` | in place (0.2) |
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

The suite has a version of its own (`version` in `suite.json`), apart from the spec's. While it is a draft, `scripts/make-conformance.mjs` rebuilds the cases from the current compiler, and a test checks that the committed copy matches. Once it is no draft:

- **No file in the suite changes** (`files` in `suite.json`). CI compares each with its SHA-256, and the list with what main had before, so changing a case together with its line fails too.
- **What decides who passes is held with it** (`rules`): the harness protocol, the runner and how it reads lines. A change to them, even a repair, is a new version, 1.0.1, because "passed 1.0.0" has to mean one thing. The runner refuses to run a suite that was made with another copy of these.
- **The generator only adds** what the suite doesn't hold yet, raises the version (1.0.0 to 1.1.0) and puts new vectors into a file of their own (`jcs-vectors-1.1.0.json`). After a change to the protocol or the runner alone, it writes 1.0.1.
- **A case found wrong stays in place.** `withdrawn` in `suite.json` maps it to the reason (`conformance/load/<case>`; `<case>#<file>` or `<case>#<number>` for one file or one check of it; or `jcs/<id>` for a vector), and the corrected case gets a new name ([versions and corrections](../README.md#versions-and-corrections)). CI refuses a name that no case or vector has.
- **A case that tests a rule already in the spec** may be added, with a new suite version, under the same spec version (receiver standard §2).

## `expect.json` of a sample pack

`{state, trust, fails, warns?}`: the pack state the checker judges it in (`draft`, `submitted`, …), the trust level, and the exact list of rule ids that must report an error. A good sample has `fails: []`. `warns` names rules that must report a warning.

## `npm run validate` today

1. Every schema compiles (JSON Schema 2020-12, strict).
2. Roles, vocabulary, registry, policy and examples match their schemas and agree with each other: 40 roles in 9 groups, acyclic fallbacks, option and modifier defaults in range, 25 families, trust levels and `minTrust` agree, examples name only known roles and families, the example receiver declares every non-optional family expected of it.
3. Every sample pack is checked by the compiler's checker; the errors must equal `fails`, and each rule in `warns` must warn.

`npm test` runs the same sample checks plus the compiled fixtures, compilation, fit reports and the compiler's unit tests. The sample assets are rebuilt by `scripts/make-sample-assets.mjs` (sounds) and `scripts/make-sample-font.py` (the CC0 test font).

## The harness protocol

**[`spec/harness-protocol.md`](../../../spec/harness-protocol.md) is the text a harness author works from:** the requests and answers, the members of a case's `expect.json`, when a case passes and what stops a run. It has moved out of this page because it is held together with the suite: "passed 1.0.0" says something only while the questions and the rules for passing stay as they were (see [the suite's version](#the-suites-version)).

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
