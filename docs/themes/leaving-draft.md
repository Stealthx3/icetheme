# What each pack needs before it can leave draft

_Theme thread · 31 December 2026 · measured with `icetheme check --state submitted` and `icetheme fit --state submitted` on spec 0.2 · for refinement pass R1 in the apps_

A pack leaves draft when three things are done: the checker accepts it as submitted, it has been compared on screen with the app, and anything the owner has to decide is decided. No pack waits for the format any more.

**Contrast fixes happen in the app, not in the pack.** The packs reproduce what each app draws today, so the app's colours change first and the pack is converted again from that commit.

| Pack | The checker, as submitted | Who acts next | What proves it's done |
| --- | --- | --- | --- |
| Glacier | passes, also as published | **Theme thread:** nothing is in the way any more, since 0.2 is frozen | `test/packs.test.ts` checks it as `published`. No app theme to compare it with |
| IceRom: Signal | passes | **Theme thread:** the screen comparison | the comparison (below) |
| IceRom: High Contrast Dark, High Contrast Light | pass | **Owner:** the fix release (A). Then **IceRom:** merge it, and the sign-in text (D). Then **theme thread:** convert again | both packs convert from IceRom's commit with `AHEAD` removed and every value equal; the comparison, on both screen sets |
| IceRom: default, Aurora, Phosphor, Cabinet, Ember, Neon, Carbon | 4 errors each: the light status colours | **IceRom:** stock status colours (B). Then **theme thread:** convert all seven again | 0 errors as submitted; the comparison |
| IceRom: Handheld | the same 4 errors, lower values | **IceRom:** Handheld's own light colours (C). Then **theme thread:** convert again | 0 errors as submitted, muted text at 4.5:1 and the focus ring at 3:1 on every ground; the comparison |
| IceFin: Plaza | 5 contrast and 16 loudness errors | **IceFin:** colours (E) and music (F). Then **theme thread:** convert again | 0 errors as submitted, audio included; the comparison |
| IceFin: Almanac | 2 loudness errors; 4 contrast pairs the checker can't see | **IceFin:** colours (E2) and music (F). Then **theme thread:** convert again | 0 errors as submitted, audio included, and the four pairs in E2 measured again; the comparison |
| IceBreaker: default | 4 contrast errors | **IceBreaker:** colours (G), after its v3.5.0 merge. Then **theme thread:** convert again | 0 errors as submitted; the comparison on desktop and Android |

The owner also sees the new colours of B, C, E and G before they ship (last section). After every new conversion, `npm test` compares the pack with the app's values at the new commit.

**Signal is closest:** it needs only the screen comparison.

IceRom's packs also give a `font-files` warning for "Twemoji Country Flags", which IceRom supplies itself, and Cabinet one for Impact, which stays unshipped as in IceRom today. Neither holds a pack back.

## IceRom

**A. Classic screens, both high-contrast themes** (exchange row 20). Body text disappears in one mode of each. The fix is written and waits for the owner. The packs already carry its values, so afterwards they are converted again from IceRom's commit, and `AHEAD` in `src/convert/cli.ts` goes.

**B. Stock status colours in light mode** (row 4). One change fixes seven packs. Lowest contrast on any ground across the seven, and the lightest shade of the same hue found that passes on all of them, with a little to spare:

| Colour | Today | Lowest | Would pass | Lowest then |
| --- | --- | --- | --- | --- |
| Success | `#15a34a` | 2.70 | `#0f7736` | 4.63 |
| Warning | `#ca8a04` | 2.40 | `#8a5e03` | 4.66 |
| Error | `#dc2626` | 3.95 | `#c92020` | 4.63 |
| Info | `#2563eb` | 4.23 | `#1a5bea` | 4.61 |

Phosphor's surface sets the limit. These are a starting point, not a design. Signal's own set would pass too, but its hues are chosen for colour blindness.

**C. Handheld's light mode** (row 19, agreed). Its page is a mid green, so it needs its own colours:

- **Status colours**, 1.59 to 2.80 today. By the same method: success `#0b5828`, warning `#674602`, error `#971818`, info `#1043b2`.
- **Focus ring**, 2.98 on its panels, needs 3.
- **Muted text**, 4.09, needs 4.5. The checker doesn't test muted text, so this one is a promise to keep, not an error it reports.

