# Changelog

All notable changes are recorded here ([Keep a Changelog](https://keepachangelog.com/en/1.1.0/)).

## [Unreleased]

### Added
- Handover H1: what converting IceRom's and IceFin Player's own themes showed the format lacked (exchange log rows 3, 5–9, 11, 13 and 15).
  - **Row 3, `contrast`:** a translucent surface is measured as it is drawn, over everything it may lie on, and the worst result counts. IceRom's default pack loses eight false findings and gains the two real ones that were missed.
  - **Row 5, icons:** slots `brand.icon` and `brand.icon.touch`, one square picture each; the receiver makes the sizes. The checker measures the picture.
  - **Row 6, the browser bar:** the web target `meta:theme-color`, one opaque colour that follows the active variant (`documentValues` in `src/webplan.ts`).
  - **Row 7, gradients:** target format `linear-gradient` with the app's `angle` on the web, and the parts `first` and `last` everywhere.
  - **Row 8, licences:** manifest `licenseFiles`, copied and hashed into the compiled pack; rule `license-files` warns in a draft, and is an error once submitted, when a licence wants its text in every copy and the pack names none. It covers fonts' `licenseFile` too. Glacier and IceRom's default pack stay drafts until they name theirs.
  - **Row 9, relative lengths:** `org.icesuite.relative` on a dimension token gives its length in `em` or `%`. The web draws it; other receivers draw the token's own value and report `adapted`.
  - **Row 11, audio:** `sounds` and `music` are optional for the web receiver, which hands the files to the app's own player; the registry says so with `optionalFor`. A declined or missing sound or music keeps the app's own on every receiver, where music fell back to silence.
  - **Row 13, fonts:** profiles gain `appFonts`, the fonts the app itself supplies.
  - **Row 15, colours the app works out:** the receiver settles the final values first, hands them to the app, and only then does the app compute from them, again after every change. Profiles list such colours in `appComputed`, so fit reports don't count them as missing.
  - **From the third reading of #7:** a pin reaches the scope elements inside it; the compiler and `icetheme fit` apply the receivers' size limits; `motion` can be fixed or pinned only at `reduced`; a scope has one `&` at most; and R9 says when to ask the user again (`fitGotWorse` in `src/fit.ts`).
  - **Left from the second reading of #7:** an empty `wallpaper` slot no longer counts as adapted, and `font-files` sees fonts named only in a `receiver` context.
- Spec 0.2, part 1: app profiles and fit reports (spike gaps G1, G3, G4, G5, G6, G7, G8, G15).
  - **App profiles:** target objects with `part` and a colour `format`; `readsPrefix`; `contexts` with web `values` and `web.scopes`; `pins`; `keepAppValues`; `fixedPairs`; `partial`.
  - **Fit reports:** per-role coverage, `context` and `region` items, and `findings`.
  - **Rule `contrast-app`.**
  - **Commands:** `icetheme fit` validates the profile and takes `--state`; new `icetheme profile-check`.
  - **Example profile:** rewritten for IceRom 5.4.1 and checked against its names.
  - **Review of #3 (coordinator's rulings, owner's veto open):**
    - the web receiver always writes an unconditional default block, and contexts override it;
    - precedence is kept values, then pins, then contexts, then the default block, with one entry per target;
    - every string that reaches CSS is restricted, in profiles and in compiled packs' modifiers;
    - scopes must tell contexts apart;
    - fixed pairs gain `layer`, and `when` resolves as the receiver would;
    - `partial` gains `when`;
    - `part` on a shadow list takes the first layer;
    - platform settings come from the vocabulary's new `platformSettings`.
  - **Second review of #3:**
    - a fixed context selects only its value;
    - roles reached through an alias count as drawn;
    - shadow lists report "first of N layers";
    - `against` refuses alpha with a clear message;
    - scopes and pin selectors need balanced brackets and quotes;
    - media queries are comma-free, and a list of them stands for OR;
    - scopes may be `{template, for}`;
    - the write order and specificity are specified, with `src/webplan.ts` and its tests;
    - platform settings gain `selects`, cited sources, a Qt WebEngine entry and Qt 6.12's motion preference.
  - **Changed for 0.1 profiles.** These now fail validation, where 0.1 accepted them:
    - a target written by two entries (a role and an alias for the same name);
    - target names outside the pattern (`--name` on the web, a dotted name for QML and Compose);
    - `aliases` on a QML or Compose profile;
    - aliases that don't point at a role's `--ice-` name;
    - unknown roles in `derive` or `fallback`.

    0.1 profiles without these still validate, but behave differently:
    - an empty target list now means "not drawn";
    - reports gain `context` and `region` items;
    - names and ids a profile can't resolve, and `fit` with an invalid profile, a profile for another receiver or malformed JSON, exit with status 2.
- Spec 0.2, part 2: the receiver standard and fonts (spike gaps G5, G9, G10, G12, G13, G16).
  - **Receiver standard:** R2 step 1 by a structural check, and steps 1–2 by the host process; R4's "theme default"; R5's neutral art, with the logo kept; §5 platform settings, recorded from each platform's documentation.
  - **Receiver declarations:** `systemFonts` and `platformSettings`.
  - **Profiles:** `neutralArt`, and fit-report slot items for empty art slots.
  - **Rule `font-files`.**
  - **Versions:** the compiler writes spec `0.2.0-draft` and reads packs written for 0.1 or 0.2.
  - **The review of #7 (blockers fixed; the coordinating session's rulings as MUST rules):**
    - the block plan covers every selectable context: a fixed context becomes the base, the receiver sets `data-ice-<modifier>` for contexts with no page condition, the user's overrides come before pins, and pins fix only the modifiers they name;
    - compiled asset paths must be relative and inside the pack, sizes are checked against `bytes`, and the policy gains `receiver` limits;
    - strict JSON and typed token values come from #5;
    - a declaration that omits `platformSettings` reads nothing;
    - empty slots the app covers are information, so packs can be clean;
    - font-files reads every variant and `type.*`, and generic names ignore case;
    - fonts gain `licenseFile`, carried as `fonts[].license` and `fonts[].licenseFile` (exchange row 2);
    - compiled packs are stamped with the lowest minor they need, with 0.1's schema kept frozen;
    - the receiver standard adds host-verified bytes only, refuse-don't-escape, live setting changes, every asset hashed, the last good pack kept across restarts, plain text from packs, namespaced pack fonts and the G12 marker.
  - **The second reading of #7:**
    - the user's overrides are written under every context block's selectors, so light mode or a preset no longer beats them;
    - every scope gets every variant: placeholders follow the page (the app's fixed value, or every listed one), and the receiver's attribute, now `data-ice-context-<modifier>`, reaches scopes that can't carry a condition; web scopes must start with `:root`;
    - the app's own reduced-motion switch counts where the context is chosen by `media`;
    - compiled font styles and weights, animation directions, fills and keyframes, and border, gradient and strokeStyle values have schemas, and the compiler refuses to write a pack receivers would refuse;
    - the unchanged full sample is stamped 0.1 again: a font's `license` is carried only in a pack that needs 0.2 for another reason;
    - a stored pack is checked again at every start (R9), never on its stored report's trust;
    - asset paths in the manifest and compiled packs are lowercase with no trailing dots or Windows device names, symbolic links are refused on every component, and the policy gains `receiver.maxTotalAssetBytes` (128 MiB);
    - `icetheme fit` and `profile-check` read strict JSON; the frozen 0.1 schemas refer only to frozen copies.
  - **The third reading of #7:** a web receiver writes the pack's whole font list and the app's own after it (`fontStack` in `src/webplan.ts`, exchange row 12), and only a receiver that must pick one family ends it early; names are compared without case. Animation and effect ids in compiled packs, and the ids they point at, are token paths.
  - **After #3's second review:** R4 gives the full web write order and specificity rule; §5 corrects the Qt accessor and adds reduced motion.
  - **Adapted to the rulings on #3:** declarations claim only platform settings the vocabulary backs; R4 states the precedence and the web default block; §5 cites a source page per claim; a 0.1-only receiver refuses a 0.2 pack on purpose.
- The Phase 3 spike (`spike/`), the Phase 0 baselines and the gap list; GitHub CI.
- The `icetheme` compiler (Phase 2): pack folders and `.icetheme` archives, DTCG token resolution with the shared roles' fallbacks and derivations, resolver variants and per-receiver overlays, compiled packs hashed over RFC 8785 canonical JSON, the policy checker with rule ids (new: `variants`, `integrity`), EBU R 128 loudness, WOFF2 font conversion, fit reports, `verify`, the layout preview generator, Kotlin and C++ types (`generated/`), and `npm test` / `npm run exit-test`.
- The Glacier pack (`packs/glacier/`), eight more hostile samples, two compiled-pack fixtures, and sounds and a CC0 test font in the full sample.
- The IceTheme 1.0 plan (2nd edition), decision log, vendored standards and the Phase 0 inventory.
- README sections (Goals, Screenshots with an architecture mockup, Features, Documentation).
- Spec 0.1 draft (in progress): JSON Schemas for the manifest, token files, resolver, actions, compiled pack, fit report and app profile; the 40 shared roles as data; the vocabulary; the 25-family capability registry; the policy file; sample packs (minimal, full, 19 hostile) and `npm run validate`.
- Spec 0.1 draft documents: the receiver standard (`spec/receiver-standard.md`, nine rules and the receiver declaration with its schema and example), the spec index (`docs/spec/README.md`), a reference page for each of the 17 spec items and a guide with a started section for each. `npm run validate` now checks declared capability families against the registry.
