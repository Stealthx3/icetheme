# IceTheme spec 0.2 (draft)

_Spec 0.1: 17 December 2026, approved by the owner on 18 December. Spec 0.2: from 31 December 2026, the owner's decisions on the Phase 3 gaps (24 December), in parts. Schemas are MIT; these documents are CC BY 4.0._

**What 0.2 changes** (it adds to 0.1, and 0.1 packs, profiles and compiled packs stay valid, except for the few listed at the end):

- **App profiles:** target objects, `readsPrefix`, `contexts`, `web.scopes`, `pins`, `keepAppValues`, `fixedPairs`, `partial`, `neutralArt`.
- **Fit reports:** role coverage, `context` and `region` items, `findings`.
- **Checker rules:** `contrast-app`, `font-files`, `license-files` and `relative-length`.
- **Receiver standard:**
  - R2 met by a structural check, or by the host process;
  - R4's "theme default" for user preferences;
  - R5's neutral art, with the logo kept;
  - §5 platform settings.
- **Receiver declarations:** `suite`, `systemFonts` and `platformSettings`.
- **The compiler** stamps `0.2.0` on a pack that needs 0.2, and reads packs written for 0.1 or 0.2.
- **Compiled packs:** `coverage.given`, the shared roles a pack gives each receiver; variants found by their set of contexts, whatever the order.
- **Names:** one pattern for each kind, in `spec/schema/names.schema.json`, with digits allowed.
- **Schema addresses:** 0.2's schemas say `/schema/0.2/` in their `$id`; 0.1's frozen ones keep `/schema/0.1/`.
- **Commands:** `icetheme profile-check`; `fit` validates profiles.
- **Refused in 0.2, though 0.1 took it.** No pack or app profile in this repository is refused as a draft. The same holds for packs 0.1 already compiled:
  - a negative `radius.*` or `size.focus.width`;
  - an effect parameter that is free text, more than 16 parameters on one effect, or a parameter name or `trigger` that can't be written in CSS;
  - a modifier context whose name starts or ends with a hyphen;
  - a `border`, `gradient` or `strokeStyle` value that isn't in its DTCG form;
  - a path with a Windows device name or a trailing dot;
  - a sound or music file that isn't the format its extension says;
  - a compiled pack over the receivers' limits: document size, asset size, or 1024 assets;
  - a shared role with another type than its own, such as `radius.medium` as a number;
  - an `app.*` option, layout parameter or preference value that isn't a plain name of at most 64 characters, a layout parameter whose name isn't one, or a preference that offers a value its shared option doesn't have;
  - an animation whose reduced alternative moves, even in a draft, or exists only in a variant other than the default; the same for an effect's `fallback` and an action's animation that exist only there, or fallbacks that go round in a circle;
  - an app's name with an empty part, such as `app.icerom.sound.a..b`;
  - in compiled packs not made by our compiler: a combination of contexts without a variant, or another of the references in receiver standard R2 that leads nowhere;
  - in the same packs: a file whose `media` doesn't match its extension, or a shared option or layout value outside the vocabulary;
  - more than 64 modifiers, 64 contexts of one modifier, 1024 animations, 1024 effects, or 1024 roles in one list of `coverage.given`;
  - an app's id that starts or ends with a hyphen, also inside a name such as `app.icerom.sound.open`;
  - an animation or effect named `none`, the word for no alternative and no fallback;
  - an action's `play-sound` with an event that isn't written like a sound event: `focus.move` or `app.<app>.sound.<event>`, or its `play-music` with a slot that isn't written `music.<name>` or `app.<app>.music.<name>`, such as `music.Main Theme`;
  - in an app profile: a sound event, option or layout preset of an app's own that isn't written `app.<app>.sound.<event>`, `app.<app>.<name>` or `app.<app>.layout.<name>`, or a `spec` that isn't a 0.1 or 0.2 version;
  - an SVG that isn't well-formed XML, holds an element, attribute or address that the policy doesn't list, can flash more than three times a second, or draws more than 10,000 elements (receiver standard R7);
  - extension CSS with an animation that plainly flashes more than three times a second, or an address that isn't plainly a picture or font of the pack. Other style sheets that move, and every sheet of an untrusted pack, aren't refused but wait for a person's yes (receiver standard R7);
  - a PNG, JPEG or WebP that isn't what its name says, or that is animated;
  - once submitted, a pack or font whose licence wants its text in every copy and that doesn't ship it.

The spec is the pack format, the compiled-pack and fit-report formats, the policy, the capability registry and the receiver standard. Packs are Design Tokens Community Group format 2025.10 files with the Resolver module; IceTheme's additions sit under `org.icesuite.*`.

