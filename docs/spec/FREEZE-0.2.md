# Freezing IceTheme 0.2: your decision

_For the owner, 1 January 2027. This page is part of the change that freezes 0.2. That change goes in only after your yes, and once `main` is protected._

IceTheme 0.2 is the set of rules that says what a theme may hold and how each app draws it. Freezing it means that these rules no longer change under the people who build on them. A mistake can still be corrected, but openly and under a new number.

## The question

**Do we freeze 0.2? I recommend yes.** The apps come next, and each of them needs rules that hold still.

- **A yes means:** the rules, the safety limits and the tests get their numbers (0.2.0, 0.2.0 and 1.0.0), and an automatic check refuses a quiet change to them. Nothing is published, released or tagged by it.
- **A no means:** the first app is built against the draft, and we freeze after it. Mistakes are then cheaper to fix, but the other apps wait, or build on rules that may move.
- **The risk of a yes:** no app draws themes by these rules yet. The core for web apps exists and has shown us gaps, which are closed now. But [a good part has never been tried](#what-nobody-has-tried). Something will probably turn up there. The table under [What a mistake costs](#what-a-mistake-costs) shows what happens then.

## What is fixed from then on

- **What a theme may hold:** colours, fonts, sizes, pictures, sounds, music, animations, layout choices and style sheets, and the name of every setting.
- **The built form** of a theme that the apps read, and the report that says what an app can't show.
- **How an app has to act:** check a theme before using it, leave out what it doesn't know and say so, respect reduced motion, never run a theme's code, never lose the way back out, always offer a way to switch a theme's style sheets off, and ask before the two risky things described below.
- **The safety limits:** how large a file may be, what a picture or style sheet may contain, how fast something may flash.
- **The tests** that every app must pass.

## What can still change

- **At any time:** the list of apps, the themes themselves, the program that builds them, the web app, the guide and the examples.
- **With a correction (0.2.1):** unclear wording, and safety limits that are too loose or too strict.
- **With the next version (0.3):** everything new, and everything that should work differently. Apps that learn 0.3 go on reading 0.2 themes.
- **Two parts are marked as provisional:** visual effects and scripted actions. No app uses them yet, so 0.3 may change them without keeping the old behaviour.

## What you have already decided

On 31 December you answered that the app asks the person first. So there are two questions, and until someone says yes, the theme runs without the style sheet in question:

1. **A style sheet from a stranger.** It can't load anything from the internet or run a program. But it can hide or move parts of the app, or make one button look like another. A theme that an administrator trusts brings its style sheet without this question.
2. **Motion in a style sheet,** because it may flash, and fast flashing can cause seizures. This means every animation, and every slide or fade that takes more than a second.

A theme that changes counts as a new theme, so the app asks again. A yes can be taken back at any time. With reduced motion switched on, animations in style sheets stay off, whatever the answer was.

**What it costs:** an IceRom theme with everything in one style sheet loses all of it until someone says yes, if anything in it moves. None of our own themes has a style sheet today.

## Five choices we made for you

The first four follow from your answer, and the fifth from what a style sheet can do. You didn't say them yourself. A yes to the freeze includes them. **If you want one of them another way, say so before the freeze;** each is a small change now.

1. **Nobody can allow an animation that is plainly too fast,** you included. That is one that flashes more than three times a second and says so in plain numbers. It is refused without a question.
2. **The question about motion also comes for themes that you trust,** and you can't answer it for others. You had spoken of untrusted animations. We ask everywhere, because trust in an author says nothing about who can bear flashing.
3. **In an app that several people share, each person decides for their own view.** An administrator can switch either question off for the whole app. What it asks about then stays out for everyone.
4. **A moving picture whose speed we can't work out stays refused** until 0.3, without a question. No theme of ours has one.
5. **Every app that uses a theme's style sheets needs a way to switch them off** that no style sheet can hide or block, for every kind of input it supports, also with themes that you trust. On the web we recommend a small control that says "Theme off" and stays visible while a style sheet is in use. **You will see it over a game or a film that fills the screen, too.** An app that doesn't want that has two other ways: a way to switch off that no style sheet can block and that works there with every kind of input, or no style sheets while something fills the screen. Once used, the style sheets stay off until the person asks for them again. An app without such a way uses no style sheets.

## The limits we know of

**No app may call a theme safe for people with photosensitive epilepsy because it passed our checks.** The rules say so too. The check for flashing counts how often values change, not what the screen shows. These still get through:

- **Short slides and fades.** One of up to a second can flicker on its way over stripes, each time something changes. Nobody is asked about it, also in a theme that you trust.
- **An app's own slides and fades,** if the app lets the theme set how long they take. A long time can then flicker for that long, without a question. The guide tells apps how to avoid it: name what may change, and cap the time at a second. IceRom takes these times from its theme today and has no cap yet, so it needs one when it learns these rules.
- **Pictures:** parts that each flash slowly but take turns, a shape that moves over stripes, and a few rarer cases.
- **Something that jumps away from the mouse pointer** and comes back, again and again.
- **Strong still patterns,** such as stripes. They can trigger seizures too, and nothing looks for them.

**No app can notice every way in which a style sheet hides or disguises a button,** also in a theme that you trust. The app checks buttons such as Back again and again, and finds them hidden, moved, covered or blocked. It doesn't find white on white, a shadow as a cover, or another button that looks like Back. What protects people there is the way to switch the style sheets off, and the question before a stranger's style sheet.

Limits of another kind:

- **The lock can be got round** by someone who changes the check's own workflow file. Such a change needs a look by a person. Until `main` is protected, nothing stops a merge while the check fails.
- **Answers are asked again after an update of our builder.** A theme that a newer version builds again counts as another theme, even if nothing in it changed. This is safe, but may annoy. It can be improved later without touching the frozen rules.
- **A small picture can still be slow to draw** if it uses heavy filters.
- **Our own program has to learn one thing before 0.3 starts:** to go on judging 0.2 themes by 0.2's rules. It's on our list.

## What nobody has tried

These rules are written down and would be frozen, but no app or program has followed them in full yet:

- **Everything for apps that aren't web pages:** IceFin's player and other desktop apps (QML), and Android (Compose).
- **The report** that tells a person what an app can't show, and the step that shows it and asks before a theme is used.
- **What stands in** for a part that an app can't show.
- **Keeping the last good theme** over a restart, and checking it again at the start.
- **The app's icon and the colour of the browser's bar,** sounds and music, a theme's own animations, effects and scripted actions, layout choices, and a person's own changes on top of a theme.
- **The check of buttons such as Back, and the way to switch style sheets off,** were tried in full as a trial, in Chrome and Firefox on Linux. They are not yet part of anything that an app can use. Not tried: Safari, phones and touch, controllers, screen readers, browser zoom, a real screen, and IceRom itself. Full screen was tried without a real screen only, and a system's high-contrast colours in Firefox only.

## What can't be taken back

- **The number 0.2.0 is used up.** What it stands for stays as it is on that day, mistakes included. We can only put a newer number beside it.
- **Once others rely on it,** we can't take a rule back quietly. Every theme that is right under 0.2.0 stays right. There are two exceptions, and both can refuse a few themes: a safety limit that turns out too loose, and a security hole that only a stricter rule closes. The second needs your yes.
- **Once 0.3.0 is out,** 0.2 can't be corrected any more.

Everything else can still be undone. No app reads these rules yet and nothing is released, so today a mistake costs only our own work.

## What a mistake costs

| What we find | What happens | Who has to do something |
| --- | --- | --- |
| A sentence is unclear or has a slip | A correction, 0.2.1 | Nobody, as a rule |
| A safety limit is too loose or too strict | A correction of the limits | Each app takes over the new limits. If one was too loose, a few themes may be refused |
| Something is missing, or should work differently | It waits for 0.3 | The apps learn 0.3 and go on reading 0.2 |
| A security hole that only a stricter rule closes | A correction as an exception, with your yes | Authors of the themes it refuses; we list what is refused |
| A test is wrong | It is withdrawn, and the tests get a new number | Nobody |

## Your answer

- **"Yes, freeze 0.2"** is enough. It includes the five choices above.
- **"Yes, but …"** with the choice you want another way. We change it first and then freeze.
- **"No, after the first app"** leaves everything a draft.

With a yes, one step is yours: protecting `main`.

## Protecting main

On GitHub, in the `icetheme` repository, once:

1. Open **Settings**. In the left sidebar, open **Rulesets** (it may be called **Rules**), then **New ruleset → New branch ruleset**. Give it a name.
2. **Change the status from Disabled to Active.** As long as it says Disabled, nothing is protected.
3. Under the target branches, choose **Add a target → Include default branch**.
4. Leave **Restrict deletions** and **Block force pushes** ticked. Tick **Require a pull request before merging**, with 0 approvals.
5. Tick the rule about status checks. Add these three names, and press the **+** after each one, or it isn't added: `test (node 22)`, `test (node 24)` and `PII scans (tree and history)`.
6. In the same rule, tick **Require branches to be up to date before merging**. Otherwise a change that was checked before the freeze could still go in after it.
7. Choose **Create**.

Before anything is frozen, we read these settings back from GitHub and compare them with this page. If a click went wrong, we find it, not you.

---

_Licence: CC BY 4.0._
