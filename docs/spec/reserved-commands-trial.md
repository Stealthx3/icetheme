# Trying R8's check on reserved commands

_Receiver thread · 1 January 2027 · Chrome 158 and Firefox 161 on GitHub's Linux machines, both without a screen · [the trial](../../receivers/web/trial/run.mjs), part of `npm run browser-test`_

**In short:** the check can be kept, and it is cheap. It found each plain way to hide or block a marked button that we tried, mostly before anything is drawn. It doesn't find disguise, as R8 says. Six sentences of R8 ask for something that harms the page or isn't enough, and three things are missing. New wording is proposed and not yet in the standard.

The check in the trial is a prototype. The receiver doesn't have it yet, so no app should use a pack's style sheets before it does.

## What it finds

| Found | What the sheet does |
| --- | --- |
| **Before the first draw** | `display: none`, `visibility`, `opacity: 0`, `content-visibility`, `display: contents`, on the button or on the bar around it · no size, shrunk or cut to nothing · moved out of the window, or to where nobody can scroll · presses switched off · a box or another button over it · a fade that the sheet slows down · an animation that ends hidden, however late it starts |
| **About a second later** | an endless animation that hides and starts within that second |
| **Within a second and a half of a change** | another screen, also with an endless animation there · a new marked button · a dialog, a menu · a narrower window, larger text, dark mode · a button further down that is covered, once it is scrolled into view · a ticked box that makes the button vanish |

After each of them the sheets were out and the button worked.

**It took out no sheet by mistake.** All 15 harmless cases stayed, among them: the app hides the button itself (by `hidden`, a class, a modal dialog, a message on top), the app's own button fades in late, a menu slides in at the moment of the look, and the way out stands over the button.

## What it doesn't find

| Not found | By the further tests? |
| --- | --- |
| Nearly transparent, two pixels large, `filter: opacity(0)`, a mask, text without colour or size, covered all around its middle | Yes, and they cost next to nothing |
| Covered by a box that lets presses through | Yes, but this test restyles the whole page: 55 ms and more, over 200 on the large one |
| Covered by a shadow, white on white, another button that looks like Back, no mouse pointer | No, as R8 says |
| An endless animation that starts later than a second after a look, or hides only for a short part of its time | No |
| While the pointer is on the button, or a ticked box that only makes it see-through: the page has no event for them | No; the next look finds it, if it still holds |
| A marked button inside a shadow tree: a search of the document doesn't see it | No |

The further tests are allowed by R8 ("**MAY** look for more"). The receiver will have all but the slow one.

## Where the browsers differ

Hardly at all. All 65 cases but one came out the same.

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

## How long it takes

A page like IceRom's gallery: 72 games with 2,500 elements, and 288 games with 10,000. 11,000 style rules, about as many as IceRom's own and Vuetify's. Milliseconds, the middle of 15 tries.

| | Chrome, 2,500 | Chrome, 10,000 | Firefox, 2,500 | Firefox, 10,000 |
| --- | --- | --- | --- | --- |
| **A look, nothing wrong** | 0.2 | 0.3 | 0.3 | 0.4 |
| The same, with an animation on every card | 0.5 | 2.8 | 0.9 | 2.7 |
| With the further tests but the slow one | 0.3 | 0.5 | 0.3 | 0.5 |
| With the slow one too | 56 | 241 | 88 | 215 |
| **Something is wrong**, so the sheets go out and in | 3.2 | 12 | 16 | 44 |
| The same, with an animation on every card | 4.5 | 19 | 17 | 58 |
| _For comparison:_ a look with animations switched off by a rule | 10 | 41 | 14 | 35 |

A frame has 16 ms. So a look costs nothing that anyone notices. One with something wrong can cost Firefox several frames on the large page.

**The machines differ.** The table is from the faster of GitHub's machines. On a slower one the same code took up to twice as long: 19 to 39 ms in Chrome and 63 to 111 ms in Firefox with something wrong on the large page. A look with nothing wrong stayed under 5 ms everywhere.

## What R8 asked for that did harm or wasn't enough

| R8 says | What happened |
| --- | --- |
| Animations are off while it looks | Switching them off starts all of the app's again, at every look. Setting each to its end and back disturbs none |
| Only the look after the switch has a second one | An endless animation on a later screen is never found |
| A press is tried on a button that can be scrolled to | The page has to scroll there and back, which stops a soft scroll halfway and sends the app an event each time |
| `beforetoggle` comes in time for the control | Only when a script opens the popover. Opened by the browser after a press, it stays above the control |
| When full screen opens, the control is hidden and shown again | It is on top, but can't be pressed. It has to be inside the element that fills the screen |
| The control keeps the focus if it had it | Not when a modal dialog opens, and that is right. Afterwards the focus was nowhere |

Not said at all: which of two modal dialogs is in front (no page can ask), that marks in shadow trees aren't seen, and where the middle of a link over two lines is.

**For apps:** put a button away with `hidden` or `inert`. Otherwise every look takes the sheets out and puts them in again, which starts the pack's own animations anew and costs 12 to 111 ms on the large page.

## Not tried

Safari, phones and touch, controllers, screen readers, browser zoom, a real screen, and IceRom itself: its gallery was rebuilt by size and number of rules, not taken. Full screen was tried in browsers without a screen only.