- **Normative:** the JSON Schemas in [`spec/schema/`](../../spec/schema/), the data in [`spec/`](../../spec/) and [`policy/`](../../policy/), and [`spec/receiver-standard.md`](../../spec/receiver-standard.md).
- **Explanatory:** the reference pages below and the [guide](guide.md). Where they disagree with the normative files, the normative files win; report the difference.
- **Checked by:** `npm run validate` (schemas compile; spec data agrees with itself; every sample is accepted or refused with the expected rule ids).

## Versions and corrections

**Before the freeze:** the owner's three questions, with what each answer means, are in [Freezing IceTheme 0.2](FREEZE-0.2.md). What R8's check on reserved commands finds and costs in real browsers is in [its trial](reserved-commands-trial.md). What building the receivers showed to be unclear or missing is in [one list](open-in-0.2.md). What a stored pack costs at the start of a page is [measured](page-start.md). Why a picture that moves goes into an `<img>` and not into a CSS background is in [another trial](background-trial.md).

Three things are frozen, each with a version of its own. `spec/frozen.json` holds the SHA-256 of every file of the spec and the policy, `spec/conformance/suite.json` those of the suite.

| Frozen | Files |
| --- | --- |
| **The spec** | Everything in `spec/` that the lines below don't name: the schemas (with the older versions in `spec/schema/frozen/`), `roles.json`, `vocabulary.json`, `registry/capabilities.json` and `receiver-standard.md` |
| **The policy** | `policy/icetheme-policy.json` |
| **The conformance suite** | The cases (`spec/conformance/`, `spec/samples/compiled/`), and what decides who passes: `spec/harness-protocol.md`, `scripts/conformance.mjs`, `scripts/lines.mjs` |

`spec/frozen/` holds no spec of its own: it keeps the older minors whole, once a newer one is being written.

These may change at any time: the list of apps (`spec/apps.json`), the examples, the sample packs that are sources, the compiler, these pages and the guide, and the tests.

**Where to see the version:**

- the spec's in the third line of the [receiver standard](../../spec/receiver-standard.md), as `0.2.1`, and with its date in `spec/frozen.json`;
- the policy's in its `policy` member, the suite's in `version` of `suite.json`;
- compiled packs always say `0.2.0`, since a patch changes nothing a pack needs, and receivers compare only the minor.

**What CI refuses** (`node scripts/freeze.mjs --base <commit before>`):

- a frozen file that changed, went or joined, unless a new version is recorded;
- a changed or removed record of a version, compared with what main recorded first, so neither rewriting the list with the file nor a second commit helps;
- a record that names no finished version, or that the third line of the standard doesn't name; and two new versions of one minor at once, or one that isn't the newest;
- a policy that changed under the same version, or a draft of the policy or of the suite while the files are 0.2's;
- a suite whose cases, protocol or runner changed under the same version, whose version went back, or that withdraws a name no case has. The cases that main recorded are compared on disk always, beside a draft of 0.3 too;
- work on the next minor without an exact copy of all of 0.2, its policy included, in `spec/frozen/0.2/`;
- a new 0.2.x after 0.3.0 is recorded;
- a push after which main's earlier commits are no longer on its line of first parents, as after a `git pull` into an old clone. The message names the way out, and only protection of `main` really prevents it;
- a recorded version while the workflow pins no copy of the check (`PIN` in `.github/workflows/test.yml`).

A state of main that broke one of these rules counts for nothing, and the check says so. Putting the mistake back is enough to make main green again. A push of several commits is judged commit by commit, so what the next push would show as red is red at once.

**What it can't do:**

- **Tell a harmless patch from a breaking one.** It prints the files a new version changes, and a person reads them.
- **Hold its own workflow file.** Two older copies of the check run beside the change's own: main's, and the one from the commit that the workflow pins. So weakening the check doesn't help, neither in the same change nor for the one after it. Whoever loosens a rule on purpose moves the pin once that change is merged, in a change of its own. The pin stands in `.github/workflows/test.yml`, and a change to that file needs the reviewer's eye.
- **Hold what git does to a file on its way to disk.** A change to `.gitattributes`, such as `working-tree-encoding`, needs the reviewer's eye in the same way.
- **Hold the past against a stricter check.** Earlier states are judged by the rules of the check that runs. Under a new rule that an earlier state breaks, that state counts for nothing. The records come back with the next right state, so what is lost is small: the suite's old files while 0.3 is a draft, since a draft teaches the check none. The pinned copy still holds those.
- **Keep anyone from merging while it fails.** That takes branch protection on GitHub, which is the owner's to set.

**How a mistake is corrected:**

