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
| 1 | 2026-12-31 | Glacier | Glacier names "DejaVu Sans" first for `font.body` and `font.display` but ships no font file, so the compose receiver can't load it, and the web and QML receivers only find it where it's installed | `icetheme check packs/glacier`: warning `font-files`; `icetheme fit` on the compose receiver: role group `type` adapted, "the app's own font for DejaVu Sans" | format gap (G16): the new rule warns about it | For the theme thread: ship the font under `fonts` in `theme.json`, or put a generic family (`system-ui`) first. The exit test allows this one warning until then | spec 0.2 part 2 | receivers |
