# IceTheme 1.0 development plan

_Second edition, 17 December 2026. Rebuilt in this repository from the IceSuite 2027 master plan and the suite's other standards, on the owner's instruction of 16 December: "Set the table yourself based off the plan documents and the other standards."_

**About this edition.** The first edition (27 November, eight gated phases, with a case study) was written in a separate claude.ai Project and never exported. This edition is rebuilt from what the master plan says about it (Chapter 4c, Chapter 6 Phase 3e, Chapter 8, Chapter 9, the component plans and the session brief). Where this text fills a gap from judgement rather than a source, it says so:

- **[reconstructed]** marks a guess at what the lost plan said, made from the master plan's summary of it.
- **[assumption]** marks a choice this edition makes where no source decides it. Each is reversible and open to the owner's veto (logged in `docs/DECISIONS.md`).

Where this plan and the master plan disagree on a date, the master plan wins.

---

## 1. What IceTheme is

IceRom, IceTome, IceFin Player and IceBreaker each let people restyle them, each in its own format. **IceTheme** is one theme pack format that a creator writes once and that every kind of IceSuite app can load, without taking away anything an app can do today.

It has four parts:

| Part | What it is | Ships as |
| --- | --- | --- |
| **The spec** | The pack, compiled-pack and fit-report formats as versioned JSON Schema; the security policy file; the capability registry; the receiver standard with its conformance suite and sample packs | Documents and schemas in this repository, CC BY 4.0 (schemas MIT) |
| **`icetheme`** | The compiler and command-line tool, in TypeScript: check, resolve, convert, preview and emit compiled packs. Generates Kotlin and C++ types from the schemas | An npm package and a standalone binary |
| **The web app** | A self-hosted container that checks packs, previews them live per receiver, compiles and downloads them. Sign-in through any OpenID Connect provider; tells administrators about updates | One signed container image, amd64 and arm64 |
| **Receivers** | Libraries that apps bundle to load compiled packs: **web** (IceRom, IceTome), **QML and WebEngine** (IceFin Player, IceTome Reader), **Compose** (IceBreaker) | npm, a Qt module, a Kotlin library |

**Only the core compiles packs; receivers load compiled packs only.** That keeps the hard work (references, modes, conversion, checks) in one place and the receivers small.

IceSuite's apps are IceTheme's first adopters and use the same public material a third party would. The suite's own app profiles, the Glacier pack and the IceSuite Motion library live in a separate package (`icesuite-theme-profiles`) [assumption: the name].

**Not in IceTheme:** Keycloak, which keeps its own theme engine (the IceSuite sign-in theme is built for it directly), and the book pages of IceTome's reader, which keep Grimmory's own page themes.

### 1.1 Why a shared platform

Theme formats drift apart without one (Chapter 8: high likelihood, every feature built three times). All three current formats already describe tokens in JSON with references; they differ in names, scopes and in how far they reach beyond tokens. A shared format built on a published standard means existing token tools can read and edit IceSuite packs, and the format isn't something the suite has to invent and document alone.

### 1.2 The case study [reconstructed]

The first edition carried a case study. From the master plan's summary, it compared:

- **Playnite**, whose themes are whole WPF template files that authors must update for each new Playnite version. IceTheme takes the other road: data packs against a stable spec, with app-specific code confined to gated extensions.
- **TypeScript against Rust** for the core and compiler. TypeScript won: the web app and the web receiver share its code directly, the JSON Schema tooling is mature, and the Kotlin and C++ receivers need types, not a shared runtime. The cost is that the Qt and Compose receivers re-implement loading (not compiling) natively, which the conformance suite holds equal.

## 2. Scope of 1.0

**In 1.0:**

- spec 1.0 (pack, compiled pack, fit report, policy, registry, receiver standard);
- the `icetheme` compiler and CLI, with converters for the three current formats;
- the web, QML/WebEngine and Compose receivers, each passing the conformance suite;
- the web app container;
- layout presets at **depth 1** (shelf, grid, hero, detail) with typed parameters;
- motion tokens, keyframe animations as data, named engine effects, and the reduced-motion mode;
- sounds, music, fonts, haptics and ambient lighting (the last two optional in receivers);
- the required layout preview SVG;
- test integrations in IceRom and IceBreaker, and IceFin Player's ten themes converted in a test build;
- the Glacier pack and the IceSuite Motion library.

