# Motion

_Spec 0.2 draft · reference · status: started_

**Defined by:** `animation` and `effect` in [`spec/schema/tokens.schema.json`](../../../spec/schema/tokens.schema.json), `motion` in [`policy/icetheme-policy.json`](../../../policy/icetheme-policy.json) · **Guide:** [Motion](../guide.md#motion) · plan §4.4

Motion comes in three levels, from plainest to richest.

## 1. Motion basics (DTCG types)

The four motion roles (`motion.duration.short`, `.medium`, `.long`, `motion.easing.standard`) and any `duration`, `cubicBezier` or `transition` token. Family `motion-basics`, all trust levels.

## 2. Keyframe animations as data

A keyframe animation **rides on a `transition` token**: the token's value gives duration, delay and easing; `$extensions["org.icesuite.animation"]` gives the rest. Other DTCG tools see an ordinary transition.

| Field | Required | Meaning |
| --- | --- | --- |
| `keyframes` | yes | 2–32 frames, each with `offset` 0–1, optional `easing`, and only safe properties: `opacity`, `translateX`, `translateY`, `scale` (0–4), `rotate` (degrees, ±360), `blur`, `brightness`, `saturate`, `color`, `backgroundColor`, `borderColor`, `outlineColor` |
| `reduced` | yes | `none`, or a reference to another animation token played under reduced motion |
| `cost` | yes | `light` or `heavy`. `heavy` when it animates `blur`, shadows or backdrop filters (policy `heavyProperties`) |
| `iterations` | no | 1–100 or `infinite`; an infinite animation needs `reduced` |
| `direction`, `fill` | no | As in CSS and the Web Animations API |
| `trigger` | no | Where the app plays it, from the app profile's `animationHooks` (`focus.enter`, `screen.enter`, `card.appear`). 0.2: written like a token path |

Policy limits: at most 3 flashes a second (WCAG 2.3.1, rule `flash`, [below](#flashes)), at most 10 seconds per animation. 0.2, rule `motion-limits`: at most 64 animations in a pack, and one that moves further than 32 px or grows to more than 1.1 times its size is over within a second, its delay included, and doesn't hold its last picture that far out. An easing that swings beyond its ends counts by its handles, and a size below zero (mirrored) without its sign. Elements turn and grow about their centre, in the order move, turn, scale (receiver standard R4). On a reserved command's element, in it or around it, each is over within a second and is never held ([R8](../../../spec/receiver-standard.md#r8-reserved-commands)). Family `animations`, all trust levels. Until an administrator trusts the pack, each person is asked before its animations play and before its animated SVGs move (`animations`, receiver standard R7).

### Flashes

The checker and every receiver count in the same way: [receiver standard R7](../../../spec/receiver-standard.md#r7-no-pack-code), "how to count the flashes of an animation". The numbers are policy `motion.flash`. `src/flashes.ts` is the reference, and the suite's `animations` cases are the measure. In short, these count, for an element that fills the screen:

- light and dark, by opacity, brightness or a colour, also in many small steps
- to or from a saturated red
- a size that covers or uncovers a quarter of the screen
- the jump into the first pass and out of the last, from and to an element at rest: fully there, at its own brightness and size. So a fade in counts as one flash, and three quick pulses in a row count as four

**More than three flashes in any one second are never played,** whoever trusts the pack and whatever anyone answers.

**What the count can't see:**

- movement, turning, blur and saturation, and a small element that grows within the screen
- several parts of an element, or several elements, that flash in turn, though each is calm. That includes an element and one inside it
- animations of different hooks that meet on one element: the count looks at each hook alone, and only the receiver's limit on starts sees them together
- what an app shows in the element, such as a moving picture
- the moment at which an animation without an end is stopped. Only the limit on starting again counts that jump
- a striped or finely patterned ground

So passing means that no fault was found. It is no promise, and nobody may tell a person that a theme is safe for people with photosensitive epilepsy.

## 3. Named engine effects

> **Provisional in 0.2:** which effects exist and what parameters they take, what the intensity does, and where and when an effect or its fallback animation shows. No app draws one yet, and a receiver may decline them. The shape, the trust they need, fallbacks and reduced motion are frozen (receiver standard §2).

An engine effect **rides on a `number` token** whose value is the effect's intensity (0–1); `$extensions["org.icesuite.effect"]` gives `use` (a registered name such as `glass`, `crt`, `shimmer`, `parallax`, or `app.<app>.<name>`), `parameters`, `fallback` (another effect, an animation, or `none`) and `cost`. Effects are drawn by the receiver's own code, never the pack's. Family `effects`, **trusted and above**.

**0.2:** a parameter is a number, a boolean, a colour, or a reference to a `color`, `number`, `dimension` or `duration` token (`"tint": "{color.accent}"`). Free text is refused, and an effect has at most 16 parameters.

## Motion libraries

A pack lists motion-library packs in `imports` and references their animations with the library's pack id as prefix: `{org.icesuite.motion.card-rise}`. The compiler copies what is used into the compiled pack.

## In the compiled pack

`animations` holds each animation flattened: `duration` and `delay` in milliseconds, `timingFunction`, resolved `keyframes`, `cost`, `reduced` (an animation id or `none`) and `trigger`. `effects` holds `use`, `intensity`, `parameters`, `fallback` and `cost`. A parameter that refers to a token holds its path, and the receiver takes the active variant's value. Ids are token paths; receiver standard R4 says how one becomes a CSS name.

## Receivers

A receiver counts the flashes of every animation when it loads the pack, and never plays one that is too fast. An untrusted pack's animations wait for a yes to `animations`, their `reduced` alternatives too (R7). Animations with the same `trigger` play together, so they are counted together, each after its `delay`: above three a second none of them plays, and rule `flash` says so. The checker counts their `reduced` alternatives together in the same way. A hook that starts again and again doesn't bring more than three a second either.

Reduced motion wins over every yes. Under it a receiver plays `reduced` alternatives, once and never further, and no effects: it follows an effect's `fallback` to an animation, whose `reduced` it plays, or to `none`. A receiver that can't draw an effect follows `fallback` to the first one it can, an animation or `none` (receiver standard R5 and R6); in low-power mode it **SHOULD** do the same for `heavy` ones, and play the `reduced` alternative of a `heavy` animation (receiver rule R6). An effect the receiver may not draw, for want of trust for example, gives way to its `fallback` too. Web plays animations through the Web Animations API, QML through Qt Quick animations, Compose through its animation APIs.

## Checker rules

`flash`, `motion-limits`, `motion-reduced` (schema also requires `reduced`), `motion-cost`, `motion-modes`, `trust` (effects below trusted).

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`tokens/motion.tokens.json`) | `card-rise` with a reduced alternative, `fade-in`, an infinite `focus-pulse`, a `glass` effect |
| `hostile/flash` | Rule `flash` |
| `hostile/motion-limits` | A drawer that slides 600 px away and is held there: rule `motion-limits` |
| `hostile/motion-modes` | An animation whose colour changes with the mode: rule `motion-modes` |
| `hostile/no-reduced` | An animation without `reduced`, refused by `schema` |

## Open

- Spring animations: the plan says they are "described in `$extensions`"; 0.1 has no spring form yet.
- A reverse-domain library id contains dots, so `{org.icesuite.motion.card-rise}` is ambiguous on its own; the compiler matches the longest imported id first. Confirm in Phase 2.
- The registered effect names and their parameters need a list of their own (Phase 2, with the receivers' declarations).

---

_Licence: CC BY 4.0._
