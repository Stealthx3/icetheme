# Spike: Glacier in IceFin Player's web layer

_Phase 3, 18 December 2026. Source: `icefin-player` `origin/main` at `b5229fef`, built from a `git archive` in the icetheme qt guest. The app's repository and checkout were not touched._

## What was done

1. **Build.** `guest-build.sh` builds IceFin Player in `lab-icetheme-qt` (Qt 6.8.2, the native-build packages of the app's own `scripts/provision.sh`). The build took 71 s on 8 vCPUs.
2. **Server.** The app's own `tests/icefin/servers/servers.sh up`, cut down to the `jf1011` server (Jellyfin 10.11.11), runs in the same guest in rootless podman. The app never shows jellyfin-web, and so never runs its theme engine, until it reaches a server.
3. **Baseline.** `../baselines/icefin_theme_load.py` measures the theme load time (below).
4. **Apply.** `apply_glacier.py` signs in, selects one of IceFin Player's own themes (its screens stay app code), injects the spike web receiver (`../receiver-web/ice-receiver.mjs`, wrapped as `ice-receiver.iife.js`) into the WebEngine page over CDP, and calls `IceReceiver.applyCompiled(glacier, {profile: icefin})`. It reads the computed values back and screenshots before and after. That is the web receiver running inside IceFin Player's page, with nothing changed in the app.

The profile `../profiles/icefin.json` maps the shared roles onto the 16 required `--icefin-*` tokens and the optional ones that `native/icefin/jellyfin-web.css` reads. It derives `onFocus` and `onError` by contrast, `errorSoft` by alpha, and the four `-channel` triplets the adapter reads. It writes under `html:root[data-ice-pack]`, so it wins over the engine's own `:root` sheet even though `tokenEngine.js` keeps that sheet last in `<head>`. The check confirms this: the engine's sheet is still last and Glacier's values win.

## Baseline: theme load time (Phase 0 item)

Each built-in theme, 7 times: switch from the stock look with `window.api.theme.setActiveTheme(id)`. **Applied** is the time until the token stylesheet lands in the page; **painted** adds two animation frames. Guest: 8 vCPUs, 12 GB, software rendering (`--disable-gpu`), Xvfb.

| Theme | Applied, median ms | Painted, median ms | Applied, range | Page reloads | Runs |
| --- | --- | --- | --- | --- | --- |
| almanac | 20.9 | 45.1 | 3–38 | no | 7 |
| arcade | 18.9 | 33.4 | 2–33 | no | 7 |
| baseline | 19.5 | 40.1 | 18–26 | no | 7 |
| harbor | 20.7 | 37.1 | 18–34 | no | 7 |
| lumen | 26.6 | 54.4 | 20–51 | no | 7 |
| media-center | 342 | 359 | 302–405 | yes | 7 |
| mosaic | 26.2 | 41.9 | 3–30 | no | 7 |
| orbit | 22.4 | 37.4 | 4–42 | no | 7 |
| plaza | 28.0 | 44.1 | 3–33 | no | 7 |
| tide | 378 | 418 | 332–405 | yes | 7 |

- The native call returns in about 1.5 ms. The rest is the bridge and the page.
- Media Center and Tide reload the page on switching. They are timed on the guest's clock from the call to the tokens landing in the new page.
- A second run of Baseline gave 21.5 / 36.6 ms.
- The low ends of some ranges (2–4 ms) are runs where the stock look's switch had not settled. The medians are the baseline.
- Raw data: `../baselines/icefin-theme-load.json`, `../baselines/icefin-theme-load-2.json`.

## Result: the pack applies

`applyCompiled` covers the format, spec and hash checks (Web Crypto SHA-256 over RFC 8785 JSON), building 90 declarations and swapping one `<style>`. It took **3.6 to 10.5 ms**, and 23.9 ms on Media Center, whose page was still busy. That is well inside the native engine's own 19–28 ms.

| Screen | Theme (its screens) | Pixels changed by Glacier | What changed |
| --- | --- | --- | --- |
| Home | Plaza | 52% | Field, panels and focus turn Glacier. Tiles keep their own colours. The lower bar stays light grey |
| Home | Mosaic | 39% | Backdrop and text. The green tiles stay |
| Home | Harbor | 26% | Focus and highlights only |
| Home | Media Center | 1.4% | Next to nothing (its screen was still drawing) |
| Home | Baseline | 0.01% (the clock) | Nothing: its screens use literal colours |
| A stock jellyfin-web page | Plaza | 84% | Everything the adapter draws |
| A stock jellyfin-web page | Baseline | 100% | Everything |

Pictures: `shots/home-plaza-baseline-harbor.jpg`, `shots/home-mosaic-media-center.jpg`, `shots/stock-page-plaza-baseline.jpg` (before on the left, Glacier on the right). Values: `report-home.json`, `report-stock-page.json`.

**Where the tokens reach, Glacier applies completely:** jellyfin-web's own pages through the engine's adapter CSS. **Where a theme's screen scripts draw, it applies partly or not at all.** The table below shows how many of the `--icefin-*` variables each theme's own CSS and scripts read are set by the profile, and how many colour literals its CSS holds that no pack can reach:

| Theme | `--icefin-*` read | Set by the profile | Colour literals in its CSS |
| --- | --- | --- | --- |
| almanac | 12 | 10 | 32 |
| arcade | 26 | 14 | 200 |
| baseline | 1 | 0 | 83 |
| harbor | 29 | 12 | 234 |
| lumen | 26 | 12 | 459 |
| media-center | 27 | 18 | 8 |
| mosaic | 19 | 12 | 244 |
| orbit | 15 | 9 | 191 |
| plaza | 20 | 17 | 229 |
| tide | 11 | 7 | 157 |

The variables not set are each theme's private palette: `backdrop*`, `panel*`, `bar`, `floor`, `tile*`, `glow*`, `wave*`, `ribbon*` and so on.

**A partial recolour can break readability.** Under Plaza, the stock page's lower bar keeps Plaza's light grey while its text takes Glacier's light text colour. "Go Home" becomes nearly invisible (`shots/stock-page-plaza-baseline.jpg`, top right). The compiler's `contrast` rule can't see this, because one side of the pair is a theme literal, not a token.

## Fit report

`fit-report.json` is the compiler's build-time report for the web receiver with this profile: **needs-review**, 8 applied, 1 adapted (`focus.effect`: fill instead of ring), 11 declined. The declined items are elevation, motion, density, card options, navigation, the shelf layout, both animations and both preference pages. It reports colour, shape and type as **applied**. What was seen in the app is worse than that:

- The status, type, shape and elevation roles that the profile maps to nothing reach only `--ice-*` names, which IceFin Player doesn't read. That is an empty target list, but the report still says "applied" (gap G7).
- Over a scripted theme, colour applies only partly (above). The report has no way to say "adapted: partial" (gap G1).
- Glacier's light scheme is never used, because IceFin Player has one dark scheme. The report says nothing about it (gap G4).

## Not done

- No native glue: the engine's `ThemeComponent` neither selects nor serves compiled packs. In 2.0 the receiver would run where `tokenEngine.js` runs today, with the native side verifying the pack (gap G9).
- No QML side. Glacier has no backdrop shader, and the QML layer takes only a shader and its uniforms from a pack today.
- No sounds or music: Glacier has none.
