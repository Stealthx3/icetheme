# Web receiver

The library that an IceSuite web app bundles to load IceTheme packs ([receiver standard](../../spec/receiver-standard.md)). **This is its core and not the whole of it: no app should ship it yet** (see "What is missing").

It needs a browser and nothing else: no package, no build step of its own, no `eval`, and no Web Crypto, so it also works on a page without HTTPS. Nothing is published; an app in the suite will take it from this repository.

## What it does

- **Loads a compiled pack whole or not at all.** It reads `compiled.json` and every file once, checks all of it (R2), and uses only the bytes it checked. A pack that is refused, or a failure halfway, leaves the page as it was.
- **Writes the pack's values** as CSS variables, by the app's profile (R4, R5), with the pack's fonts under names of its own (R7).
- **Sorts the pack's style sheets** into fine, refused, and waiting for a yes (R7), and loads the ones it may as style sheets of their own.
- **Looks after the reserved commands** (R8). While a sheet is in use, it checks the app's marked buttons and shows a control that switches the sheets off.
- **Plays a pack's animations** where the app asks for it (R6, R7), counts how often they flash, and stops them when they may no longer play.
- **Shows a pack's pictures** in the app's own `<img>` elements (R5 to R8), and holds still what may not move.
- **Gives the next start of the page its values** (R9), so that they can be drawn before the check.
- **Hands the app the pack's colours** (R4), for what the app works out or draws itself, and says when they change.
- **Never asks anyone anything.** It names what waits, and the app asks. Without an app's answer everything that needs one stays out.

## Use

```js
import { WebReceiver, browserPage, httpSource } from '…/receivers/web/src/index.js';

const receiver = new WebReceiver({
  page: browserPage(document),
  profile,                          // the app's profile, which has passed `icetheme profile-check`
  trustOf: (hash) => bindings[hash], // 'trusted' or 'built-in' for exactly this hash; anything else is untrusted
  styleSheets: {                    // without it no style sheet of a pack is used
    roots: ['#app', '#overlays', 'dialog > .content'],
    control: t('theme-off'),        // "Theme off" in the person's language
    off: (note) => { store(person, note.pack.hash); tell(person, note); }
  }
});
receiver.keepSheetsOff(stored(person));
const result = await receiver.load(httpSource('https://app.example/themes/glacier/'), { answer });
```

