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
| `appTokens` | The app namespace: `{path, type, targets?, fallback?, meaning?}` |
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
| `partial` | 0.2: parts of the app a pack reaches only partly, reported as `adapted: partial` |
| `neutralArt` | 0.2: slots for which the app can draw neutral art in the pack's colours when a pack leaves them empty. Not `brand.logo` or `brand.mark`: the app's logo always stays unless the pack supplies one |

## Targets

A target is a name: a CSS variable, a QML property or a Compose slot. From 0.2 it may also be an object `{name, part?, format?}`:

- **`part`** takes one part of a composite token: `fontFamily`, `fontSize`, `fontWeight`, `lineHeight` or `letterSpacing` of a `typography` token; `color`, `offsetX`, `offsetY`, `blur` or `spread` of a `shadow`; `duration`, `delay` or `timingFunction` of a `transition`. IceRom's eight font sizes take `fontSize` from the type roles this way.
- **`format`** says how a colour is written: `value` (the receiver's usual form, the default), `rgb-channels` (`R G B`, 0–255, as IceFin Player's `--icefin-*-channel` variables) or `rgb-channels-comma` (`R,G,B`, as Vuetify's `--v-theme-*` variables). Alpha is dropped. Only colours (and a shadow's `color` part) take a channel format.

## Contexts

`contexts` maps each modifier (`scheme`, `preset`, `input`, `time`, `motion` or `app.<app>.<name>`) to how the app picks the active context:

| `source` | Meaning |
| --- | --- |
| `app` | The app's own switch: its light/dark setting, its input-mode detection |
| `platform` | A system setting the receiver reads, named in `platform` (`contrast`, `reduced-motion`). What each receiver can read is recorded in the receiver standard |
| `preference` | A pack preferences page (family `preference-pages`) |
| `fixed` | Always `value` |

A modifier left out is picked on a pack preferences page when the app has one. Otherwise it stays at the pack's default, and the fit report says so. `motion` always follows the system's reduced-motion setting (R6).

**On the web**, an `app` or `platform` context gives each context value a `condition`, a `media` query or both:

- A `condition` is a compound-selector fragment the app puts on its root element, such as `.r-v2-dark`. It replaces `&` in each of `web.scopes`.
- A `{name}` in a scope becomes the active context of modifier `name`, so `.v-theme--{scheme}` becomes `.v-theme--dark`.
- A `media` query wraps the block in `@media`, as `(prefers-contrast: more)` selects a `high-contrast` preset.

The receiver writes one block per variant whose contexts it can select. That way the app's own switch picks Glacier's matching variant with no script. A pack context with no entry in `values` is never selected; the fit report says `adapted` and names it. QML and Compose apps give the receiver the active contexts instead, so they need no `values`.

**Pins** keep a screen (`screen`, or a `selector` on the web) on fixed contexts. IceRom's sign-in screen is always dark, so its pin is `{"screen": "login", "contexts": {"scheme": "dark"}}`. `targets` narrows a pin to some targets.

## Fixed pairs

`{role, against, min?, where, when?}` says a colour role is drawn against `against`, an opaque colour the pack can't change. Examples: text on a bar an app themes itself, or a pack's accent under hard-coded white text. `min` is 4.5 for text (the default), and 3 for large text, focus indicators and other non-text parts. `when` limits the pair to variants with those contexts.

Rule `contrast-app` checks every pair in every matching variant. It is a warning while a pack is being written, and an error once it is submitted, published or built in (as `preview-layout`; owner's veto open).

## Fallbacks

A **fallback** is `{role}`, `{value}` or `{derive, …}` with the role derivations (`alpha`, `over`, `mix`, `contrast-pick`, `copy`) plus `scale` (a list of mix steps toward white or black, one per stop).

## Profiles planned

IceRom (web), IceTome (web), IceFin Player (qml), IceBreaker (compose); IceTome Reader later. IceSuite's own profiles ship in `icesuite-theme-profiles`, not in this repository. The example is IceRom's, from the Phase 3 spike. Every target is checked against IceRom 5.4.1's names.

## Where profiles act

Layer 4 of the receiver's layer order (R4), after the variant and overlay, before the user's overrides. At build time the compiler uses a profile to write that app's fit report:

- each role group is `applied`, `adapted` (only some of its roles drawn) or `declined` (none drawn);
- each pack modifier gets a `context` item;
- each `partial` entry gets a `region` item;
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
- How the web receiver combines `pins` with `scopes` is fixed with the web receiver (Phase 4), and tested in the conformance suite.

---

_Licence: CC BY 4.0._
