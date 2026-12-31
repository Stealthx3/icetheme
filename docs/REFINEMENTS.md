# Refinements

Things that work but could be better, listed so they don't hold up the work (owner, 24 Dec). They are taken up in the refinement pass, not before. Failing tests, unsafe packs and unreadable text are defects, not refinements: those are fixed at once.

| # | Date | Where | What could be better | Why it can wait | By |
| --- | --- | --- | --- | --- | --- |
| 1 | 2026-12-31 | `.gitattributes` | Mark `spec/conformance/**` as `-text`, so git never normalises the byte-exact cases (`byte-order-mark`, `not-utf8`). Today `* text=auto eol=lf` leaves them alone, because they hold no CR | No case changes today; the conformance test would catch a change | receivers |
| 2 | 2026-12-31 | `compiler.version` in the compiled pack | Give it the version of the compiler's **output**, raised only when some pack comes out differently, instead of the package's version. A test compiles a few packs and compares their hashes with fixed ones, so a changed output without a raised version fails. Then a release that changes no pack asks nobody to trust one again | It works today, only with a question too many after an update. The format and the hash rule stay as they are, so it can be done after the freeze | receivers |
