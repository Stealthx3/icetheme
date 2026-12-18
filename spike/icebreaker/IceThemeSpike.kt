// SPDX-License-Identifier: MIT
// IceTheme Phase 3 spike (lives in icetheme's spike/icebreaker/, copied into a scratch copy of IceBreaker only).
// A pure-Kotlin reader of compiled packs: its own JSON parser, RFC 8785 canonical JSON and SHA-256 (R2:
// format, spec minor, hash), the variant for light or dark (R4.1), the compose overlay (R4.2), and the Material
// colour scheme, launcher config and V2 surface/text ramp built from shared roles (R4.4). The user's own
// accent stays on top (R4.5).
// Not here (Phase 4): schema validation, asset hashes, fit report, motion, typography, shapes beyond colour.
package com.nendo.argosy.ui.theme

import androidx.compose.material3.ColorScheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.material3.lightColorScheme
import androidx.compose.ui.graphics.Color
import java.io.File
import java.math.BigDecimal
import java.security.MessageDigest

object IceThemeSpike {
    /** The compiled pack named by ICETHEME_PACK, checked once; null when unset or refused (built-in look). */
    val pack: IcePack? by lazy {
        val path = System.getenv("ICETHEME_PACK") ?: return@lazy null
        val t0 = System.nanoTime()
        val result = runCatching { IcePack.load(File(path).readText()) }
        val ms = (System.nanoTime() - t0) / 1e6
        result.fold(
            { println("icetheme: applied ${it.id}@${it.version} (${it.hash.take(19)}…) in ${"%.1f".format(ms)} ms"); it },
            { println("icetheme: refused $path: ${it.message} (${"%.1f".format(ms)} ms); built-in look kept"); null },
        )
    }
}

class IcePack private constructor(private val doc: Map<String, Any?>) {
    val id: String get() = (doc["pack"] as Map<*, *>)["id"] as String
    val version: String get() = (doc["pack"] as Map<*, *>)["version"] as String
    val hash: String get() = doc["hash"] as String

    /** Variant for the app's light/dark choice; other modifiers (preset, …) stay at their defaults. */
    private fun tokens(dark: Boolean): Map<String, Any?> {
        val mods = doc["modifiers"] as? Map<*, *> ?: emptyMap<String, Any?>()
        val scheme = mods["scheme"] as? Map<*, *>
        val want = if (dark) "dark" else "light"
        val key = if (scheme != null && scheme["default"] != want && (scheme["contexts"] as List<*>).contains(want)) "scheme=$want" else "default"
        @Suppress("UNCHECKED_CAST")
        val variants = doc["variants"] as Map<String, Map<String, Any?>>
        val out = LinkedHashMap(variants[key] ?: variants.getValue("default"))
        @Suppress("UNCHECKED_CAST")
        ((doc["overlays"] as? Map<String, Any?>)?.get("compose") as? Map<String, Map<String, Any?>>)?.get(key)?.let { out.putAll(it) }
        return out
    }

    private fun Map<String, Any?>.color(role: String): Color? {
        val v = ((this[role] as? Map<*, *>)?.get("value") as? Map<*, *>) ?: return null
        if (v["colorSpace"] != "srgb") return null // the compiler converts other spaces in the compose overlay
        val c = (v["components"] as List<*>).map { (it as Number).toFloat() }
        val a = (v["alpha"] as? Number)?.toFloat() ?: 1f
        return Color(c[0], c[1], c[2], a)
    }

