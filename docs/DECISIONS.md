# Decision & action log

The owner's decisions and actions on IceTheme, oldest first (Repo Structure Standard §6). Decisions carried over from the master plan and the lost first edition of the plan are listed first with their source. Choices Claude made under the owner's standing delegation ("no approval questions", 16 Dec) are marked _by claude_ and stay open to the owner's veto.

## Carried over (binding)

- **2026-11-27** · decision · TypeScript core and compiler, with generated Kotlin and C++ types (chosen over Rust) — _source:_ IceTheme plan, 1st edition, via master plan Ch. 4c
- **2026-11-27** · decision · A web-app container: signed, amd64 and arm64, sign-in through any OpenID Connect provider — _source:_ 1st edition, via the session brief
- **2026-11-27** · decision · Fit reports before a pack is applied — _source:_ 1st edition, via the session brief
- **2026-11-27** · decision · Scripted actions only within the policy; no executable scripts in packs — _source:_ 1st edition, via the session brief
- **2026-11-27** · decision · IceRom's `--r-` names kept as aliases of `--ice-` — _source:_ 1st edition, via the session brief
- **2026-11-27** · decision · IceTome's engine is the web receiver plus an IceTome profile (1st edition's decision 9) — _source:_ the session brief; IceTome theme engine plan
- **2026-11-27** · decision · Packs build on the Design Tokens Community Group format 2025.10 and its Resolver module — _source:_ master plan Ch. 4c [R1, R2]
- **2026-11-27** · decision · Code MIT, documentation CC BY 4.0; one public repository `icetheme` (core, web app, receivers, docs), made public when the master plan says; IceSuite's profiles in a separate package — _source:_ master plan Ch. 4c; the session brief
- **2026-11-28** · decision · Phase 3e runs IceTheme Phases 1–7 in weeks 3–9, 1.0 around 22 January; the master plan wins where dates differ — _source:_ master plan Ch. 6
- **2026-11-29** · decision · IceFin Player 2.0 drops 1.0-format themes; IceBreaker 2.0 takes user packs at the untrusted level; IceRom 3.0.0 grants personal themes per role; Grimmory's twelve palettes become IceTome packs — _source:_ the adopters' plans (master plan Ch. 7)

## Log

