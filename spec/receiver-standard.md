# IceTheme receiver standard

_Spec 0.2.0-draft, 31 December 2026. Normative. The nine rules come from the plan (§6.2). Spec 0.1 was approved on 18 December. The 0.2 changes come from the owner's decisions on the Phase 3 gaps (24 December) and are marked **0.2**._

A **receiver** is the library an app bundles to load IceTheme packs: **web** (IceRom, IceTome), **qml** (IceFin Player, IceTome Reader, with the web receiver for WebEngine views) or **compose** (IceBreaker). This document says what every receiver must do, whatever its platform, so that one pack behaves the same wherever it can and is safe wherever it can't. The conformance suite ([`docs/spec/reference/conformance.md`](../docs/spec/reference/conformance.md)) tests part of it and says which.

## 1. Terms

The key words **MUST**, **MUST NOT**, **SHOULD**, **SHOULD NOT** and **MAY** are to be read as in RFC 2119 and RFC 8174 when, and only when, they appear in bold capitals.

| Term | Meaning |
| --- | --- |
| **Compiled pack** | The one JSON document the compiler writes from a pack (`compiled-pack.schema.json`), with the assets it names. Receivers load nothing else. |
| **Variant** | One full, flat token map in a compiled pack, for one combination of the pack's modifier contexts (`scheme=light,preset=high-contrast`). |
| **Overlay** | One receiver's changes on top of a variant (unit conversion, receiver-specific values). |
| **App profile** | The data that maps shared roles, app tokens, slots, options and regions onto one app (`app-profile.schema.json`). |
| **Policy** | `policy/icetheme-policy.json`: trust levels, sanitizers, limits and reserved commands. |
| **Registry** | `spec/registry/capabilities.json`: the 25 capability families, their versions and fallbacks. |
| **Fit report** | What a receiver will do with a compiled pack, part by part (`fit-report.schema.json`). |
| **Trust level** | `untrusted`, `trusted` or `built-in` (policy `trustLevels`). |
| **Reserved command** | A command a pack can never take over or hide: `back`, `home`, `menu`, `quit`, `power`, `accessibility` (policy `reservedCommands`). |
| **Applying** | Making a compiled pack's values the ones the app draws with. |

## 2. Conformance

A receiver **conforms** to spec 0.2 (or 0.1) when it publishes a declaration (§3), follows rules R1 to R9 (§4), and passes every case of the conformance suite that applies to it. A receiver **MAY** be stricter than the policy; it **MUST NOT** be looser. Being stricter is declared in `stricter` (§3).

