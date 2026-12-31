# Component options, layout presets and preference pages

_Spec 0.1 draft · reference · status: started_

**Defined by:** `options`, `layout`, `preferences` in [`theme.schema.json`](../../../spec/schema/theme.schema.json); `componentOptions` and `layoutPresets` in [`vocabulary.json`](../../../spec/vocabulary.json) · **Guide:** [Options and layout presets](../guide.md#options-and-layout-presets) · **Layer:** 4 of 5

## Component options

`options` maps an option id to a value. The shared options:

| Option | Values | Default | Family |
| --- | --- | --- | --- |
| `density` | `compact`, `normal`, `spacious` | `normal` | `density` |
| `card.shape` | `portrait`, `square`, `landscape`, `native` | `native` | `component-options` |
| `card.title` | `below`, `overlay`, `hidden`, `on-focus` | `below` | `component-options` |
| `shelf.style` | `row`, `carousel`, `stack` | `row` | `component-options` |
| `focus.effect` | `ring`, `glow`, `outline`, `fill`, `scale`, `lift` | `ring` | `focus-effects` |
| `navigation.position` | `top`, `side`, `bottom`, `hidden` | `side` | `component-options` |
| `surface.material` | `solid`, `translucent`, `glass` | `solid` | `component-options` |

A shared option takes no other value, in a source pack or a compiled one (0.2). Apps add `app.<app>.<name>` options in their profile; such a value is a number, a boolean or a plain name: at most 64 letters, digits, `.`, `_` and `-`. A value the app's profile doesn't list is adapted to the nearest it does (for `surface.material`: `glass` → `translucent` → `solid`) or declined, and the fit report says which. `density` replaces shared spacing roles: each app maps the three values onto its own sizes.

## Layout presets (depth 1)

`layout` picks one preset and its typed parameters; `layout.byApp` overrides them per app.

| Preset | Meaning | Parameters |
| --- | --- | --- |
| `shelf` | Rows of cards, one per collection | `rows.visible` 1–6 (3), `hero` boolean (false) |
| `grid` | One scrolling grid | `columns` `auto`/3/4/5/6/8 (`auto`), `sidebar` boolean (true) |
| `hero` | A large featured item over shelves | `hero.height` `third`/`half`/`full` (`half`), `rows.visible` 0–4 (2) |
| `detail` | One item's page | `art.position` `left`/`right`/`background` (`left`) |

Apps add `app.<app>.layout.<name>` presets (IceFin Player's theme screens are expected to be these). A preset or parameter the app doesn't support falls back to the app's default layout (family `layout-presets`). Deeper shared layout (depths 2 and 3) is after 1.0.

**`navigation.position: hidden` and every preset must keep `back` reachable** (rule `way-back`, receiver rule R8).

## Preference pages

`preferences` lists at most 16 choices the pack offers the user, each `{id, label, controls}` where `controls` is either `{modifier: preset | scheme | time}` or `{option, values?}`. An option pick is a **user override** (receiver rule R4, layer 5); a modifier pick changes the active contexts and so selects the variant (layer 1). Optional family `preference-pages`.

## Checker rules

`schema`, `way-back`, `reserved`.

## Conformance

| Sample | Shows |
| --- | --- |
| `full` | Four options, `shelf` with `hero: true`, `grid` for IceRom via `byApp`, two preference pages |

## Open

- Parameter values are checked against the vocabulary's types by the Phase 2 checker; the draft schema accepts any string, number or boolean.
- `way-back` has no hostile sample for layout yet (only for actions and CSS); one comes with the checker.

---

_Licence: CC BY 4.0._
