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

**The trial checks itself.** Twice it shows something wrong on purpose, for one frame. If that isn't seen in nine of ten tries, the run fails and says nothing about the rest. Where the looking had a hole of more than 8 ms, a try doesn't count as right.

**What is decided by it** (coordinating session, 1 January 2027):

- **No wrong frame** with a held background, in any place and in both browsers: `show(element, slot)` takes such an element, with the same rules as for an `<img>`.
- **A wrong frame, or a close result:** IceRom uses an `<img>` with `object-fit: cover`, and the receiver stays as it is.
- **If the `<img>` itself shows a wrong frame,** that is a fault in what the receiver does today, and is mended first.

**What it can't say:** how a real graphics card behaves, and Safari. CI has neither.
