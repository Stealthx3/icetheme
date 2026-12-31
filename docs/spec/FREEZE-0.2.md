# Freezing IceTheme 0.2: three questions

_For the owner, 31 December 2026. **Answered as recommended, and 0.2 is frozen.** The page stays as it was asked._

IceTheme 0.2 is the set of rules that says what a theme pack may hold and how each app draws it. Freezing it means that these rules no longer change under the people who build on them. A mistake can still be corrected, but openly and under a new number.

## The three questions

### 1. Do we freeze 0.2?

**I recommend yes.** The apps come next, and each of them needs rules that hold still.

- **A yes means:** the rules get the number 0.2.0, the tests that every app must pass get 1.0.0, and the project's history gets a tag at that point.
- **A no means:** the first app is built against the draft, and we freeze after it. Mistakes are then cheaper to fix, but the other apps wait, or build on rules that may move.
- **One step is yours:** protect `main` on GitHub ([how](#protecting-main)). The freeze waits for it, because without it nothing stops a merge while the check fails.
- **What can't be undone:** once a theme or an app relies on 0.2.0, we can't take a rule back quietly. We can only publish a newer number, and the apps go on reading 0.2 themes.
- **The risk:** no app draws themes by these rules yet. The first one will probably find something. The table below shows what that costs. The two parts we are least sure of, visual effects and scripted actions, are marked as provisional and may still change with 0.3.

### 2. Do a theme's own style sheets go without animations for now?

A style sheet (CSS) is the way for a theme to change what the normal settings can't. Only the apps that draw web pages use one.

**I recommend yes, no animations there before 0.3.** Fast flashing can cause seizures. In a style sheet we can't see which parts of the page lie inside each other, so we can't count the flashes. Three reviews in a row found new ways round the count.

- **A yes means:** no style sheet of a theme can animate anything. A theme's normal animations stay, since we can count those. Soft transitions, such as a button that fades when you point at it, stay too.
- **A no means:** the freeze waits until we have a way to count them, and three tries haven't found one.
- **What it costs:** none of our own themes loses anything. But an IceRom theme that someone made with animations in its own CSS (`extraCss`) loses that whole style sheet until the animation is taken out. Beside question 3, this is the one place where today's IceRom themes lose something.
- **What can't be undone:** nothing. Allowing them later breaks no theme. Forbidding them later would.

### 3. May a theme from a stranger bring its own style sheet at all?

**I recommend no: only themes that you or another administrator marked as trusted.** The rules as written say yes. The small change for a no is ready and goes in before the freeze.

With a no, question 2 only concerns the themes that an administrator trusts. It still matters, because trust doesn't make flashing safe.

A style sheet is the largest opening we have. It can't load anything from the internet or run a program. But it can hide or rearrange parts of the app, or make one thing look like another. Nearly all the holes that the last reviews found were in style sheets and drawings.

- **A no means:** a stranger's theme still brings its colours, fonts, pictures, sounds, animations and layout choices. Its style sheet is left out, and the app says so. If you trust the theme, the style sheet works.
- **A yes means:** every theme's style sheet is used once it passes our checks, without asking you.
- **What it costs:** no theme of ours has a style sheet. An author who writes one has to ask people for that extra step. So does an IceRom theme with `extraCss`, which works today without it.
- **What can't be undone:** nothing. Allowing it in 0.3 breaks no theme. If we allow it now and close it later, themes that people already use stop looking right.

## What a mistake costs after the freeze

| What we find | What happens | Who has to do something |
| --- | --- | --- |
| A sentence is unclear or has a slip | A correction, 0.2.1 | Nobody, as a rule |
| A safety limit is too loose or too strict | A correction of the limits | Each app takes over the new limits. If one was too loose, a few themes may be refused |
| Something is missing, or should work differently | It waits for 0.3 | The apps learn 0.3 and go on reading 0.2 |
| A security hole that only a stricter rule closes | A correction as an exception, with your yes | Authors of the themes it refuses; we list what is refused |
| A test is wrong | It is withdrawn, and the tests get a new number | Nobody |

Corrections of 0.2 are possible until 0.3.0 is out. After that, 0.2 stays as it is.

**Not frozen:** the list of apps, the themes themselves, the program that builds them, the guide and the examples.

## What you should know

- **The lock has a limit.** An automatic check refuses any change to a frozen file without a new number. But a change to the workflow file itself can get round the check, and nothing stops a merge while it fails until `main` is protected.
- **Trust is asked again after an update of the builder.** A theme that is built again by a newer version of our program counts as another theme, even if nothing in it changed. Whoever trusted it is asked once more. This is safe, but it may annoy. We can make it ask less often later, without touching the frozen rules.
- **The flash check doesn't see everything.** It counts how often values change, not what the picture shows. These still pass:
  - in pictures: parts that each flash slowly but take turns, a shape or texture that moves over stripes, one movement across the whole picture (it can show up to twice as many flashes as we count), a filter that turns a slow fade into many steps, and a style that switches when a moving part reaches a certain size;
  - in style sheets: something that jumps away from the mouse pointer and comes back, again and again, and a single fast turn;
  - what the app itself puts side by side.
- **A small picture can still be slow to draw** if it uses heavy filters.

## Your answer

**"As recommended"** is enough. It means:

1. Freeze 0.2 now.
2. No animations in a theme's own style sheet before 0.3.
3. Style sheets only from themes that an administrator trusts.

If you want one of them otherwise, name it, such as "as recommended, but strangers may bring style sheets".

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
