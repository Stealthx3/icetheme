# IceTheme guide

_Spec 0.2 draft · guide · every section started, none finished_

This guide is for two readers: **pack creators**, who write theme packs, and **receiver authors**, who build the libraries apps use to load them. Each section matches one spec item; the exact fields are on its [reference page](reference/), and the index is [`README.md`](README.md). Sections grow as the receivers (Phase 4) land; the compiler's commands are in [docs/compiler](../compiler/README.md).

## Contents

[Manifest](#manifest) · [Tokens and roles](#tokens-and-roles) · [Contexts](#contexts) · [Motion](#motion) · [Slots and sounds](#slots-and-sounds) · [Options and layout presets](#options-and-layout-presets) · [Scripted actions](#scripted-actions) · [Extensions](#extensions) · [Layout preview](#layout-preview) · [Compiled pack](#compiled-pack) · [Fit report](#fit-report) · [App profiles](#app-profiles) · [Policy and trust](#policy-and-trust) · [Checker rules](#checker-rules) · [Capability registry](#capability-registry) · [Receiver standard](#receiver-standard) · [Conformance](#conformance)

---

## Manifest

**For pack creators.** Start with the smallest pack that works, then add. A pack needs a `theme.json`, one token file and, before you submit it, a layout preview:

```
my-pack/
├── theme.json
├── tokens/base.tokens.json
└── preview/layout.svg
```

```json
{
  "spec": "0.2.0",
  "id": "my-pack",
  "name": "My pack",
  "version": "1.0.0",
  "author": { "name": "Your name or handle" },
  "license": "CC-BY-4.0",
  "targets": { "receivers": ["web", "qml", "compose"] },
  "preview": { "layout": "preview/layout.svg" }
}
```

Keep every path lower case and inside the pack. Pick a licence that covers your assets too. Don't look for a trust setting: an administrator decides that, after seeing your compiled pack.

**For receiver authors.** You never read `theme.json`; the compiler copies what you need into the compiled pack's `pack` block.

Reference: [manifest](reference/manifest.md).

## Tokens and roles

**For pack creators.** Set the three required roles and let the rest fall back:

```json
{
  "color": {
    "$type": "color",
    "background": { "$value": { "colorSpace": "srgb", "components": [0.06, 0.08, 0.11], "hex": "#0f141c" } },
    "text": { "$root": { "$value": { "colorSpace": "srgb", "components": [0.91, 0.93, 0.96], "hex": "#e7edf4" } } },
    "accent": { "$root": { "$value": { "colorSpace": "srgb", "components": [0.37, 0.66, 0.95], "hex": "#5ea8f2" } } }
  }
}
```

`color.text` and `color.accent` have sub-roles (`color.text.muted`, `color.accent.hover`, …), so their own value goes in `$root`. Every other role is filled from these three (muted text is your text at 72% alpha, the focus colour copies the accent, and so on; see `spec/roles.json`). Set a role yourself when its fallback isn't what you want. Check contrast early: a draft only warns, but a submitted pack must reach 4.5:1 for text and 3:1 for the focus ring.

**If you ship a font,** an app may draw your colours and sizes before it has checked your pack, and your font only after that. So at each start its text can break its lines elsewhere once, and what stands below moves with it. To soften that:

- name a common font of nearly the same width right after your own (`["Your Font", "Arial", "sans-serif"]`): it stands in until yours is there;
- always give size and line height with your `typography` tokens: they hold from the first draw;
- keep the font files small, by leaving out the letters nobody needs.

Values for one app only go under `app.<app>.` and may reference shared roles; shared roles may never reference them.

**For receiver authors.** By the time a pack reaches you, every role has a value in every variant. Map roles to your platform through the app profile, not in receiver code.

Reference: [tokens and roles](reference/tokens-and-roles.md).

## Contexts

**For pack creators.** To offer light and dark, put the shared values in a base file, the differences in `dark.tokens.json` and `light.tokens.json`, and name them in a resolver:

```json
{
  "version": "2025.10",
  "sets": { "base": { "sources": [ { "$ref": "tokens/base.tokens.json" } ] } },
  "modifiers": {
    "scheme": { "contexts": { "dark": [ { "$ref": "tokens/dark.tokens.json" } ], "light": [ { "$ref": "tokens/light.tokens.json" } ] }, "default": "dark" }
  },
  "resolutionOrder": [ { "$ref": "#/sets/base" }, { "$ref": "#/modifiers/scheme" } ]
}
```

Save it as `pack.resolver.json` and set `"resolver": "pack.resolver.json"` in the manifest. Presets (`high-contrast`, `oled`) work the same way under `preset`. Each modifier multiplies the compiled variants; stay under 64.

**For receiver authors.** Pick the variant whose key matches the active contexts, falling back to each modifier's default. Never merge token files yourself.

Reference: [contexts](reference/contexts.md).

## Motion

**For pack creators.** Durations and the standard easing are roles; set them to change the app's pace. For a keyframe animation, add `org.icesuite.animation` to a `transition` token, and always say what happens under reduced motion:

```json
"card-rise": {
  "$type": "transition",
  "$value": { "duration": "{motion.duration.medium}", "delay": { "value": 0, "unit": "ms" }, "timingFunction": "{motion.easing.standard}" },
  "$extensions": { "org.icesuite.animation": {
    "keyframes": [ { "offset": 0, "opacity": 0, "translateY": { "value": 8, "unit": "px" } }, { "offset": 1, "opacity": 1, "translateY": { "value": 0, "unit": "px" } } ],
    "reduced": "{motion.animation.fade-in}", "cost": "light", "trigger": "card.appear" } }
}
```

Mark anything that animates blur or shadows `heavy`. Never flash more than three times a second. The jumps in and out count, so a fade is one flash and three quick pulses in a row are four. Animations on the same hook add up: four fades at once, of opacity, scale, colour and brightness, make four, and none of them plays. In one animation they count as one. A pack has at most 64 animations. One that moves further than 32 pixels, or grows by more than a tenth, has to be over within a second, its delay included, and its last picture (`fill`) may not be held that far out: a card on its way mustn't keep Back covered. Turning and growing are about the element's centre, and how far it moves is neither turned nor scaled. **Write animations here, as data,** and not in extension CSS: every app can count and reduce them here, and once an administrator trusts your pack, nobody has to be asked ([extensions](#extensions)). Until then each person is asked before your animations play, so make sure the pack works without them. Avoid large areas of strong stripes, still ones too: they can trigger seizures as well, more so when they move, and no check looks for them. Epilepsy Action names 5 to 8 pairs of stripes or more as the riskier range on screens. Engine effects (`glass`, `crt`, …) need a trusted pack and always name a fallback.

**For receiver authors.** Play animations with your platform's animation API from the compiled `animations` block. Under the system's reduced-motion setting, play `reduced` instead; in low-power mode, also replace `heavy` ones (rule R6). Count each animation's flashes at load and never play one that is too fast. Count those of one hook together, and don't let a held key turn a fade into a strobe. On Back and the other reserved commands an animation lasts a second at most and is never held (rule R8), so those need a focus mark of the app's own. Elements inside each other aren't counted together: if your app plays animations on both, count them together or play only one. An untrusted pack's wait for a yes to `animations` (rule R7). If your app plays no animations of a pack, leave `animations` out of your declaration: you conform without them.

Reference: [motion](reference/motion.md).

## Slots and sounds

**For pack creators.** Put assets under `assets/` and name them by slot:

```json
"slots": { "brand.logo": "assets/brand/logo.svg", "cover.missing": ["assets/covers/a.svg", "assets/covers/b.svg"] },
"sounds": { "select": "assets/sounds/select.ogg", "back": "assets/sounds/back.ogg" }
```

Keep sounds short (≤3 s) and normalised to −16 LUFS. SVGs must pass the SVG sanitizer: only the elements and attributes the policy lists, so no scripts, no event attributes, no pictures inside, and links only to `#id`. Animations inside one may flash at most three times a second. Those of an element, of the groups around it and of what it draws count together, and every half turn counts as one change. Times and angles must be plain numbers (no `var()` or `calc()`). A `transition` isn't allowed, since it would run each time the app changes the picture's size. Many ready-made loading spinners use `begin="0;x.end+.25s"`, which starts one animation after another; that is refused, so give each a plain `begin` and `repeatCount="indefinite"`. PNG and WebP pictures must be still ones, and GIF and AVIF aren't accepted. Export them as plain or optimised SVG: what an editor adds for itself (`<metadata>`, `inkscape:` or `c2pa:` names) is refused, and so is a background blur from Figma, which it writes as `<foreignObject>`. If your sign-in background animates, add `background.signin.still`. Where a picture may not move, apps show it as if its animations weren't there, so **draw it complete without its animations:** one that starts at `opacity="0"` and fades in would be blank. `icetheme check` warns where that is plain (`still-picture`), and it can't see every case, so look at it once under reduced motion. Besides everyone who hasn't said yes, people with reduced motion on or a device in low-power mode see it that way, and so does everyone where it stands on a button such as Back.

What you leave out isn't a hole. For backgrounds, sign-in art and placeholder covers, an app that can draws neutral art in your colours. The app's own logo stays unless you ship `brand.logo`.

**For receiver authors.** Verify each asset's hash before use. A slot your app doesn't use is declined, not an error. Play sounds at the user's volume. For an empty art slot:

1. Follow the slot's fallback slot.
2. Use your neutral art in the pack's colours, if your profile lists the slot in `neutralArt`.
3. Use your own art.

Never replace your logo unless the pack supplies one.

Reference: [slots and sounds](reference/slots-and-sounds.md).

## Options and layout presets

**For pack creators.** Options change how components look without code: `"options": { "card.shape": "portrait", "focus.effect": "glow" }`. A layout preset arranges the main screen: `"layout": { "preset": "shelf", "parameters": { "rows.visible": 3 } }`, with `byApp` when one app should differ. Offer users a choice with `preferences` (light or dark, density). Whatever you choose, the back command stays on screen.

**For receiver authors.** Show each option value your app's profile lists; adapt the rest to the nearest you have and report it.

Reference: [options and layout presets](reference/options-and-layout.md).

## Scripted actions

**For pack creators.** Actions are for trusted packs: small step lists on app triggers, such as a sound and an animation when the home screen opens. You can play animations, sounds and music, set a state, move focus, show or hide a region and wait. You can't load data, control playback, reach the network or touch reserved commands. Name only screens and regions the app's profile declares.

**For receiver authors.** Write one interpreter that knows the nine steps and nothing else. Check targets at run time, stop an action that runs past 5 s, and decline all actions from untrusted packs.

Reference: [scripted actions](reference/scripted-actions.md).

## Extensions

**For pack creators.** When tokens and options can't say it, extension CSS can, for web apps: style through the `--ice-` variables, keep `url()` inside your pack, and don't `@import`. Expect CSS that depends on an app's class names to break when the app changes. QML extensions are for apps' own built-in packs.

Until an administrator trusts your pack, each person is asked before your sheet is used, so make sure the pack works without it. A sheet with animations needs a second yes, at every trust level, because nobody can check how fast it flashes:

- **Put animations into a sheet of their own,** listed last in `extensions.web`. Otherwise all your other rules wait with them.
- **Name your `@keyframes` `pack-<id>__<name>`,** with your pack's id and every dot in it as `_`. A plain `spin` would replace the app's own.
- **Anything that plainly flashes more than three times a second is refused.** The checker tells you the number it counted.
- **For reduced motion** write `animation: none`, not a very short duration.
- **Keep transitions to a second or less,** and write the time out or take it from `var()`. A delay counts too. A longer one needs the second yes too, since it could flash on its way, and so does a time worked out with `calc()`. That also holds for times in your own variables (`--my-time`), and for maths with a variable there: write `calc(var(--gap) * 2)` where you use it, not into another variable. If one of your pack's own `duration` or `transition` tokens is longer than a second, so is every variable as far as the check knows, and then a `var()` in a transition or in your own variables needs the second yes.
- **Converted from IceRom (`extraCss`)?** IceRom puts that file inside a rule of its own, where `@keyframes` do nothing. In a pack it stands alone, so `@keyframes` that never worked start to work, and the sheet then needs the second yes. Take out what you don't want, and check that your rules still win, since the selectors are weaker now.

**For receiver authors.** Sanitize extension CSS again at load time with the policy for the pack's trust level, load it after your own styles, and check the reserved commands in the same step and after every change of the page (R8). If a sheet broke one, take out all of the pack's sheets and tell the app. Name the sheets that wait for a yes in your fit report, take the answers from the app, and never ask or store one yourself (R7).

**For app authors.** The receiver tells you what waits, and you ask. What you have to say, and what you have to do with the answers, is in the receiver standard (R7). In short:

- **Ask about `style-sheet`, `motion` and `animations` separately,** each only if something waits for it, when someone picks the theme and never in the middle of something else. Start from no, and don't ask again after a no. One dialog may hold all the questions, if each has its own choice and none is chosen beforehand.
- **Answers belong to a person** and to one version of a theme. Pass them on before the first draw, and again when another person takes over. Drop all answers for a theme when trust in it is withdrawn. The receiver forgets its own copy then, and all of them when another person takes over.
- **Show one question, not a report and a question.** The fit report of an untrusted theme with animations says `needs-review`, but that is for its author and the administrator.
- **With two receivers, ask once** for both, and pass the same answers to each. `animations` counts in both; the other two only where style sheets are used. What neither named when you asked has no yes yet.
- **Never offer "try it for ten seconds".** A seizure can come faster than that.
- **For a style sheet with animations, the key that turns it off must work whatever the theme does,** so handle it yourself and don't rely on a button that is drawn. Choose one that works with one hand, since the other covers an eye. Show it again in the theme settings. For `animations` alone, a visible control that says what it does is enough.
- **Always have a way to switch style sheets off,** on every kind of input your app supports, also for themes that an administrator trusts. A sheet can hide or disguise Back in ways that no check finds. On the web, use a small "Theme off" control that no sheet can reach; R8 says how to build it. For full screen, fill the screen with the whole page and lay your element over it, so the control stays in reach. Without one, tell people about the other way before the first sheet is used.
- **Mark your Back, Home, menu, quit, power and accessibility controls** with `data-ice-command`. Without a mark, the receiver uses no style sheets.
- **Store it when style sheets go off,** because one broke a command, the receiver's check failed or someone used the way out. Keep that for each person and theme, apart from the answers, and pass it on before the first draw. While it is off, nothing of the theme moves either. Lift it only when the person asks, with a command that names what comes back: "Turn this theme's styles and animations back on", or only one of the two.
- **On a phone,** keep wide content from shrinking the page, or the control gets tiny with it: `minimum-scale=1` in the viewport, or `overflow-x: clip` on `html` and `body`. Nobody has tried this on a real phone yet.
- **Never call a theme safe for people with photosensitive epilepsy** because it passed the checks.
- **A yes doesn't make your app accessible.** WCAG 2.3.1 has no exception for content that somebody agreed to.

**An example for `motion`.** "Leave them off" has the focus, and closing the question means the same.

> **This theme has animations that we couldn't check**
>
> Parts of <app> may flash or flicker, and nobody could check how fast. Flashing can cause seizures, also in people with no prior history of epilepsy. This also concerns anyone else who can see this screen.
>
> Stopping it may come too late, so leave it off if you aren't sure. The theme works without this style sheet.
>
> **If it flashes:** cover one eye with your hand and look away. Don't just close your eyes. Then press **<key>** or **<controller button>** to turn the animations off. You don't need to look at the screen for that.
>
> **[Leave them off]** · [Turn them on]

**An example for `animations`,** where all were counted as slow. Name the highest count if there is one.

> **Play this theme's animations?**
>
> They come from the theme's author, <author>, and no administrator has trusted this theme. That includes pictures that move. We counted no fast flashes, but a count can't see everything. Flashing can cause seizures, also in people with no prior history of epilepsy.
>
> The theme works without them, and its pictures then stand still. You can turn them off at any time with **Theme animations off** in <place>.
>
> **[Leave them off]** · [Play them]

**An example for `style-sheet`.**

> **This theme wants to change more than colours and pictures**
>
> It brings a style sheet from its author, <author>. No administrator has trusted this theme. The style sheet can hide, move or cover parts of <app>, or make one button look like another. It may also flash, and flashing can cause seizures. It can't run programs or load anything from the internet.
>
> The theme works without it. You can turn it off at any time under **<place>**, or with **<key>** or **<controller button>**.
>
> **[Leave it out]** · [Use it]

In an app that several people share, add for someone with administrator rights: "You have administrator rights here. If a button is disguised, a wrong click from you can affect everyone."

**These are examples. No one with medical training has read them,** and whoever makes an app is responsible for its own wording. What they say rests on:

| Sentence | Source |
| --- | --- |
| Flashing can cause seizures | [W3C, Understanding 2.3.1](https://www.w3.org/WAI/WCAG22/Understanding/three-flashes-or-below-threshold.html), [Epilepsy Society](https://epilepsysociety.org.uk/node/3176), [Epilepsy Action](https://epilepsy.org.uk/?p=1833), [FAQ in Epilepsy & Behavior Reports, 2025](https://pmc.ncbi.nlm.nih.gov/articles/PMC11995705) |
| Also in people with no prior history of epilepsy | [Tychsen and Thio, 2020](https://pmc.ncbi.nlm.nih.gov/articles/PMC7023866), on the children treated after a television broadcast in 1997. We know of it from this one review |
| Stopping it may come too late | W3C: turning a flash off is no option, since a seizure can come faster than a person reacts |
| Cover one eye, look away, don't just close your eyes | Epilepsy Society, Epilepsy Action, the FAQ |

Reference: [extensions](reference/extensions.md).

## Layout preview

**For pack creators.** Every submitted pack needs `preview/layout.svg`: your main screen in your own colours, with plain shapes for covers, logos and text. Give it a `viewBox` (at least 320 × 180, 16:9 if you can), a `<title>` and a `<desc>`; convert text to paths; no images, no animation; keep it under 256 KiB. `icetheme preview` draws a first version to start from.

**For receiver authors.** Show the preview beside the fit report before the user confirms a pack, and in your pack list.

Reference: [layout preview](reference/layout-preview.md).

## Compiled pack

**For pack creators.** `icetheme compile` turns your pack into the one file apps load. Its hash changes whenever anything in the pack changes, so an administrator who trusted the old pack must trust the new one again. Compiling it with another version of `icetheme` changes the hash too.

**For receiver authors.** This is the only thing you load. Validate it, recompute the hash, check asset hashes, pick the variant, apply your overlay. Never resolve a reference.

Reference: [compiled pack](reference/compiled-pack.md).

## Fit report

**For pack creators.** The fit report tells you, per app, what will be applied, adapted or declined. Aim for `clean` in the apps you target. `icetheme fit` writes one per receiver and app profile, and `icetheme check` lists every rule's findings. With a profile, the report also says:

- which roles the app really draws;
- how the app picks each of your contexts: your light scheme, say, is used only if the app has a light mode;
- where your colours reach only partly;
- whether any role fails against a colour the app keeps fixed, as `findings`. Run `icetheme fit --state submitted` before you submit: those findings are errors then.

**For receiver authors.** Write a report before applying anything. Put every part you can't use in it with a reason. Confirm a pack without asking only when the outcome is `clean`.

Reference: [fit report](reference/fit-report.md).

## App profiles

**For pack creators.** You don't write profiles; apps do. A profile tells you which roles, slots, options and presets an app shows.

**For receiver authors and app teams.** Describe your app as data:

- map each role to your variables, taking one part of a composite (`{"name": "--size-md", "part": "fontSize"}`) or writing a colour as channels (`{"name": "--accent-rgb", "format": "rgb-channels"}`) where your app needs it;
- list your app tokens with fallbacks, and derive what you need (palettes, scales) from roles;
- list your slots, sounds, options, presets, screens and regions.

Then say what the receiver can't guess:

- `contexts`: how you pick light or dark, contrast and input mode (your own switch, a system setting, fixed);
- `pins`: screens that always stay one way;
- `keepAppValues`: values you vary yourself;
- `fixedPairs`: places your own fixed colours meet a pack's;
- `partial`: places a pack only partly reaches.

Run `icetheme profile-check your-profile.json --catalog your-names.txt` in your CI, so a renamed variable fails the build instead of silently dropping a colour. If data can't express something, ask for a receiver feature rather than writing profile code.

Reference: [app profiles](reference/app-profiles.md).

## Policy and trust

**For pack creators.** Packs start untrusted. Untrusted packs get tokens, assets, options, layouts and sounds. Their animations, pictures that move and sanitized CSS come in for each person who agrees to them; until then the pictures stand still. Trusted packs (an administrator's decision, bound to the exact compiled pack) bring their animations and CSS without that question, except CSS that moves, and add engine effects, scripted actions and shaders. Built-in packs ship with an app.

**For receiver authors.** Read limits from `policy/icetheme-policy.json`; don't copy them into code. You may be stricter; declare it.

Reference: [policy and trust](reference/policy-and-trust.md).

## Checker rules

**For pack creators.** Every problem comes with a rule id and a fix hint. Drafts get warnings for contrast, loudness, motion marks and the preview; once you submit, those become errors. What needs more trust than your pack has stays a warning: it says what is left out for people who don't trust the pack, and the rest still loads. Among the rules that are new in 0.2:

- **`font-files`** always warns. Ship the fonts you name first, or put a generic family such as `system-ui` first: some apps can't load an installed font by name.
- **`contrast-app`** runs in `icetheme fit` with an app's profile. It checks your colours against the colours that app keeps fixed.
- **`still-picture`** always warns. Draw a picture that moves so that it is complete without its animations, or give its slot a still one.

**For receiver authors.** Report problems you find at load time with the same rule ids.

Reference: [checker rules](reference/checker-rules.md).

## Capability registry

**For pack creators.** The registry tells you what each app can show and what happens where it can't: a missing family falls back, never fails.

**For receiver authors.** Declare every family you support with its version. Implement every non-optional family expected of your receiver; for the rest, apply the registry's fallback and report it.

Reference: [capability registry](reference/capability-registry.md).

## Receiver standard

**For receiver authors.** Nine rules: compiled packs only; check before apply; ignore and report; one layer order; registry fallbacks; reduced motion; no pack code; reserved commands; all or nothing. Read [`spec/receiver-standard.md`](../../spec/receiver-standard.md) in full before you start; it is short and normative. What 0.2 adds:

- **Checking.** You needn't carry a schema validator. Your own structural check is enough, as long as it refuses the conformance suite's malformed packs. If you run where you can't hash (a page on plain http), let your host process check the pack and hand you the checked bytes, or carry your own SHA-256.
- **Serving a pack's files over HTTP.** Send each one with `Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; sandbox`, `X-Content-Type-Options: nosniff` and the type from the pack's list, with `; charset=utf-8` for style sheets and SVGs (R7). Don't serve a declined file at all, unless your page checks the files itself: then it needs every file, and gets a declined one as `application/octet-stream`. No test of the suite can see this, so check it yourself. Give your own page a policy as well, such as `img-src 'self' data:; font-src 'self'; style-src 'self'`. Add `blob:` to the first two if your page checks the files itself.
- **When trust changes,** tell the receiver at once (R9). It can't notice that by itself.
- **Fonts on the web.** The receiver ends a pack's font list with your own, which it reads on the root element before the first pack. If you set a font on another element, give the list in your profile (`ownFonts`, R5).
- **Your own animations, if you load extension CSS.** Never let the name of your `@keyframes` start with `pack-` or `ice-`. Write an animation that repeats whole in `animation`, with nothing in it from a variable. Never take an easing from a variable, in a transition either, and never set `animation-duration`, `-iteration-count` or `-direction` alone, except to end motion for reduced motion with a count of 1. A pack's style sheet can set your variables, and after a yes it can animate too (R7). The conformance suite can't check this part.
- **"Theme default."** Give every preference a pack can also set a "theme default" state, and make it the default. On upgrade, a stored value equal to your old default becomes "theme default"; anything else stays.
- **Platform settings.** Declare in `platformSettings` the system settings you read, and claim only what your platform documents (§5 lists what each does). Say `systemFonts: false` if you can't load an installed font by name.

**For pack creators.** The rules mean one pack can target every receiver safely: what an app can't show, it tells you about instead of failing.

Reference: [receiver standard](reference/receiver-standard.md).

## Conformance

**For pack creators.** The sample packs in `spec/samples/` are working examples: `minimal` is the smallest submitted pack, `full` uses most of what a trusted pack may (sounds and fonts are still to come). The `hostile/` ones show what the checker refuses, or warns about.

**For receiver authors.** Your receiver conforms when it follows the receiver standard and passes every case of the suite that applies to it. The suite covers only part of the standard so far ([here is what](reference/conformance.md#what-the-suite-covers)), so a pass doesn't replace reading it. Start with the core: write a small harness that speaks the protocol (one JSON request per line in, one response per line out: `hello`, `canonicalize`, `load`, `profile`, `colors` and, on the web, `lengths`). Then run `node scripts/conformance.mjs --harness "<your command>" --receiver <web, qml or compose>`. The core covers RFC 8785 number formatting, which is where implementations differ, and most of the reasons for which a compiled pack must be refused. Run `npm run validate` after any change to the spec files.

**For authors of a QML receiver.** Don't read a compiled pack with Qt's own JSON parser alone. It refuses a number too small for a double (`1e-400`), which must become 0, and it doesn't report a name that stands twice in one object, which must refuse the pack. Use a strict reader of your own; the suite's vectors and load cases test both.

Reference: [conformance](reference/conformance.md).

---

_Licence: this document is CC BY 4.0._
