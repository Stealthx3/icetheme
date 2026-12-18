# App profiles (connectors)

_Spec 0.1 draft · reference · status: started_

**Defined by:** [`spec/schema/app-profile.schema.json`](../../../spec/schema/app-profile.schema.json) · **Example:** [`spec/examples/app-profile.icerom.json`](../../../spec/examples/app-profile.icerom.json) · **Guide:** [App profiles](../guide.md#app-profiles) · plan §4.7

An **app profile** describes one app as **data only**: which shared roles and app tokens it reads, how they map onto its own variables, what it derives, and what it supports. A gap data can't cover becomes a receiver feature, never profile code.

## Fields

| Field | Meaning |
| --- | --- |
| `format` | `icetheme-app-profile` |
| `spec`, `app`, `version` | Spec version, app id, profile version |
| `receiver` | The receiver it runs on |
| `targetPrefix` | Web only: `--ice-` |
| `roles` | Role id → the app's targets (CSS variables, QML properties, Compose slots); an empty list means the app reads only the `--ice-` name |
| `aliases` | Old names kept as aliases of new ones (IceRom's `--r-*` → `--ice-*`, binding decision 5) |
| `appTokens` | The app namespace: `{path, type, targets?, fallback?, meaning?}` |
| `derive` | Values generated from roles, such as an 11-stop scale or a Vuetify palette: `{target, from}` |
| `slots`, `soundEvents` | Slot ids and sound events the app uses |
| `options` | Each option it supports and the values it can show |
| `layoutPresets` | `{id, parameters?, screens?}` |
| `screens`, `regions`, `states` | Ids scripted actions may name; reserved commands' elements are never regions |
| `animationHooks` | Where the app plays pack animations |
| `effects` | Engine effects the app's receiver provides |
| `capabilities` | Family → version the app turns on (narrows the receiver's declaration, rule D5) |

A **fallback** is `{role}`, `{value}` or `{derive, …}` with the role derivations (`alpha`, `over`, `mix`, `contrast-pick`, `copy`) plus `scale` (a list of mix steps toward white or black, one per stop).

## Profiles planned

IceRom (web), IceTome (web), IceFin Player (qml), IceBreaker (compose); IceTome Reader later. IceSuite's own profiles ship in `icesuite-theme-profiles`, not in this repository; the example here is illustrative and its `--r-` targets are not checked against IceRom.

## Where profiles act

Layer 4 of the receiver's layer order (R4), after the variant and overlay, before the user's overrides. At build time the compiler uses a profile to write that app's fit report.

## Checker rules

`schema`; `npm run validate` also checks that every role the example maps exists and every family it names is in the registry.

## Conformance

The app-profile example validates. Each receiver's conformance harness runs with a test profile that maps every role (Phase 4).

## Open

- Real profiles come with the converters (Phase 6) and live in `icesuite-theme-profiles`.
- A check that every mapping still names a variable the app has (the usage plan's tool candidate).

---

_Licence: CC BY 4.0._
