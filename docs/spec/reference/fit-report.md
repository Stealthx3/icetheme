# Fit report

_Spec 0.1 draft · reference · status: started_

**Defined by:** [`spec/schema/fit-report.schema.json`](../../../spec/schema/fit-report.schema.json) · **Example:** [`spec/examples/fit-report.full-on-icebreaker.json`](../../../spec/examples/fit-report.full-on-icebreaker.json) · **Guide:** [Fit report](../guide.md#fit-report) · plan §4.6

Before a pack is applied, a **fit report** says what will happen to each part of it in one app: **applied**, **adapted** (how and why) or **declined** (why). A receiver writes it at run time; the compiler writes one per app profile at build time.

## Fields

| Field | Meaning |
| --- | --- |
| `format` | `icetheme-fit-report` |
| `spec` | Spec version |
| `pack` | `{id, version, hash}` of the compiled pack |
| `receiver` | `{id, version, app, profile?, capabilities?}`; `capabilities` copies the receiver's declaration (rule D3) |
| `trust` | The level the pack was judged at |
| `producedBy` | `receiver` or `compiler` |
| `producedAt` | Date-time, optional |
| `outcome` | `clean`, `needs-review` or `refused` |
| `summary` | Counts of applied, adapted, declined |
| `items` | One per part: `kind`, `id`, `status`, `how` (adapted), `why` (adapted, declined), `family`, `rule` |
| `refusals` | Findings `{rule, severity, message, path?, fix?}`; at least one when `outcome` is `refused` |
| `preview` | The layout preview shown beside the report |

`kind` is one of `role-group`, `token`, `app-namespace`, `slot`, `sound`, `font`, `option`, `layout`, `animation`, `effect`, `action`, `extension`, `preference`, `capability`.

## Outcomes

- **`clean`:** everything applied. **An app may confirm a pack for the user only when the outcome is `clean`.**
- **`needs-review`:** something was adapted or declined. The user sees the report beside the layout preview and decides; at build time the administrator does.
- **`refused`:** the pack is not applied at all (receiver rule R2 or R9): wrong spec version, a hash mismatch, an invalid document or a failed apply.

## Checker rules

Items name the rule that caused them (`trust`, `sanitize-css`, …); refusals use the same `finding` form as the compiled pack's `checks`.

## Conformance

Each conformance case holds the expected fit report per receiver; the harness compares outcome, summary and items (not `producedAt`).

## Open

- How the report is shown is each app's; a shared web component may come with the web receiver.
- Whether items for role groups should list the individual roles adapted (for example colours clamped to sRGB on a receiver without wide gamut).

---

_Licence: CC BY 4.0._