**After 1.0:** the visual editor and a pack gallery in the web app; deeper shared layout (depths 2 and 3; IceTome Reader is the likely first user); Nextcloud through a build-time mode of the web receiver. Packs are never hosted centrally.

## 3. Sources and the binding decisions

The binding decisions are listed in `docs/DECISIONS.md` with their sources. In short:

1. TypeScript core and compiler, with generated Kotlin and C++ types.
2. A web-app container: signed, amd64 and arm64, any OpenID Connect provider.
3. Fit reports before a pack is applied.
4. Scripted actions only within the policy; no executable scripts in packs.
5. IceRom's `--r-` names kept as aliases of `--ice-`.
6. IceTome's engine is the web receiver plus an IceTome profile (IceTheme decision 9 of the first edition).
7. Built on the Design Tokens Community Group format 2025.10 with its Resolver module.
8. Code MIT, documentation CC BY 4.0; one public repository `icetheme` (core, web app, receivers, docs), made public when the master plan says; IceSuite's profiles in a separate package.
9. Every submitted pack includes a layout preview SVG (owner, 16 December 2026).

Adopters' plans add: IceFin Player 2.0 drops 1.0-format themes; IceBreaker 2.0 takes user packs at the untrusted level; IceRom 3.0.0 grants personal themes per role; IceTome turns Grimmory's twelve palettes into packs.

## 4. The pack format (outline)

The full format is Phase 1's work. This outline fixes its shape.

### 4.1 Base standard

Packs are **Design Tokens Community Group format 2025.10** files, with the **Resolver module** for contexts (dark and light, presets, input modes). Everything IceTheme adds rides in the standard's `$extensions` field under `org.icesuite.*` names, so other token tools still read the files.

### 4.2 A pack on disk

```
my-pack/
├── theme.json                 manifest
├── tokens/
│   ├── base.tokens.json       shared semantic tokens
│   ├── app.icerom.tokens.json app namespaces (optional, one per app)
│   └── …
├── resolver.json              contexts: mode, preset, scheme, input, time, receiver
├── assets/                    images, fonts, sounds, music (by slot)
├── preview/
│   └── layout.svg             required for a submitted pack (§7)
└── extensions/                gated by trust (§5)
    ├── web/                   CSS
    ├── qml/                   QML (built-in and trusted only)
    └── compose/               Compose data (no code)
```

Packs travel as one archive (`.icetheme`, a zip) [assumption: the extension], within the policy's archive limits.

### 4.3 Five layers

1. **Manifest** (`theme.json`): `id`, `name`, `version`, `author`, `license`, `tags`, `extends` (a parent pack), `targets` (receivers), `imports` (motion libraries), `fonts`, `sounds`, `music`, `preview.layout`, and the `spec` version it was written for.
2. **Tokens:** the shared **semantic roles** every receiver understands (the role list Phase 0 proposes: surface, accent, text, focus ring, radius, spacing, type scale and so on) plus **app namespaces** (`app.icerom.*`, `app.icetome.*`, `app.icefin.*`, `app.icebreaker.*`) for what only one app has. App namespaces may reference shared roles, never the other way round.
3. **Modes:** resolver contexts for dark and light, presets, schemes, time of day, input mode, reduced and low motion, and a `receiver` modifier for values that differ by receiver.
4. **Slots and component options:** named asset places (`brand.logo`, `background.signin`, `cover.missing`, `wallpaper`, `sound.focus`, `music.ambient`, …) and typed component options (card shape, shelf style, focus effect), plus the **layout preset** and its parameters.
5. **Extensions:** each receiver's own CSS, QML or Compose data, gated by trust level.

**The user's own choices are a final override layer** above all five, so IceBreaker's typed preferences, IceFin Player's presets and Grimmory's custom accent work the same way.

### 4.4 Motion

As Chapter 4c sets out: motion basics in the standard's `duration`, `cubicBezier` and `transition` types; keyframe animations as data in `$extensions["org.icesuite.animation"]` (safe properties only, each with a required `reduced` alternative, open to every trust level); engine effects in `$extensions["org.icesuite.effect"]` with `use`, parameters and a `fallback`. Packs share animations through `imports` of motion-library packs, named with the library's pack ID as a prefix. Each animation is marked `light` or `heavy`.

