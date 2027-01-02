# Notes for IceRom's own session

_What the receiver's session found in IceRom's code on 1 January 2027, read at `84be6b490` and not run. Nothing of this starts in IceRom without the owner's own yes to each push and merge there._

**What has to be there before IceRom can use the receiver, in this order:** the start of a page (done); pictures outside an `<img>` (done: they become one); the final colours, with a notice when they change; the tab's icon, the touch icon and the browser bar's colour.

- **The first draw.** IceRom's loader (`themeable/loader/loader.js`, `apply()`) adds the theme's style sheet with `blocking="render"`, so nobody sees the stock look first. The receiver loads and checks the pack before it changes anything. Decided since: IceRom's server gives the pack's variables with the page, and the check follows after the first draw ([the log](../../docs/DECISIONS.md)). The receiver can do this now ([how](README.md#use)). **Recommended for IceRom,** whose server is written in Python: for the packs that come with the image, the file of variables is made when the image is built, by the receiver's own code in Node (`startFile()`). For a pack that a person adds later, the browser's storage takes its place. So the server needs no Node, and there is no second checker in Python. IceRom's own session decides, with the owner's yes to each push. IceRom should bundle the receiver into one file ([measured](../../docs/spec/page-start.md)).
- **The sign-in background in Firefox.** IceRom shows the still one there on purpose (`frontend/src/v2/layouts/AuthLayout.vue:79`), because Firefox draws the moving one anew for every frame and that overloads the graphics card. A receiver moves it wherever a person's yes or the trust level allows, so IceRom has to ask for `background.signin.still` in Firefox.
- **That background is a CSS background** in four places of the v2 interface: `layouts/AuthLayout.vue`, `views/PairShell.vue`, `views/DevicePairShell.vue` and `styles/global.css`. The receiver takes only an `<img>`, so each of them becomes one with `object-fit: cover` ([why](../../docs/spec/background-trial.md)). The one in `global.css` sometimes shows a game's cover. That is the app's own picture and wins: set `src` for it, and call `show()` again when the cover goes.
- **The two high-contrast packs have a style sheet** (`packs/icerom-contrast-dark` and `-light`), but `profiles/icerom.json` doesn't list `web-css`, so the receiver doesn't use it. To use it, IceRom first needs marked buttons (`data-ice-command`), content roots, and a way out (R8).
- **Cover art reads its colours once.** `themeable/patches/30-frontend-cover-art.mjs` reads four colours and two lists of pictures from CSS variables and remembers them. If the theme comes later than that, it keeps the stock ones until a reload.
- **Icons of an installed app** (192 and 512 pixels, from the manifest) stay with IceRom's server; a page can only change the tab's and the touch icon.

---

_Licence: this document is CC BY 4.0._
