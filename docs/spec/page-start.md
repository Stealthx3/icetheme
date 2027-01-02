# What a stored pack costs at the start of a page

_Measured on 1 January 2027 in CI (4 processors, AMD EPYC 9V74) with `receivers/web/start-measure.mjs`, in Chrome 158 and Firefox 161. What was decided by it is [at the end](#what-was-decided)._

**How.** Every number is the middle of five visits, each in a fresh page, since a browser runs code slowly the first time. "Slow" means that the browser was stopped for most of each 15 ms: a fixed piece of work took 4.6 times as long in Chrome and 4.7 times in Firefox. Parts under about 15 ms can't be told apart there. The packs come out of IndexedDB in one look. From one run to the next the same number moves by a tenth or more, and by more in slow Firefox.

## Until something is drawn

Milliseconds from the start of the visit. "Checked first" is the receiver as it is today, with the page hidden until the pack is there, its code included. "Variables first" puts in the finished variables from the browser's storage and checks nothing.

| | Chrome | Chrome, slow | Firefox | Firefox, slow |
| --- | --- | --- | --- | --- |
| No theme | 24 | 112 | 16 | 115 |
| Variables first, IceRom's packs | 24–28 | 112 | 25–33 | 149–195 |
| **Checked first, the receiver as many small files** | | | | |
| `icerom-default`, the smallest | 44 | 204 | 84 | 607 |
| `icerom-cabinet`, the largest by files, 14 pictures | 76 | 340 | 116 | 841 |
| `icerom-contrast-light`, the largest document, 6 variants | 60 | 256 | 97 | 706 |
| `glacier`, for comparison, with 2 MB of fonts | 80 | 368 | 115 | 802 |
| **Checked first, the receiver as one file** | | | | |
| `icerom-default` | 72 | 180 | 60 | 409 |
| `icerom-cabinet` | 76 | 288 | 93 | 696 |
| `icerom-contrast-light` | 60 | 240 | 83 | 621 |
| `glacier` | 72 | 332 | 90 | 591 |

**One file helps where it is slow, and isn't enough.** In slow Firefox the code is there after 66 to 79 ms in place of 212 to 265, and the page is drawn 85 to 211 ms sooner. In slow Chrome it is 16 to 52 ms. Chrome at full speed shows no gain or the opposite: `icerom-default` takes 72 ms in place of 44, and `icerom-cabinet` 76 either way, as far as five visits can tell. In slow Firefox it still takes more than twice as long as with the variables first. The file has 40 modules and 470 KB and isn't made smaller, so a real build does a little better.

## Where the time goes

IceRom's three packs, where no other is named.

| Part | Chrome | Chrome, slow | Firefox | Firefox, slow |
| --- | --- | --- | --- | --- |
| The receiver's own code, as many small files | 6–7 | 19–20 | 36–39 | 212–265 |
| The same as one file | 2–5 | 15 | 13–14 | 66–79 |
| `load()` as a whole | 14–41 | 50–173 | 27–59 | 134–328 |
| – reading from storage | 1–2 | under 15 | 2 | 17–97 |
| – the schema | 4–10 | 17–45 | 7–12 | 36–69 |
| – hashing with the browser's SHA-256 | under 1 | under 1 | 1–2 | 47–181 |
| – hashing without it (a page without HTTPS) | 9 | 33–48 | 3–7 | 17–34 |
| – the same for `glacier` | 44 | 207 | 50 | 267 |
| – the check of SVGs, the first time: `icerom-cabinet` | 24 | 112 | 32 | 193 |
| – the same for the two others | 2–3 | 15–16 | 6–7 | 32–46 |
| – writing the variables | 2–4 | 2–16 | 3–6 | 16–34 |
| – applying them | 1–2 | 1–14 | 2 | 14–16 |
| Decoding the pictures, which isn't a part of `load()` | 4–30 | 17–125 | 4–21 | 17–149 |

**The schema takes a third of the time it took.** Before, on the same kind of processor, it was 12–35 ms in Chrome (64–129 slowed down) and 23–46 ms in Firefox (137–216). Each part of a schema is now read once, when it is first needed, and no longer for each value. `load()` as a whole was 25–51 ms in Chrome and 42–70 ms in Firefox. The largest part is now the check of SVGs, for a pack that has many.

**Each SVG is read once since.** Before, it was parsed twice, and again when the trust level changed. Both ways measured in turn on one machine, 31 visits each, for `icerom-cabinet` (the middle, in ms):

| | Chrome | Chrome, slow | Firefox | Firefox, slow |
| --- | --- | --- | --- | --- |
| read twice | 20.5 | 95.6 | 27.6 | 178.9 |
| read once | 17.7 | 78.3 | 24.4 | 147.0 |

That's an eighth to a sixth less, and not half: what takes the time is code that the browser runs for the first time, and the second reading already had that behind it. A change of trust now reads no SVG of the pack again. The numbers in the table above are from before, and from other machines. CI's differ by up to a factor of two, so only numbers of one run can be compared.

**Counting flashes costs nothing for IceRom's packs:** none has an animation of its own. A pack made for this, with 64 animations of eleven stops each, took 11 ms in Chrome, 48 ms slowed down.

## What it doesn't show

- **IceRom itself.** The page here has 60 small cards and no script of its own. IceRom's own start takes longer, and a part of the receiver's work may be hidden behind it.
- **The way from the app's server.** The variables came from the browser's storage here. A file of the app's server that is in the browser's cache should cost about as much; that wasn't measured.
- **A real TV box or tablet,** whose storage is slow too.
- **A pack with many more pictures** than IceRom's have.

## What was decided

By the coordinating session on 1 January 2027; the owner can object. [The log](../DECISIONS.md) has the conditions.

- **The variables come first,** and the whole check follows after the first draw: from the app's own server where it has one, so for IceRom, and else from the browser's storage.
- **The check gets faster as far as that is cheap,** since the page is half dressed until it is through.
- **Built since:** R9 allows it under these conditions, the web receiver does it in both ways ([how](../../receivers/web/README.md#use)), and the suite has cases for it. The numbers above are from before.

---

_Licence: this document is CC BY 4.0._
