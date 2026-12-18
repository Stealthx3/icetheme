# Handoff: Phase 3, the end-to-end spike (2026-12-18)

**Branch:** `feat/phase-3-spike` from `main` at ede8b82. Don't merge into `main`: the coordinating session fast-forwards it after review. The **Phase 3 gate**, the decision on each gap, is the owner's.

**Units (each sent to the coordinating session):**
1. c0f36c5: the owner's compiler gate approval is logged.
2. 6e5039e: the spike web receiver, spike app profiles and the lab configs (`lab.env`, `lab.qt.env`, `lab.kotlin.env`; pool `VMDisks`).
3. 5b81874: Glacier in IceFin Player's web layer, and the theme load baseline.
4. b90c0d4: Glacier in IceRom's web UI.
5. f52734a: Glacier in IceBreaker's Compose UI, and the start-time baseline.
6. (this commit) The gap list `spike/GAPS.md`, the spike README, the decision-log entries, this note.

**Result:** the exit test is met. Glacier applies in all three apps, each with a compiler fit report and screenshots. The 17 gaps (G1 to G17) are in `spike/GAPS.md`, each with options and a recommendation, plus what spec 0.2 would change and which app session each piece routes to. The baselines are in `spike/README.md`.

**Checks:** `npm test` 170/170, `npm run validate`, `npm run spike-test` 5/5. The PII scan is clean; its 7 image warnings are the spike screenshots, checked by eye: test data, the lab user and a container id, nothing personal. Repo-check is compliant.

**Lab:** icetheme's guests (`lab-icetheme-main`, `-qt`, `-kotlin`) are shut down. Their disks stay in `VMDisks` and hold the built apps and servers, if anything needs re-running. `lab-icefin-main` was never used.

**Next:**
1. The coordinating session parks the Phase 3 gate (the gap decisions) in the sitting queue.
2. On the owner's decisions: spec 0.2, then Phase 4 (receivers and conformance).
