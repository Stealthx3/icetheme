# Web receiver

The library that an IceSuite web app bundles to load IceTheme packs ([receiver standard](../../spec/receiver-standard.md)). **This is its core and not the whole of it: no app should ship it yet** (see "What is missing").

It needs a browser and nothing else: no package, no build step of its own, no `eval`, and no Web Crypto, so it also works on a page without HTTPS. Nothing is published; an app in the suite will take it from this repository.

## What it does

- **Loads a compiled pack whole or not at all.** It reads `compiled.json` and every file once, checks all of it (R2), and uses only the bytes it checked. A pack that is refused, or a failure halfway, leaves the page as it was.
- **Writes the pack's values** as CSS variables, by the app's profile (R4, R5), with the pack's fonts under names of its own (R7).
- **Sorts the pack's style sheets** into fine, refused, and waiting for a yes (R7), and loads the ones it may as style sheets of their own.
- **Never asks anyone anything.** It names what waits, and the app asks. Without an app's answer everything that needs one stays out.

## Use

```js
import { WebReceiver, browserPage, httpSource } from '…/receivers/web/src/index.js';

const receiver = new WebReceiver({
  page: browserPage(document),
  profile,                          // the app's profile, which has passed `icetheme profile-check`
  trustOf: (hash) => bindings[hash] // 'trusted' or 'built-in' for exactly this hash; anything else is untrusted
});
const result = await receiver.load(httpSource('https://app.example/themes/glacier/'), { answer });
```

| Call | What it does |
| --- | --- |
| `load(source, { answer })` | `applied`, `refused` with the rule and the reason, or `superseded` when another `load()` or a `remove()` came first. The last call wins. Without `answer`, everything that needs a yes stays out, whatever was answered before |
| `answer({ pack, 'style-sheet', motion })` | What this person answered for the pack with this hash. Only `true` is a yes. It replaces the whole earlier answer and holds at once, also for a pack that is still loading |
| `newPerson(answer)` | Forgets every answer. Call it before the next person sees the page |
| `trustChanged()` | Asks `trustOf` again. Where trust was withdrawn, the sheets and the answer about them go at once |
| `setContexts({ preset: … })` | The contexts that the app itself chooses, such as a preset from its preferences. Where the profile ties a context to a class or a system setting, the page decides |
| `setReducedMotion(on)` | The app's own switch. The system's setting counts beside it |
| `state()` | What is in use, what waits and why, what was refused, and which answers hold |
| `remove()`, `close()` | Takes the pack off the page; `close()` also stops following the page |

**What the app must do:**

- Ask the two questions, store each person's answers and pass them on (R7, "what the app does"; example texts in the [guide](../../docs/spec/guide.md)).
- Have a content security policy of its own, with `blob:` for images: pictures that a style sheet names are drawn from the checked bytes through such addresses. `browser-check.mjs` has one that works.
- Show a pack's name and every message as plain text.
- Catch what `answer()`, `trustChanged()` and the other calls may throw when the page itself fails. A sheet that may not be shown any more is emptied even then.
- Give up a load that takes too long with `remove()`, or with another `load()`. The receiver sets no time limit.

## What is its own, and what it shares with the compiler

The conformance suite is made with the compiler, so where the receiver runs the compiler's code, the suite tests one code twice.

| Its own, written from the standard | Shared, from `src/` |
| --- | --- |
| Strict JSON and its canonical form, SHA-256 | The reading of CSS, SVG and pictures, and the sorting by R7 (`sanitize.ts`, `check/`) |
| The schema check, without `ajv` | The order of blocks and their selectors, font lists (`webplan.ts`, `contexts.ts`) |
| The references, limits, paths and files of R2 | Which targets a profile has (`targets.ts`) and which files a pack mentions for R7 (`compiled.ts`) |
| How a variant is found; each value as CSS | Colour conversion (`color.ts`) |
| What the answers, trust and reduced motion allow, and the switch | The policy, roles and vocabulary as data (`data.ts`) |

`test/web-receiver-parts.test.ts` holds its own parts against the compiler's on thousands of spoilt documents, and `test/web-receiver.test.ts` tests what the suite can't see: packs that change while they load, switches that break off, and answers that come late or are taken back.

## What is missing

**It doesn't conform yet, and its declaration may not name a suite version.** Still to come:

- the full fit report, and the confirmation that depends on it (section 6 of the standard);
- animations, effects and scripted actions;
- pictures in the app's own places (logo, backgrounds, icon), the theme colour of the browser's bar, sounds, options and layout;
- **reserved commands (R8): that a style sheet hides no button which must stay.** No app should use a pack's style sheets before this is in place;
- the last good pack across restarts (R9);
- the user's own choices over the pack (R4, layer 5).

## Checks

| Command | What |
| --- | --- |
| `npm test` | The tests above, without a browser |
| `npm run conformance -- --harness "node receivers/web/harness.mjs" --receiver web` | The conformance core. Eleven cases are skipped: nine are for other receivers, and two need symbolic links, which a page can't see |
| `npm run browser-test` | `browser-check.mjs`: the same receiver in a real browser, under a strict page policy. Runs in CI |

---

_Licence: this document is CC BY 4.0; the code is MIT._
