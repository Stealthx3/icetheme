# Layout preview

_Spec 0.1 draft · reference · status: started_

**Defined by:** `preview` in [`theme.schema.json`](../../../spec/schema/theme.schema.json) and in the [policy](../../../policy/icetheme-policy.json); rule `preview-layout` · **Guide:** [Layout preview](../guide.md#layout-preview) · plan §7 · owner's rule, 16 December 2026

**A submitted theme pack must contain an SVG preview of its layout. A pack without one is not accepted.**

## Where

`preview/layout.svg`, named in the manifest as `preview.layout`. A pack whose layout differs by receiver adds one file per receiver under `preview.layoutByReceiver` (`{"compose": "preview/layout.compose.svg"}`). File names are `preview/<a-z0-9.->.svg`.

## What it shows

The main screen as the pack lays it out: navigation, shelves or grid, cards, the focused item and the text areas, in the pack's own colours. Placeholder shapes stand in for covers and logos; labels are neutral shapes. **No real artwork, library contents or personal details.**

## What it may contain

| Requirement | Value |
| --- | --- |
| One static, self-contained SVG | passes the SVG sanitizer |
| Required | a `viewBox`, a `<title>`, a `<desc>` |
| Forbidden | `<image>` (no embedded bitmaps), `<text>` (convert text to paths), `<animate>`, `<set>` and CSS animation, and everything the SVG sanitizer forbids (`<script>`, `on*` attributes, `<foreignObject>`, external references) |
| Size | ≤ 256 KiB |
| `viewBox` | at least 320 × 180 |
| Aspect | 16:9 recommended; 9:16 and 4:3 accepted |

## The check

Rule `preview-layout`: the preview is present, safe and readable. **Warning** while a pack is a draft; **error** once it is submitted, published or built in. An unsafe preview also fails `sanitize-svg`.

## Who makes it

The creator. `icetheme preview` (Phase 2) draws a first version from the pack's layout preset and tokens, which the creator may correct or replace. Converters call the same generator, so converted packs get one too.

## Where people see it

In the pack list and beside the fit report, before a pack is applied (the fit report's `preview` names the file shown). In the compiled pack it is an asset with a hash, like any other.

## Conformance

| Sample | Shows |
| --- | --- |
| `minimal`, `full` | Valid previews; `full` adds a Compose preview |
| `hostile/no-preview` | Missing preview on a submitted pack |
| `hostile/preview-text` | `<text>` in the preview |
| `hostile/svg-script`, `hostile/svg-onload` | Unsafe previews (also `sanitize-svg`) |

## Open

- "Readable" is checked by structure (size, `viewBox`, required elements) in 0.1. A check that the preview resembles the pack's colours is a Phase 2 idea, not a rule.
- 256 KiB and `layoutByReceiver` are [assumption]s in the plan, open to the owner's veto.

---

_Licence: CC BY 4.0._
