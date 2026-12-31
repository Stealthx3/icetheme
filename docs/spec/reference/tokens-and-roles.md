# Tokens and roles

_Spec 0.1 draft · reference · status: started_

**Defined by:** [`spec/schema/tokens.schema.json`](../../../spec/schema/tokens.schema.json), [`spec/roles.json`](../../../spec/roles.json) · **Guide:** [Tokens and roles](../guide.md#tokens-and-roles) · **Layer:** 2 of 5

A pack's values are **Design Tokens Community Group format 2025.10** token files (`*.tokens.json`). Other DTCG tools read them unchanged; everything IceTheme adds sits in `$extensions` under `org.icesuite.*`.

## Token files

- Groups and tokens as in DTCG 2025.10: `$value`, `$type` (inherited from the enclosing group), `$description`, `$deprecated`, `$extensions`, group `$extends`.
- Names may not start with `$` or contain `{`, `}` or `.`.
- A token that also has sub-tokens is written as the group's **`$root`** token: `color.text.$root` beside `color.text.muted`. References name it in full (`{color.text.$root}`); compiled packs drop `$root` (`color.text`).
- References are whole-token aliases `{path}`; they must resolve and may not form cycles (rule `refs`).

### Types and value forms

| `$type` | Value form |
| --- | --- |
| `color` | `{colorSpace, components[3], alpha?, hex?}`. `colorSpace` is one of the 14 the DTCG colour module lists (`srgb`, `srgb-linear`, `hsl`, `hwb`, `lab`, `lch`, `oklab`, `oklch`, `display-p3`, `a98-rgb`, `prophoto-rgb`, `rec2020`, `xyz-d65`, `xyz-d50`); a component may be `"none"`; `hex` is 6-digit `#rrggbb` only, and only for people reading the file: receivers draw the components (receiver standard R4, which also says how a colour outside sRGB is limited). Confirmed against the 2025.10 colour module on 17 Dec 2026 |
| `dimension` | `{value, unit}`, unit `px` or `rem`; an `em` or `%` length goes beside it, in `org.icesuite.relative` (below) |
| `duration` | `{value, unit}`, unit `ms` or `s`, value ≥ 0 |
| `cubicBezier` | `[x1, y1, x2, y2]`, x in 0–1 |
| `number` | a number |
| `fontFamily` | a name or a list of names |
| `fontWeight` | 1–1000 or a DTCG weight keyword |
| `shadow` | one layer or a list; **an empty list means no shadow** (IceTheme convention) |
| `transition` | `{duration, delay, timingFunction}` |
| `typography` | `{fontFamily, fontSize, fontWeight, letterSpacing, lineHeight}` |
| `strokeStyle`, `border`, `gradient` | as DTCG 2025.10; a gradient has at least two stops, and its direction is the app's ([app profiles](app-profiles.md#targets)) |

## The 40 shared roles

`spec/roles.json` lists the roles every receiver understands, approved by the owner on 17 December 2026, in nine groups: surfaces (5), text (4), accent (4), lines, focus and states (5), status (4), shape (6), type (6), elevation (2), motion (4). Each role has an `id` (its token path), `group`, `type`, `meaning` and either `required: true` or a `fallback`.

- **Required:** `color.background`, `color.text`, `color.accent`. Every other role has a fallback, so a receiver never meets a hole.
- **Fallbacks** are a fixed `value` or a **derivation** from other roles: `alpha`, `over`, `mix` (in OKLab), `contrast-pick`, `copy`. The compiler fills them in dependency order; the fallback graph is acyclic (`npm run validate` checks).
- Spacing and layout sizes are **not** roles: they stay app-side, chosen by the `density` option (owner, 17 Dec).

## App namespaces

Tokens only one app reads go under `app.<app>.*` (`app.icerom.color.favorite`), with `<app>` from the vocabulary's `apps`. **App namespaces may reference shared roles, never the other way round** (rule `refs`). An app's profile lists the app tokens it reads and their fallbacks ([app profiles](app-profiles.md)).

## `$extensions`

IceTheme defines `org.icesuite.animation` ([motion](motion.md)) and `org.icesuite.effect` (engine effects), and from 0.2 `org.icesuite.relative`. Every other `org.icesuite.*` key is reserved and refused (rule `schema`); other vendors' keys are kept and ignored.

**Relative lengths (0.2).** `org.icesuite.relative` goes on a `dimension` token: `{"value": 1.1, "unit": "em"}`, or `%`. It gives a length relative to the element that uses it, which a DTCG dimension can't: `em` is the element's font size, and `%` is what CSS takes the percentage of (for a corner radius, the element's own box). IceFin Player's round buttons are written:

```json
"button-radius": { "$type": "dimension", "$value": { "value": 9999, "unit": "px" }, "$extensions": { "org.icesuite.relative": { "value": 50, "unit": "%" } } }
```

`%` works only on `radius.*` and `app.*` tokens, because elsewhere (a focus ring's width) CSS refuses it and drops the whole declaration. A radius or `size.focus.width` can't be negative. A relative length written only in a `qml` or `compose` context is never drawn, and rule `relative-length` warns about it.

The web receiver draws the relative length, except in a target whose app profile says `relative: false`. Every other receiver draws `$value`, and its fit report says `adapted`, so choose a `$value` that looks right alone. A token that refers to this one takes both. Inside a `typography`, `shadow` or `border` value only `$value` counts.

## Checker rules and families

`schema`, `refs`, `contrast`. Families: `color`, `typography`, `fonts`, `shape`, `elevation`, `motion-basics`.

## Conformance

| Sample | Shows |
| --- | --- |
| `minimal` | Only the three required roles; every other role filled by fallback |
| `full` | Roles in base, dark, light and high-contrast files; an app namespace (`app.icerom.*`) |
| `hostile/ref-missing`, `hostile/ref-cycle` | Rule `refs` |
| `hostile/low-contrast` | Rule `contrast` (an error once submitted) |
| `hostile/unknown-extension` | A reserved `org.icesuite.*` key refused by `schema` |

## Open

- `contrast` for colours outside sRGB: the draft checker converts sRGB only; Phase 2 converts every listed colour space.
- Partial references (to a property inside a composite value) are not used in 0.1.

---

_Licence: CC BY 4.0._
