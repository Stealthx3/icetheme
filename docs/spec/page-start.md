# What a stored pack costs at the start of a page

_Measured on 1 January 2027 in CI (4 processors, AMD EPYC 9V74) with `receivers/web/start-measure.mjs`, in Chrome 158 and Firefox 161. Nothing is decided by it yet._

**How.** Every number is the middle of five visits, each in a fresh page, since a browser runs code slowly the first time. "Slow" means that the browser was stopped for most of each 15 ms: a fixed piece of work took 4.4 times as long in Chrome and 4.7 times in Firefox. Parts under about 15 ms can't be told apart there. The packs come out of IndexedDB in one look.

## Until something is drawn

Milliseconds from the start of the visit. "Checked first" is the receiver as it is today, with the page hidden until the pack is there, its code included. "Variables first" puts in the finished variables from the browser's storage and checks nothing.

| | Chrome | Chrome, slow | Firefox | Firefox, slow |
| --- | --- | --- | --- | --- |
| No theme | 24 | 116 | 18 | 129 |
| Variables first, all packs | 24 | 104–116 | 31–33 | 167–187 |
| Checked first: `icerom-default`, the smallest | 56 | 260 | 107 | 661 |
| Checked first: `icerom-cabinet`, the largest by files, 14 pictures | 84 | 376 | 133 | 831 |
| Checked first: `icerom-contrast-light`, the largest document, 6 variants | 80 | 372 | 136 | 854 |
| Checked first: `glacier`, for comparison, with 2 MB of fonts | 84 | 404 | 133 | 932 |

## Where the time goes

| Part | Chrome | Chrome, slow | Firefox | Firefox, slow |
| --- | --- | --- | --- | --- |
| The receiver's own code, as many small files | 6 | 31 | 36–38 | 217–244 |
| `load()` as a whole, icerom packs | 25–51 | 99–209 | 42–70 | 218–413 |
| – reading from storage | 1–2 | under 15 | 2 | 18–49 |
| – the schema | 12–35 | 64–129 | 23–46 | 137–216 |
| – hashing with the browser's SHA-256 | under 1 | under 1 | 1–6 | 16–32 |
| – hashing without it (a page without HTTPS) | 8–10 | 34–49 | 3–7 | 17–34 |
| – the same for `glacier` | 43 | 194 | 49 | 261 |
| – sorting the files by R7, which is nearly all the check of SVGs: `icerom-cabinet` | 19 | 79 | 21 | 105 |
| – the same for the two others | 1–5 | 1–30 | 3–7 | 16–33 |
| – writing the variables | 2–4 | 2–17 | 3–6 | 16–32 |
| – applying them | 1 | 1–2 | 2 | 15 |
| Decoding the pictures, which isn't a part of `load()` | 5–27 | 18–128 | 4–23 | 17–129 |

**Counting flashes costs nothing for IceRom's packs:** none has an animation of its own. A pack made for this, with 64 animations of eleven stops each, took 10 ms in Chrome, 48 ms slowed down.

## What it doesn't show

- **IceRom itself.** The page here has 60 small cards and no script of its own. IceRom's own start takes longer, and a part of the receiver's work may be hidden behind it.
- **The receiver's code in one file.** An app's build would bundle it; here it is fetched as many files from the same machine.
- **A real TV box or tablet,** whose storage is slow too.
- **A pack with many more pictures** than IceRom's have.

---

_Licence: this document is CC BY 4.0._
