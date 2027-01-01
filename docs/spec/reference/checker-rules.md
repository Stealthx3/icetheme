# Checker rules

_Spec 0.2 draft · reference · status: started_

**Defined by:** `checker` in [`policy/icetheme-policy.json`](../../../policy/icetheme-policy.json); the finding form in [`fit-report.schema.json`](../../../spec/schema/fit-report.schema.json) (`$defs/finding`) · **Guide:** [Checker rules](../guide.md#checker-rules) · plan §5.3

Every check the compiler runs has an **id, a severity per pack state and a fix hint**. Findings are `{rule, severity, message, path?, fix?}`, the same in the CLI, the web app, compiled packs (`checks`) and fit reports (`refusals`).

## Pack states

`draft` → `submitted` → `published`, and `built-in`. A rule that warns while a pack is a draft can be an error once it is submitted.

## Rules

| Id | Checks | Draft | Submitted, published, built-in |
| --- | --- | --- | --- |
| `schema` | Every file matches its schema | error | error |
| `refs` | References resolve, no cycles, shared roles never reference app namespaces | error | error |
| `contrast` | `color.text` ≥ 4.5:1 on `color.background` and `color.surface`; `color.focus` ≥ 3:1 on both; status colours ≥ 4.5:1 on `color.surface` and `color.text.on-accent` ≥ 4.5:1 on `color.accent` when the pack sets them; in every variant. 0.2: a translucent surface is composited over everything it may lie on (a card on the backdrop, a raised surface on either, an accent fill on any of them) and the worst result counts; a translucent backdrop counts over black and over white, and as 1:1 for text whose luminance lies between the two | warning | error |
| `contrast-app` | 0.2: each fixed pair an app profile declares (a role drawn against one of the app's own colours) meets its contrast in every variant the app can show in the pair's `when` state, composited in the pair's `layer` order; run by `icetheme fit` with the profile | warning | error |
| `flash` | None of the pack's own animations flashes more than 3 times a second, by opacity, brightness, colours or size (WCAG 2.3.1, [how it is counted](motion.md#flashes)); those inside an SVG are `sanitize-svg`'s, those in extension CSS `consent`'s and `sanitize-css`'s | error | error |
| `motion-limits` | 0.2: at most 64 animations, and one that moves further than 32 px or grows to more than 1.1 times its size is over within a second, its delay included, and doesn't hold its last picture that far out, so that no card is carried over a reserved command for longer (receiver standard R8) | error | error |
| `still-picture` | 0.2, always a warning: a picture in a slot that moves is complete without its animations, since that is how it is seen where it may not move (receiver standard R7), or its slot has a still one. It sees only the plainest ways to hide a part: `opacity`, `display`, `visibility`, and a size of zero | warning | warning |
| `loudness` | Sounds and music within the limits: integrated loudness ≤ −16 LUFS, true peak ≤ −1 dBTP, events ≤ 3 s, music ≤ 600 s (EBU R 128; audio that can't be measured, for want of ffmpeg for example, is a finding that says so) | warning | error |
| `motion-reduced` | Every animation names a reduced alternative, and that alternative does not move, repeat forever or cost heavy | warning | error |
| `motion-cost` | Every animation and effect is marked light or heavy; a light animation does not animate blur; finite animations run at most 10 s | warning | error |
| `motion-modes` | 0.2: every animation and effect is the same in every mode, the receivers' own contexts included, and exists in all of them. A keyframe that names a token counts by its value. Only an effect's parameters that name a token follow the mode | error | error |
| `reserved` | No scripted action targets a reserved command, and no selector in extension CSS names one | error | error |
| `way-back` | Every layout preset and action sequence leaves `back` reachable: no action leaves focus in a region it hides; hidden navigation never pairs with a full-screen hero | error | error |
| `trust` | The pack uses only what its trust level allows. A receiver leaves the rest out, so the warning says what users get who don't trust the pack | warning | warning; error for built-in |
| `consent` | 0.2: which style sheets a receiver uses only after a person's yes, for what (`style-sheet`, `motion`) and why, that an untrusted pack's own animations and its pictures that move wait too (`animations`), and whether other rules wait with a sheet's animations | warning | warning; error for built-in, where only `motion` counts |
| `sanitize-css` | Extension CSS passes the sanitizer for the trust level, and no animation in it plainly flashes more than 3 times a second | error | error |
| `sanitize-svg` | Every SVG passes the SVG sanitizer: only what the policy lists, no element that can flash more than 3 times a second or whose speed can't be worked out, and at most 10,000 elements once every reference is followed | error | error |
| `archive` | The archive is within its limits; paths are safe | error | error |
| `preview-layout` | The layout preview is present, safe and readable | warning | error |
| `variants` | The pack's contexts make at most 64 variants | error | error |
| `font-files` | 0.2: each font family a pack names first is a generic family or a font the pack ships. A named system font may be missing, and receivers that can't load system fonts by name use the app's own font | warning | warning |
| `relative-length` | 0.2, always a warning: a relative length (`em`, `%`) written only in a `qml` or `compose` context. Only the web draws one, so nobody would |
| `license-files` | 0.2: a pack or font under a licence that wants its text or a notice in every copy ships that text (`licenseFiles`, `fonts[].licenseFile`). Licences that don't are the policy's `licenses.noticeFree`: CC0-1.0, 0BSD, Unlicense | warning | error |
| `integrity` | A compiled pack's hash, asset hashes and spec version check out (receivers and `icetheme verify`). Receiver standard R2 has the table of which check names which rule | error | error |
| `apply` | 0.2: the receiver could put the whole pack into use (receivers only, R9). A refusal under it is the receiver's own failure and says nothing against the pack | error | error |

`schema` and `trust` join the plan's first list (decision log, 17 Dec); `variants` and `integrity` joined in Phase 2 (18 Dec); `contrast-app` and `font-files` joined in spec 0.2 (spike gaps G15 and G16, owner, 24 Dec), and `license-files` and `relative-length` in handover H1 (exchange rows 8 and 9), and `consent` on 31 Dec. The compiler's checker runs on a pack alone; `contrast-app` needs an app profile, so `icetheme fit` runs it and reports it in the fit report's `findings`. Each rule's fix hint is in the policy file.

## Rules on the receiver side

Receivers find the trust level on load (receiver rule R2) and decline what it doesn't allow with rule `trust` (R3); they re-run `sanitize-css` and `sanitize-svg`, count with `flash` again (R7), measure with `motion-limits` again (R8), and name what waits for a yes with rule `consent`. All report with the same ids.

## Conformance

Every hostile sample's `expect.json` names the rule ids that must fail (`fails`), or only warn (`warns`); good samples must fail none. `npm test` and `npm run validate` run the compiler's checker (`src/check/`) over every sample.

| Rule | Hostile samples |
| --- | --- |
| `schema` | `no-reduced`, `unknown-extension`, `path-traversal`, `remote-asset`, `spec-version` |
| `refs` | `ref-missing`, `ref-cycle` |
| `contrast` | `low-contrast` |
| `flash` | `flash` |
| `motion-limits` | `motion-limits` |
| `reserved` | `css-hide-back`, `action-hides-back` |
| `trust` (a warning) | `untrusted-actions`, `qml-in-trusted` |
| `consent` | none: it only warns. `test/consent.test.ts` covers it |
| `sanitize-css` | `css-import`, `css-exfiltrate` |
| `sanitize-svg` | `svg-script`, `svg-onload` |
| `archive` | `hidden-file`, `symlink`, `path-traversal`, `remote-asset` |
| `preview-layout` | `no-preview`, `preview-text`, `svg-script`, `svg-onload` |
| `still-picture` | none: it only warns. `test/consent.test.ts` covers it |
| `loudness` | `loudness` |
| `motion-reduced` | `motion-reduced` |
| `motion-cost` | `motion-cost` |
| `motion-modes` | `motion-modes` |
| `way-back` | `way-back-layout`, `way-back-focus` |
| `variants` | `variants` |
| `font-files` | none: it only warns. `test/spec02.test.ts` covers Glacier (DejaVu Sans) and the full sample (Inter) |
| `relative-length` | none: it only warns. `test/review15.test.ts` covers it |
| `license-files` | `license-files` |
| `contrast-app` | none: it needs a profile. `test/profile.test.ts` covers the example profile's fixed pair |
| `integrity` | `compiled/hash-mismatch`, `compiled/asset-mismatch` |
| `apply` | none: only a receiver's own harness can make an apply fail |

## Open

- Status colours and `color.text.on-accent` are checked only when set: their fallbacks are fixed values; spec 0.2 may derive them for contrast.
- Clips shorter than one 400 ms block are measured as one block (ffmpeg reports no integrated loudness for them).

---

_Licence: CC BY 4.0._
