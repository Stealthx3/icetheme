# IceTheme harness protocol

_Protocol 1. Normative for the conformance suite: this text, the runner ([`scripts/conformance.mjs`](../scripts/conformance.mjs)) and the cases are held together under the suite's version (`version` in [`conformance/suite.json`](conformance/suite.json)), so none of them changes without a new one. What the suite covers and how it is built: [`docs/spec/reference/conformance.md`](../docs/spec/reference/conformance.md)._

**This text decides over the runner.** Where the two disagree, the runner is wrong and gets a fix, with a new version of the suite.

## The protocol

Every receiver ships a **harness**: a command that loads compiled packs the way the receiver does and answers questions about the result. The runner, `node scripts/conformance.mjs --harness "<command>"`, starts it and talks to it over stdin and stdout, **one JSON object per line** each way. Each request has an `id` that the response repeats, and requests are answered in order.

**What a harness author must know:**

- **Only answers go to stdout.** Logs go to stderr; one log line on stdout fails a case.
- **Flush after every line.** Output to a pipe is usually buffered, and an answer that stays in the buffer looks like a hang.
- **UTF-8 both ways,** whatever the system's locale says.
- **Ignore members you don't know,** in every request. Later versions of the runner may add some without a new protocol version.
- **Finish reading before you answer.** The files of a case are deleted right after.
- **Answer every request.** When there is no result to give, send `{"id", "error": "<why>"}`: for an `op` you don't know, or `lengths` or `colors` for a pack you would refuse. The case fails with your reason, and the run goes on with the same harness.
- **Keep nothing from one request to the next.** The order differs from run to run.

