# Exchange log: receiver thread ↔ theme thread

Each discovery made while converting a theme is one numbered row: the theme, what was seen, the evidence, its kind, the answer, and the version of the format or receiver that carries it. Each thread appends its own rows in its own pull request (a fresh branch from `main` each time) and tells the other by message. The coordinating session merges both into `main`. Numbers are claimed in order on `main`: if both threads take the same number, the later merge renumbers its rows.

**Kinds:**

- **receiver fault:** the receiver does something wrong. The receiver thread fixes it.
- **format gap:** the format can't say what the theme needs. The format is extended.
- **app limit:** the app can't draw it. It goes in the app's profile and to the coordinating session.

**Rules (owner, 24 Dec):**

- Nothing is added that only one theme would use. If a second theme or another app wouldn't use it, it belongs in that app's namespace.
- Every change comes with a conformance test that fails without it.
- After each change, every theme converted so far is checked again.
- The changes from one theme are batched into one numbered handover (H1, H2, …).
- Additions go ahead. Anything that breaks a converted theme or the approved format is parked for the owner.
- A question that goes back and forth three times without settling goes to the coordinating session.

| # | Date | Theme | Seen | Evidence | Kind | Answer | Version | By |
| --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 2 | 2026-12-31 | Glacier | A font's licence text has no place in the manifest, so the compiled pack carries the font files but not the notice their licence requires in every copy (Bitstream Vera: "shall be included in all copies"; OFL fonts say the same) | `packs/glacier/assets/fonts/dejavu-license.txt` is in the source pack only; `icetheme compile packs/glacier` writes the TTF and WOFF2 files and no licence | format gap | Proposed: `fonts[].licenseFile` (a pack path, `.txt`), copied and hashed into the compiled pack as `fonts[].license`; receivers show it on the pack's details. IceFin Player's and IceRom's bundled fonts will need it too | open | themes |
