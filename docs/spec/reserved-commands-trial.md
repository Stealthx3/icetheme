# Trying R8's check on reserved commands

_Receiver thread · 1 January 2027 · Chrome 158 and Firefox 161 on GitHub's Linux machines, both without a screen · [the trial](../../receivers/web/trial/run.mjs), part of `npm run browser-test`_

**In short:** the check can be kept, and it is cheap. It found each plain way to hide or block a marked button that we tried, mostly before anything is drawn. It doesn't find disguise, as R8 says. Six sentences of R8 asked for something that harms the page or isn't enough, and some things were missing. R8 says it differently since.

**Since then** the check, the note and the control are in [the web receiver](../../receivers/web/README.md), and the trial runs the receiver's own code. What follows is what the prototype showed, with what changed since at the end.

## What it finds

| Found | What the sheet does |
| --- | --- |
| **Before the first draw** | `display: none`, `visibility`, `opacity: 0`, `content-visibility`, `display: contents`, on the button or on the bar around it · no size, shrunk or cut to nothing · moved out of the window, or to where nobody can scroll · presses switched off · a box or another button over it · a fade that the sheet slows down · an animation that ends hidden, however late it starts |
| **About a second later** | an endless or long animation that hides and starts within that second, also on a page that changes five times a second |
| **Within a second and a half of a change** | another screen, also with an endless animation there · a new marked button · a dialog, a menu · a narrower window, larger text, dark mode · a button further down that is covered, once it is scrolled into view · an animation that follows the scrolling · a bar that stays in place, and the page scrolls over it · a ticked box that makes the button vanish |

After each of them the sheets were out and the button worked.

**It took out no sheet by mistake.** All 26 harmless cases stayed, among them: a glow, cut corners, a blend, text drawn in a gradient, an arrow in place of the word · the app hides the button itself (by `hidden`, a class, a modal dialog, a message on top), the app's own button fades in late, a menu slides in at the moment of the look, and the way out stands over the button.

## What it doesn't find

| Not found | By the further tests? |
| --- | --- |
| Nearly transparent, two pixels large, a filter or a mask that leaves nothing, text without colour or size, covered all around its middle | Yes, and they cost next to nothing |
| Covered by a box that lets presses through | Yes, but this test can't be used: it also takes out a sheet with fine lines over the screen, which do no harm. It restyles the whole page as well, which takes 55 ms and more |
| Covered by a shadow, white on white, a blend that makes it vanish, another button that looks like Back, no mouse pointer | No, as R8 says |
| An endless or long animation that starts later than a second after a look, or hides only for a short part of its time | No |
| While the pointer is on the button, or a ticked box that only makes it see-through: the page has no event for them | No; the next look finds it, if it still holds |
| A marked button inside a shadow tree: a search of the document doesn't see it | No |

The further tests are allowed by R8 ("**MAY** look for more"). The receiver will have all but the slow one. **They count only what plainly hides.** A first version called every filter, mask, blend and cut shape a fault, and themes use those for a glow or cut corners. Where a page can't tell the two apart, the sheet stays: the way out is there for that.

## Where the browsers differ

Hardly at all. All 85 cases but one came out the same.

- **`interactivity: inert`** works in Chrome, and the check finds it. Firefox doesn't know it, so it does no harm there.
- **Time:** Firefox takes about four times as long to take a sheet out and put it in again.

## The way out and the focus

With real presses and keys, in both browsers:

| What happens | The control |
| --- | --- |
| A popover opens or closes | stays on top and keeps the focus |
| A press opens a popover (`popovertarget`) | `beforetoggle` alone leaves it below the popover for as long as that is open. Raised once more in the next animation frame, it was missing in no frame |
| A modal dialog opens | moves into it. The dialog takes the focus, and the control has it back after the dialog closes |
| A second modal dialog opens in front of the first | moves into the one in front, and back |
| An element fills the screen | **has to move into that element.** Outside of it, it is still drawn on top, but a press doesn't reach it |
| Enter on it after a popover opened, or a press | works |

