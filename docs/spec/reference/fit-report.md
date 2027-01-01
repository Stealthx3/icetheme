# Fit report

_Spec 0.2 draft · reference · status: started_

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
| `items` | One per part: `kind`, `id`, `status`, `how` (adapted), `why` (adapted, declined), `missing` (0.2, adapted: each part not drawn as the pack gives it), `family`, `rule`, `provisional` (0.2: `true` for effects and scripted actions, which may still change in a later 0.x) |
| `refusals` | Findings `{rule, severity, message, path?, fix?}`; at least one when `outcome` is `refused` |
| `findings` | 0.2: findings that don't refuse the pack, such as rule `contrast-app` on the profile's fixed pairs, each with its `variant` and measured `ratio`; severities follow the pack's state |
| `consent` | 0.2: what waits for a person's yes, one entry for each answer: `{for, files, reasons}`, with `for` as `style-sheet`, `motion` or `animations` |
| `preview` | The layout preview shown beside the report |

`kind` is one of `role-group`, `token`, `app-namespace`, `slot`, `sound`, `font`, `option`, `layout`, `animation`, `effect`, `action`, `extension`, `preference`, `capability`, and from 0.2 `context` and `region`.

## Against an app profile (0.2)

- **Role groups.** A group is `applied` when the app draws every role in it, `adapted` when it draws only some (`how` names the roles drawn, `why` the ones it doesn't), and `declined` when it draws none. A role is drawn when the profile gives it a target the app doesn't keep (`keepAppValues`, for a modifier the pack doesn't vary), or on the web when `readsPrefix` is true. On a receiver that draws in sRGB, wide-gamut colours also make a group `adapted`. So does a target taking one `part` of a shadow given as a list: `how` says "first of N layers".
- **Contexts.** Each modifier the pack uses gets a `context` item, except one written for another app (`app.<app>.<name>`): like that app's tokens, slots and sounds, it is left out. A `fixed` modifier selects only its value, and otherwise the pack's default is always selectable (the default block). It is `applied` when the app can select every one of the pack's contexts: through its own switch, a pack preferences page, or a platform setting this receiver can read according to the vocabulary's `platformSettings`. It is `adapted` when the modifier is fixed, can't be picked, or some contexts are never selected (`why` names them), and when the receiver reads the setting only on some platforms.
- **Effects.** One the receiver can't draw, or may not (`rule: trust`), is `adapted` when its `fallback` leads to something that plays, which `how` names, and `declined` when nothing plays.
- **Scripted actions.** One that waits for a screen, region or state the app doesn't have never starts, and is `declined`. Otherwise it is `adapted` when the app can't do some of its steps (`missing` names them: a sound event, slot, region or state it lacks, or animations it doesn't play), and `declined` when it can do none. A `wait` counts for neither.
- **Preferences.** A pack preference whose modifier the app picks itself follows that modifier's context item, instead of being declined for want of a preferences page.
- **Animations.** One that flashes more than three times a second is `declined` with `rule: flash`. In an untrusted pack every other one is `declined` with `rule: consent`, and `consent` names it under `animations` with its count (reason `pack-animation`), and so each alternative that could play. Animations of one hook that together flash more than three times a second are each `declined` with `rule: flash`.
- **Pictures that move.** In an untrusted pack a slot with an animated SVG is `adapted` with `rule: consent`, `how: standing still, or as if it were missing`, by what the receiver can do, and `consent` names the file under `animations` (reason `moving-picture`). Where the pack has a still one for the slot, `how` says `the pack's background.signin.still`. An app whose profile lists only `background.signin` uses that one too, so its own item is `applied`, with `how: in background.signin, while the picture there may not move`. Without the pack's files `fitReport()` can't tell which pictures move, and says nothing about it.
- **Style sheets.** One that is refused is `declined` with its rule. One that waits for a yes is `declined` with `rule: consent`, and `consent` names it with the reasons: `untrusted`, `animation`, `moving-picture`, `fast-change`. Both are the same whatever anyone answered: answers belong to a person, so a report never holds one, and the receiver says in another way which hold now. Without the pack's files, `fitReport()` can't judge a sheet: each is `declined` with "not checked: the pack's files weren't there", so the report is never `clean`, and `consent` names only what the trust level asks for.
- **Regions.** Each `partial` entry that applies to this pack (always, or when the pack picks its `when` layout or option) is a `region` item, `adapted` with `how: partial`.
- **Findings.** The profile's fixed pairs are checked with rule `contrast-app`, and any finding makes the outcome `needs-review`. `icetheme fit` exits 1 when a finding is an error at the pack's `--state`.

## Outcomes

- **`clean`:** everything applied. **An app may confirm a pack for the user only when the outcome is `clean`.**
- **`needs-review`:** something was adapted or declined, or a check against the profile found something. The user sees the report beside the layout preview and decides; at build time the administrator does. At later starts with the same pack they are asked again only if the result got worse (0.2, receiver standard R9; waiting for a yes is never worse, and nor are style sheets that are switched off), and the pack stays drawn meanwhile. A receiver stores the accepted report per receiver and app and compares by `status`, `missing`, and each finding's rule, path, variant and `ratio`.
- **`refused`:** the pack is not applied at all (receiver rule R2 or R9): wrong spec version, a hash mismatch or an invalid document, or a failed apply. A failed apply is the receiver's own failure and has its own rule, `apply`, so that it never looks like a bad pack (0.2).

## Checker rules

Items name the rule that caused them (`trust`, `sanitize-css`, …); refusals and findings share one form.

## Conformance

Each conformance case holds the expected fit report per receiver; the harness compares outcome, summary and items (not `producedAt`).

## Open

- How the report is shown is each app's; a shared web component may come with the web receiver.
- A run-time fit report from each receiver (Phase 4) follows the same items.

---

_Licence: CC BY 4.0._
