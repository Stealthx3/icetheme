# App profiles (connectors)

_Spec 0.2 draft · reference · status: started_ (0.2 additions marked; every 0.1 profile is still valid)

**Defined by:** [`spec/schema/app-profile.schema.json`](../../../spec/schema/app-profile.schema.json) · **Example:** [`spec/examples/app-profile.icerom.json`](../../../spec/examples/app-profile.icerom.json) · **Guide:** [App profiles](../guide.md#app-profiles) · plan §4.7

An **app profile** describes one app as **data only**: which shared roles and app tokens it reads, how they map onto its own variables, what it derives, and what it supports. A gap data can't cover becomes a receiver feature, never profile code.

## Fields

| Field | Meaning |
| --- | --- |
| `format` | `icetheme-app-profile` |
| `spec`, `app`, `version` | Spec version, app id, profile version |
| `receiver` | The receiver it runs on |
| `targetPrefix` | Web only: `--ice-` |
| `readsPrefix` | 0.2, web only: `true` if the app also reads every role under its `--ice-` name. Default `false` |
| `roles` | Role id → the app's targets (below). An empty list or a missing role means the app doesn't draw it, unless `readsPrefix` is true |
| `aliases` | Old names kept as aliases of new ones (IceRom's `--r-*` → `--ice-*`, binding decision 5) |
| `appTokens` | The app namespace: `{path, type, targets?, fallback?, meaning?}`. In a mode where the pack doesn't give the token, its targets take `fallback`, else the value of the pack's `default` variant, else the app's own (R4) |
| `derive` | Values generated from roles, such as an 11-stop scale or a Vuetify palette: `{target, from}` |
| `slots`, `soundEvents` | Slot ids and sound events the app uses |
| `options` | Each option it supports and the values it can show |
| `layoutPresets` | `{id, parameters?, screens?}` |
| `screens`, `regions`, `states` | Ids scripted actions may name; reserved commands' elements are never regions |
| `animationHooks` | Where the app plays pack animations |
| `effects` | Engine effects the app's receiver provides |
| `capabilities` | Family → version the app turns on (narrows the receiver's declaration, rule D5) |
| `contexts` | 0.2: how the app picks each modifier's active context (below) |
| `web` | 0.2, web only: `scopes`, the selector templates the receiver writes its blocks under |
| `pins` | 0.2: parts of the app that always use one context, such as a sign-in screen that is always dark |
| `keepAppValues` | 0.2: modifier → targets the app varies by that modifier itself. The receiver writes them only when the pack varies the modifier too |
| `fixedPairs` | 0.2: roles drawn against one of the app's own fixed colours, which rule `contrast-app` checks |
| `partial` | 0.2: parts of the app a pack reaches only partly, reported as `adapted: partial`. With `when` (`{layout}` or `{option: {id: value}}`), only when the pack picks that layout preset or option value, such as an IceFin Player theme not yet converted. Without `when`, always |
| `appComputed` | 0.2: colours the app works out itself from the final values, such as IceBreaker's `accentInk`: `{name, role?, from, when?, why}`. None is a target, except one marked `when: "user-override"`, which the app works out only while the user overrides one of `from` (IceBreaker's `cs.primaryContainer`). A `role` it stands in for has no targets and doesn't count as missing; the fit report names it in `how`, and says `adapted` when the pack gives that role itself. The app computes once for the active contexts and once for each pin. The order is receiver standard R4 |
| `appFonts` | 0.2: font families the app itself always supplies, such as IceRom's `Twemoji Country Flags`. Fit reports don't count them as missing. Read only where the receiver's `systemFonts` is false |
| `neutralArt` | 0.2: slots for which the app can draw neutral art in the pack's colours when a pack leaves them empty. Not the `brand.*` slots: the app's logo and icon always stay unless the pack supplies one |

## Targets

A target is a name: a CSS variable, a QML property or a Compose slot. From 0.2 it may also be an object `{name, part?, format?, angle?, relative?, ownFonts?}`:

- **`part`** takes one part of a composite token: `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` or `letterSpacing` of a `typography` token; `color`, `offsetX`, `offsetY`, `blur` or `spread` of a `shadow`; `duration`, `delay` or `timingFunction` of a `transition`; `first` or `last`, the end colours of a `gradient`. IceRom's eight font sizes take `fontSize` from the type roles this way.
- **`format`** says how a colour is written: `value` (the receiver's usual form, the default), `rgb-channels` (`R G B`, 0–255, as IceFin Player's `--icefin-*-channel` variables) or `rgb-channels-comma` (`R,G,B`, as Vuetify's `--v-theme-*` variables). Alpha is dropped. Only colours (a shadow's `color` part and a gradient's end colours included) take a channel format.
- **A gradient** has colour stops and, in DTCG, no direction: the app gives that. On the web, `{"name": "--r-color-avatar-gradient", "format": "linear-gradient", "angle": 135}` writes `linear-gradient(135deg, …)` with the pack's stops, positions as percentages. `angle` defaults to 180 (top to bottom), and a plain name on a gradient token means the same. A QML or Compose profile takes the parts `first` and `last`, or the stops as they are if the app draws the gradient itself; without a direction of its own, that too runs from top to bottom.
- **`relative: false`** (web, on a `dimension`) says that the target takes no `em` or `%`: a border's width takes no `%`, and a script may expect pixels. The receiver writes the token's plain `value` there, and the fit report says `adapted`. Mark every such target an `app.*` or `radius.*` token feeds; nothing else can find out. An alias can't be marked: it is a second name for a role's `--ice-` name, which always carries the length as the pack gives it. List the variable as an ordinary target of the role instead.
- **`ownFonts`** (web, on a target that takes font families) is the app's own font list, as the target has it without a pack: `{"name": "--r-font-family-sans", "ownFonts": ["Inter", "sans-serif"]}`. The receiver writes it after the pack's list (R5), so a letter that no font of the pack has still gets the app's. Write names without quotes. Without it, the receiver reads the value on the root element before the first pack, which finds nothing where your app sets the variable on another element, as IceRom does. A target that takes a whole `typography` token gets the list only from here. Keep it the same as your style sheet.
- **A shadow with several layers** gives `part` its first layer. An empty shadow list leaves the target unset: on the web it is `initial`, so `var(--x, …)` takes its second value, and a declaration without one draws no shadow (receiver standard R4).

**The browser bar (0.2).** `meta:theme-color` is the one target that isn't a style: a colour the web receiver puts in the page's `<meta name="theme-color">` and changes with the active variant. Give it as a plain name, on a colour role, an app token or a derivation. IceRom maps it from its own token, with the background as fallback: `{"path": "app.icerom.color.browser-bar", "type": "color", "targets": ["meta:theme-color"], "fallback": {"role": "color.background"}}`. A pin can't name it, since a pin covers an element and the bar belongs to the whole page.

**Names.** A target is a CSS custom property (`--name`) on the web, and a dotted name (`cs.background`) for QML and Compose. **Each target is written by one entry only.** A role's target, an app token's target, a derivation's target and an alias are all entries, and two entries naming the same target are an error. `aliases` map a name the app reads onto a role's `--ice-` name, and the alias counts as that name's one entry.

**Strings that reach CSS are restricted by the schema:**

- target names and aliases;
- context names, and the `condition`, `media`, `scopes` and pin `selector` patterns;
- in the compiled pack, modifier names and contexts.

No braces, semicolons, at-signs, slashes, backslashes or apostrophes get through. A `condition` is a compound selector of classes, ids and attribute tests, and a scope is built from the same parts. Neither takes a pseudo-class; receiver standard R4 says why, and how the list grows. A `media` query names only `prefers-contrast`, `forced-colors`, `prefers-color-scheme`, `prefers-reduced-motion` or `prefers-reduced-transparency`. Receivers refuse a pack or profile that breaks these patterns and never try to escape or repair it (R4). Font family names are the one free text that reaches CSS, and a receiver writes them as serialised CSS strings.

## Contexts

`contexts` maps each modifier (`scheme`, `preset`, `input`, `time`, `motion` or `app.<app>.<name>`) to how the app picks the active context:

| `source` | Meaning |
| --- | --- |
| `app` | The app's own switch: its light/dark setting, its input-mode detection |
| `platform` | A system setting the receiver reads, named in `platform`. The settings, and what each receiver can read, are the vocabulary's `platformSettings` (`contrast`, `reduced-motion`), recorded from each platform's own documentation with their sources. Qt WebEngine has its own entry (`qml-webengine`). A setting selects only the contexts it stands for (`selects`: contrast selects `high-contrast`); a setting a receiver can't read, or whose reading is undocumented, leaves the pack's default |
| `preference` | A pack preferences page (family `preference-pages`) |
| `fixed` | Always `value`. `motion` can only be fixed (or pinned) at `reduced`, since every app follows the user's reduced-motion setting (R6) |

A modifier left out is picked on a pack preferences page when the app has one. Otherwise it stays at the pack's default, and the fit report says so. `motion` always follows the system's reduced-motion setting (R6).

**On the web**, an `app` or `platform` context gives each context value a `condition`, a `media` query or both:

- A `condition` is a compound-selector fragment the app puts on its root element, such as `.r-v2-dark`. It replaces `&` in each of `web.scopes`, which may have one `&` each.
- **Only one context of a modifier should hold at a time.** Where more do, the last of them in the pack's `contexts` list is drawn. The pack's default gives way to any other, and reduced motion wins over any other.
- A `{name}` in a scope stands for the page's own state for modifier `name`, so `.v-theme--{scheme}` becomes `.v-theme--dark`. A block for no particular context of `name` takes the app's fixed value or every listed one, whatever the pack has.
- Every scope starts with `:root`, where the receiver marks the active contexts.
- A `media` value is one query, or a list of queries any of which selects the context: `["(prefers-contrast: more)", "(forced-colors: active)"]` selects a `high-contrast` preset. A query joins features with `and` only; commas are refused, because joining `A, B` with another condition would change its meaning. Each modifier's media wraps the block in its own nested `@media`.
- A scope may be an object `{template, for}`. The page's own conditions then work there only for the modifiers in `for`. Every other modifier still reaches the scope, through the receiver's attribute (below), so reduced motion is never missed there. IceRom's Vuetify scope follows `scheme` and `preset` with no `&`, because RomM's v1 interface sets `.v-theme--dark`/`--light` but not v2's `.r-v2-dark`/`-light`.

**What the web receiver writes:**

1. **The base block**, unconditional, always: the pack's `default` variant with every `fixed` context applied. In it, each `{name}` placeholder expands to the fixed context, or else to every value the profile lists for that modifier. So a pack with no `scheme` still covers `.v-theme--dark` and `.v-theme--light`; a pack never disappears under a context it doesn't define (`prefers-contrast: less`, or light mode for a dark-only pack); and an app fixed at light is drawn light.
2. **One block per variant the app can select**, overriding the base. That way the app's own switch picks Glacier's matching variant with no script. A context the profile gives no page condition (a preset picked on a pack preferences page, reduced motion under R6, a platform setting the receiver reads in script) is selected by `[data-ice-context-<modifier>="<context>"]`, an attribute the receiver itself sets on the root element, with every dot in the modifier's name as `_`. So is a context whose condition a scope can't carry. Every scope gets every variant. Reduced motion chosen by `media` is written under the attribute as well, for the app's own switch.
3. **The pins**, in the profile's order.
4. **The user's overrides**, under the selectors and media of every block before them, the pins' included, so none is more specific.

**Write order and specificity.** The base block comes first. The variant blocks follow, from fewer contexts that differ from the base to more, with ties in the pack's modifier order (`scheme=light`, then `preset=high-contrast`, then `scheme=light,preset=high-contrast`). Then come the pins, in the profile's order, and last the user's overrides, under the pins' selectors too.

Every block's selectors have at least the specificity of the base block's selector from the same scope, because conditions only add to a template. So when two blocks match with equal specificity, the one written later wins. `blockPlan()` in `src/webplan.ts` computes the plan, and `test/webplan.test.ts` checks which block wins in every scope, for fixed, pinned and selected contexts.

On the web every `app` or `platform` context needs `values`. A pack context with no entry in `values` is never selected, and the fit report says `adapted` and names it. Every scope must tell apart the values of every modifier selected on the page, through `&`, a `{name}` placeholder or `media`, so that no two variants land on one selector. QML and Compose apps give the receiver the active contexts instead, so they need no `values`.

**Precedence**, highest first, all of it below the user's own overrides (receiver standard R4):

1. **The app's kept values** (`keepAppValues`): the receiver doesn't write those targets while the pack doesn't vary their modifier.
2. **Pins.**
3. **The active contexts' blocks.**
4. **The base block.**

**Pins** are written after every variant, under their selector; only the user's own choices come later, and win on a pinned screen too. Where two pins cover one element the later one wins, so **list a pin inside another after it**. A pin fixes only the modifiers it names, and the others follow the active contexts: so high contrast still reaches IceRom's always-dark sign-in screen. A pin sets values on the pinned element itself, and on any scope element that is inside it or is it (a `.v-theme--light` element on an always-dark sign-in screen, or the root element itself). If the app's own stylesheet sets the same variables on that element with higher specificity (a scoped style on its sign-in page, say), the app's value wins there; profile authors check that. **Pins** keep a screen on fixed contexts. On QML and Compose the app applies the pin to its `screen`. On the web a pin needs a `selector`, since a screen id is nothing a page can select. IceRom's sign-in screen is always dark, so its pin is `{"screen": "login", "selector": ".r-v2-auth", "contexts": {"scheme": "dark"}}`. `targets` narrows a pin to some of the targets the profile writes.

**A pin's `values`** (0.2) name an app token for one of its targets: `"values": {"--r-color-bg-elevated": "app.icerom.color.signin-field"}`.

- A pack may set that token per mode, and it follows the app's active contexts, not the pinned ones. Where the pack doesn't set it, the target takes the pinned context's value.
- The token must be in `appTokens` and have the type the target takes, and the target must be in the pin's `targets`. The token needs no targets of its own, and its `fallback` isn't used here.
- The fit report has a `region` item naming the token when a pack uses it.

## Fixed pairs

`{role, against, layer, min?, where, when?, screen?, target?}` says a colour role is drawn against `against`, an opaque colour the pack can't change.

- **`against`** is opaque `#rrggbb`. Alpha (`#rrggbbaa`) is refused with a message saying so: give the colour the app's translucent one makes on its usual background.
- **`layer`** says which is on top. With `role-on-top` (text in a pack colour on an app's own bar), a translucent role is composited over the fixed colour. With `fixed-on-top` (hard-coded white text on a pack's accent), a translucent role is first composited over the variant's `color.background`.
- **`min`** is 4.5 for text (the default), and 3 for large text, focus indicators and other non-text parts.
- **`screen`** says the pair is drawn on a pinned screen. The role is then checked with what the pin draws there: the pinned context's value, or the pin's app token when the pack sets it. `target` names which of the role's targets the app draws it with; without it, each is checked.
- **`when`** is the app state the pair is drawn in. The variants checked are the ones the receiver would show then. A context the pack doesn't define falls back to the pack's default (R4.1), so a dark-only pack is checked against a pair drawn in light mode. A state the app can't be in (a `fixed` modifier at another context) checks nothing.

Rule `contrast-app` checks every pair in every variant the app can show. It is a warning while a pack is being written, and an error once it is submitted, published or built in (as `preview-layout`; owner's veto open).

## Fallbacks

A **fallback** is `{role}`, `{value}` or `{derive, …}` with the role derivations (`alpha`, `over`, `mix`, `contrast-pick`, `copy`) plus `scale` (a list of mix steps toward white or black, one per stop).

## Profiles planned

IceRom (web), IceTome (web), IceFin Player (qml), IceBreaker (compose); IceTome Reader later. IceSuite's own profiles ship in `icesuite-theme-profiles`, not in this repository. The example is IceRom's, from the Phase 3 spike. Every target is checked against IceRom 5.4.1's names.

## Where profiles act

Layer 4 of the receiver's layer order (R4), after the variant and overlay, before the user's overrides. At build time the compiler uses a profile to write that app's fit report:

- each role group is `applied`, `adapted` (only some of its roles drawn) or `declined` (none drawn);
- each pack modifier gets a `context` item;
- each `partial` entry gets a `region` item, and so does a pin whose app token the pack sets;
- the fixed pairs give `findings`.

## Checker rules

- **`schema`.** The profile must validate, and `icetheme fit --profile` refuses one that doesn't (exit status 2). Beyond the schema, every role, slot, sound event, option, layout preset, modifier and family a profile names must exist in the spec or in the app's own `app.<app>.` namespace. A target's `part` must fit its token's type, and a channel `format` needs a colour.
- **`contrast-app`** checks the fixed pairs.
- **`icetheme profile-check <profile> --catalog <names>`** also checks that every target is a name the app really has. The catalog may be:
  - a JSON array of names, or of objects with `name`;
  - an object whose `tokens` or `targets` holds either;
  - plain text with one name per line.

  Each app's CI runs it against the app's own data. `npm run validate` runs it on the example against `test/fixtures/catalog.icerom.txt` (IceRom 5.4.1).

## Conformance

The example validates and passes `profile-check`; `test/profile.test.ts` covers every 0.2 field. Each receiver's conformance harness runs with a test profile that maps every role (Phase 4).

## Open

- Real profiles come with the theme thread's conversions, and move to `icesuite-theme-profiles` in Phase 6.

---

_Licence: CC BY 4.0._