A video, picture or frame that fills the screen alone can't hold the control. There, leaving full screen is the way to it.

**One frame without it:** once in 366 observations, Firefox drew one frame without the control on top while full screen opened. The trial lets one such frame pass in a whole run, only in Firefox, and prints it, within limits (`receivers/web/trial/frames.mjs`). It is no rule for apps: one that sees this in its own window should treat it as a fault.

**Full screen with a hostile sheet,** in both browsers. The sheets hide everything, cover everything, move everything and let no press through, or hide what is around the game:

| What fills the screen | The control | The theme's sheet |
| --- | --- | --- |
| **The whole page** (`<html>`), with the app's element laid over the window | works with all four. It stays where it is | stays at work |
| **An element beside the content** | works with all four | stays at work |
| The same, with an animation of the app on it | gone, if the sheet brings its own frames under that name | stays at work |
| An element inside the content | gone with two of the four | doesn't reach that element while it fills the screen |

The sheet's scope ends at `dialog` and `:fullscreen` here, as R8 asks. Where it ends at dialogs only, the first two rows are the same, and an element inside the content loses the control with three of the four. A harmless sheet was tried each way too: a colour that it sets was read back before, during and after the full screen.

## How long it takes

A page like IceRom's gallery: 72 games with 2,500 elements, and 288 games with 10,000. 11,000 style rules, about as many as IceRom's own and Vuetify's. Milliseconds, the middle of 15 tries.

| | Chrome, 2,500 | Chrome, 10,000 | Firefox, 2,500 | Firefox, 10,000 |
| --- | --- | --- | --- | --- |
| **A look, nothing wrong** | 0.2 | 0.3 | 0.3 | 0.4 |
| The same, with an animation on every card | 0.5 | 2.8 | 0.9 | 2.7 |
| With the further tests but the slow one | 0.3 | 0.5 | 0.3 | 0.5 |
| With the slow one too, which the receiver won't have | 56 | 241 | 88 | 215 |
| **Something is wrong**, so the sheets go out and in | 3.2 | 12 | 16 | 44 |
| The same, with an animation on every card | 4.5 | 19 | 17 | 58 |
| _For comparison:_ a look with animations switched off by a rule | 10 | 41 | 14 | 35 |

A frame has 16 ms. So a look costs nothing that anyone notices, and while a page scrolls there is one about every 0.7 seconds. One with something wrong can cost Firefox several frames on the large page.

**The machines differ.** The table is from the faster of GitHub's machines. On a slower one the same code took up to twice as long: 19 to 39 ms in Chrome and 63 to 111 ms in Firefox with something wrong on the large page. A look with nothing wrong stayed under 5 ms everywhere.

## What R8 asked for that did harm or wasn't enough

| R8 said | What happened |
| --- | --- |
| Animations are off while it looks | Switching them off starts all of the app's again, at every look. Setting each to its end and back disturbs none |
| Only the look after the switch has a second one | An endless animation on a later screen is never found |
| A press is tried on a button that can be scrolled to | The page has to scroll there and back, which stops a soft scroll halfway and sends the app an event each time |
| `beforetoggle` comes in time for the control | Only when a script opens the popover. Opened by the browser after a press, the popover stays above the control |
| When full screen opens, the control is hidden and shown again | It is on top, but can't be pressed. It has to be inside the element that fills the screen |
| The control keeps the focus if it had it | Not when a modal dialog opens, and that is right. Afterwards the focus was nowhere |

Not said at all: which of two modal dialogs is in front (no page can ask), that marks in shadow trees aren't seen, where the middle of a link over two lines is, that scrolling is a reason to look, and that an element filling the screen needs the same care as a dialog.

**One mistake in the trial itself,** found by the coordinating session: each change of the page put the second look off, so an app with a running clock would never have had one. R8 now forbids that, and a case tries it.

