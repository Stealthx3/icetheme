# Receiver standard

_Spec 0.2 draft · reference · status: started_

**Defined by:** [`spec/receiver-standard.md`](../../../spec/receiver-standard.md) (normative), [`spec/schema/receiver.schema.json`](../../../spec/schema/receiver.schema.json) · **Example:** [`spec/examples/receiver.web.json`](../../../spec/examples/receiver.web.json) · **Guide:** [Receiver standard](../guide.md#receiver-standard) · plan §6.2

The normative text is `spec/receiver-standard.md`; this page is its index.

## The declaration (§3)

Each receiver build ships `{format: "icetheme-receiver", id, version, spec, policy, suite?, capabilities, effects?, systemFonts?, platformSettings?, stricter?}`. `suite`, `systemFonts` and `platformSettings` are new in 0.2; `suite` names the version of the conformance suite the build passed. Rules D1–D5: declare every non-optional family expected of the receiver; never above the registry's version; copy the capabilities into every fit report; behave as declared; let app profiles narrow, never widen.

## The nine rules (§4)

| Id | Rule | In one line |
| --- | --- | --- |
| R1 | Compiled packs only | Never read pack sources or resolve references and contexts |
| R2 | Check before apply | Structure and spec version, hash (document and assets), trust level, in that order. 0.2: a structural check meets step 1, and the host process may do steps 1 and 2 |
| R3 | Ignore and report | Unusable parts are declined and reported; the pack still applies |
| R4 | One layer order | Variant, receiver overlay, run-time contexts, app profile, user overrides. 0.2: user preferences a pack can set have a "theme default" state |
| R5 | Registry fallbacks | A missing family falls back as the registry says, and the report says so. 0.2: empty art slots get the app's neutral art; the app's logo stays |
| R6 | Reduced motion | Follow the system; play reduced alternatives and effect fallbacks. 0.2: no style sheet that needs `motion`, and pictures that move stand still, in low-power mode too |
| R7 | No pack code | Actions only through the policy interpreter; sanitize CSS and SVG again. 0.2: some style sheets only after a person's yes, which the app asks for |
| R8 | Reserved commands | Mark them and keep `back` reachable. 0.2: with a style sheet in use, check them, and always have a way to switch it off |
| R9 | All or nothing | Apply atomically; keep the last good pack or the built-in default |

## Platform settings (§5, 0.2)

Which system settings each receiver reads, recorded from each platform's own documentation. The web reads `prefers-contrast`. Qt 6.10 or later has a contrast API, and Qt 6.8 doesn't. Compose Desktop on Linux and Steam Deck Game Mode document none. The normative list is `platformSettings` in [`spec/vocabulary.json`](../../../spec/vocabulary.json); this page explains it. IceRom keeps its separate high-contrast pack until the apps have their own switch (owner, 24 December).

### What each platform documents

Checked on 31 December 2026 against the platforms' own documentation:

| Receiver, platform | Contrast setting | Source |
| --- | --- | --- |
| Web, current Chromium, Firefox and WebKit | Yes: `@media (prefers-contrast: more)`, and `@media (forced-colors: active)` for forced colours | W3C Media Queries Level 5, [§ prefers-contrast](https://www.w3.org/TR/mediaqueries-5/#prefers-contrast) and [§ forced-colors](https://www.w3.org/TR/mediaqueries-5/#forced-colors); browser support in MDN's compatibility tables for [prefers-contrast](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-contrast#browser_compatibility) and [forced-colors](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/forced-colors#browser_compatibility) |
| QML, Qt 6.10 or later | Yes: `QStyleHints::accessibility()->contrastPreference()`, with `contrastPreferenceChanged`. Qt doesn't document which desktop setting it reads on Linux | [QAccessibilityHints](https://doc.qt.io/qt-6/qaccessibilityhints.html); [QStyleHints::accessibility](https://doc.qt.io/qt-6/qstylehints.html#accessibility-prop) |
| QML, Qt 6.8 (Debian 13) | No Qt API. The desktop portal's key is readable over D-Bus directly | Absent from [the Qt 6.8 class list](https://doc.qt.io/qt-6.8/classes.html); [xdg-desktop-portal Settings](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Settings.html) |
| Linux desktop, any toolkit | Yes, where the desktop's portal backend implements it: `org.freedesktop.portal.Settings`, `org.freedesktop.appearance` / `contrast` (0 none, 1 higher). Which desktops implement it is not documented | [xdg-desktop-portal Settings](https://flatpak.github.io/xdg-desktop-portal/docs/doc-org.freedesktop.portal.Settings.html) |
| WebEngine inside IceFin Player (Qt WebEngine) | Not documented whether the page's `prefers-contrast` follows the system on Linux. The QML side reads the setting and passes it to the page | No mention in [the Qt WebEngine docs](https://doc.qt.io/qt-6/qtwebengine-index.html) |
| Compose Desktop (JVM) | Not documented there: Oracle's list of AWT desktop properties names none for contrast on Linux | Not among [AWT's documented desktop properties](https://docs.oracle.com/en/java/javase/21/docs/api/java.desktop/java/awt/doc-files/DesktopProperties.html) |
| Compose on Android | Yes: `UiModeManager.getContrast()` (−1 to 1), with listeners, from API 34 | [UiModeManager#getContrast()](https://developer.android.com/reference/android/app/UiModeManager#getContrast()) |
| Steam Deck Game Mode (gamescope) | Not documented there: the gamescope repository's documentation names no contrast setting for apps (environment, portal or X property). Absence in one source isn't proof the setting doesn't exist | [The gamescope repository](https://github.com/ValveSoftware/gamescope) |
| Windows | Yes: `SystemParametersInfo(SPI_GETHIGHCONTRAST)`; WinRT `AccessibilitySettings.HighContrast` | [High contrast parameter](https://learn.microsoft.com/windows/win32/winauto/high-contrast-parameter); [AccessibilitySettings.HighContrast](https://learn.microsoft.com/uwp/api/windows.ui.viewmanagement.accessibilitysettings.highcontrast) |

**Reduced motion** (R6):

- **Web:** `prefers-reduced-motion`, in current browsers ([MQ5](https://www.w3.org/TR/mediaqueries-5/#prefers-reduced-motion), [compatibility](https://developer.mozilla.org/en-US/docs/Web/CSS/@media/prefers-reduced-motion#browser_compatibility)).
- **QML:** Qt 6.12's `QStyleHints::accessibility()->motionPreference()` ([QAccessibilityHints](https://doc.qt.io/qt-6/qaccessibilityhints.html)). Earlier Qt versions and Compose (not yet checked) rely on the app's own switch, which R6 requires anyway.
- **Qt WebEngine pages:** undocumented for both settings.

## The three receivers

| Receiver | Apps | Loads into |
| --- | --- | --- |
| web | IceRom, IceTome | CSS variables under `--ice-` (IceRom's `--r-` as aliases), Web Animations API |
| qml | IceFin Player, IceTome Reader | A QML singleton and Qt Quick animations; the web receiver for WebEngine views |
| compose | IceBreaker | `MaterialTheme` and `LocalLauncherTheme`, keyframes, sounds and haptics |

## Conformance

The conformance suite ([conformance](conformance.md)) has cases for part of the rules and [lists which](conformance.md#what-the-suite-covers); `npm run validate` checks the example declaration against the registry.

## Open

- Built-in packs by publisher signature: format not yet specified (R2).
- The marker for reserved commands in QML and Compose is "an equivalent property"; Phase 4 names it.

---

_Licence: CC BY 4.0._
