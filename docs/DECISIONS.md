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
