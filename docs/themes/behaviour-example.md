# The behaviour example, and what was hard to write

_Theme thread · 31 December 2026 · on main at 7517be0 · for the freeze of spec 0.2_

`spec/samples/behaviour` is a small pack with the parts no theme uses yet: effects with fallbacks, scripted actions and an app's own modifier. It is an example for the spec's tests, tagged `example`, and never offered to users. `test/behaviour.test.ts` compiles it and compares the fit reports of all three receivers, trusted and untrusted, with results worked out by hand from the receiver standard. **They all agree.** So the fallback rules hold. What follows is about writing such a pack.

`spec/samples/full` already had one effect and two actions. It stays as it is: it is the reference for a 0.1 pack, and a token parameter would make it 0.2.

**Seen** means tried with a changed copy of the example. **Read** means the documents don't say.

> **Since then (31 December):** points 1 to 4, 15, 17 and 19 are fixed in the checker and the fit report. Points 5, 11 to 14, 16 and 18 are in [`docs/REFINEMENTS.md`](../REFINEMENTS.md). Points 6 to 10 wait for the first app that uses these parts, which are provisional in 0.2. The list below is as it was found.

## Wrong results without a word

1. **An animation's colours and timing are fixed at the default mode's values.** With `{color.accent}` in a keyframe, light mode plays the dark accent. A duration set for light is ignored too. An effect's parameters do follow the mode, so the two disagree. *Seen. No theme is affected: Glacier's two animations use no colours, and its durations are the same in every mode.*
2. **An effect's strength can't change by mode.** A light-mode value reaches the variant, but the effect's `intensity` keeps the default mode's, and so do repeated parameters. Which one a receiver should draw isn't said. *Seen.*
3. **An effect that exists only in another mode disappears**, with no finding. An animation that exists only there is refused as "Infinity flashes in one second". *Seen.*
4. **An action the app can't carry out counts as applied.** The fit report checks only `target` and `region`. A screen or state the app doesn't have, a sound event it never plays, a music slot it doesn't use or a misspelt one all pass, even in a submitted pack. *Seen.*
5. **Names and strengths of effects aren't checked.** `glas`, a parameter `blurr` and a strength of 7 (the reference says 0 to 1) pass in a submitted pack. *Seen.*

## Not defined

6. **Which effects exist, and what they take.** No list of effects, parameters, units or ranges. I took the names from the example receivers and invented `blur`, `tint`, `edge`, `distance` and `period`. *Read.*
7. **Where and when an effect shows.** An animation has a `trigger`; an effect has neither trigger nor place. Its fallback animation inherits the question: on what does it play, when, and how often if three effects end at it, as they do here for an untrusted pack? *Read.*
8. **Whether steps run together or one after another.** The 5-second limit adds up waits and animations but not sounds, which suggests one after another. The welcome action wants sound, music and movement together. *Read.*
9. **What `play-music` and `hold-music` do over time.** Whether it loops, what it replaces, when it stops, whether "hold" means pause, and what starts it again. *Read.*
10. **Whether a step's sound comes on top of the app's own.** `play-sound: open` on `screen.open`, in an app that already plays `open` there. *Read.*

## Awkward

11. **Trust is hard to write for.** `--trust` decides whether a submitted pack compiles, but a user who adds that pack gets it as untrusted, with every effect at its fallback and no actions. Nothing tells the author that this is what most users see. The CLI's fit report shows it only with `--trust untrusted`. *Seen.* **Settled, 31 Dec:** `icetheme compile` says what users get without trust, and a submitted pack compiles at every trust level, with a warning of rule `trust`.
12. **A default context can't be empty.** It needs a file, so authors fill it. `full` lists its base set again, which puts the base's values back over light mode's: a light-mode duration is lost there. The example uses a file with one value instead. *Seen.*
13. **One app's modifier looks like a fault in every other app.** IceFin's and IceBreaker's reports say "adapted: always covers" for `app.icerom.shelf`, so the pack needs review there. Another app's tokens are rightly left out. A modifier of an app that doesn't exist passes. *Seen.*
14. **Music takes no WAV, though sounds do**, so a made tone needs an encoder. `ogg` doesn't say which codec. *Seen; the codec: read.*
15. **`cost` is optional in the schema, but a submitted effect without it is refused.** An effect marked `light` with a blur of 24 passes. *Seen.*
16. **A length can't be written into a parameter**, only a bare number or a token, so `blur: 24` has no unit. *Seen.*
17. **One wrong value gives about 20 schema errors.** The one that helps is in the middle; the first says `motion` lacks a `$value`. *Seen.*
18. **Nothing in the format marks an example.** `tags` is free text, so a gallery has to know the word. *Read.*
19. **Without ffmpeg, a submitted pack with music fails** on `loudness`, the same rule as music that is too loud. So the sample's `expect.json` judges it as a draft; with ffmpeg it passes as submitted too. *Seen.*

## No app uses these parts

The three real profiles declare no effects, animations or scripted actions, and list no regions, states or hooks. In each of them this pack keeps its colours, and every effect, animation and action is declined. `home.shelf` is an invented name. The rules agree with each other, but no app has tried them.

## The theme thread's view

- **Before the freeze:** 1 and 4, since they give a wrong picture or a wrong report, and 7 to 9, since each receiver would answer them differently.
- **Cheap later:** 3, 5, 11 to 13, 15, 17 and 19 are mostly the checker's and the fit report's work, without changing what a pack may hold. A stricter checker would still refuse packs that pass today.
- **If time is short:** freeze the fallback rules and mark effects and scripted actions as provisional in 0.2, until one app uses them. No theme loses anything.
