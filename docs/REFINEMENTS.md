# Refinements

Things that work but could be better, listed so they don't hold up the work (owner, 24 Dec). They are taken up in the refinement pass, not before. Failing tests, unsafe packs and unreadable text are defects, not refinements: those are fixed at once.

| # | Date | Where | What could be better | Why it can wait | By |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-31 | `.gitattributes` | Mark `spec/conformance/**` as `-text`, so git never normalises the byte-exact cases (`byte-order-mark`, `not-utf8`). Today `* text=auto eol=lf` leaves them alone, because they hold no CR | No case changes today; the conformance test would catch a change | receivers |