**0.2: a pass shows only what the suite tests.** The rules bind a receiver whether a case exists or not. What the suite covers, and what has no cases yet, is listed with [the suite](../docs/spec/reference/conformance.md#what-the-suite-covers) and not here, because it grows.

**The suite has its own version**, apart from the spec's (`version` in `spec/conformance/suite.json`). It holds the cases, the [harness protocol](harness-protocol.md) and what counts as a pass. A case that tests a rule already in the spec may be added under the same spec version; a new rule may not. A receiver says in its declaration which version of the suite it passed (`suite`, §3).

**0.2: a rule marked 0.2 binds a receiver that declares 0.2 for every pack it loads**, whatever minor the pack is stamped with, unless the rule says otherwise. Most packs need nothing new and are stamped 0.1, so a receiver that held only the others to these rules would leave out most of its checks.

**0.2: this text decides over the reference code.** Some rules name a function in the compiler as the reference, to show one way to do it. Where the code does something else, the code is wrong and gets a fix. Where the text can't be meant as it stands, the text is corrected in a patch of this standard, which says what a receiver has to change ([versions and corrections](../docs/spec/README.md#versions-and-corrections)).

**0.2: effects and scripted actions are provisional**, until one app uses them. The registry marks both families (`provisional`), and a fit report **MUST** mark each of their items (`provisional: true`).

- **Frozen like the rest, also for packs that hold them:** what the schema accepts, the caps and references in R2, the trust they need, fallbacks and reduced motion (R4 to R6), and that a receiver may decline them. A receiver never has to draw an effect or run an action.
- **Provisional:** which effects exist and what parameters they take; what `intensity` does; where and when an effect, or the animation it falls back to, shows; whether an action's steps run together or one after another; and what `play-music` and `hold-music` do over time.
- The provisional parts **MAY** change in a later minor (0.3), never in a patch, without counting as a break and without the old behaviour being kept. Such a change raises the family's version in the registry. A receiver that uses them **MUST** therefore declare the family version it follows (`capabilities`, §3), and its fit reports copy it (D3).
- **Which version a pack uses** is in its `coverage.families`. For a provisional family that **MUST** be the version the receiver declares. For any other version, higher or lower, the receiver applies the family's fallback (R5), since the same name may mean something else there.
- Animations are not provisional.

An app that bundles a conforming receiver conforms when its app profile validates against `app-profile.schema.json` and names only roles, slots, sound events, options, presets and families that exist in the spec.

## 3. What a receiver declares

Every receiver build ships a **receiver declaration** that validates against [`schema/receiver.schema.json`](schema/receiver.schema.json). Example: [`examples/receiver.web.json`](examples/receiver.web.json).

| Field | Meaning |
| --- | --- |
| `format` | Always `icetheme-receiver`. |
| `id` | `web`, `qml` or `compose`. |
| `version` | The receiver library's semantic version. |
| `spec` | The spec minor versions whose compiled packs it loads, such as `["0.1"]`. |
| `policy` | The policy version it enforces. |
| `suite` | **0.2.** The version of the conformance suite of which this build passed every case that applies to it, such as `1.0.0` (§2). Never a draft. Left out, the build claims no pass, and so doesn't conform yet. |
| `capabilities` | Each capability family it supports, with the family version, such as `{"color": 1, "animations": 1}`. A family left out is unsupported. |
| `effects` | Engine effect names it provides itself; an app profile may add `app.<app>.` effects. |
| `systemFonts` | **0.2.** Whether it can load an installed font by family name. Default `true`; the Compose receiver says `false`. |
| `platformSettings` | **0.2.** The system settings it reads (`contrast`, `reduced-motion`), each with how. A setting left out is not read (§5). |
| `stricter` | Where it is stricter than the policy, in words. |

Rules for the declaration:

- D1. A receiver **MUST** declare every family that the registry marks as expected of it (`expected` includes its id) and does not mark `optional`. `npm run validate` checks this for the examples. **0.2, one exception:** a receiver whose app plays none of a pack's animations **MAY** leave `animations` out. It conforms: it then plays none at all, and its fit reports say so. What R7 says of pictures that move holds for it all the same.
- D2. A receiver **MUST NOT** declare a family version higher than the registry's.
- D3. A receiver **MUST** copy its declared `capabilities` into the `receiver.capabilities` of every fit report it writes, so the report says what it was judged against.
- D4. The compiler reads declarations to fill a compiled pack's coverage and to write build-time fit reports. A receiver's real behaviour **MUST** match its declaration.
- D5. The capabilities an app uses at run time are the declared families **narrowed by its app profile's** `capabilities`. An app that turns a family off says so in its profile, never by editing the receiver's declaration.

## 4. The nine rules

Each rule has an id (R1 to R9) that fit reports and the conformance suite refer to.

### R1. Compiled packs only

- A receiver **MUST** load only compiled packs (`format: icetheme-compiled`).
- It **MUST NOT** read `theme.json`, token files, resolver documents or action files from a pack source, and **MUST NOT** resolve references (`{…}`), fallbacks, derivations or resolver contexts itself.
- It **MAY** choose among the variants the compiled pack already holds; choosing is not resolving.

_Why:_ the hard work (references, modes, conversion, checks) stays in one place, and every receiver sees the same values.

### R2. Check before apply

Before using any part of a compiled pack, a receiver **MUST**, in this order:

1. refuse a pack written for a spec minor it doesn't declare. Then refuse every document that the compiled-pack schema of the newest minor it declares refuses. **0.2:**
   - The bytes must be strict JSON: UTF-8 with no byte-order mark, no member name twice in one object, no lone surrogate, no number too large for a double (`1e400`), nesting no deeper than 32. Numbers are doubles, as RFC 8785 has them: every number becomes the nearest double, however many digits it has. One too small becomes 0. One that would round to infinity refuses the pack. The document's own object is at depth 0 and each object or array inside another is one deeper, so 33 may be open at once, and a 34th refuses the pack. Strings, numbers and literals don't count.
   - The document must be no larger than the policy's `receiver.maxCompiledBytes`.
   - The receiver may use schema validation or its own checks. Either way it refuses whatever the schema refuses; the conformance suite's malformed packs test this.
   - **These references lead somewhere.** The receiver refuses a pack in which any of them fails, though the schema can't see it:
     - a modifier's `default` is one of its `contexts`;
     - `variants` has exactly one entry for every combination of the contexts in `modifiers` (a key holds only the pairs that differ from the modifiers' defaults, and is `default` when none do), all keys name their modifiers in the same order, and every key in `overlays` is one of them;
     - an animation's `reduced` is `none` or one of the pack's `animations`, and one that doesn't itself move. An animation moves when any of its keyframes has a `translateX` or `translateY` other than 0 in any unit, a `scale` other than 1, or a `rotate` other than 0; a member that is missing is at rest;
     - an effect's `fallback` is `none` or one of the pack's `effects` or `animations`, and following fallbacks from effect to effect never comes back to one already passed. An id is looked up in `effects` first, then in `animations`;
     - an action's `play-animation` names one of the pack's `animations`. The step holds the reference as `{<path>}`: drop the braces and a final `.$root`, then look it up. `{motion.animation.card-rise}` is the animation `motion.animation.card-rise`.

     The list is complete. Any other name the pack doesn't have refuses nothing: it is ignored and reported under R3. `referenceProblems()` in `src/compiled.ts` is the reference.
   - **Its caps come first.** A pack has at most 64 modifiers with at most 64 contexts each, 64 variants, 1024 animations, 1024 effects, and 1024 roles in each list of `coverage.given`. The schema says so, and a receiver checks these before it follows any reference, so a small file can't keep it busy.
   - The spec keeps one compiled-pack schema per minor (`spec/schema/frozen/` holds 0.1's).
2. recompute the hash (SHA-256 over the RFC 8785 canonical JSON with `hash` removed) and compare it with `hash`. Then, for **every** asset the pack names, sounds and fonts included, **0.2:**
   - the path must follow the manifest's rule (lowercase, relative, inside the pack, no segment that starts or ends with `.`, no Windows device name) and be read only from the pack's own files, never fetched from anywhere else;
   - no component of the path, folders included, may be a symbolic link. Whoever reads the file system checks this; a page that fetches over HTTP can't see one;
   - the pack must name at most `receiver.maxAssets` assets, and all their `bytes` together must be within `receiver.maxTotalAssetBytes`, both checked before any file is read. Each mention counts, even of a file already named;
   - the file's size must equal the asset's `bytes` and be within `receiver.maxAssetBytes`;
   - its SHA-256 must equal the asset's `hash`.

   Any mismatch refuses the pack. An asset without `media` counts everywhere as what its name's ending means: in the checks, for the limits on pictures below and in how it is served;
3. find the pack's trust level: `trusted` only if an administrator bound that level to this exact hash, `built-in` only if the pack ships inside the app or carries its publisher's signature, otherwise `untrusted`.

**0.2: which rule a refusal names.** Every refusal names the rule for a check that failed. A receiver may stop at the first or report them all, so it may name others too:

| What failed | Rule |
| --- | --- |
| The spec minor isn't one the receiver declares | `integrity` |
| The document's size, its strict JSON, the schema (asset paths and `media` included), or one of the references above | `schema` |
| The document's hash | `integrity` |
| An asset: missing, a symbolic link, another size or SHA-256 than its entry says, one over `maxAssetBytes`, or together over `maxAssets` or `maxTotalAssetBytes` | `integrity` |
| The pack's own values break a reserved command (R8) | `reserved` |
| Nothing in the pack: the receiver couldn't put it into use (R9), for example because the page failed during the switch. A file that can't be decoded is left out instead | `apply` |

A refusal is reported as a fit report with `outcome: refused` and at least one entry in `refusals`. A changed pack has a new hash and is a new pack: trust never carries over. **0.2:** the hash covers `compiler.version` too, so a pack compiled anew by another version of the compiler is a new pack even when nothing else changed, and whoever trusted it is asked again. A receiver **MUST NOT** treat the two as the same.

**0.2: the host may verify.** Steps 1 to 3 **MAY** be carried out by the receiver's host process, against the receiver's own `spec` list. This applies when the receiver runs where the checks can't be made, as with a page on a plain-http origin, where browsers give no Web Crypto. Hosts that can do this include IceRom's start-up compiler and IceFin Player's native side.

- **A page that doesn't check the bytes itself refuses by default.** It **MUST** accept a pack only as the document and asset bytes its host verified, handed over through a channel the pack can't write to, and **MUST NOT** fetch any of them again from anywhere else. An address at which the host itself serves exactly the bytes it verified is such a channel; no other address is.
- **A page with no such host checks the bytes itself.** It fetches the document and each asset once, makes steps 1 to 3 on those bytes and uses those same bytes, never a second fetch. It **MUST** carry its own SHA-256 where the browser gives none, rather than skip step 2.

**0.2: a compiled pack is stamped with the lowest minor it needs.** Recompiling a 0.1 pack keeps 0.1 receivers able to load it. A receiver that declares only an older minor refuses a newer pack under step 1, on purpose.

**0.2: decoding.** A decoded image larger than the policy's `receiver.maxImagePixels`, or wider or taller than `receiver.maxImageSide`, is declined. So is any asset that can't be decoded (an image, a sound, a font). The fit report says so, and the rest of the pack still applies. A receiver may find this out only when it draws the file. The slot then falls back (R5), and the report needn't be written anew.

### R3. Ignore and report

- A receiver **MUST** ignore, without failing, every part of a valid compiled pack it can't use: a family it does not declare, another app's namespace, another receiver's extensions, a slot, sound, option value or preset its app profile does not list.
- It **MUST** report each such part in the fit report as `declined` with `why`, and each part it uses in a changed form as `adapted` with `how` and `why`. Where the vocabulary or registry names a nearer value (an option value such as `surface.material: glass` → `translucent` → `solid`, a fallback slot), the receiver **SHOULD** adapt to it rather than decline.
- It **MUST NOT** decline the whole pack for a part it can't use. One pack may target all three receivers without failing in any.
- **0.2:** a preference that controls a modifier or an option the pack doesn't have is `declined`: there is nothing to choose. An action may play a sound event or a music slot the pack has no file for; that isn't a missing name, and the app's own sound or music plays where it has one.
- A part above the pack's trust level (for example an extension in an untrusted pack) is `declined` with `rule: trust`, but an effect gives way to its `fallback` (R5); the rest of the pack still applies.

### R4. One layer order

A receiver **MUST** build the values it applies in this order, each layer overriding the one before:

1. **Base:** the variant whose key matches the active contexts (`scheme`, `preset`, `input`, `time`, `motion` and any `app.<app>.` modifier the pack uses). A key holds only the pairs that differ from the modifier's default, and is `default` when none do: with the default `scheme=dark`, dark high contrast is `preset=high-contrast`. A context the pack does not define falls back to the modifier's `default` in `modifiers`.
   - **0.2: a receiver MUST find a variant by the set of its `modifier=context` pairs**, whatever their order in the key. It **MUST NOT** build a key from the member order of `modifiers` and look only for that: the hash doesn't cover that order, and some JSON readers sort members (Qt's `QJsonObject` does).
   - **Where the order of modifiers decides a tie**, it is the order inside the variant key with the most pairs, which the hash does cover. A modifier with one context is in no key and decides nothing. Two contexts of one modifier follow the order of its `contexts` list, which the hash covers too. `variantFor()` and `modifiersOf()` in `src/compiled.ts` are the reference.
2. **Receiver overlay:** `overlays.<receiver id>.<variant key>`, if present.
3. **Active run-time contexts** the variant can't express: reduced and low motion (R6) and the input mode's focus behaviour.
4. **App profile:** role targets, app-token fallbacks and `derive` entries, applied to the values above. **0.2, in this order of precedence, highest first** (the user's overrides, layer 5, win over all four):
   1. targets the app keeps (`keepAppValues`) while the pack doesn't vary their modifier;
   2. pins;
   3. the active contexts;
   4. the default.

   The app's kept values are never written while the pack doesn't vary their modifier.

   **An app token that the active variant lacks,** the receiver's overlay included, takes the profile's `fallback`. Without one it takes the value of the pack's `default` variant, and without that the app's own. A web receiver writes that value in each block whose variant lacks it, or a light page would show the dark value there. A pin's `values` and effect parameters keep their own rules.

   **A target that takes a part of a shadow** (`part`) is left unset in a variant whose shadow is an empty list. On the web the receiver **MUST** write `initial` there, or the target keeps another variant's value. For the app this means that `var(--x, …)` takes its second value, and that a declaration which uses the variable without one becomes invalid, so there is no shadow. In QML and Compose the target goes back to the app's own value.

   **A web receiver MUST write its blocks in this order:**

   1. **The base block**, unconditional: the pack's `default` variant with every `fixed` context applied. A `{name}` placeholder is the page's own state, whether or not the pack has that modifier. In every block it expands to the app's fixed context, or else to every value the profile lists, except that a block for one context of `name` takes only that one. A pack therefore never disappears under a context it doesn't define, and an app fixed at light is drawn light.
   2. **One block per variant the app can select.** Variants with fewer contexts that differ from the base come first; ties go in the pack's modifier order, then in the order of each modifier's `contexts` (layer 1). **Every scope gets every one of these blocks**, because every scope has the base block's values to override.
   3. **The pins**, in the profile's order. A pin fixes only the modifiers it names, and the others follow the active contexts, so high contrast still reaches a pinned sign-in screen. For each selector `S` a scope gives a block, and a pin's selector `P`, the pinned block goes under two selectors:
      - `S :is(P)`, for the pinned element itself, whose content inherits from it. Plain `S P` would want everything `P` names to be below `S`, and lose a pin such as `.is-login .auth` when `is-login` is on the root element;
      - `S:is(P, P *)`, for the scope's own element when it is inside the pinned one or **is** it, the root element included. Otherwise a `.v-theme--light` element on a pinned dark screen would take its values straight from the blocks above.

      The second **MUST** be at least as specific as every block above, earlier pins included; repeating `:root` raises it without changing what it matches. From the second pin on, so must the first. **A later pin therefore wins** where two cover one element, so a pin inside another is listed after it.
      - **A pin's `values`** give a target from an app token instead. That token follows the **active** contexts, not the pinned ones, so a pack may set it per mode: IceRom's own sign-in fields follow light mode, while another pack keeps them dark there. On a scope's own element the active contexts are the ones that element shows, as in the blocks above. In a context where the pack doesn't set the token, the target takes the pinned context's value, as it would without `values`; the token's own `fallback` plays no part. The value is written with the target's own `part` and `format`. QML and Compose receivers follow the same rule on the pinned `screen`.
   4. **The user's overrides** (layer 5), last, under the selectors and media of every block before them, the pins' included. Written under the base block's selectors alone they would lose to a more specific context block. **A pin fixes contexts, not the user's choices**, so the user's accent shows on a pinned screen too. QML and Compose receivers apply the same order: the pinned context's value, then the user's.

   How each context is selected on the page:

   - A context the profile gives a `condition` or `media` uses them.
   - Everything else uses the attribute `data-ice-context-<modifier>="<context>"` on the root element, with every dot in the modifier's name as `_`: `data-ice-context-app_icerom_x`. No modifier's name holds a `_`, so two never share one. This covers a context with neither: a preset chosen on a pack preferences page, reduced motion (R6), or a platform setting the receiver reads in script. It also covers a context with a `condition` in a scope that can't carry it: one with no `&`, or one whose `for` leaves the modifier out.
   - The receiver **MUST** therefore keep that attribute set on the root element, to the active context, for every modifier of the pack the app can select, however the context was chosen. A web scope's template starts with `:root`, so the attribute always has a place.
   - **At most one context of a modifier should hold at a time;** the profile's author sees to that. Where more do, the active one is the last of them in the modifier's `contexts` list. Two count out of turn: the context of the base block comes first, and `motion=reduced` last, whoever asked for it (R6). Reduced motion counts last also when it is the base block's own context; it then gets a block of its own.
   - Where the profile chooses reduced motion by `media` or `condition`, the block is written twice: once under those and once under the attribute. The app's own switch and the system each count alone (R6), whichever of them the profile names.
   - A context the app can't select is never written.

   **Specificity.** Every block's selectors **MUST** have at least the specificity of the base block's selector from the same scope. Conditions only add to a template, so of two blocks matching with equal specificity, the later one wins. Two contexts of one modifier may have conditions of different weight, such as two classes for one and only `media` for the other. So a block **MUST** also be at least as specific as every earlier one that names the same modifiers in the same scope; repeating `:root` raises it. Each modifier's `media` wraps the block in its own nested `@media`, and a list of queries means any of them.

   `src/webplan.ts` (`blockPlan`) is the reference plan, tested in `test/webplan.test.ts` and, for pins, in a real browser (`npm run browser-test`).

   **Refuse, don't escape.** A string from a profile or compiled pack that breaks the schema's patterns refuses the whole pack. A receiver **MUST NOT** try to escape or repair it. Notes for implementers:

   - **Font family names are the one free text that reaches CSS.** A receiver **MUST** write each as a serialised CSS string (CSSOM's "serialize a string": quoted, with `"`, `\` and control characters escaped) or set it through the CSSOM or `FontFace`, never by joining strings. Generic families stay unquoted keywords. The system names `-apple-system` and `BlinkMacSystemFont` are plain identifiers and stay unquoted too, as style sheets write them.
   - **An id is not a CSS name.** A token path holds dots, so `@keyframes motion.enter` is invalid. A receiver that writes an animation or effect id into CSS **MUST** write `ice-<pack id>__<id>`, with every dot as `_`: `ice-glacier__motion_enter`. Pack ids and token paths can't hold a `_`, so two ids never get the same name, in one pack or across two, and none meets the app's own. `cssName()` in `src/webplan.ts` is the reference.
   - **Everything else a pack says in words stays out of CSS and HTML.** Option values, layout parameters, haptics, preference labels, a pack's name, author and licence are never joined into a style sheet or markup. Where the page needs one (an option as an attribute, a label as text), the receiver sets it through the DOM.
   - **Options and layouts are closed lists.** A shared option, layout preset or preset parameter takes only the vocabulary's values; the compiled schema holds them, so a pack with another is refused (R2). A new value therefore needs a new minor spec version. An app's own (`app.<app>.…`) takes a number, a boolean or a plain name of at most 64 characters.
   - **What may select a context on the page is a closed list too.** A `condition` takes classes, ids and attribute tests, and so does a scope after its `:root`; `media` takes `prefers-contrast`, `forced-colors`, `prefers-color-scheme`, `prefers-reduced-motion` and `prefers-reduced-transparency`. No pseudo-class: a browser drops a whole rule for a selector it doesn't know, and with it every value in that block. The list grows by a change to the spec that brings three things: the app profile that needs the new entry, browser support in every browser the suite's apps support, and a case in `npm run browser-test`. A pin's selector may hold pseudo-classes, because inside `:is()` an unknown one only makes the pin match nothing.
   - **`$` isn't always the end of the string.** The schema's patterns are ECMAScript, where `$` matches only at the very end. In other engines (QML's C++ side with `QRegularExpression`, Kotlin's `Regex`) `$` also matches before a final newline, so `name\n` would pass. QML and Compose receivers match the whole string (`QRegularExpression::anchoredPattern` or `\z`; `matchEntire`).

   If an app styles a pinned element itself with higher specificity, its own value wins there.
5. **User overrides:** the user's own choices (a custom accent, an option value picked on a preference page, density). They win over the pack, never over the policy. A preference page that picks a modifier context (`preset`, `scheme`, `time`) changes the active contexts, so it selects the layer-1 variant instead.

**0.2: colours the app works out itself.** Some apps compute further colours at run time from the ones in effect, such as text that must read on whatever accent the user picked. The order is fixed:

1. The receiver settles the **final values**: every layer above, the user's overrides included.
2. It hands them to the app.
3. **Only then** does the app compute its own colours from them.

- This **MUST** happen again after every change of pack, context (the scheme included) or user override, and when the pack is removed.
- The app draws the new values and the colours computed from them together, as one switch (R9), never a new accent with text computed from the old one.
- The receiver never writes such a colour and never reads one back. The profile lists each in `appComputed`, so it can't be a target, and the fit report doesn't count a role it stands in for as missing. Entries marked `user-override` (below) are the exception to both: the receiver writes those.
  - When the pack itself gives that role to this receiver, in any variant (`coverage.given`), its value isn't drawn, and the report says `adapted`. A pack stamped 0.1 says so only for its default look (`coverage.roles`), so the report adds that it can't know about the others. When the value was only derived or a fallback, nothing of the pack is lost, and the group stays `applied` with the fact in `how`.
- **Some are worked out only after the user's choice.** IceBreaker takes `cs.primaryContainer` from the pack until the user picks an accent, and from then on computes it. The profile marks such an entry `when: "user-override"`. Its name is then a target as well: the receiver writes the pack's value, and the app's own replaces it only while the user overrides one of the roles in `from`.
- **The app computes once for each set of values drawn**: for the active contexts, and again for each pin, from the values the pinned part draws. One result for the whole page would be wrong on a pinned dark screen in light mode.
- The app answers for these colours' contrast. The compiler can't check them.

**0.2: "theme default".** An app preference that a pack can also set (an accent, a corner radius, a font) **MUST** have a "theme default" state, and that state **MUST** be its default.

- In "theme default" the pack's value shows. With no pack applied, the app's own built-in value shows, so nothing looks different.
- On upgrade, a stored value equal to the app's old default becomes "theme default". Any other stored value is the user's choice and is kept. The migration **MUST** run once, recorded by a stored marker, so a user who later picks the old default value on purpose keeps it.
- A preference without this state would hide the pack whatever the user wanted (spike gap G12).

The plan's wording "base, receiver overlay, active contexts" is the same order: the compiler has already folded the pack's contexts into its variants, so the receiver picks the variant first.

**0.2: motion is the same in every mode.** An animation is the same in every combination of contexts, the receiver's own included: the same duration, delay, easing, keyframes and other fields. So is an effect, with one exception: a parameter that names a token takes the active variant's value. The compiled pack therefore holds each once. The checker refuses a pack whose animation or effect differs between modes, or exists only in some (rule `motion-modes`).

**0.2: effect parameters.** A parameter that is a string names a token, whose value comes from the active variant and the receiver's overlay. If any variant lacks that token, the receiver **MUST** decline the effect and play nothing for it, its fallback included. The same holds when it reaches such an effect through another's `fallback`, and under reduced motion and in low-power mode (R6): the walk ends there.

**0.2: colours.** A colour's `components`, in its `colorSpace` and with its `alpha`, decide what is drawn. A component of `none` counts as 0, and a missing `alpha` as 1. `hex` is there for people who read the file: a receiver **MUST NOT** draw it, since it may be missing, rounded, or for a wide-gamut colour only near, and the checker measures contrast on the components.

- **A colour outside sRGB:** a receiver that draws in sRGB converts the components to gamma-encoded sRGB and then **MUST** limit each channel to 0–1 on its own, with no other mapping. That includes a colour given in `srgb` whose components lie outside 0–1. The compiler converts and limits colours of every other space for QML and Compose, in their overlays, but passes an `srgb` one that has a `hex` on as it is.
- **Wider screens:** the web receiver **MAY** draw a colour wider than sRGB and leave the mapping to the browser. A QML or Compose receiver draws in sRGB, and where its overlay holds a colour, that is the sRGB one already. An overlay may lack a colour. The receiver converts whatever its overlay doesn't hold.
- **How colours are converted:** as [CSS Color 4, the W3C draft of 17 December 2026](https://www.w3.org/TR/2026/CRD-css-color-4-20261217/), has it, for every colour space. The date matters: `rec2020` is gamma 2.40 there and had another curve in older drafts. A browser may follow another draft.
- **Rounding:** a receiver that needs whole numbers multiplies a channel by 255 and rounds to the nearest. A difference of one step in a channel is allowed, since conversions differ by a hair. `toSrgb()` in `src/color.ts` is the reference for both.

**0.2: gradients.** A gradient token has no direction; the app gives it. Where neither the profile's `angle` nor the app's own drawing gives one, every receiver (web, QML and Compose) draws it from top to bottom, the first stop at the top. That is CSS's own default (180 degrees).

**0.2: relative lengths.** A `dimension` with `relative` is written on the web as that length (`1.1em`, `50%`), and its `value` is ignored. The number is written as RFC 8785 writes it, with the unit right after it: `0.5em`, never `.5em` or `0.50em`. Every other receiver uses `value` and reports the length as `adapted`.

- `%` is allowed only on `radius.*` and `app.*` tokens, and a radius or `size.focus.width` can't be negative, plain or relative; a compiled pack that breaks this is refused (R2). CSS drops a whole declaration for one value it can't take, so `outline: 50% solid` would remove the focus ring.
- A target marked `relative: false` in the app profile feeds a property that takes no such length, or a value the app reads in script. There the web receiver **MUST** write `value`, also when a pin gives that target its value, and the fit report says `adapted`. Everywhere else it writes the relative length. The receiver can't know what a variable feeds, so this is the profile author's to say.
- A role's `--ice-` name always carries the pack's length as given, and so does an alias, which is a second name for it. A property that takes no such length reads an ordinary target marked `relative: false` instead.
- `lengthValues()` in `src/webplan.ts` is the web reference, and `spec/conformance/lengths/` holds the cases.

### R5. Registry fallbacks

- When a pack uses a family the receiver does not declare, or a version higher than it declares (for a provisional family, any version but the one it declares, §2), the receiver **MUST** apply that family's `fallback` from the registry.
- It **MUST** report the family in the fit report (`kind: capability`, status `adapted` with the fallback as `how`, or `declined` when the fallback is to do nothing).
- **0.2, effects:** when a receiver can't draw an effect, it follows `fallback` from effect to effect to the first one it can draw, to an animation, which it plays, or to `none`. It can't draw any effect of a pack without the trust for `effects`, without that family itself, in an app that doesn't use it, or when the user switched effects off. An animation it can't play counts as `none`. The report says `adapted` when something else plays and `declined` when nothing does, and names the `rule` (`trust`) in both cases. An animation that flashes too fast or waits for a yes (R7) plays nothing, so an effect that ends at one is `declined`, with `rule: consent` where it waits. `standInFor()` in `src/compiled.ts` is the reference, here and in R6.
- Slot fallbacks follow the vocabulary (`brand.mark` → `brand.logo`, `cover.unmatched` → `cover.missing`, …).
- **0.2:** next, for sign-in art and placeholder covers, comes the app's **neutral art in the pack's colours**, where the app profile lists the slot in `neutralArt`. Only then comes the app's own art.
- **An empty `background.app`** **MUST** fall to `color.background`, then to neutral art; never to the app's brand art.
- **The app's logo always stays** (`brand.logo`, `brand.mark`) unless the pack supplies its own (owner, 24 December).
- The fit report lists each empty slot the profile uses, with what it got:
  - the pack's own fallback slot, the app's logo, `color.background` or neutral art are information (`applied` with `how`), so a pack can still be clean;
  - the app's own brand art is `adapted`.
- **0.2, fonts:** family names are compared without regard to case. A **pack font** is one this receiver registered from the pack; one it declined or couldn't load doesn't count.
  - **A receiver whose platform picks a font for each character (the web)** **MUST** write the pack's whole list, in order, and after it the app's own list: the value the target has without a pack. Where the profile gives that list beside the target (`ownFonts`), the receiver **MUST** use it, unless the app passes it another list while it runs. Otherwise it reads the value on the root element before it draws the first pack. If it finds nothing there, it **SHOULD** tell the app: an app that sets the target on another element has to give `ownFonts`, or its list is missing. A target that takes a whole `typography` token gets the list only from `ownFonts`, since its value on the page is a `font` shorthand. In the pack's list, the receiver changes only the names of pack fonts, to their namespaced ones (R7); a declined font keeps its original name. The app's list stays as it is, also where it names a family the pack brings. Ending the list early would lose characters, since a list may start with a font that has only flags, as IceRom's does. Ending it without the app's list would give the browser's default where nothing in it is installed.
  - **A receiver that must pick one family (QML, whose `font.family` takes a single name, and Compose)** takes the first pack font in the list, or a font the app itself supplies (`appFonts` in its profile, read only when `systemFonts` is false), then the first installed family if it can load fonts by name (`systemFonts`), then the first generic family, then the app's own font. It skips a declined font.
  - `fontStack()` in `src/webplan.ts` is the web reference.

### R6. Reduced motion

- A receiver **MUST** follow the platform's reduced-motion setting where the vocabulary records it can read it, and **MUST** let the user turn reduced motion on within the app.
- **0.2: the app's own switch always counts.** Turning reduced motion on in the app **MUST** reduce motion even where the profile chooses the context by `media` and the system asks for full motion. Either one is enough. So a profile **MUST NOT** fix or pin `motion` at anything but `reduced`.
- **0.2, live changes:** a change to the contrast or reduced-motion setting while the app runs **MUST** be followed at once, with no new fit report.
- **0.2:** a receiver **MUST** read only the settings in the vocabulary's `platformSettings` that it declares. A source not in the vocabulary (the desktop portal for Qt 6.8, say) may be added there with its documentation; until then the app's own switch stands in.
- Under reduced motion it **MUST** pick the `motion=reduced` variant when the pack has one, play each animation's `reduced` alternative instead of the animation (or nothing for `none`), and use each engine effect's `fallback`. **0.2:** `reduced` is followed once, never again from the alternative. No effect plays: the receiver follows `fallback` past every effect to `none` or an animation (or to an effect that lacks a token, which ends the walk with nothing, R4), and of that animation it plays the `reduced` alternative. So a fallback may be an animation that moves.
- **0.2:** reduced motion wins over every answer (R7). Under it a receiver **MUST NOT** use a style sheet that needs the `motion` answer, plays only `reduced` alternatives, and shows every picture of the pack that moves by itself still (R7), at every trust level and whatever was answered. An alternative still needs what R7 asks of it: it isn't too fast, and a stranger's has its yes. Reduced motion doesn't remove still patterns.
- In its own low-power mode (`motion=low`) it **SHOULD** play `heavy` animations' reduced alternatives and `heavy` effects' fallbacks. **0.2:** it finds a fallback as in R5, passing over `heavy` effects, and of a `heavy` animation it ends at it plays the `reduced` alternative. An effect without `cost` is `light`.
- It **MUST NOT** play an animation whose `reduced` is missing; the checker refuses such packs before they are compiled, so meeting one means the compiled pack is invalid. **0.2:** R2 refuses such a pack, and one whose `reduced` names no animation or one that moves.

### R7. No pack code

- A receiver **MUST NOT** execute code from a pack: no script, no expression, no dynamically loaded component, no shader compiled from source.
- Scripted actions run only through the receiver's **policy interpreter**, which accepts only the steps in `actions.schema.json`, enforces the policy's `actions` limits (steps per action, total duration, targets) and requires the pack to be `trusted` or `built-in`.
- Extension CSS **MUST** be sanitized again on load with the policy's rules for the pack's trust level, and every SVG asset with the SVG rules. A file that fails is declined, never partly applied, and rebuilding it without the bad part counts as partly applying it. The pack still loads: the file counts as missing, and its slot falls back (R5).
- **0.2, three results for a style sheet:** the check **MUST** sort each one into fine, refused, or waiting for a yes. The policy's `css` section says what refuses it, and `consent` what it needs a yes for. A sheet is used whole or not at all. A refused one stays refused, whatever anyone answers.
  - **`style-sheet`** is needed for every sheet of an `untrusted` pack, since it can hide, move, cover or disguise parts of the app.
  - **`motion`** is needed for every sheet with motion that nobody can judge (see "Motion in extension CSS" below), at every trust level.
  - A sheet can need both.
- **0.2, consent:** a receiver **MUST NOT** use a sheet that needs a yes before the app has passed one on for this pack's hash, for everything the sheet needs. Until then it draws the rest of the pack.
  - It **MUST** name these sheets in its fit report's `consent`, with what each needs and why, the same whatever was answered. Which answers hold now comes from a call of the receiver's, such as `consentState()`, and is never stored.
  - **An answer** holds the pack's hash, `style-sheet`, `motion` and `animations` (see "the pack's own animations" below). Only `true` is a yes. It replaces the whole earlier answer for that hash; a member left out is a no. The receiver **MUST** use the latest answer at the moment it switches (R9), also when it came while the pack was loading. An answer for one hash doesn't change that of another.
  - **Nothing of an old yes stays behind.** Loading without an answer is a no to everything. When trust is withdrawn, the receiver itself **MUST** forget every answer for that hash, `motion` included. When another person takes over, it **MUST** forget every answer.
  - The receiver **MUST NOT** ask the user itself, store an answer, or take one from the pack, the app profile or a stored report.
  - **A sheet that only waits for a yes isn't a declined file.** It **MAY** be served, since another person may have said yes, and the receiver **MUST NOT** load it for a person without one. In the report its item is `declined` with `rule: consent`, because that is what someone without an answer gets.
  - `sortFiles()` and `usedFiles()` in `src/sanitize.ts` are the reference.
- **0.2, the pack's own animations** are data, so a receiver can count how often each one flashes. It **MUST** count them all when it loads the pack, since a compiled pack needn't have met the checker.
  - **Too fast is never played:** an animation that flashes more than `motion.maxFlashesPerSecond` times (3) in one second, whatever the trust or the answer. The receiver **MUST** tell the app which one it is and what was counted. Its item in the report is `declined` with `rule: flash`, and the rest of the pack keeps working.
  - **A stranger's wait for a yes.** Every other animation of an `untrusted` pack needs the `animations` answer (`consent.animations` in the policy), whatever starts it, and also where it stands in for an effect (R5) or is another's `reduced`. What the points above say of answers holds here too: no answer is a no. A yes to `style-sheet` or `motion` is none to `animations`, nor the other way round: `motion` is for style sheets only. The animations of a `trusted` or `built-in` pack need none.
  - **What is judged is the animation that would really play.** Under full motion, `reduced` never stands in for one that is too fast or waits. Nothing plays then.
  - **Pictures that move count too.** An SVG in one of the pack's slots that is animated (see "An animated SVG" below) needs the same `animations` answer in an `untrusted` pack. Without a yes, under reduced motion, and while R8's note stands, at every trust level in the last two cases, the receiver **MUST** show it still: as it is drawn without its animations, or held at their first moment. A slot with a still alternative of its own (`background.signin.still`) takes that first. Where a receiver can't make a picture still, the slot falls back as if the picture were missing (R5), past every other one that moves. One that flashes too fast is declined as a file, by the SVG rules below.
  - **What one hook starts is counted together.** All animations whose `trigger` is the same hook start at once, each after its own `delay`, and so their flashes add up (step 8 below). If that is more than three in one second, none of them plays from that hook, and the receiver **MUST** tell the app. One that is too fast by itself is left out first. Under reduced motion and in low-power mode the alternatives are counted in their place; one that stands in for several is counted, and played, once.
  - **Starting again makes no strobe.** A held key, a pointer that goes in and out or a class that changes can start an animation many times a second. While one runs on an element, the receiver **MUST NOT** start it there again from the beginning: it lets the running one finish, or leaves the new start out. It **MUST** also leave out every start that could bring more than three flashes in one second on that element, whatever hook it comes from. Each start counts from its beginning until one second after its end or stop, with the flashes that were counted for it, and as one at least, since starting again is a jump back. `mayStart()` in `src/animations.ts` is the reference.
  - **The report** names what waits under `animations` in its `consent`: the animations, each with its count and with the reason `pack-animation`, and the pictures, with the reason `moving-picture`. It names everything that could play in this app, also an alternative whose own hook the app lacks. A picture's item is `adapted` with `rule: consent`, since it is there but stands still.
  - **A count is no promise.** The receiver **MUST** give the app what it needs to word the question: whether anyone trusted the pack, what was counted for each animation, and that a count can't see everything. A receiver or an app **MUST NOT** tell a person that a theme is safe for people with photosensitive epilepsy.
  - `sortAnimations()`, `playedFor()` and `startedBy()` in `src/animations.ts` are the reference.
- **0.2, how to count the flashes of an animation.** Every receiver counts in this way, QML and Compose too, and the suite's `animations` cases are the measure. The count follows [WCAG 2.2, SC 2.3.1](https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds) and its [Understanding page](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html). The numbers are the policy's `motion.flash`.
  1. **Stops.** Sort them by `offset`. Two at the same offset are a jump. Between two stops a value follows the easing of the first one, or `timingFunction` where it has none. A stop that leaves a property out doesn't count for it, with one exception: `blur`, `brightness` and `saturate` are one property, so a stop that has one of them has the others at rest. Before its first stop and after its last, opacity, brightness and scale go from and to 1. Nobody knows an element's own colour, so there a colour goes from and to fully transparent.
  2. **Moments.** Look at each stop and at 7 moments evenly between two stops. An easing may swing beyond its ends; opacity is then held between 0 and 1, and brightness at 0 or more. Colours are mixed in gamma-encoded sRGB, multiplied by their alpha.
  3. **Light.** Look at each part alone: the element's content if opacity or brightness changes, and each colour that is animated. Work out the colour that is seen, with brightness and opacity applied, over black and over white. Content counts as white, as black and, where brightness goes above 1, as the grey that just reaches white. Its light is the relative luminance as WCAG defines it.
  4. **A change** runs from one turning point to the next, however many stops lie between. It counts when the light changes by 0.1 or more and the darker end is below 0.8.
  5. **Red** is counted by itself, for the animated colours. A change counts when one end is a saturated red (R / (R + G + B) is 0.8 or more, in linear light) and the two ends are more than 0.2 apart in the CIE 1976 diagram. Black has no place there and counts as neutral. Of each stretch, the colour nearest to pure red is compared with the one farthest from it.
  6. **Size.** A pack doesn't know how large an element will be, so it counts as filling the screen. WCAG passes flashes on less than a quarter of the central field. So a change of `scale` counts when `min(1, scale²)` changes by 0.25 or more, wherever its darker end lies.
  7. **Flashes.** Lay the passes one after the other, as `iterations` and `direction` say, with the jump back at each repeat. For one animation alone `delay` and `fill` don't matter. A change counts at the moment it ends. Take the second with the most changes, its own end left out. Two changes are one flash, and a single one left over is none. The worst part counts, never a sum of parts. An animation that takes no time but has a change that counts is too fast.
  8. **Several from one hook.** Move the changes of each by its `delay` and add them up: of each animation, in each second, those of its worst part. One that repeats for more than two seconds, or without an end, adds its own worst second to every second. Then two changes are one flash again.

  A receiver counts to 12 at least; from there on it may say any number. The count can't see everything. [What it misses](../docs/spec/reference/motion.md#flashes) is on the reference page.
- **0.2, what the app does:** the receiver can only pass on what the app was told, so these are the app's. An app that doesn't ask passes no answer. Then the sheets stay out, a stranger's animations don't play and its pictures stand still.
  - **Start from no.** It **MUST** ask about `style-sheet`, `motion` and `animations` separately, each only where something waits for it, take a closed question as a no, and not ask again for the same hash after a no, unless the user opens the question.
  - **For `motion`** it **MUST** say at least: that parts of the app may flash or flicker, and nobody could check how fast; that this can cause seizures, also in people with no history of epilepsy, and that it concerns everyone who can see the screen; that stopping it may come too late; what to do if it flashes: cover one eye with a hand and look away, and don't only close the eyes; and then how to turn it off without looking at the screen. It **MUST NOT** suggest trying it first. The way to turn it off **MUST** work with one hand on the keyboard, and with the controller where the app has one.
  - **For `animations`** the app **MAY** word the question more calmly, by what was counted: one slow fade needs fewer words than a pack full of quick changes. It **MUST** still say at least: that the animations come from the theme's author and no administrator trusted it; that flashing can cause seizures; that the count found no fault, but can't see everything; and how to turn them off, in the same way as above.
  - **One question for the person, no second report:** what the fit report and the checker say of waiting animations is for authors and administrators. Someone who only picks a theme sees the question and not a warning beside it.
  - **An app with two receivers,** such as QML beside WebEngine, asks once for each of the three, about all that its receivers named, and passes the same answers to each. An answer belongs to the person and the pack, not to a receiver. So a yes to `animations` counts in both, and `style-sheet` and `motion` count only where sheets are used. What no receiver had named when the person was asked, such as a sheet that only the second one reads, has no yes: the app **MUST** ask about it first.
  - **For `style-sheet`** it **MUST** say at least: that the sheet comes from the theme's author and no administrator trusted it; that it can hide, move, cover or disguise parts of the app, buttons included; that it may flash, and flashing can cause seizures; and how to turn it off.
  - **Answers belong to a person.** The app stores them, for each person. In an app that several people share, each **MUST** answer for their own view only, and people with administrator rights **MUST** be told that a disguised button matters most for them. When another person takes over, the app **MUST** pass that person's answers, or none, before the next draw. Where nobody is signed in to such an app, as on its sign-in page or a shared display, it passes none.
  - **An administrator** **MAY** switch any of the answers off for an app, and **MUST NOT** say yes to `motion` for others. Trusting a pack stands in for `style-sheet` and for `animations`: it lets its own animations and pictures move without an answer, so an app **MUST** tell the administrator that. When trust is withdrawn, the app **MUST** drop every answer for that pack, of every person: each was given for a pack that somebody vouched for.
  - **Consent makes nothing accessible.** WCAG 2.3.1 has no exception for it, is Level A and covers the whole page. While such a sheet is in use, an app can't claim it unless someone has judged that sheet.
  - **What the suite sees:** the sorting of files and animations, the counts, what one hook starts and how that is counted, what is used and what plays for each answer, trust level, setting of reduced motion and R8's note, and that loading without an answer is a no, also after an earlier yes and after trust is taken back. It can't see what an app says, stores or passes on when people change. It has no clock, so it doesn't see whether a running animation stops, whether a picture really stands still, or how often something starts again; only tests of the receiver and a review show that. Whether a receiver forgets its answers when another person takes over, asks the user itself, or takes an answer from a pack, a profile or a stored report, only a review shows.
- **0.2, how to read them:** the check **MUST** read each file as the format's own parser does, and never search its text for forbidden words. An escape, a comment or a line end that the check reads in another way than the browser hides an address from it.
  - **Whatever has two readings is declined,** whichever one a standard takes. Browsers don't follow CSS Syntax Level 3 everywhere, and an XML parser and an HTML parser differ too, so a check that follows one of them misses what the other sees.
  - **SVG** is read as XML. The check **MUST** decline a file that isn't well-formed, isn't UTF-8, or has a DTD, an entity of its own, a processing instruction, CDATA outside `<style>`, a reference to U+0080–U+009F (HTML reads those as other characters), or a comment that begins with `>` or `->` or holds `--` (HTML and XML end those in different places). It **MUST** decline every element, attribute and namespace that the policy's `svg` section doesn't list, a `<style>` whose `type` is anything but `text/css`, and a `<` in a style sheet.
  - **An address in an SVG** **MUST** be `#` and a name, so that it points into the same file. That holds for `href` and `xlink:href`, whose value is what XML gives (CSS escapes mean nothing there), and for every address in CSS. An animation **MUST NOT** set `href`, `style`, `id` or `class`.
  - **CSS** is read as tokens, after CSS Syntax Level 3: line ends first (CR LF, CR and form feed each become one line feed), then tokens. An unquoted `url(` is one token, and a decoded escape is part of a name or a string, never a bracket or a quote. In an SVG, the text of a `<style>` is joined around comments and CDATA before it is read, and attributes are read too (next point). An attribute is read twice: as XML gives it (a tab or line end is a space, one written as a reference stays) and as HTML gives it (all of them stay).
  - **Which attributes are CSS:** every listed one, except
    - those with a rule of their own: `xmlns` and its two prefixes, `href`, `xlink:href`, `attributeName`, and `type` on a `<style>`;
    - those that only hold text (`svg.plainText` in the policy): `aria-label`, `id`, `class`, `data-name`, `lang` and `xml:lang`;
    - any value without `(`, `\` and `:`. No address, escape or property can stand in it, so `font-family="O'Reilly"` passes although its string never ends.

    An animation's `values` are first split at each `;`, and each part is such a value of its own.
  - **What CSS has two readings for,** and the check therefore **MUST** decline:
    - outside strings and comments, a character beyond ASCII that CSS Syntax Level 3 doesn't count to a name, such as `×` or a no-break space. Browsers do count it;
    - a unicode range with a letter, digit, `-`, `_`, `\` or `(` right after it (`u+aurl(`). Browsers may read a name there;
    - `/*` inside an unquoted `url(`;
    - a string, a comment, a bracket, a block or an address that is still open at the end, a closing bracket without its opening one, and a backslash as the last character;
    - in extension CSS, `</style`;
    - in extension CSS, a declaration or a `;` outside every rule, also directly in an `@media`, `@supports`, `@layer` or `@container` that stands in no rule, and a name with `--` and a `:` there. In a sheet of its own nothing comes of it, but inside `@scope` (R8) it counts for the app's content.
  - **An address in CSS** is what stands in `url()`, open or closed, and every string inside a function that may take one. That is **every function the policy doesn't list as harmless** (`css.strict.plainFunctions`, compared without regard to case), at any depth inside it. So `image-set("…")`, `src("…")` and an old `-moz-image-rect("…")` are caught, and so is one that nobody here has heard of.
    - Inside such a function the check **MUST** also decline `var()`, `env()`, `attr()`, `inherit()` and functions of the pack's own (`--name()`), since nobody can see there what the address will be.
    - A string in `type()` names a format and no address, also inside `image-set()`.
    - An unlisted function with neither a string nor one of these in it passes.
  - **An address in extension CSS** **MUST** be a file the pack names, written as a plain relative path (letters, digits, `.`, `_`, `-` and single `/`), which `#` and a name may follow, or a `data:image/svg+xml` in UTF-8 that passes the SVG rules. A browser drops tabs, line feeds and CRs from an address, so the check does too.
  - **Flashing:** the check **MUST** decline an SVG in which the animations of one spot can flash more than `motion.maxFlashesPerSecond` times (3) in any one second. **It counts how often the values turn, not what the movement shows.** So it counts the most the file could do, and it misses what comes from the picture: neighbours that take turns, a shape that passes over stripes, or a filter that makes many steps of a slow fade. A movement can show up to twice as many flashes as it counts.
    - **A swing** is a change from one keyframe or value to a different one, whatever the property. So is a jump at the start, at each repeat and at the end. It counts at the moment it ends. One second leaves out its own end, so swings at 0 and at 1 s never count together. Two swings are one flash, and an odd one left over doesn't count.
    - **Keyframes** are compared by their text, after comments and spaces are gone. A missing first or last one differs from every other. `values` in SMIL are compared the same way, without the spaces around each.
    - **Angles:** a change of an angle counts one swing for each half turn begun, and at least one. In `rotateX()`, `rotateY()`, `rotate3d()` and `rotate` with an axis it is one for each quarter turn begun, since a turn in space is edge-on twice.
      - In CSS these are the angles in `rotate…()`, `skew…()`, `hue-rotate()` and `ray()`, and those that stand in `rotate` and `offset-rotate`. In SMIL they are the first number of `type="rotate"`, `skewX` and `skewY`, and every number of `azimuth`, `elevation`, `limitingConeAngle`, `orient`, `rotate` and `values`.
      - Between two values with equally many angles the differences count, otherwise all angles of both. They are added up first, then half turns are counted; degrees of a turn in space count twice there. They count from one keyframe that names the property to the next one that does. Several properties that change between the same two keyframes are one swing together, and the further half turns of each add to it.
      - Where the first or last keyframe leaves the property out, the most degrees that one rule or attribute of the file gives that property stand in, those of a turn in space twice, or the most that one custom property holds, if that is more. A value with `var()` in it adds that most, once.
      - Inside any other function, such as `calc()`, or with an escape in its unit, an angle can't be worked out. In gradients, colours and `sin()`, `cos()` and `tan()` it turns nothing and doesn't count. A file without `@keyframes` needs none of this outside SMIL.
      - The keyframes of a file **MUST NOT** hold more than 10,000 angles, or a small file could keep the check busy for minutes. Each declaration of `transform`, `rotate`, `filter`, `backdrop-filter`, `offset-rotate`, `offset-path` or a custom property counts as many as it has angles, but at least one, and that again for each percentage its keyframe names.
    - **In CSS,** a name counts with the shortest duration and the most repeats that any rule of the file could give it, forwards, backwards and alternating, whichever is most. The first time that isn't negative is the duration. Animations named together in one declaration add up, also when one name stands there twice. Of several declarations for one element the worst counts.
    - **A curve that leaves 0 to 1** (`cubic-bezier(x1, y1, x2, y2)` with a `y` below 0 or above 1) in any `animation` property of the file triples the swings of every CSS animation in it. Before that, each change of an angle is multiplied by the largest |y1| + |y2 − y1| + |1 − y2| of these curves.
    - **A `transition`** in an SVG counts nothing, since nothing in an image starts it again and again.
    - **In SMIL,** `values` count at their `keyTimes`. Without `keyTimes`, value `i` of `n` may show at `i/(n−1)` or, in steps, at `i/n`, and a swing counts in every second that either of the two falls in. Without `values`, `from`, `to` and `by` count. `repeatDur` counts as repeating for ever, and `begin="indefinite"` as 0, since a link or a script can start it.
    - **What adds up on one element:** the worst second of its CSS and that of its SMIL. SMIL animations add up at the times they play. But the clock doesn't say when these meet the others, so each adds its own worst second to the sum: one with `repeatCount` above 1 and `repeatCount` × `dur` above two seconds, and one with `end`, `min`, `max`, `repeatDur` or `begin="indefinite"`.
    - **What adds up in the drawing:** an element, everything around it, and everything it draws through `<use>`, a mask, a clip, a pattern, a marker, a gradient or a filter. Everything inside one filter or gradient adds up too. Neighbours don't.
    - **What can't be worked out is declined.** In CSS that is any function but `steps()` and `cubic-bezier()` in an `animation` property, a time or number there that the check can't read, an `animation-timeline` other than `auto`, and a keyframe that is no percentage. In SMIL it is a `begin` other than one plain time or `indefinite`, a `dur` that is no time, `calcMode="paced"` with more than two values, and `keyTimes` that don't match the values.
    - **`linear()`** **MUST NOT** stand in the CSS of an SVG, custom properties included: it may swing as often as it likes. **`seed`** (of `<feTurbulence>`) **MUST NOT** be animated, because each whole number on the way is another picture. **`offset` and `offset-distance`** **MUST NOT** stand there either, because an element goes round a closed path without any angle. (`svg.forbiddenEasings`, `svg.forbiddenProperties`; in extension CSS these need the `motion` answer.)
  - **Motion in extension CSS:** nobody sees in a sheet which element stands inside which, nor what the app moves there itself, so its flashes can't be counted and no animation in it is ever called safe. A pack's own animations are data and can be counted (see above). A sheet **MUST** wait for `motion` when it has one of these (policy `css.motion`):
    - **`@keyframes`** (also `@-webkit-keyframes`), and `animation` and every `animation-…` property. `animation` and `animation-name` need nothing when they only end one, with `none`, `initial`, `unset` or `revert` (`animationEnds`). `all` needs nothing with the same four. `inherit` would copy an animation, and `revert-layer` could undo what the app sets for reduced motion. A vendor's spelling (`-webkit-animation`) counts as the property itself. Reason `animation`.
    - **An animated SVG that the sheet names,** as a file or in `data:`. An SVG is animated when it has `<animate>`, `<animateTransform>`, `<set>` or `@keyframes`. In the pack's slots it is one of the pack's own animations and needs the `animations` answer in an `untrusted` pack (see above); a sheet that names it needs `motion` all the same. One in `data:` that fails the SVG rules refuses the sheet; a file that is declined itself, such as one that is no XML, no UTF-8 or too large, doesn't. Reason `moving-picture`.
    - **What a transition could play fast,** reason `fast-change`: `linear()` anywhere, custom properties included, since it may swing as often as it likes and the app may take an easing from a variable; `offset` and `offset-distance`; and a value whose written angles add up to more than one full turn (`maxTurn`), in the properties that the 10,000 above names, each counted in plain degrees and without its sign, also for a turn in space. In a custom property, and in `initial-value` of `@property`, the largest decides unless a function that turns stands there, since a list of angles may belong to a gradient. An angle with an escape in its unit counts as more than a turn. What `var()` or maths makes of an angle isn't seen, so such a value can still turn fast once.
    - **A transition of more than a second,** reason `fast-change`. A transition runs once for each change, but it can pass many steps on its way, such as the edges of stripes that slide by, and loading the sheet can start it. So a sheet waits when a written time over `maxTransition` (1000 ms) stands in `transition`, a `transition-…` property or a custom property (or in `initial-value` of `@property`), a delay too. **A time that can't be read there counts as longer:** in a transition, any function but `var()` and an easing; in a custom property, `attr()`, and maths (`maths`, with or without a prefix) with a time, `var()` or `inherit()` in it; and in both, a number with an escape. **The pack's own tokens count too:** when a `duration` token, or the duration or delay of a `transition` token, is over `maxTransition` in any variant or overlay, every sheet with `var()` or `inherit()` in these places waits, since the variable may be that token.
    - **Other transitions need nothing,** with `var()` in them too. So a fine sheet can still flash:
      - for up to a second each time something changes, or for as long as a transition of the app's own lasts, whose time may come from a token of the pack or from the app's own maths with a variable;
      - again and again with `:hover`: an element that moves away from the pointer loses `:hover` and comes back. The check can't see that, with or without a transition.
  - **Plainly too fast is refused.** Nobody can allow an animation in extension CSS that flashes more than `motion.maxFlashesPerSecond` times (3) in one second by what is plainly written. Since no answer lifts this, **it counts the other way round than the count for SVGs:** whatever isn't certain is left out, and needs the `motion` answer like every other animation (`css.motion.plainlyTooFast`).
    - **Which animations:** each one alone, never added up, that one block writes out by itself (`animation`, or its longhands in that block; the last declaration counts, one with `!important` before one without), with its time, count and direction as plain values. Its `@keyframes` stand in the same sheet, not inside a style rule. Where several have its name, none is counted. A keyframe that is no percentage leaves the animation uncounted, and a declaration with `!important` in a keyframe means nothing. It isn't counted when it is paused, has an `animation-timeline`, `animation-play-state`, `animation-composition` or `animation-range`, or when `animation` holds a function other than an easing.
    - **Which changes:** of the properties in `properties`, each by itself: `opacity` and `visibility` (0 or 1); in `filter` one `brightness()`, `opacity()` or `invert()`, or `none`; of a colour its alpha, and its relative luminance times its alpha. A colour is plain as `#…`, as `rgb()` or `rgba()` with numbers, as one of the sixteen names of CSS 1, or `transparent`. Numbers are held between 0 and 1. A property with one value that isn't plain isn't counted.
    - **The first and last keyframe,** where it leaves a property out, takes the value that the block itself gives, else 1 for `opacity` and `visibility`, `none` for `filter` and `transparent` for a background. Any other property isn't counted then.
    - **A swing** is a rise or a fall of at least `minStep` (0.1) before the value turns, and it counts at the moment it ends. A jump back at a repeat is one too. **For the luminance of a colour,** the darker end **MUST** also be below `maxDarker` (0.80), as in WCAG 2.3.1. Two are one flash, one left over doesn't count, and one second leaves out its own end. Easings change nothing. Only whole repeats count. Changes to and from saturated red below this step aren't counted here, although WCAG counts them; they need `motion`.
    - Keyframes of more than `maxKeyframes` stops, and a sheet's animations after the first `maxAnimations` that have keyframes, aren't counted.
    - The message **MUST** give the counted number, so that the author knows how much slower it has to be.
    - `plainlyTooFast()` in `src/check/css-motion.ts` is the reference.
  - **What no check sees:** strong still patterns. High-contrast stripes can trigger seizures too, more so when they move or flicker. Nothing looks for them in a sheet, an SVG or a picture, and nobody is asked about them. So an app or a catalogue **MUST NOT** call a pack safe for people with photosensitive epilepsy because it passed.
  - **How much an SVG draws:** once every reference is followed, a drawing **MUST NOT** have more than 10,000 elements (`svg.maxDrawn`). An element counts again each time `<use>`, a pattern, a mask, a clip path or a marker draws it. The check **MUST** decline a reference that leads back to itself.
    - **What refers:** `href` of `<use>` and of `<pattern>`, `#id` in any attribute or style, and what an animation sets (`from`, `to`, `by`, `values`, and the keyframes a rule names), which counts at the element that it changes.
    - **How a name is read:** without the spaces, tabs and line feeds around it, but with every other sign, such as a no-break space. It counts as written, and also with its percent signs decoded; one that starts no escape stays, and bytes that are no UTF-8 become U+FFFD.
    - **Inherited:** a fill, stroke or marker counts for each element inside, and for the element itself. Since a marker can take its line's fill, the two multiply: (1 + markers) × (1 + fills and strokes).
    - **Markers** count once for each point a path may have: each number and each `z` in `d`, half the numbers in `points`, and 2 for `<line>`. `marker-start` and `marker-end` alone count once. In CSS, `d` **MUST** be `none` or `path()` with its text, or a variable could hide the points.
    - **A style sheet's address** counts for every element that the last part of its selector could mean. Of that part one name decides: its id, else its first class, else its tag, else any element. Pseudo-classes, attribute tests and brackets are taken to hold, and a nested `&:hover` means what the rule around it means. Classes are separated by spaces, tabs, line feeds and CRs.
    - The count itself **MUST** stay cheap: each element's total is worked out once, so references that double thirty times cost no more than thirty that don't.
  - Elements, functions and blocks may nest as deep as the file is long, so the check's work **MUST** grow with the file's size and not with its square. Over all sheets of a pack it reads each SVG that they name once.
  - `declinedFiles()` in `src/sanitize.ts` is the reference for what is refused, and `spec/conformance/sanitize/` holds the cases.
- **0.2, other pictures:** a PNG, JPEG or WebP **MUST** start as its `media` says: `89 50 4E 47 0D 0A 1A 0A`, `FF D8 FF`, or `RIFF` with `WEBP` at byte 8. Some decoders look at the content and not the name, so an SVG that calls itself a `.png` could be drawn unchecked. A file that fails is declined. `pictureProblem()` in `src/check/svg.ts` is the reference.
  - **Only still pictures:** the check **MUST** decline an animated PNG or WebP, since nobody counts how often it flashes. A PNG is one with an `acTL` chunk before its first `IDAT`; a WebP with the animation bit (`0x02`) in `VP8X`, or with an `ANIM` or `ANMF` chunk. GIF and AVIF aren't among a pack's file types, still or animated.
  - An asset without `media` is checked as what its name's ending says.
  - An address in extension CSS **MUST** name a picture or a font by its ending (`svg`, `png`, `webp`, `jpg`, `jpeg`, `woff2`, `ttf`, `otf`). A browser may show an image under any name, and nothing else was checked as one.
- **0.2, loading extension CSS:** the sheet **MUST** be loaded as a style sheet of its own, never joined with other CSS, wrapped in a rule or written into HTML text. The one exception is `@scope`, as R8 describes it. A sheet's rules for `<html>` and `<body>` then do nothing.
  - **One byte-order mark** at the start of a sheet is dropped, never a second. The check and the page **MUST** read the same text. A decoder that drops one by itself and a page that drops another would use a text that nobody checked.
  - **A page that checks the files itself (R2)** **MUST** replace each address of a file in the sheet with one for the bytes it checked (`blob:`), and that of a file it may not use with one that leads nowhere. Nothing else in the sheet changes. On a page whose host checks the files, the addresses in a sheet **MUST** lead to the bytes that host serves (R2).
- **0.2, the app's own animations beside extension CSS:** the names of the app's own `@keyframes` **MUST NOT** start with `ice-`, which the receiver writes for the pack's animations (R4), or `pack-`. The names of a sheet's own `@keyframes` **SHOULD** start with `pack-<id>__`, with the pack's id and every dot in it as `_` (R4), or its `spin` replaces the app's. An animation of the app that repeats **MUST** be written whole in `animation`, never as `animation-name` alone, or a pack's `animation` could give it another time. Extension CSS may set every variable, so for an app that loads it:
  - What stands in an animation that repeats **MUST NOT** come from a variable, its name included.
  - An easing **MUST NOT** come from a variable, in transitions, one-off animations and keyframes too.
  - A duration, a count or a direction **MUST NOT** stand on its own (`animation-duration` and the like), where a pack's `animation` could meet it. A reset for reduced motion is fine, if it also sets the count to 1.
  - A transition's time may come from a variable.
  - The conformance suite can't test this, since it never sees the app's own style sheets. A review or a lint rule can.
- **0.2, a second wall:** a web receiver's own page **SHOULD** have a content security policy that allows images, fonts and styles only from where the app needs them, such as `img-src 'self' data:; font-src 'self'; style-src 'self'`. Without `data:` for images, a `data:image/svg+xml` in extension CSS stays blank. A page that checks the files itself also needs `blob:` in `img-src`, and in `font-src` where sheets bring fonts, or those stay out without a word. A gap in the check is then a gap in one wall of two.
- **0.2, serving a pack's files:** someone can also open a file by its own address, and then no `<img>` stands around it. So where a pack's files are served over HTTP, every response **MUST** carry:
  - `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`
  - `X-Content-Type-Options: nosniff`
  - as `Content-Type` the asset's `media` from the compiled pack, or without one what its name's ending means, never a guess from the name or the content. Style sheets and SVGs add `; charset=utf-8`, or a page in another encoding would pass its own on to them.

  The policy holds for a file that is opened as a page. Where the app's own page uses the file as a picture, font or style sheet, the page's policy holds. The suite can't see headers, so it has no case for this.
  - **A scheme of the app's own** (`app://…`) sends the same headers.
  - **`blob:` addresses** carry no headers, and a `blob:` file opened as a page runs as part of the app. So only a file that passed the check **MAY** get one, and then the page **MUST** have a policy of its own as described above.
  - **A declined file,** other than one with rule `consent`, **MUST NOT** be served at all, also when a style sheet that passed names it.
    - **The one exception** is a page that checks the files itself (R2): it refuses a pack with a file missing. For such a page the host serves the declined file too, as `application/octet-stream` with the same headers, and the page gives it no address.
    - A host that checks nothing can't know which files these are. The headers above are the protection there.
- **0.2, drawing an SVG:** a receiver **MUST** draw a pack's SVG as an image (`<img>`, a CSS image, a decoded picture) and **MUST NOT** put it into the app's page as markup. A style sheet in it would reach the whole page there, and could hide a reserved command (R8).
- QML extensions load only from `built-in` packs; precompiled shaders (`.qsb`, never source) from `trusted` packs and above. Both load only on the QML receiver.
- **0.2, text:** any string from a pack shown to a person (a pack's name, a preference label, a licence text) **MUST** be shown as plain text. In QML, `Text` defaults to `AutoText`, which renders rich text and can load remote images, so the receiver sets `textFormat: Text.PlainText`. On the web it uses `textContent`, never `innerHTML`.
- **0.2, sounds:** before a sound or music file goes to the app's player, the receiver **MUST** check that it starts as the format its extension says: `OggS` for `.ogg` and `.opus`; `RIFF`, then `WAVE` at byte 8, for `.wav`; an MPEG Layer III frame header for `.mp3`, at the start or after one ID3v2 tag. To skip the tag, take its 10-byte header plus the syncsafe size in it, plus 10 when it has a footer, then any zero padding. The tag alone proves nothing: an empty one can stand before a playlist. Players look at the content and not the name, so a playlist saved as `.ogg` could send one to an outside address. A file that fails is declined. `isAudio()` in `src/audio.ts` is the reference.
- **0.2, licences:** a receiver **MUST** make a pack's licence texts (`licenseFiles`, `fonts[].licenseFile`) readable from the pack's details, beside its name and author. It draws nothing else from them.
- **0.2, fonts:** a pack's fonts **MUST** be registered under a name of the receiver's own making (namespaced per pack), so they never replace a font the app relies on, such as its icon font. A style sheet's own `@font-face` can: it may use any name, and that holds for the whole page. This is one more way in which a sheet can disguise a button (R8).

### R8. Reserved commands

**0.2:** a **shipped pack** here is one that ships inside the app and was tested with it. A publisher's signature makes a pack `built-in` too (R2), but not shipped, since that pack may never have met this app.

- **The mark on an element.** Every element that carries a reserved command **MUST** be marked, on every screen: on the web with `data-ice-command="<id>"`, in QML and Compose with an equivalent property the conformance harness can read. **0.2:** whoever draws the element marks it, which usually is the app. While the app puts one away, as in a closed menu, it **SHOULD** say so with `hidden` or `inert`. Otherwise every look takes the sheets out and puts them in again to see whose fault it is, and the pack's own animations start anew. On the web the mark has to be on an element of the page's own document, since a search of the document doesn't see into shadow trees or frames. For a button in a shadow tree, the app marks the tree's host.
- **The way back.** The app **MUST** keep `back` reachable from every screen.
- **What the receiver and the app draw themselves.** They **MUST NOT** let a scripted action, layout preset, component option or effect take over, hide, cover, move off screen or disable a reserved command.
- **0.2, a style sheet is different,** at every trust level, because nobody can promise this for it. Two things stand in for the promise: a check that finds the plain cases, and a way out that the sheet can't hide, cover, move or disable. Neither sees everything:
  - **A page can't read its own pixels.** It misses a cover made of a shadow, a white icon on white, a large mouse pointer that covers what is beside it, or another button that looks like Back.
  - **A sheet can make a page so slow that nothing answers,** the way out included. No page can prevent that. So an app **SHOULD** start without the sheets when its last start with them never got as far as the first check.
  - **A QML component or a shader can paint anything,** and no receiver can stop it at run time. The way out below takes them out too, but no app can promise that such code leaves the way out alone. The check doesn't cover them.
- **0.2, the check.** While a pack's extension CSS is in use, the receiver **MUST** check the marked elements:
  - **When:** in the same step as the switch (R9), before anything is drawn. Then within a second after each of these: another screen; a dialog, menu or full screen that opens or closes; another window size, zoom or text size; another input mode or context; a marked element that is new or comes into view; the page or a part of it was scrolled.
  - **A second look:** about a second after the switch, and after each look that a change of the page caused, the receiver looks once more and leaves animations where they are. That finds what an endless or long one hides. Further changes **MUST NOT** put this look off. For a change that comes before it, another one follows about a second later.
  - **What, at least:** the element and everything around it has no `display: none`, isn't hidden and isn't fully transparent. It has a size, and it is in the window or can be scrolled into it. And a press at its middle reaches it or something in it. The middle is that of its largest box, as a link over two lines has nothing in the middle of both. A receiver **MAY** look for more.
  - **Outside the window:** there the receiver works out whether a person can scroll to the element, and **MUST NOT** scroll the page. It tries the press when the element comes into view. An element that is scrolled out of a part of the page counts as outside the window too, such as the last entry of a long menu that scrolls by itself, also where that part is in the window.
  - **Under a part that stays in place,** such as the app's fixed header: a sheet isn't blamed for an element that lies under it now, as long as a person can scroll the element out from under it. This holds only for a part that stays in place there without the pack's sheets as well. One that a sheet put there, or fixed there, is a cover like any other. And an element that nobody can scroll out from under the app's part counts like any other: if it is covered without the sheets too, that is the app's fault.
  - **The same way as without the sheets:** the two points above excuse an element only if a person can scroll it in the same way without the pack's sheets: in the same parts of the page, in the same directions and with the same kinds of input. Sizes and distances may differ, but each of these parts has to be able to show a usable piece of the element. Otherwise it counts as an element that doesn't work, also where the sheet's own way might do no harm.
  - **Two modal dialogs at once:** the one opened last counts. No page can ask which one is in front, so the receiver notes the order as they open.
  - **A look counts where an animation or transition ends,** not where it is just now, or it sees where a fade starts and not where it ends. The receiver **MUST NOT** start again, end or cancel one of the app's for that. On the web it sets each running one to its end with the Web Animations API, looks, and sets its time back, all in one step. One without an end stays as it is, and so does one that follows scrolling (`animation-timeline`), which has no end in time.
  - **The second look** leaves them all where they are. For it, the look without the sheets is made in the same way, and the receiver doesn't skip it. Otherwise an animation of the app's own, which starts late or outside the window, would count against the sheet.
  - **The control of the way out** is no cover here, and it **MUST NOT** stand on a reserved command.
  - **Whose fault:** an element that the app has plainly put away (`hidden`, `inert`, or outside an open modal dialog) doesn't count, and neither does one that doesn't work without the pack's sheets. To find that out, the receiver takes the sheets out and looks again, all before the next draw. For an element that isn't plainly put away it **MAY** skip that second look and take the sheets out. It then tells the app that the cause isn't known.
  - **If a sheet broke one:** all of the pack's sheets go in one step, before the next draw. The rest of the pack stays. The receiver notes it (next point) and tells the app which command it was, and the app tells the user.
  - **Without any marked element** on the page, no sheet comes in, unless the pack is a shipped one: a page such as the sign-in page may have no reserved command. Once sheets are in use, a screen without one isn't a failure.
  - **If the pack's values broke one,** without any sheet, and it works without the pack, the receiver **MAY** refuse the pack at the switch (R9). The rule is `reserved`.
  - An app or receiver **MUST NOT** call a sheet safe because it passed this check, in a text, a report or a name in its interface. All it can know is that no fault was found.
- **0.2, the note that a pack's sheets and animations are off.** It is a thing of its own, for one hash and one person, beside the answers of R7. While it stands, the receiver **MUST NOT** use any sheet of that pack for that person, and **nothing of the pack moves:** none of its animations plays, no alternative either, and its pictures that move stand still (R7). That holds whatever set the note, at every trust level and whatever was answered.
  - **In the note and in the way out, the pack's QML components and shaders go with its sheets:** while the note stands the receiver uses none of them, and their slots and effects fall back (R5). The app can also set the note at its start, before the pack is loaded.
  - **Three things set it while a pack is in use:** a sheet that broke a command, the way out, and a look that failed. After a failed look nobody knows whether the commands work. So the receiver takes out all of the pack's sheets before the next draw, as if one had broken a command, and tells the app that the cause isn't known.
  - **Only a call of its own lifts it,** and the app **MUST** make that call only when the user asks for it. The command that does it **MUST** say what comes back, by what the pack has: its style sheets, its animations, or both. So an app that uses no sheets can lift it too. The answers of R7 still hold afterwards, and what has no yes stays out. An answer never lifts it, and neither does another screen, a reload, a restart or loading the pack again.
  - The receiver keeps it while it runs. The app **MUST** store it for that person and pass it on before the first draw. When another person takes over, the receiver forgets it, as it does the answers.
- **0.2, the way out.** For every kind of input the app supports (such as touch, mouse, keyboard, controller and remote) and for assistive technology, the app **MUST** have a way to switch the pack's sheets off that no sheet can hide, cover, move or disable. This holds at every trust level. Without such a way, the app uses no style sheets, QML components or shaders of a pack.
  - **It works at once,** in one step and without a question, and takes out every sheet of the pack, with its QML components and shaders. It sets the note above, so **it also stops every animation of the pack** and holds its moving pictures still, since somebody may use it because something flashes. The rest of the pack stays. Used while a pack is loading, it counts for the pack in use and for the one on its way.
  - **The app MUST tell each person about it** before a sheet is used for them for the first time, also with a trusted pack. A control that is visible as long as a sheet is in use, and says in words what it does, is enough. For a shipped pack the app **MAY** leave the telling out, but not the way.
  - **The receiver MUST offer one call for it** that takes effect before the next draw.
  - For everything that needs the `motion` or the `animations` answer, R7 asks for more: it also has to work without looking at the screen. An app on a receiver without style sheets needs such a way too, before it may pass on a yes to `animations`.
  - **QML and Compose:** the check and the way out were tried on the web only. For these two a patch of the standard may make the wording more exact, as long as it doesn't ask for less.
- **0.2, the way out on the web.** It **SHOULD** be a visible control that stands outside of everything a sheet can reach. `scripts/browser-off-switch.mjs` and `receivers/web/trial/` try this one against hostile sheets in Chrome and Firefox. Forced colours were tried in Firefox only. Full screen was tried without a real screen only. Safari, phones, controllers and screen readers are untried. It needs all of these:
  - **The control** is a popover (`popover="manual"`) directly in `<html>`, so the browser draws it in its top layer, above every `z-index`. Its button is in a closed shadow tree. Its look stands in its own `style`, set by script: `all: initial` and then every property it needs, all `!important`, which no style sheet overrides. A rule for `:host::backdrop` in the tree hides its backdrop.
  - **Its label says in words what it does,** such as "Theme off", in an unquoted generic font (`sans-serif`, `system-ui`). Fonts hold for the whole page, so a sheet can replace any font that has a name, but not those. Chrome's default font can be replaced too, so the control always names one of them. It uses no variable, animation or font of the page, for the same reason.
  - **Its colours are system colours,** and a drawing in it uses `currentColor`, or it vanishes for people whose system sets the colours.
  - **The sheet stays inside the app's content:** it is put into `@scope (<content roots>) to (dialog, :fullscreen)`. The app names the roots to the receiver. They are elements below `<body>`, those included that the app puts there for menus and messages, and never `<html>` or `<body>`, or a sheet could hide or shrink the whole page. Exactly one byte-order mark at the start of the sheet goes first. The result **MUST** be a single `@scope` rule; otherwise the sheet is declined. A browser without `@scope` gets no sheet, unless the app has another way out. The sheet of a shipped pack **MAY** go in without `@scope`.
  - **The control comes last in the top layer:** whenever a popover, modal dialog or full screen opens, it is hidden and shown again before the next draw. `beforetoggle` is the moment to ask for it; `toggle` comes too late. Where the browser itself opens or closes something, as after a press on a button with `popovertarget`, the change comes after that event. So the control is raised again in the next animation frame, which still comes before the draw.
  - **The focus:** the control keeps it if it had it. A modal dialog takes the focus. When the dialog closes and nothing else has the focus, the control takes it back if it had it when the dialog opened.
  - **A modal dialog** makes everything outside of it inert, so the control moves into it while it is open. The `<dialog>` stands beside the content roots, not inside one, and only an element in it is a root. Otherwise a sheet hides the dialog with what is around it, and the control with both.
  - **Full screen:** the app **SHOULD** fill the screen with `<html>` and lay its own element over the window. The control then stays where it is. Where another element fills the screen, it takes all presses, so the control moves into it while it does. The same holds for that element as for a `<dialog>`: it stands beside the content roots, never inside one, and only an element in it is a root. Otherwise a sheet hides it, and the control with it. A video, picture, canvas or frame can't hold the control. There, leaving full screen is the way to it, so the app fills the screen with `<html>` or an element around it where it can.
  - **No animation by name around it:** `<html>`, a `<dialog>` and an element that fills the screen have none of the app's. The names of `@keyframes` hold for the whole page, so a sheet can bring frames of its own that hide them.
  - **A view transition** is drawn above the top layer in Chrome. The control has a `view-transition-name` of its own, in its `style`, so that it is drawn above the content there too. The control can't be relied on to be pressed while one runs, so the app keeps them short.

### R9. All or nothing

- A receiver **MUST** apply a pack atomically: the app draws either the whole new pack or the previous one, never a mixture.
- On any failure before the switch (a refusal, a missing or changed file, or a failure of the receiver's own) it **MUST** keep the last good pack, or its built-in default when there is none. **0.2:** a file that can't be decoded isn't such a failure: it is left out (R2), whatever the decoder's reason.
- It **MUST** tell the user in plain words which pack was refused and why. **0.2:** a failure of its own, with nothing wrong in the pack, is reported under rule `apply`, and it says that the app couldn't apply the pack, not that the pack is bad.
- **0.2:** it **MUST** keep the last good compiled pack across restarts, so it falls back to that pack at the next start too.
- **0.2: a stored pack is checked again at every start.** Before drawing it, the receiver **MUST** run R2 and R7 on the stored copy as if it were new, against its current `spec` list, policy and trust bindings, and write a new fit report. A pack refused then is dropped for the **built-in default**, and the user is told. The stored report is a record only: a receiver **MUST NOT** take the trust level, or any other result, from it.
- **0.2: the user is asked again only when the result got worse.** The receiver keeps the report the user accepted, with the pack's hash. At a later start with the same pack, it asks only if something they accepted as `applied` is now `adapted` or `declined`, something `adapted` is now `declined` or lacks more than before (`missing`), or a check found something new or worse. An item the accepted report doesn't have counts as `applied` there. Findings are the same when their rule, path and variant are; a contrast that rose is better, not new. It then asks as in step 5 of section 6 and says what got worse. Otherwise it applies the pack without asking, and the new report is only recorded.
  - **While it asks, it keeps drawing the pack**, as long as the stored copy passes R2 and R7. It draws the built-in default only when it doesn't.
  - It keeps **one accepted report for each receiver and app**. IceFin Player has two receivers, QML and the web one in its WebEngine pages; with one shared report, each would find the other's and ask at every start.
  - It checks the stored report against the fit-report schema before reading it. Without a valid accepted report for that hash, receiver and app, it asks as for a new pack.
  - The accepted report decides only whether to ask. What is applied always comes from the new checks.
  - `fitGotWorse()` in `src/fit.ts` is the reference.
- **0.2: trust can change while a pack is applied.** The app **MUST** tell the receiver at once when it does, since a receiver can't notice it by itself. When it is withdrawn, the receiver **MUST** at once run R2 step 3 and R7 again with the new level and apply the result, all or nothing as above. It **MUST NOT** keep any result from the higher level: no style sheet, effect, scripted action, shader or QML extension that the new level doesn't allow, and none from a cache. While it asks the user, it draws the pack without what the new checks decline.
- **0.2: so can an answer (R7).** When a yes is taken back, or reduced motion comes on, the receiver **MUST** at once draw the pack without the sheets that needed it, all or nothing as above, and keep nothing of them from a cache. A yes brings them in the same way. A running animation that may no longer play stops at once, and a picture that may no longer move stands still. That holds for all of these: a yes taken back, trust withdrawn, reduced motion and R8's note.
  - **Waiting for a yes is never "worse".** A sheet or animation that was `applied` and now only waits doesn't make the receiver ask at a later start, and its item in the report has `rule: consent`. One that is refused now is worse, also when it waited before.
  - **Nor are sheets, QML components and shaders that are off by R8's note,** because one broke a command, a look failed or the user switched them off. The report's items stay as they are, and the receiver doesn't ask at a later start.
  - If a new pack fails to load, the last good pack stays with the answer for its own hash.

## 5. Platform settings (0.2)

An app profile can take a context from a system setting (`contexts.<modifier>.source: platform`): reduced motion for `motion`, the contrast setting for a `high-contrast` preset. Each receiver **MUST** record in its declaration's `platformSettings` which settings it reads, and **MUST NOT** claim one the platform doesn't document. Where a setting can't be read, the app's own switch or a pack preferences page stands in.

**The normative list is the vocabulary's `platformSettings`** (`spec/vocabulary.json`). For each setting and receiver it records whether the platform can read it (`yes`, `conditional`, `no`, `undocumented` or `unchecked`), how, and the source page. Profile validation, fit reports and `npm run validate` (which refuses a receiver declaration that claims a setting the vocabulary doesn't back) all read it. When a platform changes, or its documentation says more, the list is corrected in a patch of the spec. What each platform documents today is [on the reference page](../docs/spec/reference/receiver-standard.md#what-each-platform-documents).

A setting selects only the contexts the list says it stands for (`selects`: contrast selects `high-contrast`, reduced motion selects `reduced`). **Reduced motion** (R6) follows the same list. Where a receiver can't read it, the app's own switch stands in, which R6 requires anyway.

## 6. The load sequence

The rules in the order a receiver meets them:

1. Read the compiled pack (R1).
2. Validate, hash and find the trust level (R2); on failure, write a refused fit report and stop (R9).
3. Sanitize extension CSS and SVG assets again and count the flashes of the pack's own animations (R7), so a file or animation that fails is in the report, and so is one that waits for a yes (`consent`).
4. Build the fit report: for each part, applied, adapted (R3, R5) or declined (R3, trust, R7). It doesn't depend on any answer.
5. If the report is not `clean`, show it beside the layout preview and wait for the user (or, at build time, the administrator). An app **MAY** confirm a `clean` pack for the user. For a stored pack at a later start, ask only as R9 says. The app **MAY** ask its questions about style sheets and animations here (R7), or later; nothing waits for them. Where the only items that aren't `applied` are ones with `rule: consent`, a person who picks a theme needs the questions alone and not the report beside them.
6. Build the values in layer order (R4), with reduced or low motion if active (R6).
7. Take the app's latest answer for this hash and leave out the sheets and animations that still wait, or that reduced motion keeps out (R6, R7), and show still the pictures that may not move. While R8's note stands for this hash and person, no sheet is used and nothing of the pack moves. Apply atomically (R9), and check the reserved commands in the same step (R8).

## 7. Beyond the page's styles (0.2)

Three things a pack changes that aren't values in the app's own interface.

### The app's icon

- A receiver draws the app's icon from `brand.icon` while the pack is applied, and makes every size the app uses from that one picture. IceRom, for example, uses `favicon.svg` (when the picture is an SVG), 16, 32, 192 and 512 pixels, and `favicon.ico`. A receiver that can't draw a size (a page can't write an `.ico`) leaves it to its host.
- For a touch icon it uses `brand.icon.touch`. Without one it draws `brand.icon` over `color.background`, inset by an eighth on each side. Transparent parts of `brand.icon.touch` are drawn over `color.background` too.
- With neither slot, **the app's own icon stays**. Removing the pack puts it back.
- An installed web app keeps the icon it was installed with until the system refreshes it. A receiver **MUST NOT** promise otherwise, and its report lists the slot as `applied`.
- Pictures from the pack pass R2 and R7 before any size is made from them.

### The browser bar

- A web profile may map one colour to the target `meta:theme-color`, the content of `<meta name="theme-color">`. It is the only kind of target that isn't a style: the vocabulary's `documentTargets` lists it, and it never appears in the blocks of R4.
- The receiver sets it by script, from the active variant, and **MUST** set it again on every change of context (scheme, preset, any other), whatever chose the context.
- The value is **one opaque colour**. A translucent one is composited over the same variant's `color.background`.
- The receiver keeps one such element without a `media` attribute and sets aside the app's own ones. Removing the pack puts them back.
- `documentValues()` in `src/webplan.ts` is the reference.

### Sounds and music on the web

- `sounds` and `music` are optional for the web receiver (`optionalFor` in the registry). It doesn't play them: it hands each verified file to the app's own player through a callback, with its sound event or slot id. The player keeps the app's volume, mute and the browser's autoplay rules.
- An app turns them on in its profile's `capabilities`, and gets only the sound events and `music.*` slots the profile lists. In every other app they are `declined`.
- **On every receiver, a declined or missing sound or piece of music keeps the app's own.** It is never replaced with silence. Removing the pack gives the app its own audio back.

## 8. Relation to other documents

- Fields and formats: [`docs/spec/reference/`](../docs/spec/reference/), one page per spec item.
- How to write a pack or a receiver: [`docs/spec/guide.md`](../docs/spec/guide.md).
- The rules' security values: [`policy/icetheme-policy.json`](../policy/icetheme-policy.json).

---

_Licence: this document is CC BY 4.0._
