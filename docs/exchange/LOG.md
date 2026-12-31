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
| 3 | 2026-12-31 | IceRom default | `contrast` treats a translucent surface as opaque: IceRom's `color.surface` is `rgba(255,255,255,0.07)` over `#07070f`, and the checker measures white text on it at 1.00:1 instead of 17.58:1 | `icetheme check packs/icerom-default`: 12 `contrast` findings measured against the opaque surface. Composited over `color.background` first, every dark pair passes (text 17.58, raised 18.61, focus 4.48, status 5.46–10.53), and in light two real shortfalls (success 2.81, warning 2.50) are missed today | receiver fault | Composite a translucent background role over `color.background` before measuring, as `fixedPairs` already does for `fixed-on-top` | open | themes |
| 4 | 2026-12-31 | IceRom default | IceRom's own light-scheme status colours fall short of 4.5:1 on its light surfaces: success 2.81, warning 2.50, error 4.12, info 4.41 (composited correctly) | stock `--r-color-success` `#15a34a` etc. on `rgba(0,0,0,0.035)` over `#f5f5fa`; the default pack reproduces them, so `contrast` warns in draft and refuses once submitted | app limit | Kept as IceRom draws them (no visible change). For the coordinating session: IceRom's stock light palette, a fix in the app or a refinement pass decision; the default pack stays a draft until then | open | themes |
| 5 | 2026-12-31 | IceRom built-ins | Every IceRom built-in ships tab and app icons (`rootFiles`: favicons, apple-touch icon, PWA icons); IceTheme has no slot for them | converting `aurora` and `handheld`: `rootFiles (tab and app icons) have no IceTheme slot yet`; all 10 built-ins set `rootFiles` | format gap | Proposed: shared slots `brand.icon` (square, for tab and app icons) with sizes the receiver derives, or an `icons` list in the manifest. IceFin Player and IceBreaker have app icons too | open | themes |
| 6 | 2026-12-31 | IceRom built-ins | Every IceRom built-in sets the browser bar colour (`pwa.themeColor`, `<meta name="theme-color">`); a web profile can only name CSS variables | converting `aurora` and `handheld`: `pwa.themeColor … has no IceTheme target yet`; all 10 built-ins set it | format gap | Proposed: a web profile target kind for document metadata (`meta:theme-color`), fed from a role (`color.background`) unless the pack sets `app.icerom.color.browser-bar` | open | themes |
| 7 | 2026-12-31 | IceRom built-ins | IceRom's avatar gradient is `linear-gradient(135deg, a, b)`; DTCG `gradient` tokens have stops but no direction, so the value can't be carried over | `--r-color-avatar-gradient` set by 7 of 10 built-ins; the converter refuses it (`not in IceRom's profile`) | format gap | Proposed: a profile target `format: "linear-gradient(<angle>)"` (the app fixes the angle, the pack gives the stops), rather than an angle in the token | open | themes |
| 8 | 2026-12-31 | IceRom default | A pack's own licence text and notice (for art under a licence that requires them, such as RomM's AGPL-3.0 sign-in art) have no place in the manifest, so the compiled pack drops them, as row 2 found for fonts | `packs/icerom-default/license.txt` and `notice.txt` are in the source pack only; `icetheme compile` writes the two SVGs without them | format gap | Proposed with row 2: a manifest-level `licenseFiles` (pack paths, `.txt`), copied and hashed into the compiled pack, of which `fonts[].licenseFile` is the per-font case | open | themes |
