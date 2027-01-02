# Can a CSS background be stopped without a wrong frame?

_Plan of 1 January 2027, written before the first run. What came out is added below it._

**Why.** A stranger's picture that moves must stop before the next draw, and a still one of the pack takes its place ([R7](../../spec/receiver-standard.md)). In an `<img>` the web receiver does this already. An app such as IceRom draws its sign-in picture as a CSS background. A background has no event that says when it's there, so nobody knows yet whether the browser shows a gap or goes on with the old picture for a frame.

**How it is looked at.** The browser runs with a window on a screen that only exists in memory. That screen is a file, and five lines of it are read some thousand times a second. So every frame is seen, and the browser isn't asked for pictures, which could change what it draws. Beside the picture is a mark that changes in the same step. A right frame has both changes or neither.

**What is tried,** each several times, with a fresh address every time:

| | |
| --- | --- |
| Ways | a background that wasn't loaded before (to see how it fails); one that is loaded and held; one that is decoded too; the next picture as a second layer under the first; and for comparison an `<img>`, held as the receiver does today, and decoded too |
| Pictures | a small SVG; an SVG with 9,000 shapes; a PNG of 4096 × 2304; an SVG from a server that takes half a second, with and without leave to keep it; and a moving picture in the place of the app's own |
| Places | in view; off the screen, and scrolled into view in the same step or later; hidden, and shown in the same step; on a layer with a blur, as IceRom has one |

**The trial checks itself.** It shows something wrong on purpose, for two frames. If that isn't seen in nine of ten tries, the run fails and says nothing about the rest. Where the looking had a hole of more than 8 ms, a try doesn't count as right.

**What is decided by it** (coordinating session, 1 January 2027):

- **No wrong frame** with a held background, in any place and in both browsers: `show(element, slot)` takes such an element, with the same rules as for an `<img>`.
- **A wrong frame, or a close result:** IceRom uses an `<img>` with `object-fit: cover`, and the receiver stays as it is.
- **If the `<img>` itself shows a wrong frame,** that is a fault in what the receiver does today, and is mended first.

**What it can't say:** how a real graphics card behaves, and Safari. CI has neither.

## What came out

_Two runs in CI on 1 January 2027, in Chrome 158 (drawing without a graphics card, and with one that is only simulated) and Firefox 161. The numbers are from the second._

**Use an `<img>`.** Two ways were right in every try: a background that is decoded and held, and an `<img>` with `decoding="sync"` whose picture is loaded and held. The `<img>` is the one chosen, because a background has nothing that asks the browser to decode first, and nine late tries are few.

| Way | Chrome, both kinds | Firefox | Firefox, picture ready for 95 seconds |
| --- | --- | --- | --- |
| Background, loaded and held | 338 of 338 right | 120 of 160 | 0 of 9 |
| Background, decoded and held | 338 of 338 | 160 of 160 | 9 of 9 |
| Background, the next one under it | 338 of 338 | 136 of 160 | 3 of 9 |
| `<img>`, loaded and held, as the receiver does it today | 338 of 338 | 136 of 160 | 3 of 9 |
| `<img>`, decoded and held | 338 of 338 | 160 of 160 | 7 of 9 |
| **`<img decoding="sync">`, loaded and held** | **338 of 338** | **160 of 160** | **9 of 9** |

Chrome's numbers hold the 18 tries with a picture that was ready for long.

- **What was wrong was always the same:** nothing stood there, for up to 187 ms. In no way with a held picture was the old, moving one seen after the change.
- **It happened only with the large PNG, and only in Firefox.** That browser shows the page before it has decoded such a picture. SVGs were always right, also with 9,000 shapes.
- **To decode it before isn't enough.** After 95 seconds two of nine tries were wrong in an `<img>`, so the browser seems to let go of what it has decoded. A receiver holds a still picture for as long as the moving one plays, which can be hours. The background was right in all nine, but nothing says that it's treated another way.
- **A background that wasn't loaded before** fails nearly always, for as long as the picture takes.
- **The trial saw its own faults:** all of those with two frames. Of those with one frame, Chrome without a graphics card showed 14 of 16. In the first run it showed 7 of 16, too few to count, so the two-frame ones were added then, with the tries after 95 seconds and `decoding="sync"`.

**So,** by the rule above:

- IceRom uses an `<img>` with `object-fit: cover` in the four places where it has a background, and `show()` takes no other element.
- The receiver has a fault of its own to mend: it has to set `decoding="sync"` while a picture of the pack stands in an `<img>`, and give the app's own value back afterwards.

**Not tried:** a real graphics card, Safari, other large formats (WebP, JPEG), and longer waits than 95 seconds.
