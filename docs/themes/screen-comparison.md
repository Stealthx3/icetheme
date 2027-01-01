# Comparing packs with their apps, on screen

_Theme thread · prepared 31 December 2026 for all eleven IceRom packs and all seven IceFin packs · the tools are tested on stand-in pages; the real run waits for the web receiver and a lab slot_

The packs were compared with their apps by values. This is the comparison by pictures: the app with its own theme, and the same app with the IceTheme pack, screen by screen. It passes when no pixel differs beyond rounding.

## The rule

Every screen is shot four times:

| Picture | IceRom, Signal | IceFin, Plaza | What it's for |
| --- | --- | --- | --- |
| `app` | IceRom's own Signal | IceFin's own Plaza | how it has to look |
| `control` | IceRom's stock look | Plaza with its values turned loud: colours magenta, lengths 37px | proves the screen would show a pack that does nothing |
| `pack` | the stock look, with `icerom-signal` on top | the loud Plaza, with `icefin-plaza` on top | what is being tested |
| `again` | as `app` | as `app` | proves the screen holds still |

The other packs work the same way, each with its own theme. Three kinds need something more, below.

**Plaza needs the loud control,** as do all IceFin themes. Its screens are IceFin's own code, so the pack goes on top of a Plaza that already looks right, and a pack that drew nothing would pass. With the values blanked first, whatever the pack misses shows in magenta.

| Verdict | When |
| --- | --- |
| **same** | not one pixel of `pack` differs from `app` |
| **different** | at least one does. The report gives how many, where, and the largest step |
| **unsteady** | `app` and `again` differ, or a screen never held still. Nothing can be said: shoot it again |
| **blind** | `control` changes less than 1% of the screen. It can't tell a good pack from none |

**A pixel differs when any channel is more than 2 of 255 away.** Values are the same within half a step, but rounding one and then blending it can shift a pixel by one or two. There is no allowance for "a few" pixels, and no area is left out.

**The values are compared as well**, in the same run: all 90 targets of IceRom's profile, the browser-bar colour among them, and all 168 of IceFin's, as the page holds them. This covers what no picture shows, such as an error colour on a screen without errors. IceRom's two font lists are the exception to "the same value": with a pack, the page has to hold the pack's list and then IceRom's own (`ownFonts` in the profile, receiver rule R5).

The report names the browser that drew the pictures, since two versions can round differently. All four pictures of a screen come from one run, so from one browser.

The run passes when every screen is **same** and no value differs. Each remaining difference becomes a row in `docs/exchange/LOG.md`.

## Themes that need something more

- **Every IceFin theme needs its colour patch** (`patches/icefin-player/`) in the scratch copy. Without it IceFin doesn't know the colours the patch names, so the pack can't reach them. The run checks this first and stops if one is missing. All seven patches fit into one copy of `d7d0fb44`.
- **IceRom's default pack** has the same look as the stock look beneath it, so a pack that drew nothing would pass. It gets a loud control too, for exactly the values the pack has to set. The four durations and easings stay, since no picture shows them.
- **High Contrast Dark and Light** need IceRom at `052f25002` (2.0.6) or later. For the other packs it makes no difference. Their style sheet changes the classic screens, and the receiver leaves it out until IceRom can switch sheets off (exchange row 24). Until then, expect the classic home, platform and game to differ from the app in both themes. Once the sheet is used, the control that switches it off is on the pictures as well.
- **Orbit** is shot only at 1920 × 1080. Its card corners follow the height of the screen, and its pack has the value for 1080.

## What is shot

The list is `scripts/screens/plan.json`, the only copy.