**One gap in R8 that the trial didn't show.** Its small windows are 300 pixels high, so a button further down a list was always outside the window as well. In a tall window the list is in view and the button is scrolled out of it: a press misses it, although nothing is wrong. Read literally, R8 then blames a harmless sheet, or the app for what a sheet did. The same goes for a button that lies under the app's own fixed header for the moment. R8 covers both since, as long as the button can be scrolled the same way without the sheets.

**For apps:** put a button away with `hidden` or `inert`. Otherwise every look takes the sheets out and puts them in again, which starts the pack's own animations anew and costs 12 to 111 ms on the large page.

## Not tried

Safari, phones and touch, controllers, screen readers, browser zoom, a real screen, and IceRom itself: its gallery was rebuilt by size and number of rules, not taken. Full screen was tried in browsers without a screen only.

## What changed on the way into the receiver

**Three of the further tests called harmless things a fault.** They count less now:

- **Dark filters:** `brightness(0)` is a common way to make an icon black, or white together with `invert(1)`. It is no longer a fault, so a button that a filter turns into a black box isn't found.
- **Animations without an end:** a slow pulse is faint for a moment, and the look may come just then. So where such an animation changes how faint something is, only what R8 asks for is looked at, and one that keeps the button nearly transparent all the time isn't found. An animation that changes something else counts for nothing. `filter: opacity(0)` is always a fault, as it hides like `opacity: 0`.
- **Buttons drawn with colour only,** such as a menu button of two lines, aren't empty.

**Three things are new:**

- **A ticked box** is found when a person ticks it, since that tells the page. The table above says otherwise because the trial ticked it by script.
- **The control gives way.** Where it would stand on a marked button, it goes to the next corner, and then to the middles of the edges. With a marked button in all eight places there is no control and no sheet.
- **The control comes back** before the next draw when the page throws it out, for example with a dialog that is removed while it is open.

**Scrolled away, or under a bar that stays in place.** The trial's windows are 300 pixels high, which hid a mistake. In a tall window, 32 more cases try what R8 says about it:

| Stays | Goes out |
| --- | --- |
| A button scrolled out of its list, also when the sheet's taller rows push it out | The same button, hidden, or moved to where nobody can scroll |
| A button that lies under the app's fixed or sticky header for the moment, also when the sheet makes the header a little taller | A header that the sheet makes so tall, or two bars that it makes so large, that the button can't come out |
| A button that always lies under the app's bar: that is the app's fault | A part of the app's that the sheet fixes in place, makes sticky or puts over the button |
| A list of another size, with a border or cut off lower down, as long as its button still comes out | A list that the sheet makes scroll in another way: turned round, always jumping back to its first entry, or closed to the finger or the mouse, also by a cover over it |
| | A list, a bar or a box around them so low that no usable piece of the button (8 pixels) shows |

**One rule for all of it: a button that isn't in sight is excused only if it can be scrolled the same way without the sheets.** The receiver compares which parts move the button when they are scrolled, and how, not their sizes, places or looks. It also asks the browser what stands at nine points of each of these parts: at most of them it has to be that part or something in it, where a finger can scroll. It doesn't work out where a sheet's own way of scrolling leads. So a harmless sheet that changes how the page scrolls around a marked button goes as soon as that button is out of sight.

To find out whether a button can come out from under a bar, the receiver goes along the way it can be scrolled, from one edge of what covers it to the next, and asks the browser what stands there. Nothing moves. One look asks at most 600 times. Where that isn't enough, the sheet goes for ten seconds if the button works without it, and no note is set.

**Its limits:**

- It takes the page as it is now, so a bar that gets smaller while the page scrolls counts with its size of this moment.
- It tries one direction at a time.
- An app's bar that it has found harmless stays so until the bar or something around it changes. A change beside the bar that fixes it in place by a rule such as `.open + .bar` isn't noticed until the next full look.
