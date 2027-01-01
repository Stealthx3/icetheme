# Contexts (resolver)

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/schema/resolver.schema.json`](../../../spec/schema/resolver.schema.json), `modifiers` in [`spec/vocabulary.json`](../../../spec/vocabulary.json) · **Guide:** [Contexts](../guide.md#contexts) · **Layer:** 3 of 5 (modes)

A pack's dark and light schemes, presets, input modes, motion modes, times of day and receiver differences are **contexts**, written as a **DTCG Resolver module 2025.10** document. The manifest names it in `resolver`; the file name ends in `.resolver.json`, as the Resolver module recommends. A pack with no resolver has one context: its `tokens` files merged in order.

## Document

| Key | Meaning |
| --- | --- |
| `version` | Always `"2025.10"` |
| `name`, `description` | Optional |
| `sets` | Named lists of sources, such as `base` |
| `modifiers` | Each modifier's `contexts` (context name → sources) and its `default` |
| `resolutionOrder` | Sets and modifiers in the order they apply; later wins |

A **source** is `{"$ref": …}` naming a pack-relative token file (`tokens/dark.tokens.json`), `#/sets/<name>` or `#/modifiers/<name>`. URLs, absolute paths and `..` are refused.

## Modifiers

| Modifier | Contexts | Default | Notes |
| --- | --- | --- | --- |
| `scheme` | `dark`, `light` | `dark` | |
| `preset` | open: the pack names its own (`default`, `high-contrast`, `oled`, …) | `default` | Users pick among them on a preference page |
| `input` | `pointer`, `keyboard`, `gamepad`, `remote`, `touch` | `pointer` | Capability family `input-contexts` |
| `motion` | `full`, `reduced`, `low` | `full` | `reduced` follows the system; `low` is a receiver's low-power mode (receiver rule R6) |
| `time` | `day`, `dusk`, `night`, `dawn` | `day` | |
| `receiver` | `web`, `qml`, `compose` | `web` | Becomes the compiled pack's **overlays**, not variants |
| `app.<app>.<name>` | the app's own | | Declared by the app's profile. `<app>` is one of the apps in `spec/apps.json`; other apps stay at the default |

A pack uses only the modifiers it needs; a modifier it leaves out stays at its default.

## Compilation

The compiler resolves every combination of the contexts a pack uses into one **variant** (a full flat token map), except `receiver`, whose differences become one **overlay** per receiver. Variant keys list `modifier=context` pairs in resolution order (`scheme=light,preset=high-contrast`); a pack with no modifiers has one variant, `default`. A compiled pack holds at most **64 variants**; a pack that would need more is refused by the compiler (Phase 2 names the rule).

## Checker rules and families

`schema`, `refs` (every source resolves inside the pack), `contrast` (checked in every variant). Family: `input-contexts`.

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`pack.resolver.json`) | A `base` set, `scheme` dark and light, `preset` default and high-contrast: four variants |
| `minimal` | No resolver: one `default` variant |

## Open

- The 64-variant cap and its rule id: confirm in Phase 2 against the Glacier pack.
- `time` contexts need the receiver to know the time of day; the boundary times are a receiver setting, not yet specified.

---

_Licence: CC BY 4.0._
