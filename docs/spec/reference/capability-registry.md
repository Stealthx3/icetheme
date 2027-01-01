# Capability registry

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/registry/capabilities.json`](../../../spec/registry/capabilities.json), [`spec/schema/registry.schema.json`](../../../spec/schema/registry.schema.json) · **Guide:** [Capability registry](../guide.md#capability-registry) · plan §6.3

The registry lists **25 capability families**. A pack uses families; a receiver declares the families it supports ([receiver standard](receiver-standard.md) §3); the compiler reports a pack's coverage against them; a receiver that lacks one applies the family's fallback and says so in the fit report (rule R5).

## Entry

`{id, version, minTrust, covers, fallback, expected, optional?, optionalFor?, provisional?}`: `expected` lists the receivers that should support it; `optional` marks families a conforming receiver may leave out; `optionalFor` (0.2) lists other receivers that may support it too; `provisional` (0.2) marks a family whose meaning may still change ([receiver standard](../../../spec/receiver-standard.md#2-conformance) §2). A receiver declares no family outside those lists.

## The 25 families

| Family | Min. trust | Expected in | Fallback |
| --- | --- | --- | --- |
| `color` | untrusted | web, qml, compose | Role fallbacks, then the receiver's default |
| `typography` | untrusted | all three | Role fallbacks |
| `fonts` | untrusted | all three | Next family in the list, then the system face |
| `shape` | untrusted | all three | Role fallbacks |
| `density` | untrusted | all three | `normal` |
| `elevation` | untrusted | all three | No shadow; surfaces separate by colour |
| `motion-basics` | untrusted | all three | Role fallbacks; zero under reduced motion |
| `animations` | untrusted | all three | None plays, and no `reduced` alternative either |
| `effects` (provisional) | trusted | all three | The effect's `fallback`, else none |
| `focus-effects` | untrusted | all three | `ring` |
| `layout-presets` | untrusted | all three | The app's default layout |
| `component-options` | untrusted | all three | Each option's default |
| `image-slots` | untrusted | all three | The fallback slot, then the app's art |
| `backgrounds` | untrusted | all three | `color.background`; never a wallpaper without the user |
| `sounds` | untrusted | qml, compose; web may (0.2) | The app's own sound for the event, where it has one |
| `music` | untrusted | qml, compose; web may (0.2) | The app's own music, where it has some |
| `haptics` (optional) | untrusted | compose | None |
| `ambient-light` (optional) | trusted | — | None |
| `input-contexts` | untrusted | all three | The `pointer` context |
| `scripted-actions` (provisional) | trusted | all three | No action |
| `web-css` | untrusted | web, qml | Ignored and reported |
| `qml-extensions` | built-in | qml | Ignored and reported |
| `shaders` (optional) | trusted | qml | `background.app`, then `color.background` |
| `player-controls` (optional) | untrusted | qml | The app's player look |
| `preference-pages` (optional) | untrusted | all three | No pack settings page |

## Versioning

Every family starts at version 1. A family's version rises when what it covers grows in a way an older receiver can't read; the older receiver then falls back for that family only. A receiver never declares a version above the registry's.

**The exception is a provisional family** (`effects`, `scripted-actions`). Its version also rises when what it covers *changes*, so an older version isn't part of a newer one. A receiver draws it only when the pack uses the very version the receiver declares, and otherwise applies the fallback.

## Conformance

`npm run validate` checks 25 unique families, that the policy's trust levels and `minTrust` agree, and that every declared family (receiver, profile, fit report, coverage) exists at a version the registry has. Phase 4 adds one conformance case per family.

## Open

- The 25 families are this edition's first cut [reconstructed]; spec 0.1's approval settles them.
- `ambient-light` has no expected receiver yet; it may wait for a device that has it.

---

_Licence: CC BY 4.0._