    fun colorScheme(dark: Boolean, userPrimary: Color?): ColorScheme {
        val t = tokens(dark)
        fun c(role: String) = t.color(role) ?: error("pack lacks $role")
        val primary = userPrimary ?: c("color.accent")
        val onPrimary = if (userPrimary == null) c("color.text.on-accent") else Color.White
        val args = Triple(primary, onPrimary, if (userPrimary == null) c("color.accent.subtle") else primary.copy(alpha = 0.24f))
        return if (dark) darkColorScheme(
            primary = args.first, onPrimary = args.second, primaryContainer = args.third, onPrimaryContainer = c("color.text"),
            secondary = c("color.accent.secondary"), onSecondary = c("color.text.on-accent"), tertiary = c("color.accent.secondary"),
            background = c("color.background"), onBackground = c("color.text"),
            surface = c("color.surface"), onSurface = c("color.text"),
            surfaceVariant = c("color.surface.raised"), onSurfaceVariant = c("color.text.muted"),
            outline = c("color.border.strong"), outlineVariant = c("color.border"),
            error = c("color.status.error"), scrim = c("color.scrim"),
        ) else lightColorScheme(
            primary = args.first, onPrimary = args.second, primaryContainer = args.third, onPrimaryContainer = c("color.text"),
            secondary = c("color.accent.secondary"), onSecondary = c("color.text.on-accent"), tertiary = c("color.accent.secondary"),
            background = c("color.background"), onBackground = c("color.text"),
            surface = c("color.surface"), onSurface = c("color.text"),
            surfaceVariant = c("color.surface.raised"), onSurfaceVariant = c("color.text.muted"),
            outline = c("color.border.strong"), outlineVariant = c("color.border"),
            error = c("color.status.error"), scrim = c("color.scrim"),
        )
    }

    fun accent(dark: Boolean): Color? = tokens(dark).color("color.accent")
    fun secondary(dark: Boolean): Color? = tokens(dark).color("color.accent.secondary")

    fun launcherConfig(dark: Boolean, base: LauncherThemeConfig): LauncherThemeConfig {
        val t = tokens(dark)
        fun status(role: String, old: Color) = t.color(role) ?: old
        val s = base.semanticColors
        return base.copy(
            focusGlowColor = (t.color("color.focus") ?: base.focusGlowColor).copy(alpha = 0.4f),
            overlayDark = t.color("color.scrim") ?: base.overlayDark,
            semanticColors = s.copy(
                success = status("color.status.success", s.success), onSuccessContainer = status("color.status.success", s.onSuccessContainer),
                warning = status("color.status.warning", s.warning), onWarningContainer = status("color.status.warning", s.onWarningContainer),
                info = status("color.status.info", s.info), onInfoContainer = status("color.status.info", s.onInfoContainer),
            ),
        )
    }

    /** IceBreaker's "V2" surface and text ramp (LocalArgosyTheme), from the shared roles. */
    fun argosyTokens(dark: Boolean, base: ArgosyThemeTokens): ArgosyThemeTokens {
        val t = tokens(dark)
        fun c(role: String, old: Color) = t.color(role) ?: old
        return base.copy(
            destructive = c("color.status.error", base.destructive),
            surfaceBase = c("color.surface", base.surfaceBase),
            surfaceRaised = c("color.surface.raised", base.surfaceRaised),
            surfaceElevated = c("color.surface.overlay", base.surfaceElevated),
            hairlineLow = c("color.border", base.hairlineLow),
            hairlineHigh = c("color.border.strong", base.hairlineHigh),
            textPrimary = c("color.text", base.textPrimary),
            textDim = c("color.text.muted", base.textDim),
            textMute = c("color.text.subtle", base.textMute),
        )
    }

    companion object {
        private val SPECS = setOf("0.1")

        fun load(text: String): IcePack {
            @Suppress("UNCHECKED_CAST")
            val doc = Json(text).parse() as? Map<String, Any?> ?: error("not a JSON object")
            require(doc["format"] == "icetheme-compiled") { "not a compiled pack" }
            val minor = Regex("^(\\d+)\\.(\\d+)").find(doc["spec"].toString())?.value
            require(minor in SPECS) { "spec ${doc["spec"]} is not supported" }
            val canon = Jcs.canonicalize(doc - "hash")
            val digest = MessageDigest.getInstance("SHA-256").digest(canon.toByteArray(Charsets.UTF_8))
            val want = "sha256:" + digest.joinToString("") { "%02x".format(it) }
            require(want == doc["hash"]) { "hash does not match" }
            return IcePack(doc)
        }
    }
}

/** RFC 8785: members sorted by UTF-16 code units, ECMAScript number text, JSON string escaping. */
internal object Jcs {
    fun canonicalize(v: Any?): String = StringBuilder().also { write(v, it) }.toString()