**D. Sign-in text** (row 18). IceRom fixes it as white at 75%, 45% and 25%. On the high-contrast themes' black card that is 11.45, 4.41 and 2.02:1. The checker can't see it, because no pack controls it. It doesn't stop submission, but it does limit what the two themes may claim.

## IceFin Player

**E. Plaza's colours** (row 10), focus ring first, because it affects everyone on a remote or gamepad:

| Pair | Today | Needs |
| --- | --- | --- |
| Focus ring on background / surface, light | 1.83 / 2.16 | 3 |
| White on the accent, light | 2.16 | 4.5 |
| Error on surface, light / dark | 3.86 / 3.59 | 4.5 |
| Secondary text on surface, light (not tested by the checker) | 3.90 | 4.5 |
| Strong accent on surface, light / dark (not tested by the checker) | 3.53 / 3.92 | 4.5 |

**E2. Almanac's colours** (row 22). The checker passes it, since these pairs are in its stylesheet and not in shared roles:

| Pair | Place | Today, light / dark | Needs |
| --- | --- | --- | --- |
| White on the "now" colour `#ff5a3c` | `themes/almanac/styles.css` line 241 | 3.10 / 3.10 | 4.5; its own dark text `#0a1a33` would give 5.61 |
| Lyrics not yet sung | line 203 | 4.06 / 4.14 | 4.5; a strength of 0.5 instead of 0.45 would give 4.71 / 4.88 |
| Second line of a song already played | lines 213 and 214 | 2.88 / 3.11 | 4.5 |
| Now line and recording dot on `live` | lines 410 and 411 | 2.68 / 4.20 | 3 |

**F. Almanac's and Plaza's music** (rows 10 and 22). Almanac's start piece is −11.7 LUFS and its goodbye −14.1; its background piece passes. For Plaza, 13 of 14 pieces are −10.5 to −14.0 LUFS, and three also peak above −1 dBTP. IceFin renders them again at −16 LUFS and −1 dBTP. Its default volume changes only together with that, after every theme's music is measured.

**The named-colours patches.** `patches/icefin-player/` has one each for Plaza and Almanac. They have to be in IceFin before a pack can change all of those themes' colours. The default looks don't need them.

**Before Tide and Media Center are converted** (row 14): the time-of-day palette switches off while a pack is active, and the native backdrop takes the pack's colours.

## IceBreaker

**G. The default look's colours** (row 16), white on the accent first, since it is the text on every filled button:

| Pair | Today | Needs |
| --- | --- | --- |
| White on the accent, dark | 2.05 | 4.5 |
| Info on surface, dark | 3.78 | 4.5 |
| Success on surface, light | 3.74 | 4.5 |
| Destructive on surface, light | 3.85 | 4.5 |
| Faint text on surface, dark / light (not tested by the checker) | 3.90 / 3.75 | 4.5 |
| Accent as text on surface, light (not tested by the checker) | 4.45 | 4.5 |

White is hard-coded in many places, so it goes with the G14 work after the v3.5.0 merge. `icebreaker-client#8` is meant to fix the accent as text, and adds colours the pack then has to carry.

## On screen

Every pack was compared by values, against the app's source. No one has yet seen one drawn. That needs, in this order:

The recipe and the tools for Signal and Plaza are ready: `docs/themes/screen-comparison.md`.

1. **Receiver thread and the apps:** the web receiver for IceRom and Plaza, the Compose receiver for IceBreaker, and a test build of each app that uses it.
2. **Coordinating session:** a slot for one lab guest per app.
3. **Theme thread:** each app's main screens side by side, app theme against pack, in both modes. It's done when the pictures match, or each difference is a row in `docs/exchange/LOG.md`. For IceRom also sign-in in light mode and the classic screens; for IceBreaker a picked accent, and Android, where the computed colours may round differently.

Signal and Plaza are good first ones: Signal needs nothing else, and Plaza uses the most of the format.

## For the owner

1. **IceRom's high-contrast fix (A):** release it now as a small fix version, or let it wait. Already asked by the coordinating session.
2. **The new colours (B, C, E, G):** these change how the apps look today, slightly for IceRom's status colours, more for Plaza's focus ring and IceBreaker's buttons. They are best judged from before and after pictures, once R1 has proposals.
