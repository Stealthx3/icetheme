# Freezing IceTheme 0.2: three questions, one still open

_For the owner, 1 January 2027. Questions 2 and 3 are answered; question 1 waits for you._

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

**Answered on 31 December: no. They may have them, and the app asks first.** We had recommended to leave them out before 0.3.

A style sheet (CSS) is the way for a theme to change what the normal settings can't. Only the apps that draw web pages use one. Fast flashing can cause seizures, and in a style sheet we can't count the flashes reliably. So we no longer pretend to:

- **Plainly too fast:** an animation that flashes more than three times a second, and says so in plain numbers, is refused. **Nobody can allow it, you included.** That is a small ban inside your "ask first". If you'd rather have the app ask here too and name the number, say so; it's a small change.
- **Every other animation in a style sheet:** the app warns that it may flash and asks. Until you say yes, the theme runs without that style sheet.
- **Each person answers for themselves,** also for a theme that an administrator trusts. You can take the answer back at any time, and it takes effect at once. But a seizure can come faster than that, so leave it off if you aren't sure.
- **If your system is set to reduced motion,** these animations stay off, whatever you answered.
- **A slow change counts as an animation too.** When something in the app changes, a style sheet can let it slide or fade to the new look. Over stripes, such a slide can flash. If it takes more than a second, the app asks as above. That counts for times among the theme's own settings as well. **A shorter one isn't asked about, so it can still flicker for up to a second,** also in a theme you trust, and each time something changes.

A theme's normal animations aren't part of this, since we can count those. **Pictures are an exception to "ask first":** a moving picture whose speed we can't work out stays refused until 0.3, without a question, and no theme of ours has one.

**What it costs:** whoever writes a theme has to put the animations into a style sheet of their own. An IceRom theme with everything in one file (`extraCss`) loses that whole file until someone says yes or the file is split.

### 3. May a theme from a stranger bring its own style sheet at all?

**Answered on 31 December: yes, if the person using it agrees.** We had recommended to allow only themes that an administrator marked as trusted.

A style sheet can't load anything from the internet or run a program. But it can hide or rearrange parts of the app, or make one button look like another. So the app says that and asks. Until you say yes, the theme brings everything else: colours, fonts, pictures, sounds, animations and layout choices.

- **In an app that you use alone,** you answer, and no administrator is needed.
- **In an app that several people share,** each person answers for their own view, and an administrator can switch that off. People with administrator rights are also told that a disguised button matters most for them.
- **A theme that an administrator trusts** brings its style sheet without this question. The question about animations still comes. If the trust is taken back, the app forgets the answers about that style sheet too.
- **A changed theme is a new theme,** so the app asks again.
- **Our own themes:** none has a style sheet today. IceRom's High Contrast Dark and Light will get one with IceRom 2.0.6, a short one that keeps text readable. They ship with IceRom, so nobody is asked about them.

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
- **Trust and these answers are asked again after an update of the builder.** A theme that is built again by a newer version of our program counts as another theme, even if nothing in it changed. Whoever trusted it or said yes is asked once more. This is safe, but it may annoy. We can make it ask less often later, without touching the frozen rules.
- **The flash check doesn't see everything.** It counts how often values change, not what the picture shows. These still pass:
  - in pictures: parts that each flash slowly but take turns, a shape or texture that moves over stripes, one movement across the whole picture (it can show up to twice as many flashes as we count), a filter that turns a slow fade into many steps, and a style that switches when a moving part reaches a certain size;
  - in style sheets without animations: a slide or fade of up to a second that flickers on its way, and something that jumps away from the mouse pointer and comes back, again and again. That's why the question about a stranger's style sheet mentions flashing. For a trusted theme nobody is told;
  - strong still patterns, such as stripes, in pictures and style sheets. They can trigger seizures too, and nothing looks for them. So no app may call a theme safe for people with photosensitive epilepsy because it passed;
  - what the app itself puts side by side.
- **A small picture can still be slow to draw** if it uses heavy filters.

## Your answer

**"Yes, freeze 0.2"** is enough. Questions 2 and 3 need nothing more, unless you want to change an answer or one of these four details, which we settled for you:

1. Nobody can allow an animation that is plainly too fast.
2. In a shared app each person decides for their own view, unless an administrator switches it off.
3. Pictures whose speed we can't work out stay refused until 0.3.
4. The question about animations also comes for themes that you trust, and you can't answer it for others. You had spoken of untrusted animations.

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
