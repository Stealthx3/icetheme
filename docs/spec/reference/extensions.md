# Extensions

_Spec 0.2 draft · reference · status: started_

**Defined by:** `extensions` in [`theme.schema.json`](../../../spec/schema/theme.schema.json); `css`, `trustLevels` in the [policy](../../../policy/icetheme-policy.json) · **Guide:** [Extensions](../guide.md#extensions) · **Layer:** 5 of 5

Extensions carry what shared tokens can't express, in each receiver's own terms, gated by trust. Converters put everything a format has that IceTheme lacks here, so **nothing is lost** in conversion.

| Key | Files | Receiver | Minimum trust | Family |
| --- | --- | --- | --- | --- |
| `web` | `extensions/web/*.css` | web, and qml for WebEngine views | trusted | `web-css` |
| `qml` | `extensions/qml/*.qml` | qml | built-in | `qml-extensions` |
| `compose` | `extensions/compose/*.json` | compose | untrusted (data only, no code) | — (read as data by the Compose receiver; no family in 0.1) |
| `shaders` | `extensions/shaders/*.qsb` | qml | trusted | `shaders` |

## Extension CSS

**Only a trusted or built-in pack brings its own style sheets.** In an untrusted pack they are left out and reported (rule `trust`), and the rest of the pack applies. A style sheet can hide or rearrange what the app shows, which no check of its text rules out.

The CSS sanitizer checks them all the same (policy `css`):

- **strict,** the base for every sheet, and what the checker applies to a pack without trust: at-rules `@media`, `@supports`, `@font-face`, `@layer`, `@container` only. No `@import`, `@namespace`, `@charset`, `@property`, `@document`; no `expression`, `javascript:`, `behavior`, `-moz-binding`. Addresses only to the pack's own assets, as plain relative paths (or a `data:image/svg+xml` that passes the SVG sanitizer). A string counts as an address in every function that the policy doesn't list as harmless (`plainFunctions`), and `var()` may not stand in one. `@font-face` only from the pack's `font.files`. No attribute selectors on form values (so CSS can't read what a user types). Selectors ≤300 characters, ≤4 000 rules, ≤256 KiB. Every bracket, string and comment is closed, and nothing in the sheet may have two readings: outside strings and comments no `×`, no-break space or other sign beyond ASCII, no `/*` in an unquoted `url()`, and no `</style` anywhere (receiver rule R7).
- **Animations,** at every level: none in 0.2. A sheet may only end one (`animation: none`), and an SVG that it names stands still, `data:` ones too. A pack's own animations are data ([motion](motion.md)). Transitions stay, `var()` and `calc()` in them too, without `linear()` and with angles of at most one full turn. An address names a picture or a font (receiver rule R7).
- **extended,** for trusted and built-in packs: strict, plus `@property` and up to 1 MiB.
- At every level, no rule may hide, cover or move a reserved command's element; receivers mark them (`data-ice-command`) and re-assert them after the pack's CSS (receiver rule R8).

Extension CSS styles the app through its `--ice-` variables and its documented classes. Class names are not part of the spec, so CSS that leans on them may break when the app changes; the fit report can't see that.

## QML and shaders

QML components load only from built-in packs; shaders only as precompiled `.qsb` (never source), trusted and above, on the QML receiver. `qml-extensions` is expected of the QML receiver (rule D1); `shaders` is an optional family.

## Checker rules

`schema`, `sanitize-css`, `reserved`, `trust`, `archive`.

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`extensions/web/pack.css`) | Strict CSS using `--ice-` variables; untrusted, the pack loads without it |
| `hostile/css-import` | `@import`: rule `sanitize-css` |
| `hostile/css-exfiltrate` | An attribute selector on input values with a remote `url()`: rule `sanitize-css` |
| `hostile/css-hide-back` | CSS that hides the back command: rule `reserved` |

## Open

- `extensions/compose/` data has no schema yet; the Compose receiver's work (Phase 4) defines it, and may add a family.
- Which app classes count as stable for extension CSS: each app profile may list them (a later spec version).

---

_Licence: CC BY 4.0._