### 4.5 The compiled pack

The compiler resolves every reference and context and writes a **compiled pack**: flat values, as a **base plus one overlay per receiver profile**, with a coverage report and a **SHA-256 hash** the trust model binds to. Receivers load compiled packs only. A compiled pack names the spec version and compiler version that made it.

### 4.6 The fit report

Before applying a pack, a receiver (or the compiler, at build time) produces a **fit report**: for each token group, slot, option and extension, whether it will be **applied**, **adapted** (with how) or **declined** (with why). An app may confirm a pack on the user's behalf only when nothing is adapted or declined; otherwise the user sees the report. At build time the report goes to the administrator. The layout preview is shown beside it.

### 4.7 App profiles

An **app profile** describes one app as data only: which shared roles and app tokens it reads, how they map onto its own variables, which slots, options, presets and capabilities it supports. A gap data can't cover becomes a receiver feature, not profile code. Profiles: IceRom, IceTome, IceFin Player, IceTome Reader (later), IceBreaker.

## 5. Policy and trust

### 5.1 One policy file

`policy/icetheme-policy.json`, versioned with the spec, holds every security rule in one place, so the rules are the same in every app:

- the trust levels and what each may use;
- the **CSS sanitizer** rules (allowed at-rules and properties, `url()` only to the pack's own assets, no `@import`, no external fonts, no `expression`/`behavior`, selector limits) [reconstructed: IceFin Player's sanitizer is the starting point];
- the **SVG sanitizer** rules (no scripts, no event attributes, no `foreignObject`, no external references, no embedded bitmaps in previews);
- limits on **scripted actions** (allowed steps, steps per action, duration, which elements they may target);
- **reserved commands** a pack can never take over or hide (Back, Home, the menu, quit and power, the accessibility switches), so there is always a way back from every screen;
- **archive limits** (size cap, file count, path rules, compression ratio). IceRom's 20 MB cap and id rules are the starting point.

### 5.2 Trust levels [reconstructed: the names and boundaries]

| Level | Who sets it | Adds |
| --- | --- | --- |
| **Untrusted** | Default for any pack a user adds | Tokens, assets, sanitized CSS, data animations, layout presets and component options, sounds within loudness limits |
| **Trusted** | An administrator, bound to the compiled pack's hash | Scripted actions, named engine effects, heavier extension CSS within the sanitizer |
| **Built-in** | Shipped inside the app or signed by its publisher | QML extensions and shaders; IceFin Player's screen scripts until they are converted |

Packs never carry executable scripts. IceFin Player's screen scripts are inventoried in Phase 0 and turned into **scripted actions**: declarative steps (play an animation, set a state, move focus, show or hide a region, play a sound) that a receiver runs inside the policy's limits. Trust binds to the compiled pack's hash, as IceFin Player's does today: a changed pack is a new pack.

### 5.3 The checker

The compiler's checker rules each carry an **ID, a severity and a fix hint**. Severities depend on the pack's state: a rule that warns while a pack is being written can be an error for a pack that is submitted, published or built in. The first rules [reconstructed list, settled in Phase 1]:

| ID | Rule |
| --- | --- |
| `contrast` | Text and focus contrast against their surfaces (WCAG AA for text, 3:1 for the focus ring) |
| `flash` | No animation flashes more than three times a second (WCAG 2.3.1) |
| `loudness` | Sounds and music within loudness limits |
| `motion-reduced` | Every animation names a reduced alternative |
| `motion-cost` | Every animation is marked light or heavy |
| `reserved` | No reserved command is taken over or hidden |
| `way-back` | Every screen keeps a way back |
| `refs` | Every reference resolves; no cycles |
| `sanitize-css`, `sanitize-svg` | Extension CSS and every SVG pass the sanitizers |
| `archive` | The archive is within its limits |
| `preview-layout` | The layout preview is present, safe and readable (§7) |

## 6. Receivers and conformance

### 6.1 The three receivers