**A line ends at a line feed (0x0A) and nowhere else.** JSON may hold U+2028 and U+2029 unescaped, and some line readers end a line there too (Node 24's `readline` does), which cuts a request in half. One vector (`string-controls`) holds both characters, so a harness that reads lines that way fails.

| Request | Response |
| --- | --- |
| `{"id", "op": "hello"}` | `{"id", "protocol": 1, "receiver": "web" \| "qml" \| "compose", "spec": ["0.1", "0.2"], "files"?: false, "animations"?: false, "lowPower"?: false, "start"?: false, "stills"?: "cut" \| "drawn" \| "none"}`. `spec` lists the minors the receiver declares, always with `"0.1"`. `files: false` says that it reads packs over HTTP and sees no file system; only `web` may say it. `animations: false` says that the receiver's declaration leaves the family `animations` out of its `capabilities`, so it plays none. Such a receiver conforms (standard D1). `lowPower: false` says that the receiver has no low-power mode, which R6 only recommends. `start: false` says that it draws nothing of a pack before the check, which R9 only allows. It is asked all the same, and `before` is `null` in every answer. `stills` says how the receiver shows a picture that may not move (R7): `"cut"`, which a missing one means too, cuts the animations out of its text; `"drawn"` shows it still in another way; `"none"` can't, so the slot falls back. (The reference harness says `"receiver": "reference"`.) |
| `{"id", "op": "canonicalize", "json": "<JSON text>"}` | `{"id", "canonical": "<RFC 8785 form>"}`, or `{"id", "refused": "<why>"}` for a text that isn't strict JSON. **Any JSON value may come,** and most vectors are bare numbers or strings: the rules for strict JSON (receiver standard R2) hold, but the root needn't be an object. Some JSON readers take only an object or array at the root (Qt's `QJsonDocument`; `QJsonValue::fromJson` takes any, from Qt 6.9) |
| `{"id", "op": "load", "compiled": "<absolute path to compiled.json>", "trust": "untrusted"}` | `{"id", "outcome": "accepted" \| "refused", "refusals": ["<rule id>", …]}`. It is `accepted`, not `applied`, because nothing is drawn |
| `{"id", "op": "profile", "profile": "<absolute path to profile.json>"}` | As for `load`: `accepted` when the profile may be used, else `refused`. A receiver whose app checks its profile at build time answers with that check (`icetheme profile-check`) |
| `{"id", "op": "lengths", "receiver": "web", "compiled": "<path>", "profile": "<path>", "contexts": {"scheme": "light"}, "pin"?: 0}` | `{"id", "lengths": {"--card": "50%", …}}`: the text the receiver writes into each target of a `dimension` token for these contexts, or, with `pin` (an index into the profile's `pins`), inside that pin. Web only, **provisional** |
| `{"id", "op": "colors", "receiver": "qml", "compiled": "<path>", "contexts": {"scheme": "light"}, "tokens": ["color.background", …]}` | `{"id", "colors": {"color.background": "#0033ff", …}}`: what the receiver draws for each of these tokens in these contexts, as lowercase `#rrggbb` in sRGB. Every receiver, **provisional**. `receiver`, here and in `lengths`, is the one whose values are meant. It is always the harness's own, except for the reference harness, which stands for all three |
| `{"id", "op": "sanitize", "compiled": "<path>", "trust": "untrusted" \| "trusted" \| "built-in", "consent"?: {"pack": "sha256:…", "style-sheet"?: true, "motion"?: true, "animations"?: true}, "reducedMotion"?: true, "lowPower"?: true, "note"?: true}` | `{"id", "refused": ["assets/a2.svg", …], "consent": {"extensions/web/a3.css": ["style-sheet", "motion"], …}, "used": ["assets/a1.svg", …]}`: what R7 makes of the pack's SVGs, other pictures and web style sheets, whether or not the app would use them (see below). The harness answers by the policy, not by stricter rules of its own (`stricter` in the declaration): one that refuses more fails the good files. Every receiver, **provisional** |
| `{"id", "op": "animations", "compiled": "<path>", "trust": …, "consent"?: …, "reducedMotion"?: true, "lowPower"?: true, "note"?: true}` | `{"id", "flashes": {"motion.animation.pulse": 2, …}, "refused": [<id>, …], "consent": [<id>, …], "plays": {"motion.animation.pulse": "motion.animation.fade", …}, "hooks": {"focus.enter": {"flashes": 2, "plays": [<id>, …]}, …}}`: what R6 and R7 make of the pack's own animations (see below). The request's members are those of `sanitize`, and `lowPower`: the receiver's low-power mode is on (R6). Every receiver that plays them |
| `{"id", "op": "start", "compiled": "<path>", "change": "none" \| "spoilt" \| "refused" \| "tampered" \| "contexts" \| "pack" \| "version" \| "person" \| "removed", "next"?: "<path>", "text"?: "…", "contexts"?: {"scheme": "light", …}, "tokens": ["color.background", …]}` | `{"id", "before": {"color.background": "#ff0000", …} \| null, "after": {…} \| null}`: what stands on the page at a start before the check, and what after it (R9, see below). `null` is the app's own look. Every receiver, **provisional** |
| `{"id", "op": "pictures", "compiled": "<path>", "slots": ["background.signin", …], "trust": …, "consent"?: …, "reducedMotion"?: true, "lowPower"?: true, "note"?: true, "marked"?: true}` | `{"id", "pictures": {"background.signin": {"file": "assets/a1.svg", "still"?: true, "text"?: "<svg …"} \| null, …}}`: which picture of the pack stands in each of these slots, and how (R7, R8, see below). Every receiver, **provisional** |

A `load` reads the file's bytes itself, the way the receiver would (assets sit beside `compiled.json`), and runs R2. A case passes when:

- `accepts` cases come back `accepted`, with no refusals;
- `refuses` cases come back `refused`, and `refusals` holds the expected rule id. Another one fails the case, since each pack has one fault (receiver standard R2 says which check names which rule), unless `allows` names it;
- every vector's `canonical` matches, and the runner checks its SHA-256; a vector to refuse comes back with `refused` and its reason;
- `lengths` come back exactly as expected, no target more or less;
- `sanitize` sorts each file as the case says, for each request in the case's list. Each file is a result of its own for each request, and so is "no others": no file that the case doesn't name is refused or waiting;
- `animations` says the same of each animation as the case, for each request in its list. Each animation and each hook is a result of its own for each request, and so is "no others";
- `pictures` name for each slot the file the case expects, still or not, and with `"cut"` its text. Each slot is a result of its own for each request;
- `colors` name the tokens asked for, no more or fewer, each channel within one step (of 255) of the expected value.

**What `lengths` holds.** The targets of the profile's roles and app tokens that take a `dimension` value from the pack or from the profile's fallback. Numbers are written as RFC 8785 writes them, with the unit right after (`0.5em`). It leaves out:

- derived targets, aliases and the `--ice-` names;
- targets the app keeps (`keepAppValues`);
- with `pin`, the targets the pin doesn't list.

**What `sanitize` asks.** Whether the receiver sorts the files as R7 says, and then uses only what the answers allow.

- In the request, `trust` always stands. `consent` is what the app would pass in: a missing one is a no, and so is a missing member, one that isn't `true`, and an answer for another `pack` hash. A missing `reducedMotion` or `lowPower` means it is off. `note` means that R8's note stands for this pack and person; a missing one that it doesn't, also where the request before had it.
- In the response, `refused` lists the files that nobody can allow. `consent` lists what each other file needs, the same whatever was answered. `used` lists the files that may be drawn now as they are. That is asked about the pictures as they stand in the pack's slots. One that moves and isn't in `used` is shown still or not at all, which `pictures` asks.
- So every checked file stands in `refused` or in `used`, or is left out of both for one of four reasons: a yes that `consent` names for it is missing; reduced motion, which keeps out what needs `motion` and every picture that moves; low-power mode, which keeps out every picture that moves; or the note, which keeps out every style sheet and every picture that moves. The last three win over every answer and every trust level.
- The runner puts a case's requests one after the other, in the order of its list, so that an answer that is taken back is asked about too.

**What `animations` asks.** Every animation of the pack is in `flashes`, and the answer says what happens when the app asks for it by its id. A missing `lowPower` means that the low-power mode is off; with `reducedMotion` beside it, reduced motion decides. A pack with more than `motion.maxAnimations` is the exception: `flashes` is empty, and all of them are in `refused`.

- `flashes` holds how often it flashes in its worst second, counted as receiver standard R7 says. From 12 on any number does, so an animation that takes no time may say 12.
- `refused` lists the animations that nobody can allow: they flash too fast (R7), or go too far from their place for too long (R8). `consent` lists those that wait for a yes to `animations` and could play after one, as the report's `consent` does (R7): under full motion, under reduced motion or in low-power mode, whichever of them is on, and whatever was answered. One that never plays, because what its hook starts is too much in each of the three, is in neither list, unless it plays as another's alternative. An animation is never in both.
- `plays` gives for an animation the one that plays: itself, or its alternative under reduced motion and, if it is `heavy`, in low-power mode. One for which nothing plays is left out, and so is one whose hook starts nothing because that is too much (R7). While the note stands, `plays` is empty. The elements are ordinary ones, not marked ones.
- `hooks` has an entry for every hook that an animation of the pack names in `trigger`, as if the app had all of them. `flashes` is how often the animations that it starts flash together in their worst second, with the alternatives of those that give way, without the refused ones. It is the same whatever was answered. `plays` lists, in any order and each once, what plays when the app starts the hook; it is empty when that is too much.
- The runner puts the requests of a case one after the other, as for `sanitize`.

**What `pictures` asks.** An app's profile lists exactly the `slots` of the request, and shows each in an element of its own. The other members are those of `sanitize`. `marked` means that each element is a marked one or stands in one (R8); a missing one that it doesn't.

- For each slot the answer names the `file` that is drawn there once the pack is applied. `still: true` says that this file moves by itself and is shown without its animations. It is left out for a file that has none, and for one that moves. `null` means that no picture of the pack stands there, so the app goes on with its own.
- **With `"cut"`, `text` beside `still: true` is the text that the receiver shows,** read from what it draws and not made again for the answer. The runner compares it with the expected one, character by character. Before that it drops a byte-order mark at the start and takes each kind of line end for a line feed, in both.
- **A picture moves only where another one can take its place at once** (R7). So after a yes too, a slot without one that can stand still has `null`.
- With `"drawn"` and `"none"` other files are right in some slots, and the case says which. `"none"` passes over each picture that would have to be made still.
- Lists, such as `cover.missing` with several pictures, aren't asked about: the standard doesn't say which of them an app shows.
- The runner puts the requests of a case one after the other, as for `sanitize`.

**What `start` asks.** A person used the pack at `compiled`, and the receiver checked it and drew it. Then the app ended, and starts again, for an `untrusted` pack and without an answer. `change` says what happened in between:

- `none`: nothing. The values are drawn first, and the pack after the check.
- `spoilt`: what is stored as the same pack is now the file at `next`. Nobody knows at the start, so the values are drawn first, and go after the check.
- `refused`: the same, and the app has started once more since. The stored copy is the file at `compiled` again. The answer is about this last start: what failed the check was forgotten, so nothing is drawn first.
- `tampered`: somebody else wrote into the place where the receiver keeps the values. The value of the first of the `tokens` is `text` there. The harness writes it as its receiver stores a value. With one value that isn't the writer's, none is drawn.
- `contexts`: the app chooses the `contexts` of the request at this start. Before, it had the pack's defaults. The values are those of the new ones, before the check and after it.
- `pack`: the pack at `next` was chosen instead, and the app knows its hash at the start.
- `version`: the receiver's checker, or the app's profile, is of another version now. The pack is checked first.
- `person`: another person uses the app, who has chosen no pack.
- `removed`: the person took the pack away.

`before` and `after` are written like `colors`, for each of the `tokens`. A case asks about one thing that changed, so the harness makes both starts within the one request.

**How `colors` is written.** As receiver standard R4 says for a receiver that draws in sRGB: convert the components to gamma-encoded sRGB, limit each channel to 0–1, multiply by 255 and round to the nearest whole number. One step of difference is allowed. Every colour in the cases is opaque. The case with colours outside sRGB (`outside-srgb`) is for QML and Compose only, since a browser may use its own mapping; the web receiver isn't asked. No profile comes with the request, so an app token that the variant lacks takes the value of the pack's `default` variant (R4).

**`lengths`, `colors`, `sanitize`, `animations`, `start` and `pictures` are provisional in protocol 1.** One operation for all applied values, on every receiver, may replace them in protocol 2. The cases stay.

**Each case runs in a folder of its own** whose name says nothing, without its `expect.json`, so a harness can't tell what is expected. The runner makes there what doesn't belong in a repository: `make` in `expect.json` copies a file, once or many times, and pads it with spaces to a size, and `link` replaces an asset with a symbolic link.

**Only the runner skips a case, and it always says why.** It prints each skipped case with its reason and counts them beside the passes. There are seven reasons:

- `receiver` in `expect.json`: the case, or one of its checks, is for another receiver, or for those in a list. The reference harness answers for all of them;
- `since`: the case tests a rule of 0.2, and the harness declares only 0.1;
- `link`: the harness says `files: false`;
- `animations`: the harness says `animations: false`, because its receiver leaves the family `animations` out of its `capabilities` and so plays none;
- `lowPower`: the harness says `lowPower: false`, so a request with `lowPower` isn't put. The case's other requests are;
- `stills`: the harness says `"drawn"` or `"none"`, so the case that is about cutting isn't put. The cases about the order are, and with `"none"` they ask that the slot falls back;
- `withdrawn` in `suite.json`: the case, or one file or check of it (`<case>#<file>` for all its requests, `<case>#<number>`), was found wrong, so nobody is asked it.

A harness can't skip: an answer without the result fails. **What was skipped for something that the harness says of its receiver** is named once more at the end, in a `NOTE` with the number of checks, since "all passed" says nothing about them.

**The order is another one each time,** so that nothing a harness keeps from one pack to the next goes unseen. The runner prints its seed, and `--seed <n>` repeats that order.

**What fails, and what stops the run:**

- No answer within 30 seconds (`--timeout`), a crash, a line that isn't JSON or the wrong `id` fails that case. The harness is started again for the next one. If it doesn't start again, every case left fails.
- **The runner needs Linux or macOS.** Some cases have file names that Windows forbids. A case whose files can't be written fails and says so.
- `hello` has three minutes, since a browser or a JVM may have to start. Without a valid `hello` nothing is tested, and the runner ends with exit code 2. It does the same for an argument it doesn't know or one without a value, so `--harness "$UNSET"` never tests the reference harness by mistake, and for a suite whose files aren't the ones `suite.json` lists: a changed copy shows nothing about the version it names. `--receiver qml` also checks that the harness says it is that receiver.
- When the cases are done, the runner closes the harness's input, waits ten seconds and stops what is still running. It notes a harness that had to be stopped or ended with an error.

`--only <text>` runs the cases whose id holds that text, for work on one of them. That says nothing about conformance, and the runner notes it.

## `expect.json` of a case

| Member | Meaning |
| --- | --- |
| `accepts` | `true`: the pack or profile must be accepted |
| `refuses` | The rule a refusal must name |
| `allows` | Another rule a right receiver may name as well, each with the reason. Without it, `refuses` must be the only one |
| `receiver` | The receiver, or receivers, the case is for; also on one entry of `checks` |
| `since` | `0.2`: a rule that a receiver which declares only 0.1 needn't know. Written by hand, for vectors too |
| `make`, `link` | What the runner puts beside the case (see below) |
| `files`, `requests` | For `sanitize`: what each file is about, and a list of what to `ask` (the request's members) with the `answer` to expect |
| `animations`, `hooks`, `requests` | For `animations`: what each animation and each hook is about, and the same list |
| `slots`, `requests` | For `pictures`: the slots to ask about, each with what is right there or why, and the list of what to `ask` with the `answer` to expect. `drawn` and `none` beside an `answer` are the right ones for a harness that says so |
| `stills` | `cut`: the case is only for a harness that cuts |
| `checks` | For lengths and colours: what to ask and what to expect |
| `start` | For a start: the `change`, whether there is a pack at `next/compiled.json`, the `text` or `contexts` of the request, and what stands there `before` and `after` the check. From a harness that says `start: false` the runner wants `null` before the check |
| `why` | What the case is about |

---

_Licence: this document is CC BY 4.0._
