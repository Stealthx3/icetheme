# Scripted actions

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/schema/actions.schema.json`](../../../spec/schema/actions.schema.json), `actionSteps` and `actionTriggers` in [`vocabulary.json`](../../../spec/vocabulary.json), `actions` in the [policy](../../../policy/icetheme-policy.json) · **Guide:** [Scripted actions](../guide.md#scripted-actions)

> **Provisional in 0.2:** whether steps run together or one after another, and what `play-music` and `hold-music` do over time. No app uses scripted actions yet, and a receiver may decline them. The steps, their limits and the trust they need are frozen (receiver standard §2).

Packs never carry executable scripts. A **scripted action** is a short list of declarative steps that the receiver's policy interpreter runs when the app reaches a trigger. The manifest names the file in `actions` (`*.actions.json`). **Trusted and above only** (family `scripted-actions`).

## Document

`{ "actions": [ { "id", "on", "steps" } ] }`, at most 64 actions.

**`on`** (when): `trigger` is one of `screen.open`, `screen.close`, `focus.change`, `select`, `idle`, `state.change`; `screen`, `region` and `state` narrow it to ids the app profile declares; `after` (a duration) sets how long `idle` waits.

**`steps`** (what), 1–16 per action, each an object with exactly one key:

| Step | Parameters |
| --- | --- |
| `play-animation` | `animation` (a reference to an animation token), `target` (a region or slot) |
| `play-sound` | `event` (a sound event); without a sound for it in the pack, the app's own plays |
| `play-music` | `slot` (`music.*` or `app.<app>.music.*`); without a file for it in the pack, the app's own music plays |
| `hold-music` | none |
| `set-state` | `name`, `value` (a state the profile declares) |
| `move-focus` | `target` (a region, or `first`, `last`, `previous`) |
| `show`, `hide` | `region` |
| `wait` | `duration` |

## Limits (policy `actions`)

- At most 16 steps per action, 64 actions, and 5 000 ms of total duration per action.
- Targets are only regions and slots the app profile declares; **never a reserved command's element**.
- No step can load data, control playback, edit queues, sign in, reach the network, navigate outside the app's routes or touch a reserved command; there is no step for any of these.
- Every sequence leaves `back` reachable (rule `way-back`).

## Receivers

The interpreter accepts only these steps, checks each target against the profile and the reserved list at run time as well as at compile time, stops an action that passes its time limit, and never runs actions from an untrusted pack (they are declined with `rule: trust`). Receiver rules R7 and R8.

## Checker rules

`schema`, `trust`, `reserved`, `way-back`, `refs` (animation references).

## Conformance

| Sample | Shows |
| --- | --- |
| `full` (`pack.actions.json`) | A sound and an animation on `screen.open` of `home`; a state set after 60 s idle |
| `hostile/action-hides-back` | `hide` on the back command's region: rule `reserved` |
| `hostile/untrusted-actions` | Actions in an untrusted pack: a warning of rule `trust`, since receivers leave them out |

## Open

- IceFin Player's screen scripts (about 42,000 lines) mostly stay app code, chosen by an `app.icefin.layout.*` preset; only sounds, focus moves and animation triggers become actions (inventory `comparison.md` §4). The converter work in Phase 6 may ask for more steps; each new step is a spec change.

---

_Licence: CC BY 4.0._
