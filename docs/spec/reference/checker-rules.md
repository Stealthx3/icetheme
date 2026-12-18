# Checker rules

_Spec 0.1 draft · reference · status: started_

**Defined by:** `checker` in [`policy/icetheme-policy.json`](../../../policy/icetheme-policy.json); the finding form in [`fit-report.schema.json`](../../../spec/schema/fit-report.schema.json) (`$defs/finding`) · **Guide:** [Checker rules](../guide.md#checker-rules) · plan §5.3

Every check the compiler runs has an **id, a severity per pack state and a fix hint**. Findings are `{rule, severity, message, path?, fix?}`, the same in the CLI, the web app, compiled packs (`checks`) and fit reports (`refusals`).

## Pack states

`draft` → `submitted` → `published`, and `built-in`. A rule that warns while a pack is a draft can be an error once it is submitted.

## Rules

| Id | Checks | Draft | Submitted, published, built-in |
| --- | --- | --- | --- |
| `schema` | Every file matches its schema | error | error |
| `refs` | References resolve, no cycles, shared roles never reference app namespaces | error | error |
| `contrast` | Text roles ≥ 4.5:1 on their surfaces; `color.focus` ≥ 3:1 on `color.background` and `color.surface`; status colours ≥ 4.5:1 on `color.surface`; in every variant | warning | error |
| `flash` | No animation flashes more than 3 times a second (WCAG 2.3.1) | error | error |
| `loudness` | Sounds and music within the limits | warning | error |
| `motion-reduced` | Every animation names a reduced alternative | warning | error |
| `motion-cost` | Every animation is marked light or heavy; heavy ones use only allowed properties | warning | error |
| `reserved` | No reserved command is taken over, hidden or targeted | error | error |
| `way-back` | Every layout preset and action sequence leaves `back` reachable | error | error |
| `trust` | The pack uses only what its trust level allows | warning | error |
| `sanitize-css` | Extension CSS passes the sanitizer for the trust level | error | error |
| `sanitize-svg` | Every SVG passes the SVG sanitizer | error | error |
| `archive` | The archive is within its limits; paths are safe | error | error |
| `preview-layout` | The layout preview is present, safe and readable | warning | error |

`schema` and `trust` join the plan's first list (decision log, 17 Dec). Each rule's fix hint is in the policy file.

## Rules on the receiver side

Receivers find the trust level on load (receiver rule R2) and decline what it doesn't allow with rule `trust` (R3); they re-run `sanitize-css` and `sanitize-svg` (R7). Both report with the same ids.

## Conformance

Every hostile sample's `expect.json` names the rule ids that must fail; good samples must fail none. `npm run validate` holds a reference implementation of the rules until the Phase 2 checker replaces it.

| Rule | Hostile samples |
| --- | --- |
| `schema` | `no-reduced`, `unknown-extension`, `path-traversal`, `remote-asset` |
| `refs` | `ref-missing`, `ref-cycle` |
| `contrast` | `low-contrast` |
| `flash` | `flash` |
| `reserved` | `css-hide-back`, `action-hides-back` |
| `trust` | `untrusted-actions` |
| `sanitize-css` | `css-import`, `css-exfiltrate` |
| `sanitize-svg` | `svg-script`, `svg-onload` |
| `archive` | `hidden-file`, `symlink`, `path-traversal`, `remote-asset` |
| `preview-layout` | `no-preview`, `preview-text`, `svg-script`, `svg-onload` |
| `loudness`, `motion-reduced`, `motion-cost`, `way-back` | none yet |

## Open

- Samples for `loudness` (needs audio measurement), `motion-cost`, `way-back` and a standalone `motion-reduced` (today the schema catches a missing `reduced` first): Phase 2.
- The 64-variant cap needs a rule id (proposed: `variants`).

---

_Licence: CC BY 4.0._
