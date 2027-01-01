# Slots, sounds, music, fonts and haptics

_Spec 0.2 draft · reference · status: started_

**Defined by:** `slots`, `sounds`, `haptics`, `fonts` in [`theme.schema.json`](../../../spec/schema/theme.schema.json); `slots` and `soundEvents` in [`vocabulary.json`](../../../spec/vocabulary.json); `sound` and `archive` in the [policy](../../../policy/icetheme-policy.json) · **Guide:** [Slots and sounds](../guide.md#slots-and-sounds) · **Layer:** 4 of 5

A **slot** is a named place for an asset. The manifest maps slot ids to files under `assets/`.

## Image, font and music slots

| Slot | Kind | Formats | Falls back to |
| --- | --- | --- | --- |
| `brand.logo` | image | svg, png, webp | the app's own logo, which always stays unless the pack supplies one |
| `brand.mark` | image | svg, png, webp | `brand.logo` |
| `brand.icon` | image, square | svg, or png of at least 512×512 | the app's own icon (0.2) |
| `brand.icon.touch` | image, square, opaque | svg, or png of at least 180×180 | `brand.icon` drawn on `color.background`, inset by an eighth (0.2) |
| `background.app` | image | svg, png, webp, jpg | `color.background`, or the app's neutral art in the pack's colours |
| `background.signin` | image | svg, png, webp, jpg | `background.app` |
| `background.signin.still` | image | svg, png, webp, jpg | `background.signin`; used wherever the picture in `background.signin` may not move, also by an app whose profile doesn't list it |
| `cover.missing` | image list (≤8) | svg, png, webp | the app's neutral art in the pack's colours, or its own |
| `cover.unmatched` | image list (≤8) | svg, png, webp | `cover.missing` |
| `wallpaper` | image | png, webp, jpg | never applied without the user |
| `font.files` | font list | woff2, ttf, otf | the rest of the `fontFamily` list, then the app's own font (receiver standard R5) |
| `music.ambient` | audio | ogg, opus, mp3 | the app's own music, where it has some |
| `music.menu` | audio | ogg, opus, mp3 | `music.ambient` |

Apps add their own as `app.<app>.<name>` (`app.icerom.isotype`), declared in their profile. An animated SVG in `background.signin` needs `background.signin.still`.

**Empty slots (0.2, owner, 24 December).** When a pack leaves a slot empty, the receiver follows the slot's fallback slot first. Next comes the app's **neutral art in the pack's colours**, for sign-in art and placeholder covers where the app profile lists the slot in `neutralArt`. Only then does it use the app's own art. That way a pack's colours don't end up around the app's brand art.

- **An empty `background.app`** falls to `color.background`, then neutral art, never to the app's brand art.
- **The app's logo always stays** unless the pack supplies one.

**Icons (0.2).** `brand.icon` is one square picture; the receiver makes every size the app uses from it (receiver standard §7). `brand.icon.touch` is for home screens that fill transparent parts themselves, so make it opaque and draw to the edges; the system rounds the corners. An app already installed on a home screen or desktop keeps the icon it was installed with until the system refreshes it.

The fit report lists each empty slot the profile uses, with what it got. The pack's own fallback slot, the app's logo or icon, `color.background` or neutral art are information (`applied` with `how`), so a pack can still be `clean`. The app's own brand art is `adapted`.

## Fonts

`fonts` lists `{family, src, weight?, style?, license?}`, at most 16. `weight` is a number or a variable-font range (`"100 900"`). The compiler converts each file to each receiver's format and writes one asset per receiver (`fonts[].files.web|qml|compose`). Fonts come only from the pack; CSS `@font-face` may name only the pack's own `font.files`.

## Sound events

`sounds` maps an event to an audio file. The 16 shared events: `navigate`, `focus`, `boundary`, `select`, `back`, `open`, `close`, `toggle`, `favorite`, `unfavorite`, `error`, `download.start`, `download.complete`, `download.cancel`, `launch`, `volume.preview`. Apps add `app.<app>.sound.<event>`.

Limits (policy `sound`, EBU R 128): integrated loudness ≤ −16 LUFS, true peak ≤ −1 dBTP, events ≤ 3 s, music ≤ 600 s. Receivers also apply the user's volume. A sound or a piece of music the pack leaves out, or a receiver declines, keeps the app's own: a pack never silences an app by saying nothing. On the web the app's own player plays them (0.2, receiver standard §7).

## Haptics

`haptics` maps a sound event to a cue: `none`, `tick`, `click`, `double-click`, `heavy-click`, `buzz`. Optional family; receivers without haptics decline it.

## File limits

Per policy `archive.maxFileBytes`: images 4 MiB, audio 8 MiB, fonts 2 MiB. Every SVG passes the SVG sanitizer (rule `sanitize-svg`).

## Checker rules and families

`schema`, `archive`, `sanitize-svg`, `loudness`. Families: `image-slots`, `backgrounds`, `fonts`, `sounds`, `music`, `haptics`.

## Conformance

| Sample | Shows |
| --- | --- |
| `full` | `brand.logo`, `cover.missing` list, haptics for `select` and `back` |
| `hostile/svg-script`, `hostile/svg-onload`, and the `svg-*` cases in `spec/conformance/sanitize/` | Unsafe SVG refused |
| `hostile/remote-asset`, `hostile/path-traversal` | An asset outside the pack refused |

## Open

- `loudness` has no sample until the Phase 2 checker can measure audio.
- A sound for the `back` event is allowed (the command itself stays untouched); whether packs may also silence a built-in `back` sound with a silent file is for the owner's review of spec 0.1.

---

_Licence: CC BY 4.0._