| The mistake | The correction |
| --- | --- |
| Words or a schema that are unclear or wrong, with one sensible reading | **A patch, 0.2.1.** Every pack, profile and receiver that was right under 0.2.0 stays right, and every pack draws the same. |
| The standard's text and the reference code disagree | **The text wins,** and the code gets a fix. Only where the text can't be meant as it stands does the text change, in a patch that says what a receiver has to change. |
| Something is missing or should work differently: a new name, member, value or rule, or anything a 0.2 receiver would refuse or draw otherwise | **The next minor, 0.3.** Its first change copies 0.2 whole (`node scripts/freeze.mjs --keep 0.2`), so that 0.2 packs can still be judged by 0.2's rules. **The reference code doesn't do that yet:** once 0.3 changes the files, it judges 0.2 packs by them. It learns to read the copy before 0.3 starts ([refinement 17](../REFINEMENTS.md)). |
| A new app | **No new version.** It joins `spec/apps.json`. What an app may do stays the spec's. |
| A provisional part (effects, scripted actions: receiver standard §2) turns out wrong when the first app uses it | **The next minor,** without counting as a break and without keeping the old behaviour. The family's version in the registry goes up. Never in a patch. |
| A limit in the policy is too loose | **A patch of the policy.** A receiver may be stricter at any time, never looser. If the standard or a case of the suite holds the number too (at most 10,000 drawn elements, three flashes a second), the same change also needs a patch of the spec and a new version of the suite that withdraws the case. |
| A limit in the policy is too tight, or the policy holds a plain mistake | **A patch of the policy** as well. A receiver on the older policy goes on declining what the new one takes, and its declaration says which policy it enforces. A limit that a schema holds too is the spec's: the next minor. If the standard or a case of the suite holds the number too (at most 10,000 drawn elements, three flashes a second), the same change also needs a patch of the spec and a new version of the suite that withdraws the case. |
| A platform changes, or its documentation says more (`platformSettings` in the vocabulary) | **A patch of the spec.** No pack or profile changes its meaning. |
| An outside standard changes (CSS Color, WCAG, the token format) | **Nothing.** 0.2 goes on meaning the dated version it names or, where it gives no date, the one in force on the day it was frozen. A newer one comes with the next minor. |
| A hole in security that only a stricter schema or rule closes | **A patch of the spec as an exception,** with the owner's yes and a list of what is refused from then on. |
| A case of the suite is wrong | **A new version of the suite, 1.1.0.** The case stays in place, `withdrawn` in `suite.json` names it with the reason, and nobody is asked it any more. A corrected case gets a new name. One file or one check of a case can be withdrawn alone, as `<case>#<file>` or `<case>#<number>`. **How:** write `withdrawn` by hand, add the corrected case to `scripts/make-conformance.mjs` and run that script, which raises the version for a case that joins. If none joins, it doesn't: then raise `version` by hand. A withdrawn file is still in the pack that is sent, so if it makes a right receiver crash, the whole case has to go; and whoever withdraws the last file of a case withdraws the case. |
| The runner or the harness protocol is wrong | **A new version of the suite, 1.0.1.** The protocol's text decides over the runner. Where an answer that was right would now fail, or a harness has to change, the protocol's own number goes up too. **How:** make the change and run `node scripts/make-conformance.mjs`, which writes the new hash and 1.0.1. |
| The compiler is wrong, and the spec isn't | A new version of the compiler. The spec stays. |

**To record a version:** put it in the third line of the standard, then run `node scripts/freeze.mjs --record spec=0.2.1`, or `policy=0.2.1`. It refuses while the standard or the suite is still a draft. A record that isn't committed yet can be undone with `git checkout spec/frozen.json`, to record the same version again after another change.

**If the copy of 0.2 was made early** and 0.2's own files are patched after that, the copy has to follow in the same change: delete `spec/frozen/0.2/` and run `node scripts/freeze.mjs --keep 0.2` again. CI is red until then.

**While 0.3 is being written,** packs and apps still live on 0.2, so 0.2 can still be patched, its policy too:

1. Make the change in the copy, `spec/frozen/0.2/spec/…` or `spec/frozen/0.2/policy/…`, and put the version there.
2. Record it with the same command. It takes the files from the copy.
3. Make the same change in the 0.3 draft, if it needs it. CI asks for that only while the draft still has 0.2's policy.

The conformance suite has no copy, since its list of cases only ever grows, and the files of the old cases stay as they are, during the draft too. The runner and the protocol may change in a draft: the finished suite version records them, and the old cases must still give the same results with them. Recording 0.3.0 closes 0.2: from then on nothing of it can be recorded.

## Spec items

A spec item counts as done for 1.0 only when its reference page, guide section and conformance tests exist (plan §6.4). For 0.1, every item has a reference page and a started guide section; conformance is samples plus `npm run validate` until the receivers' harnesses (Phase 4).

