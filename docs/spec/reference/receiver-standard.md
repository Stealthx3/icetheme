# Receiver standard

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/receiver-standard.md`](../../../spec/receiver-standard.md) (normative), [`spec/schema/receiver.schema.json`](../../../spec/schema/receiver.schema.json) · **Example:** [`spec/examples/receiver.web.json`](../../../spec/examples/receiver.web.json) · **Guide:** [Receiver standard](../guide.md#receiver-standard) · plan §6.2

The normative text is `spec/receiver-standard.md`; this page is its index.

## The declaration (§3)

Each receiver build ships `{format: "icetheme-receiver", id, version, spec, policy, capabilities, effects?, systemFonts?, platformSettings?, stricter?}`. `systemFonts` and `platformSettings` are new in 0.2. Rules D1–D5: declare every non-optional family expected of the receiver; never above the registry's version; copy the capabilities into every fit report; behave as declared; let app profiles narrow, never widen.

## The nine rules (§4)

| Id | Rule | In one line |
| --- | --- | --- |
| R1 | Compiled packs only | Never read pack sources or resolve references and contexts |
| R2 | Check before apply | Structure and spec version, hash (document and assets), trust level, in that order. 0.2: a structural check meets step 1, and the host process may do steps 1 and 2 |
| R3 | Ignore and report | Unusable parts are declined and reported; the pack still applies |
| R4 | One layer order | Variant, receiver overlay, run-time contexts, app profile, user overrides. 0.2: user preferences a pack can set have a "theme default" state |
| R5 | Registry fallbacks | A missing family falls back as the registry says, and the report says so. 0.2: empty art slots get the app's neutral art; the app's logo stays |
| R6 | Reduced motion | Follow the system; play reduced alternatives and effect fallbacks |
| R7 | No pack code | Actions only through the policy interpreter; sanitize CSS and SVG again |
| R8 | Reserved commands | Mark them, re-assert them, keep `back` reachable |
| R9 | All or nothing | Apply atomically; keep the last good pack or the built-in default |

## Platform settings (§5, 0.2)

Which system settings each receiver reads, recorded from each platform's own documentation. The web reads `prefers-contrast`. Qt 6.10 or later has a contrast API, and Qt 6.8 doesn't. Compose Desktop on Linux and Steam Deck Game Mode document none. The table is in the normative text.

## The three receivers

| Receiver | Apps | Loads into |
| --- | --- | --- |
| web | IceRom, IceTome | CSS variables under `--ice-` (IceRom's `--r-` as aliases), Web Animations API |
| qml | IceFin Player, IceTome Reader | A QML singleton and Qt Quick animations; the web receiver for WebEngine views |
| compose | IceBreaker | `MaterialTheme` and `LocalLauncherTheme`, keyframes, sounds and haptics |

## Conformance

The conformance suite ([conformance](conformance.md)) has cases for part of the rules, and the standard's §2 lists which; `npm run validate` checks the example declaration against the registry.

## Open

- Built-in packs by publisher signature: format not yet specified (R2).
- The marker for reserved commands in QML and Compose is "an equivalent property"; Phase 4 names it.

---

_Licence: CC BY 4.0._