| Receiver | Apps | Loads | What changes in the app |
| --- | --- | --- | --- |
| **Web** | IceRom, IceTome (later Nextcloud at build time) | CSS variables under `--ice-` (IceRom's `--r-` kept as aliases), assets, layout presets, scripted actions; motion through the Web Animations API | Little. IceRom's nginx serving and loader stay and read compiled packs. IceTome is the web receiver plus an IceTome profile |
| **QML and WebEngine** | IceFin Player, IceTome Reader | A QML singleton and Qt Quick animations, plus the web receiver for WebEngine views | IceFin Player's token spec and checks move into IceTheme; its ten built-in themes stay app code until converted |
| **Compose** | IceBreaker | A pure-Kotlin reader of compiled packs that fills `MaterialTheme` and `LocalLauncherTheme`, with keyframes, sounds and haptics | New: themes load at run time. Build-time generation stays for the built-in defaults and as the fallback |

The compiler absorbs the receivers' differences: pixels to density-independent units, fonts converted to each platform's formats, colour spaces matched, spring animations described in `$extensions`.

### 6.2 The receiver standard: nine rules [reconstructed: the wording; the count is the master plan's]

1. **Compiled packs only.** A receiver never resolves references or contexts itself.
2. **Check before apply.** It checks the compiled pack's schema version, hash and trust level before using any of it.
3. **Ignore and report.** It ignores what it doesn't understand and reports it in the fit report; one pack may target all three receivers without failing in any.
4. **One layer order.** Base, receiver overlay, active contexts, app profile, then the user's overrides.
5. **Registry fallbacks.** A missing capability falls back as the registry says, and the fit report says so.
6. **Reduced motion.** It follows the system's reduced-motion setting and the pack's reduced alternatives.
7. **No pack code.** It never executes code from a pack; scripted actions run only through its policy interpreter.
8. **Reserved commands.** It never lets a pack take over or hide a reserved command.
9. **All or nothing.** It applies a pack atomically and falls back to the last good pack, or the built-in default, on any failure.

### 6.3 The capability registry

**25 capability families** with IDs, versions and fallbacks, so the checker can report coverage and receivers can declare what they support [reconstructed: the families below are this edition's first cut; Phase 1 settles them]: colour, typography, fonts, shape, spacing, elevation, motion basics, data animations, engine effects, focus effects, layout presets, component options, image slots, background and wallpaper, sounds, music, haptics, ambient lighting, input-mode contexts, scripted actions, web extension CSS, QML extensions, shaders, player controls, preference pages.

### 6.4 The conformance suite

One suite, run against all three receivers: sample packs (minimal, full, hostile), the compiled packs the compiler makes from them, and the expected applied values, fit reports and refusals. Each receiver has a thin harness: the web receiver in a browser in a lab guest, the QML receiver with Qt Quick Test, the Compose receiver with JVM tests. **A spec item counts as done only when its reference page, guide section and conformance tests exist.**

## 7. The layout preview (owner, 16 December 2026)

**A submitted theme pack must contain an SVG preview of its layout. A pack without one is not accepted.** The owner set the rule; the details follow Chapter 4c's proposal, settled in the spec in Phase 1.

- **Where:** `preview/layout.svg`, named in `theme.json` under `preview.layout`. A pack whose layout differs by receiver adds one file for each, such as `preview/layout.web.svg`, named under `preview.layoutByReceiver` [assumption: the field name].
- **What it shows:** the main screen as the pack lays it out (navigation, shelves or grid, cards, the focused item, the text areas) in the pack's own colours. Placeholder shapes stand in for covers and logos; labels are neutral. No real artwork, library contents or personal details.
- **What it may contain:** one static, self-contained SVG with a `viewBox`, a `<title>` and a `<desc>`, that passes the SVG sanitizer: no scripts, no event attributes, no external links, no embedded bitmaps, and text converted to paths so it looks the same everywhere. Size limit 256 KB [assumption].
- **Who makes it:** the creator. `icetheme preview` draws a first version from the pack's layout preset and tokens, which the creator may correct or replace.
- **The check:** checker rule `preview-layout` rejects a pack whose preview is missing, unsafe or unreadable. While a pack is being written it is a **warning**; for a pack that is **submitted, published or built in** it is an **error**.
- **Where people see it:** in the pack list and beside the fit report, before a pack is applied.
- **Existing packs** get one on conversion: each converter calls the preview generator, and the converted pack is checked like any other.

## 8. Converters for the three current formats

| Converter | From | Covers | Acceptance |
| --- | --- | --- | --- |
| **IceRom** | IceRom's pack format (manifest, `--r-` variables in common, dark, light and input-mode scopes, the Vuetify palette, the asset map, `extraCss`) | Variables onto shared roles and `app.icerom.*`; scopes onto contexts; `extraCss` into `extensions/web/` | IceRom's ten built-in packs look the same before and after by the visual check; an old-format pack uploads and converts |
| **IceFin Player** | IceFin Player's `tokens.json` (presets, palettes, schemes), `styles.css`, screen scripts, capabilities, backdrop, sounds, music and fonts | Tokens onto shared roles and `app.icefin.*`; CSS into `extensions/web/`; screen scripts into scripted actions where the policy allows, otherwise built-in-only extensions | Every built-in theme passes its clone test (layout, and timing within 10%) and its walk, with a clean fit report |
| **IceBreaker** | IceBreaker's `design-system-docs/tokens.json` and its token generator | Tokens onto shared roles and `app.icebreaker.*`; the generator becomes the converter, and still emits the built-in defaults at build time | The default pack draws IceBreaker exactly as 1.0 does (screenshot comparison); start time within its baseline |

Grimmory's twelve palettes aren't a pack format; IceTome's own session turns them into packs in Phase 4b through the IceTome profile.

Anything the shared tokens can't express stays in that receiver's extensions, so **nothing is lost**. Every converter writes a layout preview (§7) and carries a **no-visible-change test**.

## 9. Phases, exit tests and gates

Eight phases, each closed by a gate. **The phase gates are the owner's.** Dates follow the master plan's Phase 3e (weeks 3–9) with 1.0 around **22 January 2027**.

**Since the Phase 3 gate (owner, 24 December).** Dates are forecasts, not promises: work starts when what it depends on is ready (the suite's rules of 24 December). Phase 4 started on 31 December, and 1.0 is forecast around **13 January 2027**. No test is cut to meet that date. From Phase 4 two threads share this repository, which is an exception to one session per repository:

- the **receiver thread** owns spec 0.2, the compiler, the checker, the receivers and the conformance suite;
- the **theme thread**, in its own worktree, owns the converters, `packs/` and the app profiles.

Each thread works on a fresh branch from `main` per pull request, and the coordinating session squash-merges them (the coordinating session's adjustment, 31 Dec). They work as a loop (below). The dates in the table are the original forecast, kept for the record.

**The slip.** Phase 0 was due in week 3 (7–13 December) and starts on 17 December, in week 4, because this plan wasn't on disk. Weeks 4–9 below absorb that week: Phase 1 is shortened by drafting the spec against the role list as soon as it is approved, and the receivers' parallel-worktree proposal (master plan Chapter 6, not yet approved) would give the week back. If it isn't approved, 1.0 is at risk of moving to about 29 January; this is flagged in the sitting queue with Phase 0's gate. **Phase 1 starts the day after the owner's role-list gate, whenever that lands;** its planned week (21–27 December) falls over Christmas, and every later date moves with the gate.

| Phase | Weeks (dates) | Goal and deliverables | Exit test | Gate |
| --- | --- | --- | --- | --- |
| **0. Decide and inventory** | 4 (17–20 Dec) | The plan (this file) and decision log; a read-only inventory of IceRom, IceTome, IceFin Player and IceBreaker; the **shared-role list** (30 to 40 roles) with each app's mapping; candidate extension types, receiver commands, scripted-action steps, the combined sound-event list and layout presets; the repository. Baselines for IceBreaker's start time and IceFin Player's theme load time in a lab guest | Every app's themable values are accounted for: mapped to a shared role, an app namespace or an extension | **The owner approves the shared-role list;** every decision in `DECISIONS.md` confirmed or left to veto |
| **1. Spec draft** | 4–5 (from the day after the role-list gate; planned 21–27 Dec, over Christmas) | JSON Schemas for pack, compiled pack and fit report; the policy file; the capability registry; the receiver standard; connectors (app profiles as data) | The sample packs validate; the policy rejects the hostile samples; every spec item has its reference page and guide section started | **Spec 0.1 approved** |
| **2. Compiler and CLI** | 5–6 (to 31 Dec) | `icetheme check`, `resolve`, `compile`, `convert`, `preview`; base-plus-overlay output; Kotlin and C++ type generation; checker rules with IDs | **The Glacier pack compiles for all three receivers**; the hostile samples fail with the right rule IDs | Compiler gate |
| **3. End-to-end spike** | 6 (28 Dec – 3 Jan); done 18 Dec | One pack applied in IceRom, IceFin Player's web layer and IceBreaker's testbed, each with its fit report | The pack applies in all three; every gap is listed with options | **The owner decides how each gap is resolved;** spec 0.2. _Decided 24 Dec (row 64); the decisions are in `DECISIONS.md`_ |
| **4. Receivers** | 7–8 (4–17 Jan); started 31 Dec | Spec 0.2 from the gap decisions. Then the conformance suite's core, then the receivers in order: web, QML/WebEngine (which contains the web one), Compose. Each is handed to the theme thread once it loads a pack safely and passes the core suite. The loop completes it | **Every receiver passes the conformance suite, with one converted proof theme each** (below); an unanchored review | Receivers gate |
| **5. Web app** | 7–8, interleaved with Phase 4, in this session | The container: check, live preview per receiver, compile and download, OIDC sign-in, update notices; signed amd64 and arm64 images | **One image compiles the same bytes as CI** | Web-app gate |
| **6. IceSuite test integrations** | 8 (11–17 Jan) | The three converters with no-visible-change tests; test builds of IceRom and IceBreaker; `icesuite-theme-profiles`, the Glacier pack and the IceSuite Motion pack | **One converted theme per receiver passes:** IceRom's default pack (web) with no visible change, Plaza (QML and WebEngine) with its clone test, and IceBreaker's default pack (Compose) with IceBreaker's start time within its baseline. IceFin Player's other themes are converted one at a time afterwards and hold up no release | Integration gate |
| **7. Release 1.0** | 9 (18–24 Jan) | Spec 1.0 frozen; packages and the container published after the owner's approval; the Theme Pack Standard proposed | Every release criterion met (below) | **Exit gate of Phase 3**; the owner approves publishing |

**Release criteria for 1.0:** spec 1.0 with every item's reference page, guide section and conformance tests; all three receivers pass conformance; IceRom's test build runs unchanged on IceTheme; the three proof themes (IceRom's default pack, Plaza, IceBreaker's default pack) pass their no-visible-change or clone tests; the web app's image reproduces CI's bytes; the PII scan is clean. (The repository went public on 31 December.)

**After 1.0, before the apps (owner, 24 December).** IceTheme 1.0 goes through the suite's refinement pass R1 with the other foundational projects before IceFin Player, IceBreaker or IceRom build it in. The Phase 6 test builds don't wait, because they test IceTheme and ship nothing. Tick-Tock isn't an IceSuite project: it may start once the receivers gate passes, with a short integration note naming the format version it may rely on. Any later breaking change is announced before it is made.

**Where the work runs.** The web app stays in this repository (binding decision 8). Phases 0 to 3 ran in one session. From Phase 4 the receiver thread and the theme thread share the repository (owner, 24 December), replacing the earlier proposal of three receivers built side by side. Phase 5 stays in the receiver thread, interleaved with Phase 4. The web app's own session is still not approved. Work goes up as pull requests to `Stealthx3/icetheme`, and the coordinating session reviews and merges them.

**The loop (Phases 4 and 6).**

- Each theme conversion shows what the receiver or the format lacks. The receiver thread extends it, and the theme thread carries on with the new version.
- Each discovery is a numbered row in `docs/exchange/LOG.md`. It is one of three kinds: a receiver fault (fixed), a format gap (the format is extended) or an app limit (it goes in the app's profile and to the coordinating session).
- Nothing is added that only makes one theme work.
- Every change comes with a conformance test that fails without it. After each change, every theme converted so far is checked again.
- The changes from one theme are batched into one numbered handover.
- Additions go ahead on the receiver thread's recommendation. Anything that breaks a converted theme or the approved format waits for the owner. **Test integrations never change another project's repository from here.** This session hands its converters, compiled packs and integration notes to the coordinating session, which routes each change to the session that owns IceRom or IceBreaker, or to a new one. Everything that runs an app runs in lab guests (VM Lab Standard, pool `VMDisks`).

**What the owner sees:** the shared-role list (end of Phase 0), spec 0.1 (Phase 1), the spike's gaps (Phase 3), the release (Phase 7), plus the repository's creation and publishing, which are always the owner's.

## 10. Adoption after 1.0

Scheduled by the master plan, not by this one: IceRom 3.0.0 and IceTome's theme engine in Phase 4b; IceFin Player 2.0 and IceBreaker 2.0 in Phase 4a; IceTome Reader from its start. The Theme Pack Standard for creators (Chapter 9) is proposed once 1.0 ships.

## 11. Risks

| Risk | Likelihood | Effect | How the plan absorbs it |
| --- | --- | --- | --- |
| Phase 0 starts a week late | Already true; absorbed | 1.0 slips toward 29 January | A short Phase 1; Phase 4 started on 31 December with two threads (owner, 24 Dec); flagged with the role-list gate |
| Theme formats keep drifting while IceTheme is built | Medium | Converters chase moving targets | The inventory pins each source's commit; converters are tested against the adopters' current packs at Phase 6 |
| Converted themes don't match their originals | Medium | Visible changes in the 2.0s | A no-visible-change test per converter; clone timing within 10%; anything the shared tokens can't express stays in extensions |
| Loading at run time slows IceBreaker | Medium | Slower start on handhelds | Built-in defaults stay generated at build time; compiled packs are flat values; measured against the Phase 0 baseline |
| The shared roles are too few or too many | Medium | Packs don't port, or creators drown | 30 to 40 roles chosen from what all four apps already have; app namespaces for the rest; the owner approves the list |
| Screen scripts don't fit scripted actions | High (Phase 0 found them to be whole screen implementations, about 42,000 lines) | IceFin Player themes lose behaviour, or packs carry code | Recommended for the spec: each theme's screens stay app code in IceFin Player, selected by the pack's layout preset; packs carry tokens, CSS, sounds, music and backdrops; only sounds, focus moves and animation triggers become scripted actions (`docs/inventory/comparison.md` §4). Confirmed by the spike (G1): the theme thread converts the themes one at a time, and until a theme is converted, the fit report says "adapted: partial" over it |
| Custom animations are misused | Low to medium | Flashing, dropped frames | The flash check; cost marks under the frame-rate safeguard; a required reduced alternative; no executable scripts |
| A receiver drifts from the spec | Medium | The same pack looks different per app | One conformance suite for all three; compiled packs carry flat values; receivers never resolve |
| The layout preview is a burden on creators | Low | Fewer packs submitted | `icetheme preview` draws a first version; the rule warns while writing and errors only on submission |
| A hostile pack escapes the sanitizers | Low | Script or tracking in an app | One policy file; hostile samples in the conformance suite; SVG and CSS sanitizers tested by fuzzing in CI [assumption] |
| The lost first edition differed from this one | Medium | A decision reversed later | Everything rebuilt is marked [reconstructed]; the owner may still export the first edition and the differences are reconciled then |

## 12. Open questions

Each is reversible and proceeds on the recommendation unless the owner vetoes it; none blocks Phase 0.

1. **The profiles package's name:** `icesuite-theme-profiles` [assumption].
2. **The archive extension:** `.icetheme` [assumption].
3. **Trust-level names and boundaries** (§5.2) [reconstructed]: settle in Phase 1.
4. **The 25 capability families** (§6.3) [reconstructed]: settle in Phase 1.
5. **The preview size limit** of 256 KB and the `preview.layoutByReceiver` field [assumption].
6. **The parallel receivers and the web app's own session:** settled by the owner on 24 December. Two threads share the repository (receivers, themes) in place of three receivers side by side; the web app's own session is still not approved, so Phase 5 stays in the receiver thread.
7. **The Phase 0 baselines** (IceBreaker start time, IceFin Player theme load time): measured on 18 December before the spike, in `spike/README.md`.
8. **Should the owner export the first edition after all,** this edition is reconciled against it and differences are logged.

## 13. Assumptions in one place

- [assumption] The profiles package is `icesuite-theme-profiles`; the archive is `.icetheme`.
- [assumption] Previews are capped at 256 KB; per-receiver previews are named under `preview.layoutByReceiver`.
- [assumption] The SVG and CSS sanitizers are fuzzed in CI.
- [reconstructed] The case study's content (§1.2), the trust levels (§5.2), the first checker rules (§5.3), the wording of the nine receiver rules (§6.2) and the 25 capability families (§6.3).

---

_Licence: this document is CC BY 4.0._