| Call | What it does |
| --- | --- |
| `load(source, { answer })` | `applied`, `refused` with the rule and the reason, or `superseded` when another `load()` or a `remove()` came first. The last call wins. Without `answer`, everything that needs a yes stays out, whatever was answered before |
| `answer({ pack, 'style-sheet', motion, animations })` | What this person answered for the pack with this hash. Only `true` is a yes. It replaces the whole earlier answer and holds at once, also for a pack that is still loading |
| `newPerson(answer, off)` | Forgets every answer and every note that sheets are off; `off` is this person's list. Call it before the next person sees the page. `off` of `styleSheets` is called just after `sheetsOff()` has returned, so an app that calls both in one step has to keep who pressed: `off: (note) => store(whoPressed, …)`. Else the note lands with the new person |
| `trustChanged()` | Asks `trustOf` again. Where trust was withdrawn, the sheets and every answer for that pack go at once. **Call it the moment trust changes:** the receiver looks at trust only when something calls it, so until then the sheets stay |
| `setContexts({ preset: … })` | The contexts that the app itself chooses, such as a preset from its preferences. Where the profile ties a context to a class or a system setting, the page decides, and one that the profile can't select is ignored. `motion: 'reduced'` always counts, like `setReducedMotion(true)` |
| `play(element, { hook })` or `play(element, { id })` | Plays what the pack has for one of the app's hooks, or one animation or effect by its id, on this element. **Nothing plays unless the app calls this.** Gives back `{ ids, cancel(), ended }`, or `null` when nothing starts. While the same still runs on the element, it goes on and is given back |
| `show(element, slot, nth)` | Shows the pack's picture for this slot in an `<img>` of the app's, and keeps it right from then on. `nth` picks one of a list such as `cover.missing`. Where the pack has none, the element's own picture stays. `show(element, null)` gives the element back |
| `setReducedMotion(on)` | The app's own switch. The system's setting counts beside it |
| `sheetsOff()` | The way out: every style sheet is gone and every animation of the pack has stopped before the next draw, and they stay away, for the pack in use and the one on its way. Where that one never arrives, or no pack is there yet, it holds for the next that does, even if that is another pack. The receiver's control calls it. An app with a way out of its own calls it too. It never throws |
| `sheetsAgain(pack)` | Lifts that note. **Only when the person asks for the style sheets or animations again** |
| `keepSheetsOff(packs)` | The packs whose sheets are off for this person, by their hashes, as the app stored them. Call it before the first `load()` |
| `setFullScreen(on)` | No style sheet, and so no control, while something of the app's fills the screen. Call it with `true` before the screen is filled, and with `false` when it is free again. An app that fills the screen with the whole page doesn't need it |
| `colors()` | The colours on the page now, for what the app draws itself ([below](#use)). `null` while values from before the check stand there |
| `state()` | What is in use, what waits and why, what was refused, which answers hold, why sheets stay out although the answers allow them (`withheld`), what was counted of the animations (`animations`), which picture stands in each element given to `show()` (`pictures`), whether the note stands (`off`), and for which font targets nobody knows the app's own list (`unknownFonts`) |
| `remove()`, `close()` | Takes the pack off the page; `close()` also stops following the page. When `remove()` throws, the page failed: the pack's sheets are empty, and another call takes the rest away |

**For style sheets, the app passes `styleSheets`:**

- **`roots`:** selectors of the elements below `<body>` that hold its content, those for menus and messages included. A sheet reaches nothing else. An element in a `<dialog>`, or in one that fills the screen, is a root of its own, and the dialog itself stands beside the others. Never `html` or `body`, and nothing as wide as `div`, which takes in the control too: then no sheet is used.
- **`control`:** the label of the button that switches the sheets off. It says so in words. The receiver shows it as long as a sheet is in use, in a corner or, where a marked button stands in each, in the middle of an edge. With one in all eight places there is no control and so no sheet (`state().withheld` says `no-place`). `null` when the app has another way that no sheet can hide, cover, move or disable.
- **`off`:** called when the sheets went off: by the way out, because one broke a command (`commands` names it), or because the check itself failed (`unknown`). Store it for this person, apart from the answers, and tell them.
- **`away`** (optional): called with the pack and `no-place` or `too-many` when sheets were on the page and went for now. `no-place`: the control has no place left. `too-many`: more marked buttons are covered than one look can check, and the receiver tries again every ten seconds. Nothing is known to be broken and there is nothing to store, but the look changes in the middle of use. Tell the person if that would surprise them.
- **`shipped`:** says whether the pack with this hash ships inside the app and was tested with it. Only such a pack's sheets come in on a screen without a marked button.

**The pack's colours, for what the app draws itself** (a canvas, a chart, a generated picture, a colour worked out from others):

```js
const receiver = new WebReceiver({ …, colors: (now) => draw(now) });
draw(receiver.colors());  // null: wait, `colors` is called in any case
// now.page['--r-color-bg'] ?? myOwn;  now.pins[0].colors['--r-color-bg'] on the sign-in screen
```

- **By the names of your variables,** and by those of the roles (`--ice-color-accent`, or with the profile's `targetPrefix`). Each is a whole colour in CSS, which a canvas takes too, also where your variable holds only three numbers. One that can show more than sRGB stays so, such as `color(display-p3 …)` or `oklch(…)`.
- **A name that is missing** is one that the pack doesn't set: use your own colour. Without a pack all are missing.
- **`colors` is called once for each change,** whether of pack, scheme, contrast or contexts, when the page has all of it and before the next draw. So what you draw in it at once changes in the same frame. It isn't called when every colour stayed the same. What you do later, such as loading a picture, comes later. After `close()` it isn't called any more, also for a change just before.
- **When your function throws,** the error goes to the page like any other that nobody caught. The pack stands by then and the receiver goes on; the next change calls it again.
- **While values from before the check stand on the page,** `colors()` gives `null`, since nobody knows yet whether they stay. `colors` is called once that is over, also when no pack takes their place. Keep the place empty until then or draw your own.
- **Don't read them with `getComputedStyle()`.** That makes the browser work out the page's styles at that moment, which can start your transitions, and a variable may hold bare numbers or a value halfway.
- **A screen that the profile pins to a context has its own,** in `pins`, in the profile's order and with the page's colours where the pin has none.
- **Not among them:** what a pack's style sheet paints, what a person chose over the pack in your app (that comes on top, and you know it), and an element that shows another scheme than the page.

**A pack's own animations:**

- **The profile lists the hooks** (`animationHooks`, such as `card.appear`) and the family `animations`. Without the family none plays and nobody is asked.
- **A stranger's animations wait for the person's `animations` answer.** The entry `animations` in `state().waiting` names them, each with its count, and the app words its question by that ([guide](../../docs/spec/guide.md#extensions)).
- **What flashes more than three times a second never plays,** alone or together with the others of its hook. `state().animations` says what was counted, and why something `never` plays. A count is no promise: never call a theme safe for it.
- **A held key makes no strobe.** What could bring more than three flashes in a second on one element isn't started, whichever receiver of the page started the others. **The limit belongs to the element:** an app that makes a new element for every key press goes round it, and so does one that loads this module twice. Elements inside each other are counted apart, so play on one of them only.
- **What may no longer play stops at once:** after the way out, an answer that is taken back, reduced motion, withdrawn trust, another person (also one who said yes) or another pack, and when a style sheet broke a command. An animation without an end doesn't start again by itself; the app calls `play()` once more.
- **Reduced motion and low power** (`setContexts({ motion: 'low' })`) play the pack's alternative. This receiver draws no effect, so one that is asked for by its id gives way to its fallback.
- **On a marked button, in one or around one,** an animation is over within a second and isn't held after its end. One that takes longer doesn't play there, and `play()` gives back `null`. When a marked button comes into an animated element, what couldn't have begun there stops.
- **Anywhere else, what moves further than 32 pixels or grows by more than a tenth is over within a second too,** and isn't held that far out. It can still cover Back for that second, each time it starts, and a long element that turns can cover it for as long as it turns. So play nothing on a large element right beside Back.
- **Turning and growing are about the element's centre,** in the order move, turn, scale. While such an animation plays or is held, the element's `transform-origin` is its centre, also for the app's own `transform`, which stays otherwise.
- **Of a pack with more than 64 animations** none plays. `state().animations` says so.
- **An app that passes a yes to `animations` needs a way out for it:** a control that can be seen for as long as something may move, says what it does ("Theme animations off") and calls `sheetsOff()`. The receiver's own control is there only while a style sheet is in use.

**A pack's pictures:**

- **Put the app's own picture on the element first** and call `show()` once, before or after `load()`. They come with the rest of the pack in one step, and the app's own come back when the pack goes.
- **The element is an `<img>`** that stands in no `<picture>`, and the profile lists the slot. Anything else throws, or keeps its own picture. The drawing is always shown as an image and never becomes a part of the page.
- **A picture that may not move stands still:** without the person's yes to `animations` for a stranger's pack, under reduced motion, in low-power mode, while the note stands, and on or in a marked button always. The pack's own still one comes first (`background.signin.still`, also where the profile doesn't list it). Then comes the same drawing without its animations, checked again after they were cut out. Then the slot falls back, and at last the app's own stays. `state().pictures` says which it is, and `still` that it was cut.
- **It stops in the same step** as what ended it, so nothing of it is drawn after that. A browser goes on drawing an element's old picture until the new one has loaded, and yours may be slow or gone. So a picture moves only where a still one of the pack is loaded and held, and that one is shown until yours is there. One that can't be drawn still, in a slot without a still one, never moves. A yes brings the moving one in as soon as it has loaded, and it starts at its beginning (seen in Chrome 158 and Firefox 161). An element that gets a picture which already moves in another one starts it at the beginning in Chrome, and joins in the middle in Firefox, where both share a clock.
- **A background is an `<img>` too,** with `object-fit: cover`, behind the content. `show()` takes no CSS background, no `<video>` (its poster included) and no SVG in the page, and no picture of a pack is ever in a CSS variable. Where a picture is sometimes the app's own, such as a game's cover, set `src` for that one and call `show()` again after it.
- **Keep a pack's pictures no larger than their place needs.** The browser decodes them with the draw that shows them (`decoding="sync"`), and the page stands still until then. Otherwise Firefox leaves the place empty meanwhile, and again later, since it lets go of what it has decoded ([the trial](../../docs/spec/background-trial.md)). So it stays set as long as the pack's picture is there. SVGs were right without it. The longest time between two frames, the worst of 18 tries on a small machine (CI, no graphics card; 17 ms means no delay):

  | Picture | Chrome 158 | Firefox 161 |
  | --- | --- | --- |
  | 1024 × 576, any kind | 17 ms | 17 ms |
  | 2048 × 1152, any kind | 17 ms | 34 ms |
  | 4096 × 2304, JPEG | 17 ms | 50 ms |
  | 4096 × 2304, PNG of 11 MB | 17 ms | 84 ms |
  | 4096 × 2304, WebP | 17 ms | 134 ms |

  This is what a page can see. Chrome may draw beside the page, so its pictures can come later than its frames say. `decode-measure.mjs` measures it again.
- **The address changes only when the picture does,** so `show()` may be called again at every draw of the app's.
- **An app that sets `src` or `srcset` itself has its element back.** The receiver leaves it alone from then on, until `show()` is called again. While a picture of the pack is shown, `srcset`, `sizes` and `crossorigin` are off the element, and `decoding` is `sync`. Your own values come back with your picture. Where you set `src` yourself, only `decoding` does, and at the next change that the receiver makes.
- **Put the element on the page before you call `show()`** where you can. One that is on no page yet counts as standing on a marked button, so its picture is still until something on the page changes. If you put it straight into a shadow tree, call `show()` again afterwards.
- **An element belongs to one receiver,** the one asked last. The other gives it back first. That holds for receivers from the same copy of this module.
- **An element that the app throws away isn't kept.** The address of its picture is given back at the next change after the browser has let go of it, or with the pack. `show(element, null)` does it at once.
- **Don't lay a moving picture over Back,** and give Back a ground of its own: a picture behind it can take on the colour of its text for a while, and nobody checks that. Put none into a label that stands outside its button either (`<label for>`, `aria-labelledby`): only what is in, on or around a marked element is held still.

**The start of a page:**

The check of a stored pack takes longer than a page should stay empty ([measured](../../docs/spec/page-start.md)). So the pack's values may be drawn first, and the whole check follows. There are two ways, and both begin with `start` among the receiver's options:

```js
new WebReceiver({ …, start: {
  build: APP_VERSION,                       // changes with every release
  person: () => personKey(),                // an opaque key, read anew each time; null while nobody is signed in
  late: () => {},                           // the early values went, since nothing was checked in time
  keep: (text) => (text === null ? localStorage.removeItem('theme-start') : localStorage.setItem('theme-start', text)),
  kept: () => localStorage.getItem('theme-start')
} });
```

- **From the browser's storage.** `keep` gets a text to store after each pack that is used. When nothing is to be drawn at the next start, that text is a short note that says so, and another one each time, so that a second tab sees that something changed. `null` comes when a text couldn't be stored: then remove what is there. A small script in the `<head>` draws it at the next start. It must be one that holds up the page (no module, no `async`, no `defer`) and stand after the app's style sheets and after `<html>` has its classes. `start.ts` imports nothing, so a build turns it into about 10 KB. `KEY` is what `startKey(profile, APP_VERSION)` gives when the app is built, as JSON (about 4 KB for IceRom): what may have written the values, and the variables, places, queries and contexts that the receiver can write for this profile. Nothing else is drawn:

  ```js
  import { drawStart } from '…/receivers/web/src/start.js';
  drawStart(document, { key: KEY, person: personKey(), stored: () => localStorage.getItem('theme-start') });
  ```

  Pass `pack` (its hash, or `null` for none) where the app knows at that moment which one is chosen, and `contexts` where it chooses some itself. A page that doesn't know yet who uses it doesn't call it. It gives back whether the values are there, and never throws.
- **From the app's server.** `startFile(source, { profile, build })` checks a pack in Node and gives the file's `name`, its `css`, and the attributes for the `link`, `integrity` among them. From another origin the file also needs `crossorigin="anonymous"` on the link and `Access-Control-Allow-Origin` in its answer, or the browser refuses it, since it can't compare the hash. The file may lie in any cache for good. The page that names it depends on the person: send it with `Cache-Control: no-store`. `private` isn't enough, since Back could show it to the next person. The same early script without `stored` sets the contexts. Without that script the server writes what `root(contexts)` gives on `<html>`. `keep`, `kept` and `person` aren't needed then. Make the files anew with every release, when the app is built or a pack is added.
- **Then call `load()` as always,** or `remove()` when there is no pack for this person. Call `load()` only once the app knows who is there: without a person the stored text goes. Until one of them has ended, the early values stay. They are replaced in one step, or taken away when the pack is refused or can't be checked.
- **The stored text stays only when nobody gave an answer about the pack:** there is no network, the answer was cut off, or the server said 408, 429 or 5xx. Then the next start has the values again. Everything else forgets them: 401, 403, 404, 410, a redirect, a page in place of the pack (such as a sign-in), a failed check, and a pack with which the page itself fails. That costs one start; to keep them would flash an old look at every start. A source of your own throws `MissingFile` when it knows that this page doesn't get the file, and anything else when it doesn't know. Somebody else's text goes at the next `load()`, whatever becomes of it.
- **They stand unchecked for ten seconds at most.** Then they go, and `late()` is called. It can stay silent when the time had run out before the receiver came and the app calls `remove()` at once. A `load()` that is on its way goes on, and the pack comes when it's there. The clock starts in `drawStart()`, so they also go where the receiver never comes, and its `limit` sets another time in milliseconds. Ten seconds is thirty times the slowest `load()` from storage that was measured, and enough for 2 MB over a slow line. **The exception:** a page with a server's `<link>` and no early script has nothing that runs before the receiver. There the clock starts with the receiver (`start.limit`), and if that never comes, the values stay. Use the early script where that matters. A `load()` has no time limit of its own; an app that wants one calls `remove()`.
- **What comes later:** durations, pictures, fonts, style sheets and animations. Text in a font that the pack brings may break its lines elsewhere once; its size and line height are right from the start. Where neither the profile nor the page's storage knows the app's own font list, as with a server and a profile without `ownFonts`, that target waits for the check too.
- **None of your transitions starts at the switch.** One exception: a server's file from another origin whose rules the page may not read, which is only drawn when you leave `integrity` out. The receiver then takes all of its values out for a moment and ends the transitions that this starts. Your page may hear `transitioncancel`, and one in a shadow tree, or nested more than 50 deep, may be seen.
- **Call `newPerson()` at a sign-out,** as before. It takes the early values away and forgets what was stored. Someone who signs in on a page that was closed meanwhile is told apart by `person`.
- **Several tabs:** the pack that was loaded last, in whichever tab, is the one the next start draws. A tab that still shows an older one never puts it back. When another tab chose again while this one was checking, nothing is stored, and the next start checks first. So let `person` read what all tabs share, such as a cookie, and no variable of the page. The receiver doesn't follow other tabs: an app that wants them to change together listens for the browser's `storage` event on its own choice of pack and calls `load()` or `remove()`. **One gap stays:** a browser may run two tabs as two processes, and then what one stores can reach the other a moment later. A tab that ends its check in that moment can store the pack that the other has just taken away. The same can happen with a storage that was empty and has no room even for the small note that nothing is chosen. Only `pack` in `drawStart()` closes both: with it a start never draws a pack that is no longer chosen.
- **A storage that is full or blocked** means a start without early values, and nothing else. What is there can have been changed by any script of the same site, so `drawStart()` lets through only what the receiver itself could have written, and no more than 256 KB, 5,000 values and 2,000 selectors. The largest of our packs needs 43 KB, 747 values and 87 selectors for IceRom.
- **The pack itself isn't kept.** The app stores it and passes it to `load()`.

**What the app must do:**

- Mark Back, Home, menu, quit, power and accessibility controls with `data-ice-command="<id>"`, on every screen, and put one away with `hidden` or `inert`. Otherwise each look takes the sheets out and puts them in again.
- **Show the focus on every marked control with a mark of the app's own.** A pack's pulse for the focus usually has no end, so it doesn't play there (R8), and `play()` only gives back `null`. Without a mark of its own, a person with a controller or a keyboard doesn't see that Back has the focus.
- Have a second way out for every kind of input that the control doesn't serve, such as a controller. For sheets with motion there has to be one that works without looking at the screen (R7), such as a key. Both call `sheetsOff()`.
- Tell each person about the way out before a sheet is used for them the first time. The visible control is enough.
- Start without the sheets when the last start with them never got to the end of `load()`, since a sheet can make a page too slow to answer (R8).
- Have no animation of its own on `<html>`, on a `<dialog>` or on an element that fills the screen: a sheet can bring frames under the same name.

- Ask the three questions, store each person's answers and pass them on (R7, "what the app does"; example texts in the [guide](../../docs/spec/guide.md)).
- Have a content security policy of its own, with `blob:` in `img-src`, and in `font-src` where style sheets bring fonts: pictures, and what a sheet names, are drawn from the checked bytes through such addresses. Without it the app's own pictures stay (`state().pictures` has `file: null`), and a picture or font that a sheet names is missing and nothing says so. A policy that works, for an app that loads nothing from elsewhere: `default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self' blob:`. Add `data:` to `img-src` if you use style sheets, since one may hold a small drawing.
- Give its own font list beside a target in its profile (`ownFonts`) where the root element doesn't have it, such as a target set on another element or one that takes a whole `font`. `state().unknownFonts` names those that have none (and a few too many: every alias of a font role, and targets where this pack writes nothing); there, a letter that no font of the pack has may lose its font.
- Serve every file of a pack, also those that were declined, as `application/octet-stream` (R7): the receiver checks them all itself and refuses a pack with one missing.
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
| How a variant is found; each value and keyframe as CSS | Colour conversion (`color.ts`) |
| What plays on which element, and when it stops; what an `<img>` shows, and when that changes | How often an animation flashes, and which may play (`flashes.ts`, `animations.ts`); which picture a slot gets, and the drawing without its animations (`still.ts`) |
| What the answers, trust and reduced motion allow, and the switch | The policy, roles and vocabulary as data (`data.ts`) |

`test/web-receiver-parts.test.ts` holds its own parts against the compiler's on thousands of spoilt documents, and `test/web-receiver.test.ts` tests what the suite can't see: packs that change while they load, switches that break off, and answers that come late or are taken back. `test/web-reserved.test.ts` tests when it looks at the marked buttons, the note and the way out, and `test/web-animations.test.ts` what stops an animation and how often one may start. `test/web-pictures.test.ts` tests which picture stands where, and what becomes of its address, and `test/web-start.test.ts` what is drawn before the check, for whom, and when it goes. Two tests have their expected result written by hand, because the code behind it is partly shared: every place where a pack can name a file, and one whole style sheet.

## What is missing

**It doesn't conform yet, and its declaration may not name a suite version.** Still to come:

- the full fit report, and the confirmation that depends on it (section 6 of the standard);
- effects and scripted actions;
- decoding pictures: only their size is read from the header, so a file that is a header and nothing more is reported as fine;
- a pack's licence texts for the app to show (R7);
- a font list that the app passes while it runs (R5), in place of the profile's or the page's;
- the icon of the tab;
- the theme colour of the browser's bar, sounds, options and layout;
- a choice of the place at which the control starts;
- refusing a pack whose values alone break a marked button (R8 allows it);
- the last good pack across restarts (R9), with the answers and the note at a start. Its values are kept, the pack itself is the app's to store;
- the user's own choices over the pack (R4, layer 5).

## Checks

| Command | What |
| --- | --- |
| `npm test` | The tests above, without a browser |
| `npm run conformance -- --harness "node receivers/web/harness.mjs" --receiver web` | The conformance core: 1912 checks pass and 11 are skipped, nine because they are for other receivers and two because they need symbolic links, which a page can't see. The `profile` cases are answered by the compiler's check, which an app runs when it is built, so they say nothing about the receiver |
| `npm run browser-test` | `browser-check.mjs`: the same receiver in a real browser, under a strict page policy; `motion-check.mjs`: in Chrome and Firefox, that an animation is drawn as it was counted, stops at once, and makes no strobe under a held key; `picture-check.mjs`: in both, by what is on the screen, that a picture which may not move stands still, and what a page policy without `blob:` does; `start-check.mjs`: in both, that the pack's values are there from the first frame, in either way, go in one step when the check fails, the server is down, no answer comes in time or the receiver never comes, and that of two open pages neither puts back what the other took away, whether one opened the other or the browser opened both. Whether such tabs ran as two processes isn't known, and the delay between them wasn't tried; and `trial/`: its look at marked buttons and its control, against sheets that hide them, with [what that finds and misses](../../docs/spec/reserved-commands-trial.md). Runs in CI |

---

_Licence: this document is CC BY 4.0; the code is MIT._