- **2026-12-12** · approval · The extra sessions, IceTheme's Phase 0 among them, start after the 16 Dec reset — _why:_ sitting-queue item 2
- **2026-12-16** · decision · "Set the table yourself based off the plan documents and the other standards": the plan is rebuilt in this repository instead of waiting for the 1st edition's export — _why:_ the 1st edition was never exported (sitting-queue item 14)
- **2026-12-16** · decision · Every submitted theme pack must include a layout preview SVG; a pack without one is not accepted — _why:_ owner's rule; details follow master plan Ch. 4c's proposal
- **2026-12-16** · note · No approval questions: reversible choices go ahead on Claude's recommendation, logged here with the owner's veto open; only what has always needed the owner is parked; the coordinating session reports on Wednesdays
- **2026-12-16** · note · Local only until the owner creates `Stealthx3/icetheme` on GitHub: no remote, pushes, tags, releases or publishing before then
- **2026-12-17** · action · Repository created locally with no remote; default branch `main`, work on topic branches — _by claude_, on the coordinating session's brief
- **2026-12-17** · decision · Plan 2nd edition: assumptions marked [assumption], guesses about the 1st edition marked [reconstructed]; profiles package `icesuite-theme-profiles`, archive extension `.icetheme`, preview cap 256 KB, per-receiver previews under `preview.layoutByReceiver` — _by claude_, veto open
- **2026-12-17** · decision · Phase 0 runs in week 4 (17–20 Dec) and the plan absorbs the week's slip in Phases 1–3; 1.0 stays aimed at 22 January, at risk of 29 January without the parallel receivers — _by claude_, veto open
- **2026-12-17** · decision · Phase 0's lab baselines (IceBreaker start time, IceFin Player theme load time) run before the spike, not before the role-list gate — _by claude_, veto open; the brief says Phase 0 needs no lab guest
- **2026-12-17** · approval · The coordinating session approved the plan (2nd edition) and merged it locally (`main` at 54163a5); a copy is in the suite's `plan/foundations/`
- **2026-12-17** · change · On review: every phase runs in this session and the web app stays in this repository; the web app's own session and the parallel receiver worktrees are owner proposals; test integrations go through the coordinating session to the owning sessions; Phase 1 starts the day after the role-list gate — _why:_ one session per repository; never change another project's repository
- **2026-12-17** · change · Every IceSuite session follows the Token & Usage Optimization Standard v1.3 fully, and the workspace is re-checked weekly: project effort default `medium` in `.claude/settings.json`, usage plan in the §9 layout with Log and Handoff — _why:_ owner's request, relayed by the coordinating session
- **2026-12-17** · decision · README filled to Repo Structure §5 with an architecture mockup (SVG) as the screenshot; `.repo-standard.json` marks the repository as not a fork — _by claude_, veto open
- **2026-12-17** · approval · The owner approved the shared-role list (sitting-queue row 34): 40 roles in nine groups; spacing and layout sizes stay app-side as the `density` component option — _why:_ Phase 0 gate
- **2026-12-17** · decision · Phase 1 starts on `feat/phase-1-spec`; theme packs must include a layout preview SVG (restated with the go-ahead) — _why:_ the coordinating session relayed the owner's go-ahead
- **2026-12-17** · decision · Spec 0.1 draft choices: role ids are DTCG paths, and roles with sub-roles are `$root` tokens (`color.text.$root`); a pack's resolver is `*.resolver.json` (the Resolver module's recommended extension) instead of `resolver.json`; animations ride on `transition` tokens and engine effects on `number` tokens (intensity), so other DTCG tools still read them; the compiled pack holds one full token map per combination of the modifiers a pack uses (at most 64) plus one overlay per receiver; checker rules `schema` and `trust` join the plan's list; previews may not contain text (converted to paths); receivers mark reserved commands with `data-ice-command` — _by claude_, veto open
- **2026-12-17** · decision · Schema `$id`s use the placeholder base `https://icetheme.invalid/schema/0.1/` until the project has a public home; `ajv` 8 and `ajv-formats` 3 (MIT; `fast-uri` BSD-3-Clause) are dev dependencies for schema validation only — _by claude_, veto open
- **2026-12-17** · decision · Spec 0.1 draft, unit 2: receivers publish a declaration (`receiver.schema.json`: spec minor versions, policy version, capability families with versions, effects, where stricter) and must declare every non-optional family the registry expects of them; the compiled pack's hash is SHA-256 over RFC 8785 canonical JSON with `hash` removed, assets bound through their own hashes; a pack's own `motion` contexts are variants like any other (only `receiver` becomes overlays); the receiver standard's layer order picks the variant first (the compiler has folded contexts into it), then the overlay, run-time motion and input, the app profile and the user's overrides; until a signature format exists, built-in means shipped inside the app; the guide is one file, `docs/spec/guide.md` — _by claude_, veto open
- **2026-12-17** · note · The DTCG 2025.10 colour module's 14 `colorSpace` values, 6-digit-only `hex`, `{value, unit}` dimensions and durations, `$root` and the Resolver module's document shape were checked against the published modules; the unit 1 schemas match — _why:_ open item from unit 1
- **2026-12-18** · approval · spec 0.1 approved (Phase 1 exit, sitting-queue row 61) — owner, in the coordinating session
- **2026-12-18** · decision · Phase 2 starts on `feat/phase-2-compiler`. The compiler is TypeScript built with `tsc` 7.1 to `dist/` (the host's Node 22 has no type stripping); dev dependencies `typescript` (Apache-2.0) and `@types/node` (MIT); the CLI is `icetheme check | resolve | compile | fit | verify`, and `npm test` runs `node:test` suites on the host (no services, so no lab guest) — _by claude_, veto open
- **2026-12-18** · decision · Compiler unit 1 choices: a compiled pack does not depend on the trust level it was checked at (trust sets only the checker's severities; receivers decline by trust), so an administrator trusts one hash; variant keys name only the contexts that differ from their defaults (`default`, `scheme=light,preset=high-contrast`); coverage marks a role `fallback` when it is a copy or a fixed value and `derived` when computed; qml and compose overlays take 1rem = 16px, compose gets `dp` and `sp` (type sizes), and colours outside sRGB become sRGB for qml and compose (the fit report says `adapted`); new checker rules `variants` (the 64-variant cap) and `integrity` (hash, asset hashes, spec version) join the policy; `extends` and `imports` are refused until a pack library exists — _by claude_, veto open
- **2026-12-18** · decision · Checker rule details: `contrast` also checks `color.focus` on `color.surface`, and checks the status colours and `color.text.on-accent` only when the pack sets them (the role fallbacks are fixed values no surface can promise; spec 0.2 may make them contrast-derived); `motion-reduced` refuses a reduced alternative that moves, repeats forever or is heavy; `motion-cost` refuses a light animation that animates blur, an effect with no cost, and finite animations over the policy's 10 s; `way-back` refuses an action that leaves focus in a region it hides, and hidden navigation with a full-screen hero; `.icetheme` archives refuse zip64, encrypted and non-deflate entries — _by claude_, veto open
- **2026-12-18** · decision · `loudness` measures WAV in the compiler (BS.1770-4 K-weighting and gating, true peak by 4× oversampling; a clip shorter than one 400 ms block is one block) and compressed audio through ffmpeg when it is installed; unmeasured audio is a `loudness` finding (an error once submitted). Fonts: the web receiver gets WOFF2 (written with null transforms), qml and compose get TrueType or OpenType — _by claude_, veto open
- **2026-12-18** · decision · Samples for Phase 2: the full sample gains two WAV sound cues and a font, "IceTheme Sample Sans", a CC0 test font drawn by `scripts/make-sample-font.py` (fontTools) so the repository carries no third-party font; the sounds come from `scripts/make-sample-assets.mjs`. Eight hostile samples are added (`loudness`, `motion-cost`, `motion-reduced`, `way-back-layout`, `way-back-focus`, `variants`, `spec-version`, `qml-in-trusted`), plus compiled-pack fixtures receivers must refuse (`spec/samples/compiled/hash-mismatch`, `asset-mismatch`) — _by claude_, veto open
- **2026-12-18** · decision · Compiler unit 3 choices: the Glacier pack is drafted in `packs/glacier/` from the suite's Glacier palette (dark, light, a high-contrast preset that is one dark look in both schemes, a `receiver` context giving Compose rounder cards) as Phase 2's exit-test pack, and moves to `icesuite-theme-profiles` in Phase 6; `icetheme preview` draws previews without text (a back chevron always shows); generated Kotlin and C++ types are committed under `generated/` and a test keeps them in step; `contrast` also checks `color.text` on `color.surface.raised` (the Glacier draft showed white text on white cards without it); `convert` stays with the converters in Phase 6 (plan §8), so Phase 2 ships `check`, `resolve`, `compile`, `fit`, `verify`, `preview` and `types` — _by claude_, veto open
- **2026-12-18** · change · The Phase 2 final review (an unanchored opus reviewer) found 15 problems, all fixed with regression tests (`test/review.test.ts`): the CSS sanitizer now scans like a CSS tokenizer (strings before comments, escapes decoded in place, structure read with string contents masked), so `"/*"`, `@` in strings, `[*|value]` and nested `image-set()` no longer hide rules; the SVG check no longer strips comments, decodes CSS escapes and control characters in URLs, and refuses SMIL that sets `href` and `on…=` after `/`; archives refuse duplicate names and never read a file over its size or compression limit; resolver expansion has a budget; malformed input gives findings instead of exceptions (JSON depth 32, lone surrogates, fonts validated); every scan is linear; the compiled pack no longer carries `checks`, so its hash depends only on the pack and the compiler; loudness weights 5.1 and 7.1 correctly; `flash` counts swings in every one-second window; previews never copy a pack's `hex` string; token files merge before flattening, so a group's `$type` carries across files; hsl hues wrap; an sRGB `hex` that disagrees with its components is a `schema` error — _by claude_, veto open
- **2026-12-18** · approval · compiler gate approved (Phase 2 exit, sitting-queue row 63) — owner, in the coordinating session
- **2026-12-18** · decision · Phase 3 runs on `feat/phase-3-spike`. Spike code lives in `spike/`, outside `tsc` and never shipped: a throwaway web receiver (`spike/receiver-web/`: the R2 format, spec and hash checks, variant, overlay, app profile, atomic apply), spike app profiles (`spike/profiles/`) with three extensions the 0.1 schema lacks (`contextSelectors`, `target|part` targets, a `channels` derivation; listed as gaps), and each app's glue, scripts and results; `npm run spike-test` checks the receiver against the compiler. Lab: `lab.env` (web image), `lab.qt.env` and `lab.kotlin.env`, pool `VMDisks`, guests `lab-icetheme-main`, `-qt` and `-kotlin`, at most two at once beside the IceFin session's guest. Apps reach the guests as `git archive` of their `origin/main` (submodules archived at the commits `main` records), so no app repository or checkout is touched — _by claude_, veto open
- **2026-12-18** · note · Phase 0's lab baselines, measured before the spike in icetheme's own guests (8 vCPUs, software rendering, Xvfb). IceFin Player's theme load time: the token sheet lands 19–28 ms after a live switch (median of 7 per theme), and 342 ms for Media Center and 378 ms for Tide, which reload the page. IceBreaker's warm start time (median of 8): window 1,639 ms, first frame 1,878 ms, first screen 2,666 ms; cold: 1,889, 2,152 and 2,935 ms. Method and raw data in `spike/README.md` and `spike/baselines/`
- **2026-12-18** · decision · Spike choices. The kotlin guest has 16 GB, because IceBreaker's Kotlin daemon asks for 8 GB. IceRom runs against RomM 5.4.1 to match its front end, started by the lab's `servers/romm/up.sh` in the web guest. IceFin Player runs against the `jf1011` server only. The IceBreaker glue fills colour only (Material, `LocalLauncherTheme`, `LocalArgosyTheme`). The baselines are measured from outside the apps (CDP, X events), so the unmodified builds are what is timed — _by claude_, veto open
- **2026-12-18** · note · Phase 3's exit test is met: Glacier applies in IceRom, IceFin Player's web layer and IceBreaker, each with a fit report, and `spike/GAPS.md` lists 17 gaps with options and a recommendation each. How each gap is resolved is the owner's decision (the Phase 3 gate), which leads to spec 0.2
- **2026-12-24** · decision · Phase 3 gate decided by the owner (sitting-queue row 64), each gap as `spike/GAPS.md` lists it. **Option (a) as written:** G3, G4, G6, G7, G8, G9, G10, G11, G15, G16 and G17 — _why:_ Phase 3 gate; owner's brief of 24–25 Dec (`plan/sessions/start-2026-12-25-icetheme-receiver.md`)
- **2026-12-24** · decision · **G1, IceFin Player's themes:** option (a), with changes. The theme thread converts them **one at a time**, never as a batch, and until a theme is converted the fit report says "adapted: partial" over it. For 1.0, one converted theme per receiver is enough proof: IceRom's default pack (web), Plaza (QML and WebEngine) and IceBreaker's default pack (Compose). The rest carry on piecemeal and hold up no release. The Phase 6 exit test and the 1.0 release criteria change to match — _why:_ owner, Phase 3 gate
- **2026-12-24** · decision · **G2 and G14, IceBreaker's fixed colours:** option (a), with changes. The `ColorTokens` reads and the white-on-accent text move onto the theme only **after IceBreaker's v3.5.0 upstream merge lands**. This does not hold up IceTheme 1.0. The change stays small and in one place where possible, because every upstream merge carries it. IceRom's half of G14 (a text-on-brand variable) isn't tied to that merge — _why:_ owner, Phase 3 gate
- **2026-12-24** · decision · **G5, high contrast:** follow the system's contrast setting where the platform has one, and keep IceRom's separate high-contrast pack until the apps have their own switch. Each receiver records, from the platform's own documentation, whether such a setting can be read, Steam Game Mode included; nothing is assumed — _why:_ owner, Phase 3 gate
- **2026-12-24** · decision · **G12, saved preferences:** add the "theme default" state and make it the default. On upgrade, a stored value equal to the old default becomes "theme default"; any other stored value is kept. With no pack applied, nothing may look different — _why:_ owner, Phase 3 gate
- **2026-12-24** · decision · **G13, missing artwork:** neutral, role-coloured art replaces an app's brand art for backgrounds and sign-in art. **The app's logo always stays**, unless the pack supplies its own — _why:_ owner, Phase 3 gate
- **2026-12-24** · decision · **G15's severity:** a pack that fails a declared contrast pair gets a warning while it is being written, and an error when it is submitted, published or built in, as `preview-layout` works — _why:_ the coordinating session's call, which the brief delegated to it; owner's veto open
- **2026-12-24** · decision · **Timetable.** Work starts now, not on 4 January. Two threads share this repository, as an exception to one session per repository for this work only: the receiver thread (`feat/receivers`: `spec/`, the compiler, the checker, the receivers and the conformance suite) and the theme thread (`feat/themes`, its own worktree: the converters, `packs/` and the app profiles). This replaces the earlier proposal of three receivers built side by side. The web app's own session is still not approved; Phase 5 stays in the receiver thread, interleaved — _why:_ owner, 24 Dec; rules of 24 Dec
- **2026-12-24** · decision · **IceSuite's apps wait for the refinement pass.** IceTheme 1.0 goes through the suite's refinement pass R1 with the other foundational projects before IceFin Player, IceBreaker or IceRom build on it. The Phase 6 test builds still go ahead, because they test IceTheme and ship nothing. Tick-Tock, not an IceSuite project, may start once the receivers gate passes, with a short integration note naming the format version it may rely on, given to the owner; any later breaking change is announced before it is made — _why:_ owner, 24 Dec
- **2026-12-24** · decision · The web app stays in 1.0. If time gets tight, moving it to 1.1 is parked in the sitting queue for the owner. The target for 1.0 is around 13 January, a forecast rather than a promise, and no test is cut to hit it — _why:_ owner, 24 Dec; rules of 24 Dec (readiness gates, not dates)
- **2026-12-24** · decision · **The loop.** Discoveries go in `docs/exchange/LOG.md`, one numbered row each, appended by the thread that makes them on its own branch. Each is a receiver fault (fixed), a format gap (the format is extended) or an app limit (goes in that app's profile and to the coordinating session). Nothing is added that only makes one theme work. Every change gets a conformance test that fails without it first, every converted theme is checked again after each change, and the changes from one theme are batched into one numbered handover. Additions go ahead on the receiver thread's recommendation; anything that breaks a converted theme or the approved format is parked for the owner. Improvements that aren't defects go in `docs/REFINEMENTS.md` — _why:_ owner's brief, 24–25 Dec
- **2026-12-31** · action · Row 64 recorded as decided and `main` (f5b562f, the spike included) pushed to `https://github.com/Stealthx3/icetheme` by the coordinating session after a clean PII scan of files, history and screenshots. From now on work goes up as branches and pull requests to the coordinating session, which reviews and merges; no pushes to `main`, tags, releases, publishing or branch deletions from here — _why:_ the owner's "Proceed with icetheme" (31 Dec), relayed by the coordinating session
- **2026-12-31** · decision · GitHub CI runs the compiler, spec and conformance tests, with every action pinned by its full commit SHA, as its own small pull request. devkit is pinned at 1.3.2 in `.icesuite.json`, and the PII Redaction Standard's copy moves to v1.2. The PII history scan's one hit, the section number `3.2.2.3` in 492a5ab, is a false positive and gets an allowance — _why:_ the coordinating session's brief, 31 Dec
- **2026-12-31** · decision · GitHub CI: `.github/workflows/test.yml` runs `npm ci`, `npm test`, `npm run validate` and `npm run spike-test` on Node 22 and 24 (ubuntu-24.04) for every push and pull request. Actions are pinned by full commit SHA (`actions/checkout` v7.0.1, `actions/setup-node` v7.2.0), the token is read-only and checkout keeps no credentials. The conformance suite joins it when it lands — _by claude_, on the coordinating session's brief; veto open
- **2026-12-31** · decision · Spec 0.2 lands in parts, one pull request each. Part 1 covers app profiles and fit reports:
  - target objects `{name, part, format}` with formats `value`, `rgb-channels` and `rgb-channels-comma`;
  - `readsPrefix`, false by default, so a role with no target counts as not drawn;
  - `contexts` per modifier, with source `app`, `platform`, `preference` or `fixed`, web `values` (`condition` or `media`) and `web.scopes` templates using `&` and `{modifier}`;
  - `pins`, `keepAppValues`, `fixedPairs` (min 4.5 by default) and `partial`;
  - fit-report kinds `context` and `region`, plus a `findings` array;
  - checker rule `contrast-app`, run by `icetheme fit` because it needs a profile;
  - `icetheme profile-check` with JSON or plain-text catalogs;
  - `fit` refusing an invalid profile with exit status 2;
  - `$comment` allowed in profiles;
  - the IceRom example rewritten and checked against IceRom 5.4.1's names (`test/fixtures/catalog.icerom.txt`, which adds the cover and Vuetify variables its compiler writes).

  Every addition is optional, so 0.1 profiles stay valid. The spec version string stays `0.1.0-draft` until the compiled pack or the receiver standard changes in a later part, so existing packs need no edit — _by claude_, veto open
- **2026-12-31** · decision · Review of #3 (spec 0.2 part 1) by an independent reviewer. Rulings 4–10 are the coordinating session's; the owner's veto is open.
  - **Ruling 4:** the web receiver always writes an unconditional default block (each `{name}` expanding to every value the profile lists for that modifier), and context blocks override it; `forced-colors: active` selects high contrast beside `prefers-contrast: more`.
  - **Ruling 5:** every string that reaches CSS is restricted by pattern in the profile and compiled-pack schemas (target names, aliases, context names, `condition`, `media` with five listed features, `scopes`, pin `selector`, compiled modifier names and contexts).
  - **Ruling 6:** precedence is kept values, then pins, then contexts, then the default block, and a target is written by one entry only (aliases included).
  - **Ruling 7:** scopes must tell apart every page-selected modifier's contexts.
  - **Ruling 8:** fixed pairs need `layer` (`role-on-top`, `fixed-on-top`).
  - **Ruling 9:** `partial` entries take `when` (`layout` or `option`).
  - **Ruling 10:** `part` on a shadow list takes its first layer.

  The blocking fixes, by claude:
  - `when` resolves through R4.1's fallback over the contexts the app can select;
  - aliases, pin targets, kept values, roles in fallbacks and derivations, and context values are all checked;
  - `platform` settings come from a new vocabulary list, `platformSettings`, which records what each receiver can read (from the same documentation as receiver standard §5);
  - a web `app` or `platform` context needs `values`, and a web pin needs a selector;
  - kept values count in role coverage;
  - a pack preference whose modifier the app picks itself follows that context instead of being declined.

  The example's login pin gets the selector `.r-v2-auth` (IceRom's sign-in layout root, `frontend/src/v2/layouts/AuthLayout.vue`), and it gains an `input` context with its focus-ring width kept. Profiles that write a target twice, which 0.1 allowed, are now invalid (the full list of 0.1 breaks is in the second review's entry below) — _why:_ the coordinating session's review of #3, 31 Dec
- **2026-12-31** · decision · **One fresh branch from `main` per pull request** for both threads, squash-merged by the coordinating session. This adjusts the owner's 24 Dec wording, which named the long-lived branches `feat/receivers` and `feat/themes`. The plan, the usage plan and the exchange log now say "a fresh branch from main per PR"; the owner's entry above keeps the owner's words — _why:_ the coordinating session's adjustment, 31 Dec; owner's veto open
- **2026-12-31** · approval · The owner approved both CLAUDE.md lines: the two IceTheme threads as the exception to one session per repository, and "Public at `Stealthx3/icetheme`: one fresh branch from `main` per pull request…". Approved in the coordinating session ("Yes, both claude.md changes."), which made the edit as #6 (f5ff467) — owner
- **2026-12-31** · decision · Second review of #3:
  - **Fixed contexts:** a `fixed` context selects only its value; the pack's default is no longer added.
  - **Aliases:** a role reached only through an alias counts as drawn.
  - **Shadow lists:** a target taking one part of a shadow list reports "first of N layers".
  - **`against`:** alpha is refused with a clear message.
  - **Strings:** scopes and pin selectors need balanced brackets and quotes. Media queries are comma-free, and a list of queries stands for OR, with each modifier's media nested.
  - **Scopes:** may be `{template, for}`, following only some modifiers. IceRom's Vuetify scope follows `scheme` and `preset` with no `&`, since RomM's v1 interface has no `.r-v2-dark` class.
  - **Write order and specificity** for the web: the default block, then variants from fewer non-default contexts to more (ties in the pack's modifier order), then pins. Every variant selector is at least as specific as the default block's selector from the same scope. `src/webplan.ts` plans it and the tests check it.
  - **Platform list:**
    - entries gain `selects` (the contexts a setting can choose) and cited `sources`;
    - the Qt accessor is `QStyleHints::accessibility()`;
    - Qt's Linux source is no longer claimed, since Qt doesn't document it;
    - Qt 6.12's `motionPreference` makes reduced motion conditional for QML;
    - Qt WebEngine gets its own `undocumented` entry.
  - **Resolver contexts** share the compiled pack's pattern.
  - **Breaking against 0.1, the full list:** a target written twice; target names outside the pattern; `aliases` on QML or Compose; aliases to non-role names; unknown roles in `derive` or `fallback`.

  — _why:_ the coordinating session's second review, 31 Dec; additions a–c are the coordinating session's calls, owner's veto open
- **2026-12-31** · decision · Spec 0.2, part 2: the receiver standard and fonts.
  - **R2.** Step 1 is met by schema validation or by the receiver's own structural check, as long as it refuses every malformed-pack case in the conformance suite (G10). The receiver's host process may carry out steps 1 and 2 and hand over checked bytes through a channel the pack can't write to. A web receiver with no such host carries its own SHA-256 (G9).
  - **R4.** User preferences a pack can also set get a "theme default" state, made the default; the upgrade rule is the owner's (G12).
  - **R5.** Empty art slots follow their fallback slot, then the app's neutral art where its profile lists the slot in `neutralArt`, then its own art; `brand.logo` and `brand.mark` never take neutral art (G13).
  - **§5, platform settings.** Receivers declare the settings they read in `platformSettings`. The table of what each platform documents, checked on 31 Dec against W3C, Qt, xdg-desktop-portal, Oracle, Android, gamescope and Microsoft docs (G5), says:
    - the web reads `prefers-contrast`;
    - Qt has a contrast API only from 6.10, not on Debian 13's 6.8;
    - the desktop portal's `contrast` key is readable where the desktop implements it;
    - Qt WebEngine, Compose Desktop on Linux and Steam Deck Game Mode document nothing.
  - **Fonts.** Rule `font-files` warns in every state (G16). Receiver declarations gain `systemFonts` (the compose example is `false`), and the fit report adapts typography there.
  - **Versions.** The compiler now writes spec `0.2.0-draft` and reads packs (`theme.json` pattern `0.1.x` or `0.2.x`) and compiled packs written for 0.1 or 0.2, since 0.2 only adds. The example receivers declare `["0.1", "0.2"]`. The hostile `spec-version` sample moves from `0.2.0` to `9.0.0`.
  - **Exit test.** It allows Glacier's one `font-files` warning, which is exchange log row 1 for the theme thread; `packs/` is the theme thread's.

  — _by claude_, veto open
- **2026-12-31** · decision · Spec 0.2 part 2, adapted to the rulings on #3:
  - **Platform settings, one source.** A receiver declaration's `platformSettings` keys must be settings in the vocabulary's `platformSettings` that the vocabulary records as readable (`yes` or `conditional`) for that receiver. `npm run validate` checks the examples, so the QML and Compose examples no longer claim `reduced-motion`, which is unchecked there. Fit reports treat a setting the declaration leaves out as not read.
  - **Patterns.** Slot ids in profiles (`slots`, `neutralArt`) and declaration setting names now have patterns.
  - **R4.** It states the precedence and the web receiver's unconditional default block, and requires receivers to refuse or escape strings that would leave their selector or declaration.
  - **§5.** It now renders the vocabulary's list, with each claim's source page cited.
  - **Versions.** A receiver that declares only 0.1 refuses a 0.2 compiled pack under R2, on purpose, and a test holds it.

  — _by claude_, on the coordinating session's review; veto open
- **2026-12-31** · decision · Part 2, brought onto `main` after #3's second review:
  - R4 states the full web write order (the default block, then variants from fewer to more non-default contexts with ties in modifier order, then pins), the specificity rule, `{template, for}` scopes and nested `@media` lists, citing `src/webplan.ts` as the reference plan.
  - §5's Qt rows use `QStyleHints::accessibility()`, drop the Linux claim Qt doesn't document, and add reduced motion: Qt 6.12 `motionPreference`, the web's `prefers-reduced-motion`, and Qt WebEngine undocumented.

  — _by claude_, on the coordinating session's review; veto open
- **2026-12-31** · decision · Review of #7 (spec 0.2 part 2). The coordinating session's rulings, written into the receiver standard as MUST rules; owner's veto open:
  - **Host and page:** a page refuses by default and takes only host-verified bytes, never a refetch; the host does R2 steps 1–3 against the receiver's own `spec` list.
  - **Refuse, don't escape:** a pattern-breaking string refuses the whole pack.
  - **Order:** base, variants, user overrides, pins; the app's kept values are never written.
  - **Pins** fix only the modifiers they name.
  - **An empty `background.app`** falls to `color.background`, then neutral art, never brand art.
  - **Fonts** end at the next shipped family, then the generic one, then the app's font.
  - **Live changes:** contrast and reduced-motion changes are followed while running, with no new report.
  - **Assets:** every asset is hashed at load, a mismatch refuses, and an undecodable asset is declined and reported.
  - **Refusal:** the last good pack is kept across restarts, and the user is told which pack and why.
  - **G12:** the migration runs once, with a stored marker.
  - **Schemas and stamps:** one compiled-pack schema per declared minor (`spec/schema/frozen/` keeps 0.1's), and a compiled pack is stamped with the lowest minor it needs.
  - **Platform settings:** only settings in the vocabulary may be read.
  - **Security:** pack text is plain text (QML `Text.PlainText`); pack fonts are namespaced; the policy gains `receiver` limits (a 4 MiB document, 16 MiB assets checked against `bytes`, 16 Mpx and 8192 px for decoded images).
  - **Wording:** browser claims cite MDN's tables, and an absence in one source is "not documented there".

  The blocking fixes, by claude:
  - **The block plan** covers every selectable context: `fixed` contexts form the base, and the receiver sets `data-ice-<modifier>="<context>"` for contexts with no page condition (pack preference pages, reduced motion, script-read settings).
  - **Assets:** paths are relative and inside the pack only, and sizes are compared with `bytes` and the limit before hashing.
  - **R2 step 1** gets its bar from #5's schema half (strict JSON, typed token values, `verifyCompiledBytes`), brought into this PR.
  - **Platform settings:** a declaration without `platformSettings` reads nothing, and the declaration is threaded through every fit computation.
  - **Slots:** empty slots the app covers are `applied` with `how`.
  - **font-files** reads every variant and `type.*`, with case-insensitive generic names.
  - **Fonts:** `fonts[].licenseFile` (exchange row 2, proposed by the theme thread) is carried as compiled `fonts[].licenseFile`, beside the licence id as `fonts[].license`.

  — _why:_ the coordinating session's review of #7, 31 Dec
- **2026-12-31** · decision · Second reading of #7; owner's veto open:
  - **Every scope gets every variant.** `for` now says only which modifiers' page conditions work at a scope; the rest arrive through the receiver's attribute, renamed `data-ice-context-<modifier>` because a modifier named `pack` or `command` collided. Web scopes start with `:root`, so the attribute has a place.
  - **The user's overrides** repeat every earlier block's selectors and media, rather than relying on a specificity trick.
  - **Reduced motion:** the app's own switch counts beside the system's, wherever the context comes from.
  - **R9:** a stored pack is checked again at every start, with current trust; one that fails gives way to the built-in default.
  - **Stamps:** `fonts[].license` alone never raises a pack to 0.2.
  - **Limit:** all assets of a compiled pack together are at most 128 MiB (by claude: room for the 60 MiB an archive may unpack to, plus its fonts converted for three receivers).
  - **Tighter for source packs too:** the manifest's path rule refuses trailing dots and Windows device names, and `border`, `gradient` and `strokeStyle` tokens need the DTCG shape.

  — _why:_ the coordinating session's second reading of #7, 31 Dec
- **2026-12-31** · decision · Fonts, replacing the "ends at the next shipped family" ruling on #7 for the web (exchange row 12); owner's veto open. The web writes the pack's whole list, then the app's own, since a browser picks a font for each character. QML and Compose must pick one family: a registered pack font, an installed one where they can load it, the generic one, then the app's. Only fonts the receiver registered count as the pack's, and names are compared without case — _why:_ IceRom's list starts with a font that has only flags; found by the theme thread, wording approved by the coordinating session
- **2026-12-31** · decision · Handover H1, spec 0.2 (exchange rows 3, 5–9, 11, 13, 15 and 17), agreed with the theme thread and the coordinating session; owner's veto open:
  - **Contrast (3):** a translucent surface is composited over everything it may lie on and the worst result counts. A translucent backdrop counts over black and over white, since the app's picture or window is behind it (by claude).
  - **Icons (5):** one square picture per slot, `brand.icon` and `brand.icon.touch`; the receiver makes the sizes, and the app's own icon stays when the pack has none.
  - **Browser bar (6):** `meta:theme-color` is the only target that isn't a style. It is set by script, opaque, and follows the active variant.
  - **Gradients (7):** the direction is the app's. Without an `angle` it is CSS's own default, top to bottom, so a plain name on a gradient token keeps its meaning (by claude).
  - **Licences (8):** `licenseFiles`, and rule `license-files`: a warning in a draft, an error once submitted. The licences that need no file are policy data. Glacier, IceRom's default pack and Plaza can't be submitted until they name theirs.
  - **Relative lengths (9):** `em` and `%` ride beside a DTCG-valid `$value`, for the web only. No `emBase`: no app needs it.
  - **Audio (11):** optional for the web receiver, played by the app's own player. A declined or missing sound or music keeps the app's own, on every receiver; the registry said silence for music.
  - **App-computed colours (15):** final values first, then the app's own work, in one switch. `appComputed` lists them; a role one stands in for stays `applied`, with the fact in `how`, unless the pack gives that role itself: then `adapted`. An entry marked `when: "user-override"` is a target too, for IceBreaker's `cs.primaryContainer`. The app computes once per set of values drawn, pins included (rulings of the coordinating session).
  - **Pins:** also written for a scope's own element that is inside the pinned one or is it, as `<scope>:is(<pin>, <pin> *)`, raised by repeating `:root` so no block above beats them; the pinned element itself gets `<scope> :is(<pin>)`, so a pin may name elements at or above the scope's. Building the nested selectors by hand missed several arrangements (ruling of the coordinating session on the review of #15). A later pin wins over an earlier one, so inner pins are listed last. `npm run browser-test` checks the arrangements in a real Chrome, in CI too.
  - **Names in CSS:** `ice-<pack id>__<id>`, dots as `_`. An effect parameter that refers to a token keeps its path in the compiled pack, so it follows the active variant (by claude).
  - **Pins and app tokens (17):** the token follows the active contexts, since following the pinned one would give one value in every mode. A pin fixes contexts, not the user's choices, so the user's overrides are now written after the pins, under their selectors too (ruling of the coordinating session). `contrast-app` pairs gain `screen` and `target` to say where they are drawn (by claude).
  - **Asking again (R9):** only when an item or finding got worse than in the report the user accepted for the same pack hash, receiver and app. Until they answer, the pack stays drawn as long as it passes R2 and R7 (ruling of the coordinating session, replacing "the built-in default is drawn").
  - **App fonts (13):** a profile's `appFonts` names what the app itself supplies.
  - **Kept `checks` as an empty list (by claude):** the review asked to drop the reserved member, but the 0.1 compiler wrote `"checks": []` into every pack, and 0.2 receivers must still load those.
  - **At most 1024 assets (by claude):** the 500 files an archive may hold, plus fonts converted for three receivers and files used twice.

  — _why:_ the first themes converted from the apps showed these gaps; each has a test that fails without it
- **2026-12-31** · decision · The conformance suite's core (brief step 3; G10, G17), rebuilt on spec 0.2 as #7 and H1 left it:
  - **Where it lives:** `spec/conformance/`, generated by `scripts/make-conformance.mjs` from the current compiler (a test keeps the committed copy in step while the suite is a draft), and run by `scripts/conformance.mjs` against any receiver's harness.
  - **The harness protocol, version 1:** JSON lines over stdin and stdout with `hello`, `canonicalize`, `load`, `profile`, `lengths` and `colors`, the last two provisional; later versions add applied values, fit reports and reserved commands. A line ends at a line feed only.
  - **The reference harness** (the compiler's own checks) proves the suite in `npm test` and CI.
  - **Length cases:** relative lengths get a reference function and three cases before 0.2 is frozen, because no code had ever run the rule (asked for by the coordinating session). They are web only; the runner skips them for another receiver and prints why, and a harness can't skip a case itself.
  - **Profile cases:** a receiver that writes a profile's strings into CSS must refuse a bad one itself, so the suite asks it. An app that checks its profile at build time answers with that check.

  — _by claude_, veto open
- **2026-12-31** · decision · Glacier ships DejaVu Sans (Book and Bold, version 2.37, unmodified) under `fonts`, with the fonts' own copyright and licence (name table entries 0, 13 and 14, word for word: Bitstream Vera, DejaVu's public-domain note and the Arev notice) in `assets/fonts/dejavu-license.txt`; `fonts[].license` is `LicenseRef-DejaVu`, since no single SPDX id covers Bitstream Vera and Arev. Bundling the suite's brand font was chosen over a generic family, so Glacier keeps the brand face. The licence file was written fresh, not copied from the suite's `fonts/DejaVu-LICENSE.txt`, which carries Debian packagers' names and addresses. Glacier is now 0.1.1. The compiled pack does not carry the licence yet (exchange row 2, a format gap) — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · "IceRom's default pack" is IceRom's stock look (no themeable pack applied), converted so that applying it changes nothing; the plan's acceptance ("IceRom's test build runs unchanged on IceTheme") reads that way. Its ten built-in packs follow piecemeal. The pack is `packs/icerom-default`, licensed AGPL-3.0-only because it ships RomM's sign-in art, with the AGPL text (`license.txt`) and a notice of the copied files, source and credit (`notice.txt`) beside it; lowercase `.txt` names because the archive rule allows no capitals. It says spec 0.1 until the compiler reads 0.2 (#7). The converter takes each pack's licence as an input and refuses to run without one; every converted pack's art and fonts get the same licence check — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · IceRom's real profile (`profiles/icerom.json`, moving to `icesuite-theme-profiles` in Phase 6) maps one target per role and gives every other variable the built-ins change its own `app.icerom.*` token, so a stock value never depends on a role sharing it. It covers the 57 `--r-` variables any built-in changes, the Vuetify palette and the cover colours. It leaves the 116 nobody changes (layout, spacing, stacking) to the app, and declares no options or layout presets IceRom doesn't implement. The converters live in `src/convert/` with their own command, `icetheme-convert`, and read apps only through `git show` at a pinned commit — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · Plaza is converted as G1 option (a) says: `packs/icefin-plaza` (GPL-2.0-only, with the licence text and a notice naming each file's recipe) carries its colours in light and dark, its sounds and its music, and picks IceFin's own Plaza screens through `app.icefin.layout.plaza`. Light is the pack's default scheme, as it is Plaza's. The approach, the licence and keeping Plaza's own contrast are the coordinating session's rulings — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · Plaza's 213 hard-coded colours become 61 named tokens in a patch kept here (`patches/icefin-player/`, pinned to d7d0fb44, GPL-2.0-only), never applied to IceFin's repository from icetheme. The strengths of shadows and highlights stay in IceFin's stylesheet. `icetheme-convert icefin-patch-check` and a test fail clearly when it stops applying — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · A value the format can't hold exactly is listed as pending, not approximated quietly. Where the app's own theme can keep drawing it, the pack leaves it alone, so nothing changes; only Plaza's card radius (1.1em, written as 1.1rem) isn't exact, until H1 — _by claude_ (theme thread), veto open
- **2026-12-31** · change · Glacier 0.1.2 names its fonts' licence (`licenseFile`, spec 0.2), so a compiled Glacier carries the notices DejaVu Sans requires in every copy. It now says spec 0.2 and compiles to 0.2, which 0.1 receivers refuse; they could not show the notice — _by claude_ (theme thread)
- **2026-12-31** · decision · IceBreaker's default pack (`packs/icebreaker-default`, GPL-3.0-only) carries what IceBreaker draws with default settings, not what its token file says: colours its Kotlin works out are repeated exactly and carried as values, and the profile's fallbacks approximate them for other packs. It ships no fonts, sounds or art; the 15 sounds name no source (coordinator, 31 Dec). Material's own error colours are set too, so that another pack can change them — _by claude_ (theme thread), veto open
- **2026-12-31** · change · IceRom's profile 0.2.0 pins two colours on the sign-in screen instead of five: the card and the text fields. The pin came from the spike unchecked. IceRom fixes text, lines and surfaces there itself, and its menus open outside that screen, so the other three were wrong or did nothing. The text fields' background in light mode is the one known visible change (exchange row 17) — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · IceRom's built-in themes become `packs/icerom-<id>`, two or three per PR, starting with Aurora, Phosphor and Signal for what each teaches. They are drafts until H1 carries their icons, browser-bar colour and gradients. A theme's focus widths by input mode become an `input` modifier, only when the theme sets them — _by claude_ (theme thread), veto open
- **2026-12-31** · decision · Values and names closed before the 0.2 freeze (asked for by the coordinating session's review of #15; the owner's veto is open):
  - `media` follows the file extension, and a shared role keeps its own type, in the compiled schema and the checker.
  - Shared options, layout presets and parameters take only the vocabulary's values. The compiled schema repeats them, so that a receiver's schema check is enough, and `npm run validate` keeps the two equal. An app's own take a number, a boolean or a plain name of at most 64 characters, since Plaza uses `app.icefin.layout.plaza`.
  - A target can say `relative: false`; without it, relative lengths are written, so no profile has to change (by claude).
  - A `condition` takes no pseudo-class, because no profile uses one. A scope follows the same rule and must be well formed: it is part of every selector, so one bad scope would lose every block (the scope is by claude). The five media features the spec already named stay.

  — _why:_ a pack made without our compiler could carry free text or a wrong type to a receiver, and no receiver could tell which lengths a property refuses
- **2026-12-31** · decision · `coverage.roles` keeps its 0.1 meaning, and `coverage.given` says per receiver which shared roles the pack gives itself (asked for by the coordinating session's review of #15).
  - `given` always has an entry for all three receivers, and the schema requires it in a pack stamped 0.2 and refuses it in one stamped 0.1. The compiled pack doesn't record which receivers a pack is for, so nothing could check fewer; a receiver it isn't for sees what the default receiver does.
  - `given` holds the whole list for each receiver, not the differences from `roles`: a role may be missing from a receiver as well as added for it (by claude).
  - It goes only into packs stamped 0.2. 0.1's schema refuses an unknown member, and the field isn't worth locking 0.1 receivers out of a recompiled pack. A fit report on a 0.1 pack says that it can't know (by claude).

  — _why:_ one word per role can't hold several looks and receivers; a role set only for the web was reported as lost on Compose
- **2026-12-31** · decision · The packs move to spec 0.2 (exchange rows 5 to 9, 13, 15, 17 and 20). IceRom's profile 0.3.0 gives the classic screens' text the pack's own text colour unless a pack sets one, so no pack can hide it. The two high-contrast packs carry IceRom's pending fix ahead of IceRom, marked in the converter, their notices and their fixtures, and dropped once IceRom has it. IceBreaker's profile 0.2.0 lists all seven slots it works out from a picked accent, not only `cs.primaryContainer`. Of the lengths the web profiles feed, only IceRom's focus-ring offset takes no `%` (`relative: false`); the rest all end in a `border-radius`. Glacier 0.1.3 ships the CC BY 4.0 text, unmodified — _by claude_ (theme thread, ruling of the coordinating session)
- **2026-12-31** · decision · What the outside review of the conformance suite left open in the spec, settled before the 0.2 freeze (rulings of the coordinating session; the owner's veto is open):
  - **Order of modifiers:** a variant is found by its set of `modifier=context` pairs; ties follow the longest variant key. All packs and profiles here give the same blocks, values and reports as before.
  - **References:** R2 refuses a compiled pack with a name that leads nowhere, and one without a variant for every combination, since the compiler always writes them all. Added by claude for the same reason: overlay keys, an action's animation, fallbacks that go round in a circle, and keys that disagree on the order.
  - **The suite** has its own version, and cases for existing rules may join it under the same spec version. The standard lists what the core covers.
  - **Refusals:** a table of check to rule id. A receiver may name more rules than the expected one.
  - **Names:** one pattern for each kind, and no list of apps in the compiled pack.
  - **Colours:** the components decide; `hex` is never drawn. Outside sRGB, a receiver that draws in sRGB limits each channel after converting, as the compiler does for QML and Compose. One with a wider screen may draw the wider colour, and a browser may use its own mapping. Whole numbers are the nearest of 255, and one step may differ.
  - **Versions:** the stamp is `0.2.0`, and 0.2's schemas get their own `$id`s. A pack that needs nothing from 0.2 keeps `0.1.0-draft`, or 0.1 receivers would refuse it.
  - **After the review of the pull request** (rulings of the same session):
    - caps in the 0.2 schema of 64 modifiers, 1024 effects and 1024 animations. Variants stay at the 64 that 0.1 had, and one modifier has at most 64 contexts, since more could never have their variants (both by claude);
    - `reduced` is followed once; an effect's `fallback` is followed to the first effect the receiver can draw, an animation or `none`, and under reduced motion past every effect, so a moving animation may be a fallback;
    - an effect that lacks a token ends that walk with nothing, in every mode. In low-power mode `heavy` effects are passed over, a `heavy` animation gives way to its `reduced`, and a missing `cost` is light. Too little trust, no `effects` family or the user's own switch all count as "can't draw it", so the `fallback` plays; the report is `adapted` with the rule. No animation or effect may be called `none`;
    - the list of references in R2 is complete. A preference that controls something the pack doesn't have is ignored and reported;
    - an app's id has the shape of a context's name, also inside other names;
    - a failed apply has its own rule, `apply`: a receiver's own failure must not look like a bad pack;
    - the policy and the package are version 0.2.0. The compiler's version is part of every compiled pack, so every hash changes once. Trust is bound to the hash, but no receiver exists yet that could have stored one.
  - **`compiler.version` stays in the hash:** outside it, anyone could change it unnoticed, and each receiver would need a second exception. A version of the output instead is a refinement (`docs/REFINEMENTS.md`, 2).
  - **`relative: false` on an alias** isn't added: listing the variable as an ordinary target of the role does the same, so it would be a second way to say one thing (by claude).

  — _why:_ a Qt or Kotlin receiver could have read each of these differently, and a frozen spec can't settle them later
- **2026-12-31** · decision · How a pack is compared with its app on screen (`docs/themes/screen-comparison.md`, `scripts/screens/`): four pictures per screen, the app, a control that must look different, the pack, and the app again. A pixel differs when a channel is more than 2 of 255 away, and one such pixel fails the screen; no area is left out. Plaza's control blanks IceFin's own values first, since the pack is drawn over screens that already look right and a pack that did nothing would pass. Only a report and one contact sheet per app go into the repository, after someone has looked at every picture — _by claude_ (theme thread, asked for by the coordinating session)
- **2026-12-31** · decision · The conformance suite and its runner after the outside review (rulings of the coordinating session; the owner's veto is open):
  - **Version:** the suite has its own, in `spec/conformance/suite.json` with the SHA-256 of every file. From the freeze on, a test checks the files and the generator only adds cases.
  - **Honest cases:** a refused pack is wrong in one way only. The changed asset keeps its size, and the runner makes the files for the limits at their real size.
  - **Refusals:** one that includes the expected rule id passes. `load` answers `accepted`, since nothing is applied.
  - **The runner** never passes by accident: an empty `--harness` is an error, `hello` is checked, a harness doesn't see which case it has, and a crash fails that case only.
  - **Skips** follow from the receiver, its declared spec, and whether it reads a file system; the runner alone decides them and says why.
  - **`colors` (by claude):** the value case for the order of modifiers needed something every receiver can answer, because Qt is where the order gets lost and `lengths` is web only. The same operation tests that components are drawn. Both are provisional in protocol 1. A colour may be one step off per channel (R4).

  — _why:_ a false pass would be worse than a missing case
- **2026-12-31** · decision · An example pack for the parts of 0.2 no theme uses, `spec/samples/behaviour` (effects with fallbacks, scripted actions, an app's own modifier), written before the freeze as a pack author would. It is a new sample and not part of `full`, which stays the reference 0.1 pack: a token parameter would make that 0.2. Its fit reports are checked against results worked out by hand from the receiver standard, and agree. What was unclear to write is in `docs/themes/behaviour-example.md`; the spec is unchanged — _by claude_ (theme thread, asked for by the coordinating session)
- **2026-12-31** · decision · Motion is the same in every mode (coordinating session, on the example pack's points 1 to 3; the owner may still object). New rule `motion-modes`, an error in every state, because a compiled pack has one place for each animation and effect: refusing now can be relaxed later, the reverse can't. No pack or sample is refused by it. A scripted action now names what the app lacks (point 4). `cost` stays optional in the schema, which can't tell a submitted pack from a draft and is shared with old packs; the checker's message says what to write (point 15). Points 5, 11 to 14, 16 and 18 wait in `docs/REFINEMENTS.md`; 6 to 10 wait until an app uses effects or scripted actions, which are provisional in 0.2 — _by claude_ (theme thread)
- **2026-12-31** · decision · Rows 4 and 6 of `docs/REFINEMENTS.md`, taken up now because no theme has such a modifier yet (coordinating session). The one-line view of an untrusted pack comes from the fit report itself, for a receiver that can do everything, so the two can't disagree. Another app's slots and sounds are left out for the same reason as its modifiers: Plaza has music slots for IceFin Player only — _by claude_ (theme thread)
- **2026-12-31** · decision · An SVG and extension CSS are parsed, and an SVG holds only what the policy lists (coordinating session, after the outside review of icetheme#32; the owner's veto is open). The list grows only for what real drawings need, never for an address or a script. Details _by claude_:
  - **No new dependency:** a strict XML reader (`src/check/xml.ts`) and a CSS tokenizer (`src/check/css-read.ts`) of our own, about 80 and 170 lines. A general XML parser would also read what is refused here (DTDs, other encodings), and none reads a file as both XML and HTML do.
  - **The list** holds what the packs' 280 drawings use and the rest of SVG's shapes, gradients, filters, text and animation. `data-name` is on it because drawing programs write it into most files (165 of 585 in two of the apps' own folders). `<image>`, `<a>`, `<switch>`, `<metadata>` and editors' own names aren't. `<image>` could never pass before either, since only `#id` was allowed.
  - **SVG as an image only:** R7 forbids putting a pack's SVG into the page as markup. No receiver does so today. Its style sheet would reach the whole app, and no list of elements prevents that.
  - **The sanitizing cases** need an operation in the harness protocol (`sanitize`), because a bad file is declined and doesn't refuse the pack. It is provisional, as `lengths` and `colors` are.

  — _why:_ each new pattern left the next gap
- **2026-12-31** · decision · The conformance suite after its review (icetheme#28; rulings of the coordinating session, the owner's veto is open):
  - **`rec2020`:** CSS Color 4 §10.8 says gamma 2.40 in its drafts of 13 April and 17 December 2026, read in the drafts themselves. The code follows it, and R4 names the draft of 17 December for all conversions. All eleven spaces that use the draft's sample code were compared with a version typed from it separately and agree. The suite holds no `rec2020` colour, because a curve that changed this year has no place in answers that can't be corrected; an `a98-rgb` one stands in.
  - **Rule ids:** exactly the right one. `allows` in `expect.json` names an exception with its reason; nine cases have one (the list by claude).
  - **`since`** is written by hand, for vectors too. A test compares it with 0.1's frozen schema and hashes, not with the compiler's checks.
  - **After the freeze:** what joins the suite raises its version, new vectors get a new file, and CI compares the list with the commit before (`scripts/freeze.mjs`), so changing a case and its line together fails.
  - **Protocol 1** gains `receiver` in `lengths` and `colors`, "ignore members you don't know", and the `error` answer.
  - **`files: false`** only from `web`. The runner checks each file against `suite.json` before it asks anything, and shuffles the order.
  - **Strict JSON** also refuses a number too large for a double (by claude): the vector `1e400` needed a rule, and such a pack has no hash anyway.

  — _why:_ after the freeze a wrong answer can only be withdrawn, and a receiver that names every rule or skips a check would have passed
- **2026-12-31** · decision · Effects and scripted actions are provisional in 0.2, until one app uses them (coordinating session, on the example pack's points 6 to 10; the owner's veto is open). Frozen all the same: the schema's caps, R2's references, trust, fallbacks and reduced motion, and that a receiver may decline them. Animations are frozen, with the rule that they are the same in every mode. A receiver says which version it follows with the family version it already declares, which a change to a provisional part raises, so no new field was needed (by claude).

  — _why:_ no app draws or runs them yet, so nobody has tried where an effect shows or how steps follow each other
- **2026-12-31** · decision · After the review of icetheme#35 (coordinating session; the owner's veto is open):
  - **A provisional family is drawn only in the version the pack uses.** For any other, higher or lower, a receiver applies the fallback, because the same name may mean something else there. _By claude:_ "one the receiver implements" became "the version the receiver declares", since a declaration holds one version for each family and a fit report can only be judged against that.
  - **Every number becomes the nearest double:** one too small becomes 0, and one that would round to infinity refuses the pack.
  - **An overlay may lack a colour,** and the receiver converts it itself.
  - **`spec-unsupported` is asked only from 0.2 on,** because 0.1's standard names no rule ids and stays as it is.
  - **The runner needs Linux or macOS.** A case whose files can't be written fails instead of ending the run.
- **2026-12-31** · decision · After the review of icetheme#36 (coordinating session; the owner's veto is open):
  - **Whatever has two readings is declined,** whichever one the standard takes. Browsers count every character beyond ASCII to a name and may know no unicode range, so a check that follows CSS Syntax Level 3 alone let an outside address through.
  - **Extension CSS** must be balanced and closed, may not hold `</style`, and is loaded as a sheet of its own. Both, since either alone leaves a gap when a receiver forgets the other.
  - **Pictures** must start as their type says (R7).
  - **Headers** for a pack's files served over HTTP are a MUST, with a check in a browser in CI, since the suite can't see headers. A content security policy on the app's own page is a SHOULD, because not every app can have one.
  - **A second CSS tokenizer** as a development dependency: `@csstools/css-tokenizer` 4.0.3 (MIT, no dependencies of its own). A fixed seed in CI, a longer run by hand.
  - **No limit on a selector's length inside an SVG,** because drawing programs list many classes in one rule.

  — _why:_ refusing what is unclear can be relaxed later, and a gap can't be taken back
- **2026-12-31** · decision · After the second review of icetheme#36 (coordinating session; the owner's veto is open):
  - **The list of functions is turned round.** A string in a function counts as an address unless the policy lists that function as harmless. The list of functions that take addresses had missed `-moz-image-rect()`. _By claude:_ the same holds for `var()` in such a function, since the address can stand in a custom property.
  - **R7 says which attributes are read as CSS,** so that two receivers that follow it agree.
  - **Headers:** also for a scheme of the app's own. A `blob:` address only for a file that passed the check, and then the page needs a policy. A declined file isn't served.
  - **Chrome with style sheets that passed,** to see that nothing is asked for, comes later (`docs/REFINEMENTS.md`, row 14).

  — _why:_ a list of what is harmless fails on the safe side when a browser adds something
- **2026-12-31** · decision · What an SVG may ask of people and renderers, before the freeze (coordinating session, on icetheme#36; the owner's veto is open):
  - **Flashing:** count what one animation can do at most, refuse more than three flashes a second, and refuse what can't be worked out. No analysis of the picture. _By claude:_ every property counts, since a colour or a move can flash as well as an opacity; what plays on one element adds up; `<animateMotion>` and `<mpath>` leave the list.
  - **References:** the ruling was that a `<use>` may not lead to another, with a limit on elements. _By claude:_ one number does both, the elements drawn once every reference is followed (`svg.maxDrawn`, 10,000). Masks, patterns, clips and markers multiply in the same way, so a rule for `<use>` alone would have left the gap open.
  - **Extension CSS** gets the same count. Times written as `var()` or `calc()` are declined in animations and transitions only.
  - **Extension CSS never touches the app's own animations.** _(Replaced the same day: it has no animations at all, see the reviews of icetheme#37 below.)_ Only whole animations with keyframes of the same sheet, and names of keyframes start with the pack's id. _By claude,_ on how:
    - The prefix is `pack-<pack id>__`. The id alone wouldn't do: a pack with the id `fade` could take the app's `fade-in`, and an app can't know every id. `ice-` is what the receiver writes for the pack's own animations, and a sheet could have replaced those.
    - Every `animation-…` property can make a calm animation flash, except the play state, the fill mode and the composition. The `transition-…` properties and `all` can't.
    - A name may stand in one sheet of a pack only, or a second sheet could replace calm keyframes that the first one runs fast.
    - The app keeps its side: names without the two prefixes, and what repeats is written whole and without variables.
  - **Many elements that flash in turn** aren't caught (`docs/REFINEMENTS.md`, row 12). A rule that adds them all up would refuse calm pictures, and an honest gap is better.
  - **SVG as an image only** (R7) stays.

  — _why:_ flashing can cause seizures, so the check errs on the safe side
- **2026-12-31** · decision · After the three reviews of icetheme#37 (coordinating session; the owner's veto is open):
  - **Extension CSS has no animations in 0.2,** at any trust level: no `@keyframes`, and `animation` only to end one. An SVG that a sheet names must stand still. Three rounds of review each found new ways round the count, because nobody sees in a sheet which element stands inside which. Allowing animations there comes with 0.3 at the earliest, since the standard itself (R7) tells every receiver to decline them, and not only the policy's list (corrected on 31 Dec; this said a patch of the policy could do it). This replaces the earlier rules on names, on whole animations and on what adds up in a sheet. No pack ships extension CSS, and a pack's own animations are data. _By claude:_ `animation: inherit` and `all: inherit` are declined too, since they copy an animation. `all: revert-layer` is declined as well: it could undo what the app sets for reduced motion.
  - **Transitions stay,** and may hold `var()` and `calc()`: a time may stand there as a number anyway, and themes are written with their own duration tokens. What the app puts into its variables stays the app's part. A value with more than one full turn is declined, and so are `linear()` everywhere and `offset-distance`. _By claude:_ the angles of one value add up, and `offset` is declined with it, since it can hold a distance; `linear()` is declined in an SVG too.
  - **Flashes in an SVG add up** along an element, everything around it and what it draws, CSS and SMIL together. A long finite repeat counts like an endless one. _By claude:_ everything inside one filter or gradient adds up too, since it plays on one spot.
  - **Angles** count one swing for each half turn begun, a turn in space for each quarter, and `seed` may not be animated. _By claude:_ an angle in `calc()` or another function can't be worked out, so it is declined in a file with keyframes. In a custom property of extension CSS the largest angle decides, unless a turning function stands in it. A transition in an SVG no longer counts, because nothing in an image starts it again and again.
  - **At most 10,000 angles in the keyframes of one SVG.** A file of 225 kB had used up the check's memory.
  - **Only still pictures:** an animated PNG or WebP is declined. GIF and AVIF were never among a pack's file types. _By claude:_ an asset without `media` passed unchecked, an SVG with a script included; it is checked now as what its name's ending says. An address in extension CSS names only pictures and fonts, since a browser shows an image under any name.
  - **The app's part in R7** became stricter: nothing in a repeating animation and no easing from a variable, and no lone duration, count or direction. The suite can't test that, and the standard says so. It stays although extension CSS has no animations now, and `pack-` stays reserved, so that a later minor can allow them.
  - **References:** `href` of `<pattern>`, what an animation sets, markers at each point, and (1 + markers) × (1 + fills and strokes). In CSS, `d` is `path()` or `none`. Names are read as browsers read them.
  - **A selector means what its last part names,** so `.a:hover{mask:…}` no longer counts for every element. That had refused harmless drawings.
  - **Gaps that stay, by name:** `docs/REFINEMENTS.md`, rows 11, 12 and 15.

  — _why:_ after the freeze a receiver may be built on these rules, and loosening one later is easy where tightening isn't
- **2026-12-31** · decision · How the freeze holds, after its outside review (coordinating session; the owner's veto is open):
  - **What CI compares with:** on a push, what main was before it. Main's own copy of the check runs too, and no run on main is stopped by a newer one. _By claude:_ also every earlier state of main, and what was recorded first counts, so a bad commit that got in stays refused until it is put back. That needs no tags.
  - **The list of apps isn't frozen** (`spec/apps.json`), since a new app was promised to be no spec change. What an app may do is.
  - **The harness protocol and the runner** are held under the suite's version, because they decide what "passed 1.0.0" means. _By claude:_ by their hash, so even a harmless repair of the runner makes 1.0.1. The protocol became a file of its own, `spec/harness-protocol.md`.
  - **The standard's text decides over the reference code.** Only where it can't be meant as it stands does the text change, in a patch with a line for receivers.
  - **Text that must change soon left the standard:** what the suite covers, and what browsers, Qt and Android document. _By claude:_ the vocabulary's `platformSettings` stays frozen, because a declaration is checked against it, and is corrected in a patch.
  - **0.3 starts with an exact copy** of 0.2, compared with the newest recorded 0.2. **0.2 can be patched until 0.3.0 is recorded,** since packs and apps live on 0.2 while 0.3 is written, and a hole in its policy must be closable. _By claude:_ the copy (`spec/frozen/0.2/`) holds all of 0.2 with its policy, not only the schemas. A patch is made and recorded there, and recording 0.3.0 closes it for the policy too.
  - **A reader sees 0.2.1** in the third line of the standard, and nothing can be recorded that this line doesn't name. The check compares the two itself, so a record written by hand is held to it too.
  - **More kinds of mistakes** have their correction written down: a policy limit too tight, an outside standard that changes, provisional parts, the runner or the protocol, new apps. `docs/spec/README.md` has the table.
  - **What the second review found** (four ways past the check, and a main that stayed red), ruled by the coordinating session:
    - A draft of the suite or of the policy never switches off the comparison with what was recorded, and comes only with the next minor. Every name in the record is a finished version, and each minor gets one new version at a time, the newest.
    - **The check runs right after `setup-node`,** before `npm ci` and the tests, since those belong to the change. A test holds that order.
    - **An earlier state of main counts only if it was right.** Putting a mistake back makes main green again. _By claude:_ every state is judged by the same function as the files at hand, and so is each commit of a push. That is why a version recorded in one commit and changed in the next is red in that push already.
    - **The old cases stay on disk as they are, during a draft too.** The runner and the protocol may change in one; the finished suite version records them.
    - **The receiver's declaration names the suite it passed** (`suite`, optional), because the standard asks for it and a new member after the freeze would be 0.3. _By claude:_ it takes no draft version.
    - _By claude:_ **one file or one check of a case can be withdrawn,** since a case holds up to dozens of files and one wrong one took the others with it. That changes the runner, which is free only before the freeze.
    - **A third, pinned copy of the check runs in CI,** from a commit that the workflow names. Two changes in a row got past the other two: one that weakens the script, by accident or not, and one that uses it. The pull request that freezes 0.2 sets the pin, and CI is red while a version is recorded without one. Whoever loosens a rule moves it. There is no list of records that may be dropped: a recorded version never changes, and a wrong 0.2.1 is corrected by 0.2.2.
    - **A file without an object in it** (`null`) is broken like one that is no JSON, and the check names a broken state too. **A push that moves main's earlier commits off its line of first parents** is red, with the way out in the message.
    - **Known and left:** a change to `.gitattributes` needs the reviewer's eye, like the workflow file. The reference code can't judge 0.2 packs by the copy of 0.2 yet; it has to before 0.3 starts (refinement 17).

  — _why:_ a check that a second commit or a changed script gets round holds nothing, and a promise that can't be kept is found out by the first correction
- **2026-12-31** · decision · IceFin's other themes are converted now, Almanac first, one pull request each, from a pinned commit (coordinating session). Each theme's hard-coded colours are named in a table, `src/convert/icefin-colours/<theme>.json`, not in the converter's code; contrast is fixed in IceFin and the pack converted again
  - **By claude:** a hard-coded colour becomes one of the theme's own only if it is that colour in every mode; otherwise it gets a new name with the theme's prefix. What a theme leaves out takes IceFin's own default, not the profile's fallback — _why:_ both keep the look unchanged
- **2026-12-31** · action · The freeze's three questions stand in `docs/spec/FREEZE-0.2.md`, each with a recommendation, what a yes and a no mean, and what can't be undone (receivers; reviewed by the coordinating session). Nothing is frozen before the owner answers them and `main` is protected
- **2026-12-31** · decision · **Three things the last review before the freeze found** (coordinating session; the owner's veto is open). They hold whatever the owner answers to question 3
  - **A rule marked 0.2 binds a receiver of 0.2 for every pack it loads,** whatever minor the pack is stamped with (§2) — _why:_ a pack that needs nothing new is stamped 0.1, so a receiver could skip half of the safety rules for most packs and still pass the suite. One case is stamped 0.1 now
  - **Withdrawn trust takes effect at once** (R9), and nothing from the higher level is kept — _why:_ trust was only looked at when a pack loads and at every start. The suite can't see it: the protocol has no operation for it
  - **Rule `trust` warns for submitted and published packs, and is an error only for built-in ones** — _why:_ a receiver leaves out what isn't allowed and loads the rest, so the checker shouldn't refuse the whole pack. The compiled pack is the same at every trust level
- **2026-12-31** · decision · **Style sheets that nobody can judge need a person's yes** (owner, the answer to questions 2 and 3 of the freeze). The owner asked for a sanity check in place of a ban: the application asks for consent and warns, for animations in a style sheet and for a stranger's style sheet alike. We had recommended to leave both out. The freeze waits for this change
  - **By the coordinating session, the owner's veto is open:**
    - Nobody can allow an animation that is plainly too fast. It counts only what one rule and its `@keyframes` say for certain, each animation alone; the rest is asked about.
    - In an app that several people share, each person decides for their own view, unless an administrator switches it off. An administrator never says yes to animations for others.
    - When trust is withdrawn, the app drops the `style-sheet` answers for that pack too.
    - Pictures that can't be judged (an SVG whose speed can't be worked out, an animated PNG or WebP) stay refused until 0.3.
    - The question about animations also comes for themes that an administrator trusts, and nobody answers it for others. The owner had spoken of untrusted animations; trust doesn't make flashing safe.
    - A transition of more than a second needs the `motion` answer too, and so does a time there that the check can't read. A long time in the pack's own tokens counts as well: then every sheet waits whose transitions or custom properties take a variable. What is left, up to a second of flicker, stands openly in R7 and on the freeze page.
    - The receiver itself forgets the `style-sheet` answer when trust is withdrawn, and every answer when another person takes over.
    - Still patterns get no check in 0.2. The standard names them as a gap and forbids calling a pack safe for people with photosensitive epilepsy because it passed.
  - **By claude:**
    - Whole sheets, never cut ones: cutting would put new code between the check and what is drawn. An author puts animations into a sheet of their own.
    - The fit report says what waits and never what was answered, since a report belongs to an app and an answer to a person. A sheet that waits is `declined` there with rule `consent`, and a list of its own in `src/sanitize.ts`, because a declined file must not be served and one that waits may be.
    - Four reasons (`untrusted`, `animation`, `moving-picture`, `fast-change`) instead of the design's six: no animation's speed is ever known, and one of the app's that a sheet plays is an animation like any other.
    - For colours the smallest step that counts is 0.1 of relative luminance, as for opacity, so equal colours never count and nor do nearly equal ones. The darker end must also be below 0.80, as WCAG has it.
    - Keyframes whose name stands twice aren't counted, since counting each of them took up to 46 seconds. Of one sheet's animations, 200 are counted; the rest still needs `motion`.
    - In a custom property, maths with a variable in it counts as a time that can't be read, even where it means a length: nothing in a sheet says which it is. An author writes such maths where it is used.
  — _why:_ three reviews in a row found new ways round the count of flashes in a style sheet. A question needs no complete count: a new way round it ends there and not at a gap. It changes the ruling of 31 December that extension CSS has no animations in 0.2
- **2026-12-31** · decision · Arcade, Baseline, Harbor, Mosaic and Orbit in one pull request, one commit each; Lumen after IceFin's R1; Baseline's colours in a script are listed for R1 and get no mechanism of their own (coordinating session)
  - **By claude:** the grounds these themes draw text on fall back to the pack's own colours in IceFin's profile, so any pack stays readable on their screens; coloured tiles keep the theme's own colour, together with the text on them
- **2027-01-01** · decision · **The web receiver starts with its core**, while the freeze of 0.2 waits for the owner: loading, checking, variables, the two answers and the switch. No dependency, no question of its own, nothing published. IceRom's connection comes after it, as a piece of its own (coordinating session)
  - **By claude:**
    - Its checks of a pack (JSON, schema, hashes, limits, references) are written anew and held against the compiler's by tests, so the suite doesn't test one code twice. The reading of CSS and SVG is shared: it was reviewed many times, and a second one would be a second place for a gap.
    - A small schema checker of its own in place of `ajv`: a hundred lines against a package that makes code from text, which a strict page policy forbids.
    - Trust, answers and contexts are read in the moment the page changes and never before. Nothing waits between that reading and the switch.
    - A picture over the pixel limit, or whose header gives no size, is left out and the pack applies (R2, decoding). The harness answers `sanitize` by R7 alone, as the protocol says, since the suite's pictures are only headers.
    - When the page fails while a yes is taken back, the sheet is emptied anyway and the app gets the error.
  — _why:_ a receiver written before the freeze shows whether a rule can be followed while it can still be changed
- **2027-01-01** · decision · **R8 says what it can hold for style sheets, and the app must have a way to switch them off** (coordinating session; the owner's veto is open). It goes in before the freeze, as a change of its own
  - The standard had promised that no pack's sheet ever hides or covers a reserved command. No web page can keep that, since it can't read its own pixels, and the question for `style-sheet` (R7) tells people the opposite.
  - **A check finds the plain cases:** at the switch and after every change of the page. If a sheet broke a command, all of the pack's sheets go, and stay out for that hash until someone asks for them anew.
  - **The way out is the real protection:** on every kind of input the app supports, at every trust level, and told to each person before the first sheet is used. A key alone isn't enough: a phone has none.
  - **On the web it should be a visible control** that no sheet can reach. That is a recommendation, and the duty stays on the effect, because other kinds of app do it differently.
  - **The policy claims only what something checks.** `css.strict.reservedHide` said that no rule may hide a command, which nothing checked. It is `css.strict.reserved` now and names the one thing that is refused. The checker's rule `reserved` says so too.
  - **After its review** (coordinating session, the owner's veto is open):
    - The exemptions hold only for a pack that ships inside the app and was tested with it, never for a signature alone. Such a pack's sheet may come in without a marked element and without `@scope`, and the app may leave the telling out, but not the way itself. Otherwise IceRom's high-contrast themes would lose the edges of buttons and fields on the sign-in page, which has no reserved command.
    - QML components and shaders stand on the side of the style sheets: the way out covers them too.
    - That the sheets are off is a note of its own, for one hash and person. Only a call that the user asked for lifts it, never an answer. It is never "worse" (R9).
    - Transitions and animations are off while the receiver looks, and it looks once more after a second. An element that the app plainly put away doesn't count. For others the receiver may skip the second look, since looking twice may flicker or cost too much; the prototype measures it.
    - A declaration or a `;` outside every rule is declined: it means nothing in a sheet of its own and counts inside `@scope`, so an animation that nobody can allow got past the count.
    - A page that a sheet makes too slow can't be prevented. The standard says so, and an app should start without the sheets after a start that never got as far as the first check.
    - The checker sets no rule for the names of fonts: that would end accidents only, since a stranger's sheet can disguise a button anyway. R7 no longer says that a pack can never replace the app's font.
  - **By claude:**
    - The sheet goes into `@scope` with the app's content as its root, which is the one exception to R7's "never wrapped in a rule". Without it a sheet hides the whole page, the control included; tried in Chrome and Firefox (`scripts/browser-off-switch.mjs`).
    - Rules for `html`, `body` and `:root` do nothing there, so authors write `:scope` and `:is(html.light *)`. No pack in this repository has a style sheet. IceRom's two high-contrast themes get one with its version 2.0.6, which isn't released; its first selector is written for both readings.
    - A modal dialog stands beside the app's content, not inside it, and the scope leaves out the `<dialog>` itself. Otherwise a sheet hides the dialog with what is around it, and the control, which has to be in the dialog then.
    - A pack whose values alone break a command may be refused, with rule `reserved`.
    - The control's look stands in its own `style`, all `!important`, instead of in its shadow tree. Its `view-transition-name` has to belong to the page, and a shadow tree's `all: initial !important` would remove one that the page gives it.
    - The control's label is real text in a generic font. In both browsers a sheet could replace neither `sans-serif` nor `system-ui`, but it could replace a named font, and in Chrome the default one.
    - The look after a second is made with animations on, or one that hides a command would never be seen.
  — _why:_ a promise that can't be kept is found out by the first receiver, and after the freeze a new duty on apps would have to wait for 0.3
- **2027-01-01** · decision · **Nine gaps in the rules that the first web receiver showed are closed before the freeze** (coordinating session, in the words of the web receiver's review; the owner's veto is open)
  - **Declined files (R7, R2):** a page that checks the files itself refuses a pack with one missing, so its host serves a declined file too, as `application/octet-stream`.
  - **Files that can't be decoded (R9, R2)** are always left out. They never make a receiver keep the last pack.
  - **The attribute for a context (R4)** has dots as `_`, not as dashes: `app.icetome.reader-x` and `app.icetome-reader.x` would have shared one. Attributes of shared modifiers stay as they are.
  - **Two contexts of one modifier at once (R4):** the last in the pack's list counts.
  - **The app's own font list (R5)** may stand in the profile, beside each target (`ownFonts`). Without it the receiver reads it on the root element before the first pack, as it did. The profile's member couldn't come after the freeze; a way for the app to pass the list to the receiver can.
  - **Addresses in a sheet (R7):** a page that checks the files itself points them at the bytes it checked, and its policy allows `blob:`.
  - **One byte-order mark (R7)** is dropped, never a second, so the check and the page read the same text.
  - **A missing `media` (R2)** means what the name's ending says, everywhere.
  - **Trust (R9):** the app tells the receiver at once when it changes.
  - **R8, from the second reading of its change:**
    - The note and the way out take out QML components and shaders with the sheets. The standard no longer promises that the way out is safe from such code, which runs in the app's own engine.
    - For the look a second after the switch, the look without the sheets is made with animations on too and never skipped, or a sheet could be kept out for an animation of the app's own.
  - **From the review of this change** (coordinating session, the owner's veto is open):
    - Reduced motion counts also where the profile shows it by a class and only the system asks, and where it is the pack's own default.
    - An app token that only some modes have takes the profile's `fallback`, then the value of the pack's `default` variant, then the app's own. The web would have shown the dark value on a light page, and QML the app's own.
    - The app may pass the receiver another font list while it runs, so that way stays open after the freeze. The app's list is never renamed.
    - A page whose host checks the files may use the addresses at which that host serves them, and no other. Otherwise a style sheet could show no picture there.
  - **By claude, for two contexts at once:** "the last in the list" alone wasn't what a page draws. The pack's default has no block of its own, so it counts first. A context with two classes beat a later one with only `media`, so blocks for the same modifiers are now raised to at least the weight of the earlier ones. Reduced motion counts last wherever it stands, or a pack's third `motion` context could bring motion back for someone who switched it off. Nothing changes for the profiles we have.
  — _why:_ a pack or an app could follow the old words to the letter and still get a page that shows something else than the receiver says
- **2027-01-01** · decision · **The web receiver after its review** (coordinating session): the four findings and the small ones are fixed, and it follows the rules that were closed since
  - **What was found:** a sheet with two byte-order marks was checked as one text and used as another; a picture without `media` passed the pixel limit; of two contexts at once the page drew one and the attribute named the other; two modifiers could share an attribute.
  - **By claude:**
    - The fonts nobody knows are a list in `state()`, and nothing is written to the console: a shared part reports, and the app decides who hears it.
    - The app's own list passed while it runs isn't built yet. It stands among what is missing.
    - Reduced motion also counts where the profile ties it to a class or fixes it, whether or not the pack has a `motion` modifier. Before, such a page kept a pack's moving sheets.
    - After the second reading: `setContexts({ motion: 'reduced' })` counts like the app's own switch, also where a class or a fixed value says otherwise (R6). A context that the profile can't select is ignored, since the sheet has no block for it.
    - When `remove()` fails because the page does, the app calls it again. The receiver doesn't try by itself.
    - Two tests have expected results written by hand, since the compiler's code is on both sides of every other one.
  — _why:_ the first review of a receiver, by someone who hadn't written it, found what the suite can't see
- **2027-01-01** · decision · **A part of an empty shadow is unset** (coordinating session; the owner's veto is open): the web receiver writes `initial`, and R4 says what that means for an app
  — _why:_ the variable kept the other mode's value, so the light page drew the dark mode's shadow
- **2027-01-01** · action · **R8's check was tried in full before the freeze** (coordinating session), in Chrome and Firefox on GitHub: [what it finds, misses and costs](spec/reserved-commands-trial.md)
  - **By claude:**
    - The trial is a prototype beside the receiver, so the rule can still change before the receiver has to follow it.
    - It uses no package: presses and keys go through each browser's own remote control.
    - New wording for R8 went to the coordinating session first (next entry).
    - The tests of linear growth compare the fastest of up to eight runs, since they failed on a busy GitHub machine.
  — _why:_ R8 puts duties on every app, and after the freeze a duty that can't be kept could only change with 0.3
- **2027-01-01** · decision · **R8 says two things that building it showed** (coordinating session; the owner's veto is open)
  - **Scrolled out of a part of the page counts as outside the window.** An element under a part of the app's own that stays in place isn't blamed on a sheet either, as long as it can be scrolled out from under it. A bar that always covers a button stays the app's fault, and a sheet's own bar the sheet's
  - **Both hold only if the element can be scrolled the same way without the sheets.** So no receiver has to work out where a sheet's own way of scrolling leads, and a harmless sheet that changes it may go
  - **A look that failed sets the note that the sheets are off,** as the third thing beside a broken command and the way out
  - **By claude:** the app hears in that case that the cause isn't known, and R9 names the failed look among the reasons for which sheets are off
  — _why:_ read literally, R8 blamed harmless sheets for buttons further down a list, and it had no place for a check that breaks off
- **2027-01-01** · decision · **R8 in the words that its trial asked for** (coordinating session; the owner's veto is open)
  - **The look:** it counts where an animation ends, and never disturbs one of the app's. A second look follows every look that a change caused, and further changes never put it off. The receiver never scrolls the page.
  - **The control:** it is raised once more in the next animation frame, and gets the focus back from a modal dialog if it had it when that opened.
  - **Full screen:** the app fills the screen with the whole page where it can. Otherwise the element stands beside the content, as a dialog does, and the control moves into it.
  - **For apps:** a button in a shadow tree is marked on the tree's host.
  - **By claude:**
    - Scrolling is a reason to look. It costs one look about every 0.7 seconds, and it finds an animation that follows the scrolling as well as a page that scrolls over a fixed bar.
    - The sheet's `@scope` also ends at `:fullscreen`. It can't protect an element inside the content from a sheet that hides what is around it, but it keeps the sheet off the element itself.
    - The further tests count only what plainly hides. The one for covers that let presses through is dropped, since it can't tell a cover from fine lines over the screen.
  — _why:_ read literally, R8 restarted the app's animations at every look, and the control couldn't be pressed in full screen
- **2027-01-01** · action · **IceRom's two high-contrast packs are converted again from IceRom 2.0.6** (052f25002; the owner's release, coordinating session's order), and the corrections made here ahead of it (`AHEAD`) are gone. Exchange rows 20 and 24
  - Both bring IceRom's `classic.css` unchanged, the first style sheets in this repository's packs. It has no animation.
  - **By claude:** IceRom's profile doesn't turn on `web-css`. R8 forbids an app to use sheets without a way to switch them off, and IceRom has none.
  - **By claude:** the strength of secondary text, which IceRom now sets in that sheet, stays a token too, read from the sheet. Otherwise that text would fall under 7:1 in light mode wherever the sheet isn't used.
  - **By claude:** the profile has a target for the classic grey (`romm-gray`), so all eleven IceRom packs carry it. In the other nine it is IceRom's own value.
- **2027-01-01** · action · **A closest colour is proposed for every weak pair, and the music is measured** (coordinating session's order): [contrast-proposals.md](themes/contrast-proposals.md). No pack and no app is changed; new colours wait for the owner
  - **By claude:** a proposal has to be readable on the page, cards and raised panels, not only on cards, where the checker looks. The value that only clears the checker stands beside it.
  - **By claude:** where a theme has a fitting colour of its own, that one is proposed, even if another is nearer. So bright accents stay and the text on them turns dark.
  - IceRom's first proposals (leaving-draft B and C) missed raised panels on a card, and are replaced.
- **2027-01-01** · action · **Plaza's and Mosaic's focus are measured as the app draws them, and the music's new levels are a work order** (coordinating session's order; lowering the music needs no answer from the owner, whose veto is open). No pack and no app is changed
  - Plaza's proposed focus blue is now `#027ea8` with white text. The first, `#1292c2` with dark text, failed on the field's stripes, empty channels and the bottom bar. Exchange row 25
  - Mosaic's dark mode keeps `#009a00` for the focus, apart from the new green, with dark text on it.
  - **By claude:** the rings that Plaza draws half-transparent or in the accent, and Mosaic's ring low on its light field, are proposed too, since a better focus colour alone wouldn't reach them.
  - **By claude:** the music's levels (work order W1 in `docs/exchange/LOG.md`) aim at −16.3 LUFS and were tried out on the recipes. Lumen, Media Center and Tide are included.
- **2027-01-01** · decision · **Menu and guide music keeps its distance to the goodbye** (coordinating session; the owner's veto is open). Work order W1 now has one set of levels: Arcade −26.3, Harbor −25.7, Mosaic −26.3, Orbit −23.4 and Lumen −26.1
  - **By claude:** the distance is the one that is heard, in LUFS, not the one in the recipes. That matters for Lumen only: 0.3 instead of 5.
  - Mosaic's focused home tiles: a thin dark line around the white ring is proposed (coordinating session's idea). The owner decides.
- **2027-01-01** · action · **The web receiver looks after the reserved commands (R8)** (coordinating session): the check, the note that sheets are off, the way out, and the call for no sheets while something fills the screen
  - **The further tests count only what plainly hides** (coordinating session). Dark filters, faint moments of an animation without an end, and buttons drawn with colour only are no fault any more
  - **By claude:**
    - Without `styleSheets` no sheet of any pack is used, also in an app that used them before: R8 forbids it without a way out
    - The receiver draws the control itself, with the app's label. It isn't a prompt, and an app with another way out passes `null`
    - Where a look fails, the sheets go and stay off, as if one had broken a command
    - The control moves to another place where it would stand on a marked button, since R8 forbids that and the app can't know where it stands
    - Every sheet stays inside the app's content, a shipped pack's too, although R8 would let those out
  - _why:_ no app may use a pack's style sheets before this is in place
- **2027-01-01** · decision · **The web receiver's part of R8 after its review** (coordinating session; the owner's veto is open)
  - **The control's places:** the corners, then the middles of the edges. With a marked button in each, the pack gets no sheet and the app is told why, so the control never stands on one
  - **A look that fails** sets the note as well. That is the safe side
  - **A shipped pack's sheets** stay inside the app's content, and without `styleSheets` no sheet is used
  - **Scrolled away, or under a part of the app's that stays in place,** is judged as R8 says it now. Where that can't be worked out, the sheet goes: a harmless sheet that goes is a smaller mistake than a Back button that is hidden
  - **After the second reading: a button that isn't in sight is excused only if it can be scrolled the same way without the sheets.** The coordinating session asked for a simpler rule in place of more special cases. A sheet that changes how the page scrolls around a marked button goes, also where that is harmless. Size and place may differ
  - **The app hears of it** when sheets go in the middle of use because the control has no place (`away`). That is still no note
  - **After the last reading:** what is compared is which parts move the button when they are scrolled, not their properties, so glass and grounds for placed elements stay. A person also has to be able to take hold of each of these parts, with the mouse and a finger, where they could without the sheets
  - **A look that runs out of questions sets no note.** The sheets go and are tried again after ten seconds (the time by claude)
  - **By claude:** where only the pack's own sheets leave the control no place, they stay out until the pack is loaded anew or the person asks for them. That is no note, since no command broke. A root such as `div`, which takes in the control, counts like one that takes in the page
  - _why:_ the review found buttons in short lists judged wrongly both ways, an endless animation that switched tests off, and a control that could stand on a marked button
- **2027-01-01** · decision · **The rule `flash` counts colours, red, brightness, size and small steps** (coordinating session; the owner's veto is open). Until now it saw only single steps of 0.5 or more of opacity and brightness, so a ground that changed between black and white 15 times a second counted as 0
  - It follows WCAG 2.3.1, read from the W3C's pages. Receivers will count the same way, so `src/flashes.ts` is shared. The standard says so in a pull request of its own.
  - An animation that flashes more than 3 times a second is never played, whatever anyone answers. A stranger's animations wait for a person's yes, as the owner asked on 2026-12-31. Both come with the standard.
  - **By claude:** sizes count by a quarter of the area, WCAG's own share, with the element taken as filling the screen. Seven moments between two stops are looked at.
  - No pack in `packs/` and no sample is refused, apart from the one made for this rule.
- **2027-01-01** · decision · **A stranger's animations wait for a yes, as the standard now says** (coordinating session, after the owner's words of 2026-12-31: ask, and warn about untrusted animations; the owner's veto is open)
  - **Asked about:** every kind of animation of an untrusted pack, by the app. No answer is a no
  - **Never played:** more than 3 flashes a second, whatever the trust or the answer
  - **Counted at load** by every receiver, in the way the checker counts. That text moved into the standard (R7). The suite's cases are the measure for QML and Compose
  - **Reduced motion** wins over every answer
  - **No promise:** nobody tells a person that a theme is safe for people with photosensitive epilepsy
  - **Size stays in the count,** with a quarter of the area, which is WCAG's own share
  - **R8 for QML and Compose:** a patch may make the wording more exact, as long as it doesn't ask for less
  - **By claude:**
    - Judged is the animation that would really play. Under full motion no alternative stands in for one that is too fast or waits, and under reduced motion the alternative needs the yes too
    - The way out also stops a pack's animations, and an app needs a way to turn them off before it passes on a yes
    - A running animation stops at once when a yes is taken back, trust is withdrawn or reduced motion comes on
    - An app tells the administrator that trusting a pack lets its animations play
- **2027-01-01** · decision · **The trial of reserved commands has a time limit of five minutes** and prints what is still open (coordinating session). It once hung after its last line until CI's own limit
  - Since seen twice in a row on Node 24, after every check had passed: Node itself can hang in `process.exit()`, and no process was left that the trial had started. So a run hands its verdict over before it ends, and that one counts. It is printed when it happens
- **2027-01-01** · decision · **One frame without the way out passes in the trial, within limits** (coordinating session; the owner's veto is open). It came once in 366 observations, in Firefox
  - Only in Firefox, one frame in a whole run, and directly at a change of full screen. The way out is there and usable in the next frame
  - The keyboard reaches it all the time. The trial checks that it can take the focus in that frame, and says that a key pressed in that very frame can't be tried
  - If a sheet can change full screen by itself, or make the browser change it again and again, the allowance goes. The trial counts the changes under each hostile sheet
  - It is printed with browser, version and count, and its cause as a guess
  - It is a rule of the trial, not of the standard: the way out is always there, and an app that sees this should treat it as a fault
- **2027-01-01** · decision · **After the review of the standard's text on animations** (coordinating session; the owner's veto is open)
  - **Pictures that move count too.** An untrusted pack's animated SVG in a slot needs the same yes. Without it, under reduced motion and after the way out it stands still, or the app's own picture stays
  - **An answer of their own:** `animations`, beside `motion`, which is for style sheets only. An app with two receivers asks once and passes the same answers to both
  - **While the note of R8 stands, nothing of the pack moves.** The command that lifts it names what comes back
  - **Trust withdrawn:** every yes given for the pack is gone, `motion` included
  - **More than three flashes a second:** what one hook starts is counted together, with the delays. Starting again may not bring more than three either
  - **A receiver without animations conforms,** if it says so and plays none
  - **One question for the person,** not a report and a question
  - **To change with the owner's answer, in the owner's own text** (`docs/spec/FREEZE-0.2.md`, not touched here): line 31, which leaves a theme's normal animations out of the question, and line 40, which lets animations in before a yes
  - **By claude:**
    - Too many flashes from one hook: none of them plays from that hook, since leaving out one of them would be the receiver's choice of a look nobody made
    - A start counts until a second after its end. The suite has no clock, so a receiver tests this itself
    - A moving picture's item in the fit report is `adapted`: it is there, but stands still
- **2027-01-01** · decision · **After the second reading of the same text** (coordinating session; the owner's veto is open)
  - **Starting again:** each start counts with the jump into the animation and the jump out of it, from and to an element at rest. Before, a pulse started three times in a second could reach six flashes
  - **Still means one thing:** the picture as if its animations weren't there
  - **The registry agrees with D1:** a receiver without animations plays none, and no `reduced` alternative either
  - **Elements inside each other** aren't counted together. The standard names the gap, and an app counts them together where it knows of both
  - **For `animations` alone a visible control is enough as the way out.** One that works without looking stays required for `motion`, because there nobody can count
  - **One dialog may hold all the questions,** each with its own choice, none chosen beforehand
  - **By claude:** an animation alone is still judged without its jumps, also in the suite's counts. So three pulses in a row, which count as 3, can bring 4 to an element at rest. Listed in `motion.md` as something the count can't see
- **2027-01-01** · decision · **An animation's own count includes the jump into it and out of it** (coordinating session; the owner's veto is open). This replaces the last line of the entry above
  - **Why:** flashing is what reaches the eye. Three quick pulses in a row make four flashes on an element at rest, which is one too many. One count everywhere is also easier to build three times
  - **One without an end** has the jump in once, and only the worst second counts
  - **One rule with one name:** `flashesOf()` counts one animation, what one hook starts and what a new start brings
  - **By claude:**
    - With `fill` the first picture stands there during the delay, so the jump in comes earlier. The last picture can be taken away at any moment, so the jump out counts at the end
    - For the limit on starting again one change left over still counts as a flash, since a start can be stopped at any moment
- **2027-01-01** · action · **The web receiver plays a pack's own animations** (coordinating session; the owner's veto is open)
  - **In two parts:** first playing, stopping, the count per hook and the limit on starting again. Holding moving pictures still comes next
  - **An animation that takes no time has no jumps,** so one that never changes counts as none. The code did so already, and the standard says it now
  - **By claude:**
    - While an animation runs on an element, asking for it again gives back the one that runs
    - A last picture that is held counts as one more flash where it differs from the element at rest, since something will take it away
    - An animation whose hook the app lacks can't be asked for by its id either, since the report says that it doesn't play there and nobody was asked about it
- **2027-01-01** · decision · **A pack's animations can't take a reserved command away** (coordinating session, after the review of the change above; the owner's veto is open). All of it is in the standard (R7 and R8), before the freeze
  - **On a marked element or around one,** an animation is over within a second, its delay included, and is never held. There is no exception for a calm one: a container that is held turned or grown moves Back off the screen just as well. It stops when a marked element appears inside
  - **Everywhere else,** what moves further than 32 pixels or grows to more than 1.1 times its size is over within a second too, and isn't held that far out. At first only what was endless, held or longer than ten seconds was limited, but one of 9.9 seconds that a hover starts again and again could keep Back covered. Spinners stay possible
  - **A size counts without its sign,** since an easing can swing it below zero: mirrored, and larger
  - **A person is asked about what plays only in low-power mode too,** and the suite can ask for that
  - **Turning and scaling are about the centre, in the order move, turn, scale.** That is in the standard now, as is that Back needs a focus mark of the app's own
  - **At most 64 animations in a pack:** the checker refuses more, and a receiver plays none of them. Packs and samples have three at most. A limit in time would differ from computer to computer
  - **A last picture that is held** counts for the limit on starting again, which is one for the whole page
  - **By its id** an animation plays only where its own hook would play something, as a person wasn't asked about any other
  - **Another person** stops everything that runs, also with a yes of their own. A note stops it too, whatever set it
  - **By claude:**
    - **The numbers are 32 pixels and a scale of 1.1,** proposed after measuring every pack and sample: the farthest movement is 12 pixels, the largest growth 1.03. The coordinating session had thought of about 64 and 1.25
    - The web receiver sets the centre itself while such an animation plays, since a style sheet could put `transform-origin` far away and let a spinner circle over Back
    - Nobody is asked any more about an alternative that never plays, because its hooks are too much under reduced motion as well
    - The question is the same for a receiver without a low-power mode, so that the report and every receiver name the same. Its harness says `lowPower: false`, and those requests are skipped
    - In a marked element counts like on it: a button's own label can fade away too
    - Between two stops an easing counts as far as its handles go. That is a little too strict, and a sum that every receiver gets the same
    - One checker rule, `motion-limits`, for all limits, always an error
- **2027-01-01** · decision · **Where a pack's pictures that move stand still** (coordinating session; the owner's veto is open). All of it is in the standard (R6 to R8), before the freeze
  - **On or in a marked element always,** also after a yes and at every trust level. It leaves uncovered that a moving picture behind Back can take on the colour of its text for a while, and that one which the app itself lays over Back can cover it
  - **In low-power mode too:** drawing one anew for every frame, often over the whole screen, is among the dearest things a weak device can do, and nobody can mark it as light. To let them move there later breaks nobody. What a person is asked stays the same
  - **The pack's own still picture counts** where a profile lists only `background.signin`, and the fit report says that it was used
  - **The web receiver** cuts the animations out of the checked bytes and checks the rest again; it changes an address only when the picture changes and gives back those no longer shown; where the page's policy forbids `blob:`, the app's own picture stays without an error; an app that sets the picture itself isn't fought, and elements that were thrown away aren't kept
  - **After the review** (coordinating session; the owner's veto is open):
    - Having a low-power mode stays optional; a receiver that has one must show these pictures still in it
    - R6's and R8's rules on pictures are for the pack's slots. An SVG that a style sheet names needed the yes to `motion` and goes with its sheet; the standard lists it under what stays uncovered
    - A later picture in the fallback that moves is made still too, and not skipped
    - The drawing's names, styles and scripts never reach the app's page or scene. Qt's `VectorImage` is fine where that holds and the receiver can show it still
    - `transition` is refused inside an SVG, since a change of its size starts it, under reduced motion too (seen in Chrome 158 and Firefox 161)
  - **By claude:**
    - Apps hand over `<img>` elements only (`show()`). Backgrounds in the app's own CSS need another way, which comes later
    - What ends a moving picture is always a still one of the pack that is loaded and held, and the app's own comes after it. So the app's own needn't be loaded beforehand, which could pick another size than the element does (`srcset`). A picture for which there is no still one never moves
    - An element that is on no page yet counts as standing on a marked one, for pictures and for animations without an end: nothing tells a page what is put into a shadow tree
    - An element belongs to the receiver that was asked last
    - A moving picture is shown only once the one that takes its place has loaded, so that it can be stopped in one step
    - An app that sets `src` itself keeps its element until it calls `show()` again
    - **A new checker rule, `still-picture`,** always a warning: it sees only the plainest ways to hide a part, so an error would be unfair
    - `browser-check.mjs` asked whether an address was gone under a policy that forbids the question, so it would always have said yes. The policy allows it now, and it asks before as well
- **2027-01-01** · decision · **At the start of a page a pack's variables come before the check** (coordinating session, after [the measurement](spec/page-start.md); the owner's veto is open). Nothing of it is in the standard or in the code yet: both come in a change of their own, before the freeze
    - From the app's own server where it has one, so for IceRom, and else from the browser's storage. The whole check still runs after the first draw, and is made faster where that is cheap
    - Only values, each written by the receiver's own writer and never as text from the pack. From storage each is tested again before it goes in. A server runs the same checker in the same version; where its version or the pack's hash doesn't match, the page starts without
    - They belong to the person and the pack: after a sign-out, a change of person, another pack or none, the next start draws nothing of them. A server's file has the hash in its address, and an answer that depends on the person may not lie in a shared cache
    - Reduced motion and the system's contrast and dark settings hold from the first draw. Durations may wait for the check
    - No question of consent arises from values, and R7's answers never come from there. A server may do R7's sorting too, under the same rule on versions
    - If the check fails, all values go in one step, and the app says so as it does today
    - Later pictures and fonts may not move the layout; the standard names the values that may not be drawn early, if there are any
    - The suite asks for: the same hash, another hash, another version, a failed check, a change of person
- **2027-01-01** · action · **The schema check of the web receiver takes a third of the time** (coordinating session). It reads each part of a schema once, when it is first needed, and needs no package and no `unsafe-eval`
    - The verdict was the same, word for word, as before on every pack, sample and profile here, on every document of the suite, and on 59,899 spoilt ones, 58,818 of them refused. `test/web-receiver-parts.test.ts` holds it against `ajv` on the same documents and on thousands of spoilt ones
    - One document is valid here and not for `ajv`, before and after: the suite's number too large to be one, which the reader of R2 refuses before the schema is asked
- **2027-01-01** · action · **The start of a page is in the standard (R9), in the web receiver and in the suite,** as decided above
  - **By claude,** to make the conditions exact; the coordinating session reads them:
    - Sizes, distances, radii, weights and line heights are drawn early, so nothing moves when the check is through. What waits: durations and transitions, and the name of a font that the pack brings
    - **The condition that fonts may not move the layout can't be held for a pack that brings its own:** its text changes its lines once, when the font comes. The standard says so. IceRom's packs bring none
    - The values name the app, a hash of its profile, its build, and the version of the checker. That version is a hash of the code and data that check a pack and write its values, and a test fails when it isn't the right one
    - They are kept for the person who asked for the pack, as it was when `load()` began. A change of person while it loads keeps nothing
    - When the new values can't be stored, the old ones go all the same
    - With several tabs open, the pack that was loaded last counts. A tab that only changes its contexts looks first whether what is stored is still its own, and else leaves it. So the receiver needs `kept` beside `keep`. When another tab chose again while one was checking, nothing is stored, since nobody knows which choice is the newer one
    - The receiver never touches the browser's storage itself: it hands the app a text, or `null`
    - A server can't know a font list that only the page has. It leaves that target alone until the check
    - The suite's operation `start` is provisional, and a receiver that always checks first says `start: false`
  - **After the review** (coordinating session; the owner's veto is open):
    - The stored values stay only when nobody gave an answer about the pack: no network, cut off, 408, 429, 5xx. Everything else forgets them, 401 and 403, a page in place of the pack and a failure of the page included. Forgetting costs one start; keeping would flash an old look at every one. Somebody else's always go
    - `no-store` for the answer that names a server's file, since the browser's own cache and Back could show it to the next person
    - Names and places are tested as values are: only what the writer itself can write for this profile. The early script gets them from `startKey()`, made when the app is built. Limits: 256 KB, 5,000 values, 2,000 selectors
    - Early values stand unchecked for ten seconds at most, from the moment they are drawn, and the app can set another time. Then only they go and the app is told; the load goes on. An app that wants a limit for a load calls `remove()`
    - "Nothing" is stored as a note that is another one each time, so that a tab that is still checking sees that another one chose and took away a pack meanwhile
    - The app's own font lists are read from the page at the switch, and no longer stored
    - Where a list holds only the pack's own font, the app's own list stands, and a whole `font` takes a generic family, so that size and line height don't wait
    - `startFile()` gives an `integrity` value. The suite asks a receiver that always checks first too
    - For IceRom: a file for the packs in the image, the browser's storage for added ones, no Node in its server and no second checker
  - Not in it: keeping the pack itself across restarts, with the answers and the note. That comes next but one
- **2027-01-01** · decision · **A pack's pictures go into `<img>` elements, and not into CSS backgrounds** (coordinating session, after [the trial](spec/background-trial.md); the owner's veto is open)
    - Only an `<img>` with `decoding="sync"` was right in every try of both runs that count. A background that is decoded and held was wrong in 3 of 18 late tries, all of them in the later run, and has nothing that asks the browser to decode first
    - IceRom uses an `<img>` with `object-fit: cover` in the four places where it has a background
    - The web receiver sets `decoding="sync"` itself and gives the app's own value back. That comes next, with the time it costs
    - An SVG's elements stay out of the page, as before. A tab's icon comes later. A video's poster isn't a place for a pack's picture
- **2027-01-01** · action · **A large picture of a pack no longer leaves an empty place in Firefox** (coordinating session; the owner's veto is open)
    - The web receiver sets `decoding="sync"` for as long as the pack's picture stands in an `<img>`, and gives the app's own value back. To set it only for the change isn't enough: in the trial the place was empty when an element came into view later, and after a minute and a half without use
    - It holds the page up for 134 ms at most in Firefox, with a WebP of 4096 × 2304, and in Chrome for no time that a page can see (measured in CI). The limit was 200 ms
    - In the standard (R7): a picture of a pack is never handed over as a variable, and a video's poster is no place for one
    - **Found with it, by claude:** at the start of a page the app's own transitions were started and stopped again in one step, when the pack took the place of its early values. One that begins halfway (a negative delay) was seen. Now only the font lists that the profile doesn't say are taken out of the early values to read the app's own, and all else stays until the pack is there. So nothing starts, in a shadow tree either, where the receiver couldn't end it (`document.getAnimations()` leaves those out)
- **2027-01-01** · action · **The web receiver hands an app the pack's colours, and says when they change** (claude; the coordinating session asked these four questions; the owner's veto is open)
    - **What an app gets:** the token's value after the contexts, as the page's sheet has it, and not what the browser works out at an element. R4 says it so, and to ask the browser can start the app's transitions. IceRom needs it for its generated covers; it has no chart, and the browser bar's colour comes from the receiver itself
    - **When:** once for each change, when the page has all of it and before the next draw, and never for colours that stayed the same. Several changes in one step are one
    - **With early values on the page:** nothing, until the pack is checked. The notice then comes in any case. Handing them out with a mark would only move the question into every app
    - **It asks the page for nothing,** so it starts no transition
- **2027-01-01** · decision · **What is cut out of a picture that may not move, and what may stand in a slot for a still one** (coordinating session; the owner's veto is open)
    - **The cut** (R7): each `<animate>`, `<animateTransform>` and `<set>` with all that is in it, and each `@keyframes` outside of them to the end of its block. Nothing is put in their place. What the cut joins is then refused by the second check, which is the safe side. Before, a receiver could put a space there and show a picture that another one refuses
    - Found while building it: an `@keyframes` without a block passes the SVG rules, so the cut goes to its `;` there. Capitals and an escape count too. A prefixed one is declined with its file
    - **In a slot whose name ends in `.still` nothing moves,** whatever was answered. `background.signin.still` is the only such name today
    - **The suite asks for it** with `pictures`. A harness says `stills`: `cut`, `drawn` or `none`. Which picture of a list is shown stays open, and isn't asked
- **2027-01-01** · decision · **Where the cut ends, and what stays inside it** (coordinating session; the owner's veto is open)
    - **Without a block,** an `@keyframes` ends at its `;`, or else at the end of the block or sheet that it stands in, as CSS reads it
    - — _why:_ the reference counted past the `}` of an `@media` around it. So it could take the whole rule after that along, and the second check didn't notice. Cutting to the end of the sheet was the other way; then such a drawing is never shown
    - **An XML comment, or the marks of a CDATA section, inside the cut stay,** and the suite asks for it
