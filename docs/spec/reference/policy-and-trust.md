# Policy and trust

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`policy/icetheme-policy.json`](../../../policy/icetheme-policy.json), [`spec/schema/policy.schema.json`](../../../spec/schema/policy.schema.json) · **Guide:** [Policy and trust](../guide.md#policy-and-trust) · plan §5

One versioned file holds every security and safety rule, so every app enforces the same ones. The compiler's checker and every receiver read it; **a receiver may be stricter, never looser**.

## Trust levels

| Level | Who sets it | Families it adds | CSS |
| --- | --- | --- | --- |
| **untrusted** | Default for any pack a user adds | `color`, `typography`, `fonts`, `shape`, `density`, `elevation`, `motion-basics`, `animations`, `focus-effects`, `layout-presets`, `component-options`, `image-slots`, `backgrounds`, `sounds`, `music`, `haptics`, `input-contexts`, `web-css`, `player-controls`, `preference-pages` | strict |
| **trusted** | An administrator, bound to the compiled pack's SHA-256 hash | `effects`, `ambient-light`, `scripted-actions`, `shaders` | extended |
| **built-in** | Shipped inside the app or signed by its publisher | `qml-extensions` | extended |

Each level allows everything the levels before it allow. The policy and the registry's `minTrust` agree family by family (`npm run validate` checks). Trust is never set by the pack. Trust stands in for the `style-sheet` and `animations` answers, never for `motion`. When it is withdrawn, every answer for the pack is gone. A changed pack has a new hash and starts untrusted, without answers. So does the same pack compiled anew by another version of the compiler, since the hash covers that version.

## Sections

| Section | Holds |
| --- | --- |
| `receiver` | 0.2: limits for loading a compiled pack. The compiler refuses to write a pack over the first four, and `icetheme fit` and `verify` apply them. The document is ≤4 MiB. It names ≤1024 assets (the 500 files an archive may hold, plus fonts converted for three receivers and files used twice), and all of them together are ≤128 MiB, added up from their `bytes` before any file is read. Each asset is ≤16 MiB, and its size must equal its `bytes` before it is hashed. A decoded image is ≤16 Mpx and ≤8192 px on a side |
| `licenses` | 0.2: `noticeFree`, the licences that ask for no text or notice in copies; any other needs its file (rule `license-files`) |
| `archive` | `.icetheme` (zip); ≤20 MiB packed, ≤60 MiB unpacked, compression ratio ≤20, ≤500 files, paths ≤200 characters matching `^[a-z0-9][a-z0-9._/-]*$`; no absolute paths, `..`, symlinks, hidden files or case-only duplicates; allowed extensions; per-kind file size caps |
| `ids` | Pack and token id patterns; reverse-domain ids allowed |
| `css` | `strict` and `extended` sanitizer rules, and `motion`: what in a sheet needs the `motion` answer, and what is plainly too fast ([extensions](extensions.md)) |
| `consent` | 0.2: what a receiver uses only after a person's yes, at which trust levels, and the reasons a fit report may give |
| `svg` | The elements and attributes a drawing may use; what isn't listed is refused, so there is no `script`, `foreignObject`, `image` or link, and no `on*`. Addresses only as `#id`, in `href` and in CSS. Well-formed XML in UTF-8, with no DTD, entities or XML stylesheets, and no other namespace than SVG and XLink; ≤1 MiB, at most 256 elements inside one another. Its style sheets follow `css.strict`, but may have `@keyframes` and animations, without `linear()`, `offset`, `offset-distance` and `transition`. At most `maxDrawn` elements once every reference is followed, and no element that can flash more than `motion.maxFlashesPerSecond` times a second, those around it counted in |
| `preview` | The layout preview's rules ([layout preview](layout-preview.md)) |
| `sound` | −16 LUFS, −1 dBTP, 3 s events, 600 s music |
| `motion` | 3 flashes a second, 10 s per animation, infinite needs reduced; safe and heavy properties. 0.2: at most 64 animations, how long one may take that moves or grows far, or that plays on a reserved command (`maxCoveringSeconds`), and what counts as far (`staying`) |
| `actions` | Trusted minimum, 16 steps, 64 actions, 5 000 ms; targets; forbidden kinds of step |
| `reservedCommands` | `back`, `home`, `menu`, `quit`, `power`, `accessibility` |
| `checker` | Pack states and the rules with severity per state ([checker rules](checker-rules.md)) |

## Versioning

`policy` carries its own version beside `spec`. A receiver declares the policy version it enforces (receiver standard §3). A changed limit is a patch of the policy, whether it was too loose or too tight; loosening one also needs the owner's yes. A limit that a schema holds too belongs to the spec. `spec/frozen.json` holds the SHA-256 of each version, and CI refuses a policy that changed under the same one ([versions and corrections](../README.md#versions-and-corrections)).

## Conformance

The hostile samples each break one or two policy rules and must be refused with those rule ids; `npm run validate` runs them against a reference implementation of the rules.

## Open

- **Built-in by signature:** the signature format and key handling are not specified yet; until they are, built-in means shipped inside the app.
- Who may trust a pack in each app (an administrator role per app) is each app's; IceRom 3.0.0 grants personal themes per role.
- The sanitizers are to be fuzzed in CI [assumption].

---

_Licence: CC BY 4.0._