- **IceRom:** dark and light, at 1280 × 800. Sign-in, home, home with the keyboard's focus ring, a platform, a game, search, the interface settings, and the classic home, platform and game. Sign-in, home and game also at phone size, 390 × 844. That makes 26 screens, 104 pictures, for each of the eleven packs.
- **IceFin:** light (every theme's default) and dark, at 1920 × 1080. Home, search, films, their sort panel, shows, music, a film, its menu, a series, an album, display settings, sign-in, and the player's controls over a paused film. Home, films and a film also at 1280 × 720. That makes 32 screens, 128 pictures, for Plaza. The other themes also get the TV guide, which they draw themselves: 34 screens, and 28 for Orbit.

**The first round** (`--first`) takes the screens that say most: for IceRom sign-in, home, a game and the classic home, for IceFin home, films, their sort panel, a film and the player. Both modes, one size. That is 8 screens for each IceRom pack and 10 for each IceFin pack, 158 in all, against 516 for everything. It shows early which pack or receiver has a problem. Only the full run counts as the comparison.

**With reduced motion:** IceRom's sign-in, and IceFin's home and guide. IceRom's sign-in picture moves by itself, and nothing outside can hold it still; with reduced motion the app shows its still one. IceFin's live tiles and the guide's small preview stop as well.

**Left to the eye or to values:** the moving sign-in pictures; motion and sounds; a gamepad's focus ring in IceRom; the film picture itself, which IceFin draws outside the page; and every page that shows addresses, hardware, logs or accounts, which are never shot.

## The same state, every time

- **Content is generated.** RomM gets the six test platforms and cartridges of `icesuite-lab`'s `servers/romm`, Jellyfin the test patterns and tones of IceFin's `tests/icefin/servers`. No real games, films, names or covers. The accounts are `lab` and `icefin`, their passwords made in the guest.
- **IceRom** gets a fresh browser profile for each look, mode and set of screens. The random-pick and anniversary widgets are off.
- **IceFin** reloads before each look and picks the theme and the mode through its own theme setting.
- **The clock stands still**, at the start of the run and in UTC. "Random" numbers are the same on every load. Endless animations are held at their start, others are finished.
- **A picture counts once two in a row are identical**, with all fonts and images loaded.

## In the lab

Needed first: the web receiver, IceFin's test build, and a slot from the coordinating session. Everything runs in guests, from `git archive` copies of the apps; their repositories aren't touched.

1. **Compile the packs** and copy them into the guests with `scripts/screens/`, `profiles/`, `patches/`, `test/fixtures/` and `dist/`:

```bash
for p in $(ls packs | grep -E '^ice(rom|fin)-'); do npm run icetheme -- compile packs/$p --out out/$p; done
```

2. **Write `apply.js`** for the receiver as it is by then. It is one expression, run in the page: a function that takes `{ compiled, profile, assets }`, starts the receiver and resolves when the pack is drawn. `assets` is the URL the compiled files are served under. Afterwards the page has to say `data-ice-pack="<pack id>"`, or the run stops.

3. **IceRom**, in the web guest, with a RomM 5.4.1 server (`romm54` below). That is the version the packs' IceRom commit is built on, and the server moves with it when the packs are converted again (coordinator, 31 Dec). Build and serve it as `spike/icerom/guest-run.sh` does, in front of the test server, then:

```bash
node scripts/screens/capture.mjs icerom --url http://127.0.0.1:8099 --creds ~/servers/creds.json --server romm54 --compiled out/icerom-signal --apply apply.js --out out/screens-icerom
```

4. **IceFin**, in the Qt guest. Put the seven patches into the scratch copy:

```bash
for p in patches/icefin-player/*.patch; do patch -p1 -d ~/icefin-player < $p; done
```

Build it as `spike/icefin/guest-build.sh` does, start it in one terminal, and shoot from another:

```bash
python3 scripts/screens/start-icefin.py ~/icefin-player
```

```bash
node scripts/screens/capture.mjs icefin --port 9391 --compiled out/icefin-plaza --apply apply.js --out out/screens-icefin
```

5. **Judge both.** `compare.mjs` ends with an error unless everything matches:

```bash
node scripts/screens/compare.mjs icerom out/screens-icerom
```

```bash
node scripts/screens/compare.mjs icefin out/screens-icefin
```

**Another theme** takes `--theme` with its name in the plan, its own compiled pack and its own `--out` folder; `compare.mjs` reads the theme from that folder. The first round of all IceFin themes:

```bash
for t in plaza almanac arcade baseline harbor mosaic orbit; do node scripts/screens/capture.mjs icefin --theme $t --first --port 9391 --compiled out/icefin-$t --apply apply.js --out out/first-$t; done
```

**The guide needs channels.** IceFin's `tests/icefin/servers/livetv.py` puts made-up ones on the test server, once.

If a screen comes out unsteady or blind, shoot it alone with `--only <id>` and a new `--out` folder. **Start with one screen, `--only home`,** before the full run.

**Plaza's timing** belongs to the same visit. The plan asks for a theme load within 10% of today's, which `spike/baselines/icefin_theme_load.py` measured at 28.0 ms applied and 44.1 ms painted.

## Where the pictures go

- **In the guest and on the host:** `out/`, which git ignores. `sheets/` has, for each screen, the app, the pack and the differences side by side. That is the folder to look through.
- **In the repository:** only `report.md` and one contact sheet per app, as JPEG, under `docs/themes/screens/`. Someone looks at every picture first: the PII scan reads text, not pixels.

## Not known until the first visit

- **Whether both apps run with a standing clock.** It works on the stand-in pages. If one of them waits on the time of day, its screens come out unsteady or time out, and the clock has to run from a fixed start instead.
- **Whether IceFin's web view takes the picture sizes**, or keeps its window's.
- **Whether the steps work.** The signs to wait for and the way to each menu and sort panel come from IceFin's source and its own tests. A test checks that the names exist there; nobody has clicked through them yet.
- **Whether the guide holds still.** The page's clock stands still, but the server's goes on.
- **How much Plaza hides from the blank.** Values that are neither colours nor lengths can't be made loud. The report lists them under "left as they were by the control".

## The tools

| File | What it does |
| --- | --- |
| `scripts/screens/capture.mjs` | shoots one app, through DevTools, with no dependencies |
| `scripts/screens/compare.mjs` | judges the pictures and values, writes the report and the sheets |
| `scripts/screens/start-icefin.py` | starts IceFin signed in, with IceFin's own lab harness |
| `scripts/screens/looks.mjs` | what one theme needs: its screens and the loud values |
| `scripts/screens/selftest.mjs` | runs all of it on two stand-in apps, about four minutes |

```bash
npm run screens-test
```

It runs in CI when `scripts/screens/` or the converter code it uses changes (`.github/workflows/screens.yml`), or in a lab guest. Not on a workstation: it starts a browser and a small server.

The self-test has eleven cases: a matching pack for each app, a colour three steps off, a pack that draws nothing, a pack that misses a colour, a screen that never holds still and the same one with reduced motion, IceRom's own look with and without its pack, a panel behind two steps, and a copy without the patch. `test/screens.test.ts` checks the rule and the plan in `npm test`.

IceBreaker isn't covered. Its screens aren't a web page, so it needs its own way of taking pictures; the judging can be the same.