| Item | Schema or data | Reference | Guide | Conformance samples |
| --- | --- | --- | --- | --- |
| Manifest | `spec/schema/theme.schema.json` | [manifest](reference/manifest.md) | [§](guide.md#manifest) | `minimal`, `full`, `path-traversal`, `remote-asset` |
| Tokens and roles | `spec/schema/tokens.schema.json`, `spec/roles.json` | [tokens and roles](reference/tokens-and-roles.md) | [§](guide.md#tokens-and-roles) | `minimal`, `full`, `ref-missing`, `ref-cycle`, `low-contrast`, `unknown-extension` |
| Contexts (resolver) | `spec/schema/resolver.schema.json`, `spec/vocabulary.json` (`modifiers`) | [contexts](reference/contexts.md) | [§](guide.md#contexts) | `full` |
| Motion | `spec/schema/tokens.schema.json` (`animation`, `effect`), policy `motion` | [motion](reference/motion.md) | [§](guide.md#motion) | `full`, `flash`, `no-reduced` |
| Slots, sounds, fonts, haptics | `theme.schema.json`, `spec/vocabulary.json` (`slots`, `soundEvents`) | [slots and sounds](reference/slots-and-sounds.md) | [§](guide.md#slots-and-sounds) | `full` (slots, haptics; sounds and fonts still to add), `svg-script`, `svg-onload`, `remote-asset` |
| Options and layout presets | `theme.schema.json`, `spec/vocabulary.json` (`componentOptions`, `layoutPresets`) | [options and layout presets](reference/options-and-layout.md) | [§](guide.md#options-and-layout-presets) | `full` |
| Scripted actions | `spec/schema/actions.schema.json`, policy `actions` | [scripted actions](reference/scripted-actions.md) | [§](guide.md#scripted-actions) | `full`, `action-hides-back`, `untrusted-actions` |
| Extensions | `theme.schema.json` (`extensions`), policy `css` | [extensions](reference/extensions.md) | [§](guide.md#extensions) | `full`, `css-import`, `css-exfiltrate`, `css-hide-back` |
| Layout preview | `theme.schema.json` (`preview`), policy `preview` | [layout preview](reference/layout-preview.md) | [§](guide.md#layout-preview) | `minimal`, `full`, `no-preview`, `preview-text`, `svg-script`, `svg-onload` |
| Compiled pack | `spec/schema/compiled-pack.schema.json` | [compiled pack](reference/compiled-pack.md) | [§](guide.md#compiled-pack) | `spec/examples/compiled.minimal.json` |
| Fit report | `spec/schema/fit-report.schema.json` | [fit report](reference/fit-report.md) | [§](guide.md#fit-report) | `spec/examples/fit-report.full-on-icebreaker.json` |
| App profiles | `spec/schema/app-profile.schema.json` | [app profiles](reference/app-profiles.md) | [§](guide.md#app-profiles) | `spec/examples/app-profile.icerom.json` |
| Policy and trust | `policy/icetheme-policy.json`, `spec/schema/policy.schema.json` | [policy and trust](reference/policy-and-trust.md) | [§](guide.md#policy-and-trust) | all 19 `hostile/*` |
| Checker rules | policy `checker` | [checker rules](reference/checker-rules.md) | [§](guide.md#checker-rules) | every `expect.json` |
| Capability registry | `spec/registry/capabilities.json`, `spec/schema/registry.schema.json` | [capability registry](reference/capability-registry.md) | [§](guide.md#capability-registry) | `npm run validate` (registry and policy agree) |
| Receiver standard | `spec/receiver-standard.md`, `spec/schema/receiver.schema.json` | [receiver standard](reference/receiver-standard.md) | [§](guide.md#receiver-standard) | `spec/examples/receiver.web.json`; harnesses in Phase 4 |
| Conformance | `spec/samples/`, `scripts/validate-spec.mjs` | [conformance](reference/conformance.md) | [§](guide.md#conformance) | itself |

Sample names without a path are under `spec/samples/` (`hostile/` for the refused ones).

## Open points from spec 0.1 (approved 18 December)

Each reference page ends with its own open points. The ones that need the owner, or affect more than one item:

1. **Wording of the nine receiver rules** and the five declaration rules (D1–D5) are this draft's; the plan marks the wording [reconstructed].
2. **The 25 capability families** and the **trust-level boundaries** are a first cut [reconstructed].
3. **Built-in by publisher signature** has no signature format yet; until it has, built-in means shipped inside the app.
4. **Canonical JSON for the hash:** RFC 8785 (this draft's choice).
5. **Rules without samples:** none since Phase 2 unit 2 (18 Dec).
6. **Spring animations** and the **list of engine effects** are not in 0.1.

Settled since unit 1: the colour module's `colorSpace` list (14 values), the 6-digit-only `hex`, `{value, unit}` dimensions and durations, `$root`, and the Resolver module's document shape were confirmed against the DTCG 2025.10 modules on 17 December 2026.

---

_Licence: CC BY 4.0._
