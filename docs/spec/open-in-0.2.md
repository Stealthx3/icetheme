# What building the receivers showed is open in 0.2

_Status: kept while the first receivers are built, before 0.2 is frozen. One row for each place where [the receiver standard](../../spec/receiver-standard.md) is unclear or lacks something, with what the web receiver does meanwhile. What the standard has settled since is taken out._

## Something that matters is missing

| Where | What | What the web receiver does |
| --- | --- | --- |
| R9, the start of a page | The whole check comes before anything is drawn, so a page either waits or shows the app's own look first. [Measured](page-start.md), and decided: the variables may come first, under conditions that are in [the log](../DECISIONS.md) | Checks first |
| R7, "starting again makes no strobe" | The app isn't told why nothing starts. An endless animation that was left out for the limit stays out until the app asks again | `play()` gives back `null`, without a reason |

## Unclear

| Where | What | What the web receiver does |
| --- | --- | --- |
| Keyframes | Whether `timingFunction` runs over the whole animation or from stop to stop. The count goes from stop to stop, and the Web Animations API does the other by itself | From stop to stop, as CSS and as it is counted |
| Keyframes | What a member means that only some stops have. R2 says "at rest" for the question whether an animation moves, and the count goes on between the neighbours | Goes on between the neighbours. Beside another part of the same CSS property (`translateX` and `translateY`; `blur`, `brightness` and `saturate`) it is at rest |
| Keyframes | How colours outside sRGB are mixed. The count does it in sRGB, and browsers mix such colours another way | Plays every colour in sRGB, so that what is seen is what was counted |
| Lengths in keyframes | `dp` and `sp` have no CSS counterpart | Doesn't play the animation |
| R6, live changes | What happens to an animation that is playing when reduced motion comes on | Stops it. The alternative plays at the next call |
| R9 | Whether an animation goes on when another pack, or the same one again, is applied | Stops it |
