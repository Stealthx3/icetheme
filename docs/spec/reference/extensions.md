# Extensions

_Spec 0.2 draft · reference · status: started_

**Defined by:** `extensions` in [`theme.schema.json`](../../../spec/schema/theme.schema.json); `css`, `trustLevels` in the [policy](../../../policy/icetheme-policy.json) · **Guide:** [Extensions](../guide.md#extensions) · **Layer:** 5 of 5

Extensions carry what shared tokens can't express, in each receiver's own terms, gated by trust. Converters put everything a format has that IceTheme lacks here, so **nothing is lost** in conversion.

| Key | Files | Receiver | Minimum trust | Family |
| --- | --- | --- | --- | --- |
| `web` | `extensions/web/*.css` | web, and qml for WebEngine views | untrusted (strict CSS, and each person is asked first); trusted (extended CSS) | `web-css` |
| `qml` | `extensions/qml/*.qml` | qml | built-in | `qml-extensions` |
| `compose` | `extensions/compose/*.json` | compose | untrusted (data only, no code) | — (read as data by the Compose receiver; no family in 0.1) |
| `shaders` | `extensions/shaders/*.qsb` | qml | trusted | `shaders` |

## Extension CSS

Checked by the CSS sanitizer at the pack's trust level (policy `css`):

- **strict** (untrusted): at-rules `@media`, `@supports`, `@font-face`, `@layer`, `@container` only. No `@import`, `@namespace`, `@charset`, `@property`, `@document`; no `expression`, `javascript:`, `behavior`, `-moz-binding`. Addresses only to the pack's own assets, as plain relative paths (or a `data:image/svg+xml` that passes the SVG sanitizer). A string counts as an address in every function that the policy doesn't list as harmless (`plainFunctions`), and `var()` may not stand in one. `@font-face` only from the pack's `font.files`. No attribute selectors on form values (so CSS can't read what a user types). Selectors ≤300 characters, ≤4 000 rules, ≤256 KiB. Every bracket, string and comment is closed, and nothing in the sheet may have two readings: outside strings and comments no `×`, no-break space or other sign beyond ASCII, no `/*` in an unquoted `url()`, no `</style` anywhere, and no declaration or `;` outside every rule (receiver rule R7).
- **extended** (trusted, built-in): strict, plus `@property` and up to 1 MiB.
- At every level, no selector may name a reserved command's mark (`data-ice-command`). A sheet can still hide, cover or disguise one in other ways, and no check finds them all. So the receiver takes out all of a pack's sheets when it sees that one broke a command, and the app always has a way to switch them off (receiver rule R8).

Extension CSS styles the app through its `--ice-` variables and its documented classes. Class names are not part of the spec, so CSS that leans on them may break when the app changes; the fit report can't see that.

**Write a sheet for the app's content, not for the whole page.** On the web a receiver may keep it inside the content with `@scope` (R8), so that it can't reach the switch that turns it off. What that means for an author, as checked in Chrome and Firefox by `npm run browser-test`:

| In a sheet | Inside `@scope` |
| --- | --- |
| `html`, `body` and `:root` | Do nothing. Set variables on `:scope`, which means the root element in a sheet that isn't scoped |
| The content's own outermost element by its id or class, also in front, as in `#app .card` | Does nothing. Only `:scope` means it |
| A dialog, or what fills the screen | Not reached, unless the app puts a content root into it |
| `html.light .card` | Does nothing. Write `.card:is(html.light *)`, which works in both |
| `&` outside of any other rule | Means the content and not the root element, so `&:not(.light) { … }` always applies. Write `&:is(html:not(.light), html:not(.light) *) { … }`, which works in both |
| Classes, `@media`, `@layer`, `@keyframes`, `@font-face`, `@property` | Work as before. Names of keyframes, fonts and properties still hold for the whole page |

## What a person is asked first (0.2)

The check sorts each sheet into **fine**, **refused** or **waiting for a yes** (receiver rule R7, policy `consent`). A sheet is used whole or not at all, and the rest of the pack loads in any case. The app asks, and passes the answer to the receiver.

| Answer | Needed for | Why |
| --- | --- | --- |
| `style-sheet` | Every sheet of an untrusted pack | It can hide, move, cover or disguise parts of the app |
| `motion` | Every sheet with motion, at every trust level: `@keyframes`, `animation` (unless it only ends one), an animated SVG, `linear()`, `offset`, `offset-distance`, a value of more than one full turn, or a transition of more than a second | Nobody sees in a sheet which element stands inside which, so nobody can count how often it flashes |

- **Plainly too fast is refused,** and nobody can allow it: an animation that flashes more than three times a second by what one rule and its `@keyframes` plainly say. Keyframes whose name stands twice aren't counted. The message gives the counted number.
- **Put animations into a sheet of their own,** listed last in `extensions.web`. Otherwise everything else in that sheet waits with them.
- **Transitions of up to a second need nothing,** with `var()` in them too. A longer one could flash on its way, so it needs `motion`. A time worked out with `calc()` counts as longer, a delay counts too, and all of this holds for custom properties as well. If a `duration` or `transition` token of the pack is longer, every `var()` in these places needs `motion`. To end an animation for reduced motion, write `animation: none`; a shortened one needs `motion`.
- **A pack's own animations are data** ([motion](motion.md)). They can be counted, so they need no answer in a trusted pack. In an untrusted one they wait for an answer of their own, `animations`, and so do pictures that move. `motion` is for style sheets only.
- **Nobody checks for still patterns,** such as strong stripes, which can trigger seizures too.

## QML and shaders

QML components load only from built-in packs; shaders only as precompiled `.qsb` (never source), trusted and above, on the QML receiver. `qml-extensions` is expected of the QML receiver (rule D1); `shaders` is an optional family.

## Checker rules

`schema`, `consent`, `sanitize-css`, `reserved`, `trust`, `archive`.

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`extensions/web/pack.css`) | Strict CSS using `--ice-` variables |
| `hostile/css-import` | `@import`: rule `sanitize-css` |
| `hostile/css-exfiltrate` | An attribute selector on input values with a remote `url()`: rule `sanitize-css` |
| `css-consent`, `css-animations`, `css-too-fast`, `css-trust` in `spec/conformance/sanitize/` | What waits for a yes, what stays refused, and what each answer brings in |
| `hostile/css-hide-back` | CSS that hides the back command: rule `reserved` |

## Open

- `extensions/compose/` data has no schema yet; the Compose receiver's work (Phase 4) defines it, and may add a family.
- Which app classes count as stable for extension CSS: each app profile may list them (a later spec version).

---

_Licence: CC BY 4.0._
