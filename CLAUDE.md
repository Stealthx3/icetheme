# CLAUDE.md — IceTheme

IceSuite's theme pack system: spec, `icetheme` compiler (TypeScript), web app, and web/QML/Compose receivers. Read `docs/plan/IceTheme-1.0-plan.md` and `docs/DECISIONS.md` before changing anything.

## Standards (copies in `docs/standards/`)
PII-REDACTION-STANDARD.md, REPO-STRUCTURE-STANDARD.md, TOKEN-USAGE-OPTIMIZATION-STANDARD.md, VM-LAB-STANDARD.md. Masters live in the shared ai-assets folder; ask before changing them.

## Rules
- One session per repository, except IceTheme's receiver and theme threads (owner, 24 Dec), each in its own folders; other IceSuite repositories are read-only from here.
- Public at `Stealthx3/icetheme`: one fresh branch from `main` per pull request, pushed for the coordinating session to review and squash-merge. Never push to `main`; no tags, releases, publishing or branch deletion.
- Branch, then commit (`<type>/<kebab-case>`, Conventional Commits), as the public identity in `.pii-redaction.json`. Never commit on `main`.
- Phase gates are the owner's: park them in the suite's sitting queue and stop that line of work.
- Every owner decision goes in `docs/DECISIONS.md` in the same commit as the work it affects.
- Build, run and test in lab guests through `scripts/lab.sh`, pool `VMDisks`; unit tests without services may run on the host.
- Scan with `icesuite pii scan` before handing work over.
- Usage plan: `docs/USAGE-PLAN.md`.
