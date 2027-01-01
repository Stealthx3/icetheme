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

Policy limits: at most 3 flashes a second (WCAG 2.3.1, rule `flash`, [below](#flashes)), at most 10 seconds per animation. Family `animations`, all trust levels.

### Flashes

_The checker counts this way today. That receivers do too is planned for the receiver standard._

The count follows [WCAG 2.2, SC 2.3.1](https://www.w3.org/TR/WCAG22/#dfn-general-flash-and-red-flash-thresholds) and its [Understanding page](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html). The numbers are policy `motion.flash`.

1. **Moments.** Look at each stop and at 7 moments evenly between two stops. A value between two stops follows the easing of the first one, or `timingFunction` where it has none, and is held to what the property allows. A stop that leaves a property out doesn't count for it. Opacity, brightness and scale are 1 where no stop says otherwise. Nobody knows an element's own colour, so there the ground shows.
2. **Light.** Each part is looked at alone: the element's content if opacity or brightness changes, and each colour that is animated. Work out the colour that is seen, with brightness and opacity applied, over black and over white. Content counts as white, as black and, where brightness goes above 1, as the grey that just reaches white.
3. **A change** runs from one turning point to the next, however many stops lie between. It counts when the relative luminance changes by 0.1 or more and the darker end is below 0.8.
4. **Red** is counted by itself: a change counts when one end is a saturated red (R / (R + G + B) is 0.8 or more, in linear light) and the two ends are more than 0.2 apart in the CIE 1976 diagram. Black has no place there and counts as neutral. Of each stretch the colour nearest to pure red is compared with the one farthest from it.
5. **Size.** A pack doesn't know how large an element will be, so it counts as filling the screen. WCAG passes flashes on less than a quarter of the central field, so a change of `scale` counts when it covers or uncovers a quarter of the screen: `min(1, scale²)` changes by 0.25 or more.
6. **Flashes.** Lay the passes one after the other, with the jump back at each repeat, and take the second with the most changes. Two are one flash. The worst part counts, and more than 3 flashes are refused.

**What the count can't see:**

- movement, turning, blur and saturation, and a small element that grows within the screen
- several parts of an element, several animations or several elements that flash in turn, though each is calm
- the jump into the first pass and out of the last
- what an app shows in the element, such as a moving picture, and how often it starts the animation
- a striped or finely patterned ground

So passing means that no fault was found. It is no promise.

## 3. Named engine effects

> **Provisional in 0.2:** which effects exist and what parameters they take, what the intensity does, and where and when an effect or its fallback animation shows. No app draws one yet, and a receiver may decline them. The shape, the trust they need, fallbacks and reduced motion are frozen (receiver standard §2).

An engine effect **rides on a `number` token** whose value is the effect's intensity (0–1); `$extensions["org.icesuite.effect"]` gives `use` (a registered name such as `glass`, `crt`, `shimmer`, `parallax`, or `app.<app>.<name>`), `parameters`, `fallback` (another effect, an animation, or `none`) and `cost`. Effects are drawn by the receiver's own code, never the pack's. Family `effects`, **trusted and above**.

**0.2:** a parameter is a number, a boolean, a colour, or a reference to a `color`, `number`, `dimension` or `duration` token (`"tint": "{color.accent}"`). Free text is refused, and an effect has at most 16 parameters.

## Motion libraries

A pack lists motion-library packs in `imports` and references their animations with the library's pack id as prefix: `{org.icesuite.motion.card-rise}`. The compiler copies what is used into the compiled pack.

## In the compiled pack

`animations` holds each animation flattened: `duration` and `delay` in milliseconds, `timingFunction`, resolved `keyframes`, `cost`, `reduced` (an animation id or `none`) and `trigger`. `effects` holds `use`, `intensity`, `parameters`, `fallback` and `cost`. A parameter that refers to a token holds its path, and the receiver takes the active variant's value. Ids are token paths; receiver standard R4 says how one becomes a CSS name.

## Receivers

Under reduced motion a receiver plays `reduced` alternatives, once and never further, and no effects: it follows an effect's `fallback` to an animation, whose `reduced` it plays, or to `none`. A receiver that can't draw an effect follows `fallback` to the first one it can, an animation or `none` (receiver standard R5 and R6); in low-power mode it **SHOULD** do the same for `heavy` ones, and play the `reduced` alternative of a `heavy` animation (receiver rule R6). An effect the receiver may not draw, for want of trust for example, gives way to its `fallback` too. Web plays animations through the Web Animations API, QML through Qt Quick animations, Compose through its animation APIs.

## Checker rules

`flash`, `motion-reduced` (schema also requires `reduced`), `motion-cost`, `motion-modes`, `trust` (effects below trusted).

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`tokens/motion.tokens.json`) | `card-rise` with a reduced alternative, `fade-in`, an infinite `focus-pulse`, a `glass` effect |
| `hostile/flash` | Rule `flash` |
| `hostile/motion-modes` | An animation whose colour changes with the mode: rule `motion-modes` |
| `hostile/no-reduced` | An animation without `reduced`, refused by `schema` |

## Open

- Spring animations: the plan says they are "described in `$extensions`"; 0.1 has no spring form yet.
- A reverse-domain library id contains dots, so `{org.icesuite.motion.card-rise}` is ambiguous on its own; the compiler matches the longest imported id first. Confirm in Phase 2.
- The registered effect names and their parameters need a list of their own (Phase 2, with the receivers' declarations).

---

_Licence: CC BY 4.0._
