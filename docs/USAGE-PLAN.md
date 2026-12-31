# Usage Plan — icetheme
_Standard: TOKEN-USAGE-OPTIMIZATION-STANDARD v1.3 · Created 2026-12-17_
_Plan: Claude Max · weekly reset Wednesday ~21:00 Pacific · project share per IceSuite/SUITE-USAGE-PLAN.md (Phase 0: 0.4 uw)_

## Routing (A)
Project default effort (`.claude/settings.json` → `effortLevel`): medium
| Task type | Tier | Effort | Why |
|---|---|---|---|
| Plan, shared-role list, spec, policy, gate design | opus | high | sets what every receiver and pack depends on |
| Inventory of one app (read-only survey) | sonnet | medium | executing a fixed template against one repository |
| Comparison and synthesis | opus | high | the decision material for the owner's gate |
| Compiler, converters, receivers to the spec | sonnet | medium | executing agreed design with tests |
| Conformance runs and lab test matrix | haiku | low | run, report failures |
| Housekeeping (standards upkeep, README, repo-check fixes) | opus | low | mechanical edits against a checklist |
| Final review before a phase hand-over | opus | high | unanchored review of the diff |
| Spec 0.2 (schemas, reference pages, guide) | opus | high | the format both threads and every receiver build on |
| Receivers and conformance suite to spec 0.2 | opus | medium | executing the agreed design with tests (receiver thread) |
| Theme conversions, packs, app profiles | opus | medium | the theme thread's own routing (its brief) |
| Refinement pass R1 review (read-only) | fable | as the suite sets | the only use of Fable the rules allow (owner, 24 Dec) |

## Agents (B)
| Agent | Model | Effort | Tools | Used for |
|---|---|---|---|---|
| inventory | sonnet | medium | Read, Bash (git show/ls-tree/grep only), Write (one file) | one app's Phase 0 inventory |
| implementer | sonnet | medium | Read, Grep, Glob, Edit, Write, Bash | scoped edits to named files (from Phase 2) |
| reviewer | opus | high | Read, Grep, Glob, Bash | phase diff against the spec and policy |

Every brief carries the §4.1 usage block; agents spawn no agents of their own.

## Tools (C)
| Tool | Path | Scope | Replaces |
|---|---|---|---|
| icesuite pii scan | ../icesuite-devkit (`icesuite pii scan`) | shared | hand-checking files and commits for personal data |
| icesuite repo-check | ../icesuite-devkit (`icesuite repo-check check`) | shared | hand-checking layout, README and decision log |
| schema validation | scripts/ (from Phase 1) | project | reading packs against the spec by hand |
| conformance runner | `scripts/conformance.mjs` (`npm run conformance`), harness protocol in `docs/spec/reference/conformance.md` | project | checking each receiver against the nine rules by hand |

Candidates to watch: extracting an app's theme variables from a pinned commit (`git show` + grep for `--r-`, palette keys, `tokens.json`), if Phase 4 has to re-inventory an app; the role-mapping table check (every R/T/F/B mapping in `shared-roles.md` still names a variable that exists).

## Pacing (D)
One session per 5-hour window (§6.1); no back-to-back L sessions; Heavy/high-effort sessions early in the week. Checkpoint (handoff note, then stop) if the weekly limit passes 75% or the 5-hour window passes 80%.
| Session | Covers | Size | Checkpoint |
|---|---|---|---|
| 1 | Plan, Phase 0 inventory (four parallel agents), synthesis, role list | L (opus high + sonnet agents) | role-list gate parked (row 34) |
| 2 | Phase 1 spec, after the gate | L (opus high) | schemas and receiver standard committed |
| 3 | Phase 2 compiler | M (sonnet medium) | compiler passes its tests |
| 4 | Phase 3 spike, baselines, gap list | L (opus) | gap list and handoff |
| 5+ | Phase 4 receiver thread: decisions and CI, spec 0.2, conformance core, web, QML/WebEngine, Compose | L, one unit per window | each PR handed to the coordinating session; a handoff in `docs/handoff/` at each checkpoint |

Two threads share this repository from Phase 4 (owner, 24 Dec), so the limit goes faster than it did with one. If it gets tight, the theme thread pauses first.

## Context (E)
- Never read by default: other IceSuite repositories' working trees (inventory reads go through `git show <ref>:<path>` only), `node_modules/`, `dist/`.
- On-demand docs: `docs/standards/`, `docs/inventory/<app>.md` (the comparison and `shared-roles.md` first).
- The main thread reads agents' summaries and finished files, not the source repositories.
- CLAUDE.md line budget: 60

## Log
- 2026-12-17 — no effort slides in Phase 0.
- 2026-12-17 — Phase 1 spec work ran at the session's low effort (the routing table says high); the main thread asked the user to run `/effort high`.
- 2026-12-17 — Phase 1 unit 2 (receiver standard, reference pages, guide) ran in a fresh session set to high by the coordinating session, as routed; one web-fetch agent confirmed the DTCG colour and resolver facts. No slides.
- 2026-12-17 — added `.claude/settings.json` (`effortLevel: medium`), this Log and the Handoff section, at the owner's request that every session follow v1.3 fully.

- 2026-12-18 — Phase 2 units 1–3 (compiler, checker, samples, preview, types, Glacier) were written in the main thread at the session's effort rather than by sonnet implementer agents as the routing table says: the units share one model and one set of rule semantics, and splitting them would have cost more in briefs and re-reads than it saved. No effort slides.
- 2026-12-18 — the Phase 2 final review ran as one opus/high reviewer agent on the code range only (unanchored), as routed; its 15 findings were fixed in the main thread.
- 2026-12-18 — Phase 3 (spike) ran in the main thread at the session's effort. Three sonnet Explore agents (medium) did the read-only surveys of IceRom, IceFin Player and IceBreaker, as the routing table's inventory row says. The lab work (builds, baselines, screenshots) ran in icetheme's own guests, at most two at a time. No effort slides.
- 2026-12-31 — Phase 4 starts as the receiver thread (`feat/receivers`), beside the theme thread (`feat/themes`). The spec runs at high effort; executing it runs at medium. Routing rows added for spec 0.2, the receivers, the conversions and the R1 review. No slides.

## Handoff
2026-12-18, Phase 3 on `feat/phase-3-spike`: Glacier applied in all three apps with fit reports, both Phase 0 baselines measured, 17 gaps listed in `spike/GAPS.md`. The gap decisions (the Phase 3 gate) are with the coordinating session. Full note: `docs/handoff/2026-12-18-phase-3-spike.md`.
