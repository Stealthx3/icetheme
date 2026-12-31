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
