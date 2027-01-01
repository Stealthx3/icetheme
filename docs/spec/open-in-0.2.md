# What building the receivers showed is open in 0.2

_Status: kept while the first receivers are built, before 0.2 is frozen. One row for each place where [the receiver standard](../../spec/receiver-standard.md) is unclear or lacks something, with what the web receiver does meanwhile. What the standard has settled since is taken out._

## Something that matters is missing

| Where | What | What the web receiver does |
| --- | --- | --- |
| R8 | Only style sheets are checked for hiding a reserved command. An animation that ends at `opacity: 0` with `fill: forwards`, or repeats for ever, can hide Back as well | On a marked element or around one, such an animation is over within 10 seconds and isn't held |
| R8 | An animation on another element can move or grow over Back | Nothing. It looks at marked elements only while a style sheet is in use |
| R7, "starting again makes no strobe" | A last picture that is held (`fill`) goes at some later time, which is a jump of its own | Counts that jump as one more flash, for as long as the picture stands and a second after it goes |
| R7, "starting again makes no strobe" | The app isn't told why nothing starts. An endless animation that was left out for the limit stays out until the app asks again | `play()` gives back `null`, without a reason |

## Unclear

| Where | What | What the web receiver does |
| --- | --- | --- |
| Keyframes | Whether `timingFunction` runs over the whole animation or from stop to stop. The count goes from stop to stop, and the Web Animations API does the other by itself | From stop to stop, as CSS and as it is counted |
| Keyframes | What a member means that only some stops have. R2 says "at rest" for the question whether an animation moves, and the count goes on between the neighbours | Goes on between the neighbours. Beside another part of the same CSS property (`translateX` and `translateY`; `blur`, `brightness` and `saturate`) it is at rest |
| Keyframes | The order of moving, turning and scaling | Moves, turns, then scales, as CSS's own properties do. The app's `transform` stays |
| Keyframes | How colours outside sRGB are mixed. The count does it in sRGB, and browsers mix such colours another way | Plays every colour in sRGB, so that what is seen is what was counted |
| Lengths in keyframes | `dp` and `sp` have no CSS counterpart | Doesn't play the animation |
| `trigger` | Whether an animation can be asked for by its id | Yes, unless it names a hook that the app lacks: the report says that it doesn't play there |
| R6, live changes | What happens to an animation that is playing when reduced motion comes on | Stops it. The alternative plays at the next call |
| R9 | Whether an animation goes on when another pack, or the same one again, is applied | Stops it |
