# Usage Plan — icetheme
_Standard: TOKEN-USAGE-OPTIMIZATION-STANDARD v1.3 · Created 2026-12-17_
_Plan: Claude Max · weekly reset Wednesday ~21:00 Pacific · project share per IceSuite/SUITE-USAGE-PLAN.md (Phase 0: 0.4 uw)_

## Routing (A)
| Task type | Tier | Effort | Why |
|---|---|---|---|
| Plan, shared-role list, spec, policy, gate design | opus | high | sets what every receiver and pack depends on |
| Inventory of one app (read-only survey) | sonnet | medium | executing a fixed template against one repository |
| Comparison and synthesis | opus | high | the decision material for the owner's gate |
| Compiler, converters, receivers to the spec | sonnet | medium | executing agreed design with tests |
| Conformance runs and lab test matrix | haiku | low | run, report failures |
| Final review before a phase hand-over | opus | high | unanchored review of the diff |

## Agents (B)
| Agent | Model | Effort | Tools | Used for |
|---|---|---|---|---|
| inventory | sonnet | medium | Read, Bash (git show/ls-tree/grep only), Write (one file) | one app's Phase 0 inventory |
| implementer | sonnet | medium | Read, Grep, Glob, Edit, Write, Bash | scoped edits to named files (from Phase 2) |
| reviewer | opus | high | Read, Grep, Glob, Bash | phase diff against the spec and policy |

Every brief carries the §4.1 usage block; agents spawn no agents of their own.

## Static tooling (C)
- From Phase 1: schema validation and the conformance runner as scripts, not fresh reasoning.

## Pacing (D)
- Checkpoint (handoff note in `docs/handoff/`, then stop) if the weekly limit passes 75% or the 5-hour window passes 80%.
- Phase 0 is one session: plan, four parallel inventory agents, synthesis, gate.

## Context (E)
- Inventory agents read other repositories only through `git show <ref>:<path>`, never their working trees.
- The main thread reads the agents' summaries and the finished files, not the source repositories.

## Effort slides
| Date | From → to | Why |
|---|---|---|
| — | none | — |