    private fun write(v: Any?, sb: StringBuilder) {
        when (v) {
            null -> sb.append("null")
            is Boolean -> sb.append(v)
            is Number -> sb.append(number(v.toDouble()))
            is String -> string(v, sb)
            is List<*> -> { sb.append('['); v.forEachIndexed { i, x -> if (i > 0) sb.append(','); write(x, sb) }; sb.append(']') }
            is Map<*, *> -> {
                sb.append('{')
                v.keys.map { it as String }.sorted().forEachIndexed { i, k -> if (i > 0) sb.append(','); string(k, sb); sb.append(':'); write(v[k], sb) }
                sb.append('}')
            }
            else -> error("JCS: cannot serialise ${v::class}")
        }
    }

    private fun string(s: String, sb: StringBuilder) {
        sb.append('"')
        for (ch in s) when {
            ch == '"' -> sb.append("\\\"")
            ch == '\\' -> sb.append("\\\\")
            ch == '\b' -> sb.append("\\b")
            ch == '\u000c' -> sb.append("\\f")
            ch == '\n' -> sb.append("\\n")
            ch == '\r' -> sb.append("\\r")
            ch == '\t' -> sb.append("\\t")
            ch < ' ' -> sb.append("\\u%04x".format(ch.code))
            else -> sb.append(ch)
        }
        sb.append('"')
    }

    /** ECMAScript Number::toString from Java's shortest round-trip digits (JDK 19+ Double.toString). */
    fun number(d: Double): String {
        require(d.isFinite()) { "JCS: numbers must be finite" }
        if (d == 0.0) return "0"
        if (d < 0) return "-" + number(-d)
        val bd = BigDecimal(d.toString()).stripTrailingZeros()
        val digits = bd.unscaledValue().toString()
        val k = digits.length
        val n = k - bd.scale() // value = 0.digits × 10^n
        return when {
            n in k..21 -> digits + "0".repeat(n - k)
            n in 1..21 -> digits.substring(0, n) + "." + digits.substring(n)
            n in -5..0 -> "0." + "0".repeat(-n) + digits
            else -> {
                val e = n - 1
                val mant = if (k == 1) digits else digits[0] + "." + digits.substring(1)
                mant + "e" + (if (e >= 0) "+" else "-") + kotlin.math.abs(e)
            }
        }
    }
}

/** A small strict JSON parser: objects keep their order, numbers become Double. */
private class Json(private val s: String) {
    private var i = 0
    fun parse(): Any? { val v = value(); ws(); require(i == s.length) { "trailing data at $i" }; return v }
    private fun ws() { while (i < s.length && s[i] in " \t\r\n") i++ }
    private fun value(): Any? {
        ws()
        return when (val c = s[i]) {
            '{' -> obj()
            '[' -> arr()
            '"' -> str()
            't' -> lit("true", true)
            'f' -> lit("false", false)
            'n' -> lit("null", null)
            else -> if (c == '-' || c.isDigit()) num() else error("unexpected '$c' at $i")
        }
    }
    private fun lit(w: String, v: Any?): Any? { require(s.startsWith(w, i)) { "bad literal at $i" }; i += w.length; return v }
    private fun num(): Double {
        val st = i
        while (i < s.length && (s[i].isDigit() || s[i] in "+-.eE")) i++
        return s.substring(st, i).toDouble()
    }
    private fun str(): String {
        val sb = StringBuilder(); i++
        while (true) {
            val c = s[i++]
            when (c) {
                '"' -> return sb.toString()
                '\\' -> when (val e = s[i++]) {
                    'u' -> { sb.append(s.substring(i, i + 4).toInt(16).toChar()); i += 4 }
                    'n' -> sb.append('\n'); 't' -> sb.append('\t'); 'r' -> sb.append('\r')
                    'b' -> sb.append('\b'); 'f' -> sb.append('\u000c')
                    else -> sb.append(e)
                }
                else -> sb.append(c)
            }
        }
    }
    private fun arr(): List<Any?> {
        val out = ArrayList<Any?>(); i++; ws()
        if (s[i] == ']') { i++; return out }
        while (true) { out.add(value()); ws(); if (s[i++] == ']') return out }
    }
    private fun obj(): Map<String, Any?> {
        val out = LinkedHashMap<String, Any?>(); i++; ws()
        if (s[i] == '}') { i++; return out }
        while (true) {
            ws(); val k = str(); ws(); require(s[i++] == ':') { "expected : at $i" }
            require(k !in out) { "duplicate member $k" }
            out[k] = value(); ws()
            if (s[i++] == '}') return out
        }
    }
}
