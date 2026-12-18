# Spike: Glacier in IceRom's web UI

_Phase 3, 18 December 2026. Source: `romm-themeable` `origin/main` at `7122760d5` (RomM 5.4.1), built from a `git archive` in the icetheme web guest. The app's repository and checkout were not touched._

## What was done

1. **Build.** `guest-run.sh` applies the themeable overlay to the archive with the app's own `apply-source.mjs`, then builds the patched front end. It needs the Node that `frontend/.nvmrc` pins (24.22, fetched from nodejs.org with its checksum) and npm 11.10. The build took 26 s.
2. **Serve.** IceRom's own `themeable/dev/preview.mjs` serves the build through its patched nginx. The backend is RomM 5.4.1 with MariaDB in podman, started by the lab's `servers/romm/up.sh` (archived from `icesuite-lab`, read only) and seeded with 6 test platforms and 6 test cartridges. `--api-port` points nginx at it, so the signed-in screens are real.
3. **Apply.** `shoot.mjs` (Playwright, the front end's own copy) opens each screen with `?romm-theme=none`, the stock look, in RomM's own dark and light modes (`settings.theme`). It screenshots, injects the spike web receiver as a page script and calls `IceReceiver.applyCompiled(glacier, {profile: icerom})`. Then it reads the computed values back and screenshots again. Sign-in goes through RomM's API with the lab's generated password, which stays in the guest.

The profile `../profiles/icerom.json` maps 36 of the 40 roles onto 43 `--r-*` variables, all checked against `themeable/catalog/tokens.json`. It also maps the four `--themeable-cover-*` colours and the Vuetify v1 palette (`--v-theme-*` triplets), and derives `brand-primary-pressed`. It writes one block per scheme under `:root[data-ice-pack].r-v2.r-v2-dark` and `….r-v2-light` (the spike's `contextSelectors`), so RomM's own light/dark switch picks Glacier's matching variant with no script.

## Result: the pack applies

`applyCompiled` covers the format, spec and hash checks (Web Crypto, on a localhost origin), building 226 declarations for two variants and swapping one `<style>`. It took **2.8 to 7.3 ms**. No page errors.

| Screen | Scheme | Pixels changed by Glacier |
| --- | --- | --- |
| Login | dark | 17.6% |
| Login | light | 17.5% |
| Home (signed in) | dark | 71.8% |
| Home (signed in) | light | 76.1% |
| Platform library | dark | 86.2% |
| Platform library | light | 93.0% |

Pictures (stock on the left, Glacier on the right): `shots/login-dark-light.jpg`, `shots/home-platform-dark.jpg`, `shots/home-platform-light.jpg`. Values: `report.json`.

On the signed-in screens, surfaces, panels, chips, the navigation pill, buttons, inputs, borders and focus all turn Glacier in both schemes. These stay RomM's:

- **The logo, wordmark and sign-in art** (`/assets/isotipo.svg`, `auth_background*.svg`): Glacier fills no `brand.*` or `background.signin` slot, so IceRom's own art stays. That is the slot fallback working as specified, but purple RomM art on a Glacier card clashes (gap G13).
- **The placeholder covers** on these screens didn't change. Two causes are possible: the images are RomM's own cover art, or IceRom's generated covers read the `--themeable-cover-*` colours only when drawn, which here is before the receiver runs. This spike doesn't tell which (not verified).
- **The sign-in screen in the light scheme is unreadable.** IceRom's login is always dark and keeps reading the always-dark text values. The profile maps the canvas and card from the active variant, so in light mode Glacier's light card sits under light placeholder text (`shots/login-dark-light.jpg`, lower right). One screen has to stay on the dark variant whatever the scheme. The 0.1 profile format can't say that (gap G4).
- **Text on the accent.** IceRom draws white on `--r-color-brand-primary`, and its own rule asks for 3:1 against white. Glacier's dark accent `#2dd7ff` gives 1.71:1 with white (12.3:1 with black). Glacier's `color.text.on-accent` is black, but IceRom has no variable to put it in (gap G14, known from Phase 0).
- **Focus-ring width by input mode.** The receiver's selector outranks IceRom's `html[data-input=key|pad] .r-v2` rules. Glacier's single `size.focus.width` (3px) therefore replaces IceRom's 2 / 2.5 / 3.5px steps (gap G4).

## Fit report

`fit-report.json` is the compiler's build-time report for the web receiver with this profile: **needs-review**, 14 applied, 0 adapted, 7 declined. The declined items are `card.shape`, `navigation.position`, `surface.material`, both animations (IceRom declares no animation hooks) and both preference pages. What was seen in the app adds:

- **The scheme preference is reported as declined, but IceRom honours it** through its own dark/light switch. The report can't express "the app's own switch picks the variant" (gap G4).
- **The colour groups are reported as applied without qualification.** The login's light scheme and the on-accent text above show that "applied" can still be unreadable. The build-time `contrast` rule checks token pairs, not the app's own fixed colours (gaps G7, G14).

## Not done

- The Branding upload path (an IceTheme pack converted to an IceRom pack) is Phase 6's converter.
- Nothing ran over plain http on a LAN address, where Web Crypto doesn't exist (gap G9).
