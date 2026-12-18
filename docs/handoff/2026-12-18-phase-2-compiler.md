# Handoff: Phase 2, the compiler (2026-12-18)

**Branch:** `feat/phase-2-compiler` from `main` at 55a0ccb. Don't merge into `main`: the coordinating session fast-forwards it after review, and the **compiler gate** is the owner's.

**Units (each sent to the coordinating session):**
1. 726aec7: the owner's spec 0.1 approval is logged.
2. 1a95366: the compiler in `src/`. It covers sources (folder and zip), tokens and roles, the resolver, variants and overlays, RFC 8785 hash, the checker, fit reports, `verify` and the CLI. `validate-spec` uses the compiler's checker. The policy adds rule ids `variants` and `integrity`.
3. 2d8aca8: samples. The full sample gets sounds and a font, there are 8 new hostile samples, and 2 compiled fixtures.
4. de8ee23: `preview`, `types` (under `generated/`), `packs/glacier`, the exit test and `docs/compiler/`.

**Checks:** `npm test` passes 154 tests and `npm run exit-test` passes 38. `npm run validate` passes. The PII scan is clean (the section number "3.2.2.3" was read as an IP, so that test title has no section number). Repo-check is compliant. All of this runs on the host, with no lab guest, because nothing needs services.

**Layout:** `src/model.ts` loads a pack once, `src/check/index.ts` holds every rule, and `src/compile.ts` writes the compiled pack. `src/fit.ts` holds `verifyCompiled` and `fitReport`. `src/tokens.ts` resolves tokens and roles, and `src/resolver.ts` plans the contexts. Design choices are in DECISIONS.md, entries of 18 Dec, all with the veto open.

**Next:**
1. Run the final unanchored review of 55a0ccb..HEAD and fix what it finds.
2. Send the gate summary to the coordinating session, which parks the compiler gate in the sitting queue.
3. Stop.

**Open for the gate:**
- `convert` is deferred to Phase 6 along with its converters.
- `extends` and `imports` are refused until a pack library exists.
- The generated Kotlin file has not been compiled, because the host has no kotlinc. The C++ header compiles with g++ in C++20 mode.
- Clips shorter than 400 ms are measured as one block.
- Status colours are contrast-checked only when the pack sets them.
