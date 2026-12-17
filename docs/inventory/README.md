# Phase 0 inventory

A read-only survey of how the four first adopters style themselves today, written so that IceTheme's shared roles, extension types and converters can be designed from what really exists.

| File | App | Receiver | Source read |
| --- | --- | --- | --- |
| [icerom.md](icerom.md) | IceRom (RomM with the themeable module) | Web | `romm-themeable`, `origin/main` |
| [icetome.md](icetome.md) | IceTome (Grimmory) | Web | `icetome`, `origin/develop` |
| [icefin-player.md](icefin-player.md) | IceFin Player | QML and WebEngine | `icefin-player`, `origin/main` |
| [icebreaker.md](icebreaker.md) | IceBreaker (Argosy desktop port) | Compose | `argosy-desktop`, `origin/main` |
| [comparison.md](comparison.md) | All four side by side | — | the four files above |
| [shared-roles.md](shared-roles.md) | The proposed shared-role list and each app's mapping | — | the comparison |

## Method

- **Read-only.** Sources were read with `git show <ref>:<path>` and `git ls-tree` at the commit named in each file, so no checkout, branch or build happened in another session's repository.
- **Paths are repository-relative.** No personal paths, names or machine details (PII Redaction Standard).
- **Counts are measured,** with the command or method noted, not estimated.
- **Each file has the same sections,** so the comparison lines up:
  1. Where theming lives
  2. Token model (format, naming, references, how many)
  3. Modes and scopes (light and dark, input modes, presets, schemes)
  4. Token catalogue by category
  5. Assets and slots
  6. Custom code and extension points
  7. User choices and overrides
  8. Checks, validation and trust
  9. Built-in themes
  10. Layout, motion and sound
  11. Mapping onto the candidate roles (below)
  12. What a converter has to handle
  13. Open points

## Candidate role vocabulary (working list, for mapping only)

This is the starting vocabulary each app was mapped onto. It is not the proposal: [shared-roles.md](shared-roles.md) is, after the mapping showed which roles every app really has.

| Group | Candidate roles |
| --- | --- |
| Surfaces | `color.background`, `color.surface`, `color.surface.raised`, `color.surface.sunken`, `color.surface.overlay`, `color.scrim` |
| Text | `color.text`, `color.text.muted`, `color.text.disabled`, `color.text.on-accent`, `color.link` |
| Accent | `color.accent`, `color.accent.strong`, `color.accent.subtle`, `color.accent.secondary` |
| Lines | `color.border`, `color.border.strong`, `color.divider` |
| Focus and state layers | `color.focus.ring`, `size.focus.ring`, `color.state.hover`, `color.state.pressed`, `color.state.selected` |
| Status | `color.status.success`, `color.status.warning`, `color.status.error`, `color.status.info` |
| Shape | `radius.small`, `radius.medium`, `radius.large`, `radius.card` |
| Space | `space.unit` and a scale (`space.1`…`space.n`) |
| Type | `font.family.body`, `font.family.display`, `font.family.mono`, a size scale, weights |
| Elevation | `shadow.low`, `shadow.high` |
| Motion | `motion.duration.short`, `motion.duration.medium`, `motion.duration.long`, `motion.easing.standard`, `motion.easing.emphasized` |
| Slots | `brand.logo`, `background.app`, `background.signin`, `cover.missing`, `wallpaper`, `sound.*`, `music.ambient` |
