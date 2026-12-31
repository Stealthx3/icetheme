// SPDX-License-Identifier: MIT
// CSS values as the apps write them → DTCG 2025.10 values, for the converters.
// Each parser returns null for anything it cannot represent exactly, so a converter never guesses:
// a value it can't parse is reported, not approximated.

export interface Color { colorSpace: 'srgb'; components: number[]; alpha?: number; hex: string }
export interface Dimension { value: number; unit: 'px' | 'rem' }
export interface Shadow { color: Color; offsetX: Dimension; offsetY: Dimension; blur: Dimension; spread: Dimension; inset?: boolean }

const r4 = (x: number) => Math.round(x * 1e4) / 1e4 + 0;
const hex2 = (n: number) => Math.round(n).toString(16).padStart(2, '0');

/** `#rgb`, `#rrggbb`, `rgb()`/`rgba()` with commas or spaces, or `transparent`. */
export function parseColor(css: string): Color | null {
  const s = css.trim().toLowerCase();
  if (s === 'transparent') return { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0, hex: '#000000' };
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/.exec(s);
  if (m) {
    const h = m[1].length === 3 ? m[1].split('').map((c) => c + c).join('') : m[1];
    const rgb = [0, 2, 4].map((i) => parseInt(h.slice(i, i + 2), 16));
    return { colorSpace: 'srgb', components: rgb.map((v) => r4(v / 255)), hex: `#${h}` };
  }
  m = /^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*(?:[,/]\s*([\d.]+%?)\s*)?\)$/.exec(s);
  if (m) {
    const rgb = [m[1], m[2], m[3]].map(Number);
    if (rgb.some((v) => !(v >= 0 && v <= 255))) return null;
    let a = m[4] === undefined ? 1 : m[4].endsWith('%') ? Number(m[4].slice(0, -1)) / 100 : Number(m[4]);
    if (!(a >= 0 && a <= 1)) return null;
    a = r4(a);
    return { colorSpace: 'srgb', components: rgb.map((v) => r4(v / 255)), ...(a < 1 ? { alpha: a } : {}), hex: `#${rgb.map(hex2).join('')}` };
  }
  return null;
}

/** `12px`, `0`, `1.5rem`. */
export function parseDimension(css: string): Dimension | null {
  const s = css.trim();
  if (s === '0') return { value: 0, unit: 'px' };
  const m = /^(-?\d*\.?\d+)(px|rem)$/.exec(s);
  return m ? { value: Number(m[1]), unit: m[2] as 'px' | 'rem' } : null;
}

export function parseDuration(css: string): { value: number; unit: 'ms' | 's' } | null {
  const m = /^(\d*\.?\d+)(ms|s)$/.exec(css.trim());
  return m ? { value: Number(m[1]), unit: m[2] as 'ms' | 's' } : null;
}

export function parseCubicBezier(css: string): [number, number, number, number] | null {
  const m = /^cubic-bezier\(\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*,\s*(-?[\d.]+)\s*\)$/.exec(css.trim());
  if (!m) return null;
  const v = m.slice(1, 5).map(Number) as [number, number, number, number];
  return v[0] >= 0 && v[0] <= 1 && v[2] >= 0 && v[2] <= 1 ? v : null;
}

/** A font list: `"Segoe UI", -apple-system, system-ui, sans-serif` → its names, unquoted. */
export function parseFontFamily(css: string): string[] | null {
  const out: string[] = [];
  for (const part of css.split(',')) {
    const p = part.trim();
    const q = /^"([^"]+)"$|^'([^']+)'$/.exec(p);
    if (q) out.push(q[1] ?? q[2]);
    else if (/^[a-zA-Z-][a-zA-Z0-9 -]*$/.test(p)) out.push(p);
    else return null;
  }
  return out.length ? out : null;
}

export function parseNumber(css: string): number | null {
  const s = css.trim();
  return /^-?\d*\.?\d+$/.test(s) ? Number(s) : null;
}

/** Splits at the commas outside brackets. */
function splitTop(s: string): string[] {
  const out: string[] = [];
  let depth = 0, start = 0;
  for (let i = 0; i < s.length; i++) {
    if (s[i] === '(') depth++;
    else if (s[i] === ')') depth--;
    else if (s[i] === ',' && depth === 0) { out.push(s.slice(start, i)); start = i + 1; }
  }
  return [...out, s.slice(start)];
}

/** `none`, or one or more `offsetX offsetY blur? spread? color` layers (color last, as the apps write them). */
export function parseShadow(css: string): Shadow[] | null {
  const s = css.trim();
  if (s === 'none') return [];
  const out: Shadow[] = [];
  for (const layer of splitTop(s)) {
    const m = /^\s*(inset\s+)?((?:-?[\d.]+(?:px|rem)?\s+){1,3}-?[\d.]+(?:px|rem)?)\s+(.+?)\s*$/.exec(layer);
    if (!m) return null;
    const dims = m[2].trim().split(/\s+/).map(parseDimension);
    const color = parseColor(m[3]);
    if (dims.some((d) => !d) || !color || dims.length < 2) return null;
    const [offsetX, offsetY, blur = { value: 0, unit: 'px' as const }, spread = { value: 0, unit: 'px' as const }] = dims as Dimension[];
    out.push({ color, offsetX, offsetY, blur, spread, ...(m[1] ? { inset: true } : {}) });
  }
  return out;
}

export interface Gradient { angle: number; stops: { color: Color; position: number }[] }

/** `linear-gradient(135deg, #a18fff, #6043c8)`: its angle, which an app profile holds, and its stops, which a pack does. */
export function parseGradient(css: string): Gradient | null {
  const m = /^linear-gradient\((.*)\)$/s.exec(css.trim());
  if (!m) return null;
  const parts = splitTop(m[1]).map((p) => p.trim());
  const deg = /^(-?[\d.]+)deg$/.exec(parts[0]);
  if (deg) parts.shift();
  if (parts.length < 2) return null;
  const stops: Gradient['stops'] = [];
  for (const [i, p] of parts.entries()) {
    const at = /^(.*?)\s+([\d.]+)%$/.exec(p), color = parseColor(at ? at[1] : p);
    if (!color || (!at && parts.length > 2 && i > 0 && i < parts.length - 1)) return null; // a middle stop without a place is the browser's to work out
    stops.push({ color, position: at ? r4(Number(at[2]) / 100) : i === 0 ? 0 : 1 });
  }
  return stops.every((s, i) => s.position <= 1 && (i === 0 || s.position >= stops[i - 1].position)) ? { angle: deg ? Number(deg[1]) : 180, stops } : null;
}

/** `1.1em`, `50%`: a length relative to the element that uses it, for `org.icesuite.relative`. */
export function parseRelative(css: string): { value: number; unit: 'em' | '%' } | null {
  const m = /^(\d*\.?\d+)(em|%)$/.exec(css.trim());
  return m ? { value: Number(m[1]), unit: m[2] as 'em' | '%' } : null;
}

/** Parse a CSS value as a DTCG value of `type`; null when it can't be represented exactly. */
export function parseAs(type: string, css: string): unknown {
  switch (type) {
    case 'color': return parseColor(css);
    case 'dimension': return parseDimension(css);
    case 'duration': return parseDuration(css);
    case 'cubicBezier': return parseCubicBezier(css);
    case 'fontFamily': return parseFontFamily(css);
    case 'fontWeight': case 'number': return parseNumber(css);
    case 'shadow': return parseShadow(css);
    case 'gradient': return parseGradient(css)?.stops ?? null;
    default: return null;
  }
}

/** Two DTCG values the same on screen: colour channels within half an 8-bit step, numbers within 1e-6. */
export function sameValue(a: unknown, b: unknown): boolean {
  if (typeof a === 'number' && typeof b === 'number') return Math.abs(a - b) < 1e-6;
  if (Array.isArray(a) && Array.isArray(b)) return a.length === b.length && a.every((x, i) => sameValue(x, b[i]));
  if (a && b && typeof a === 'object' && typeof b === 'object') {
    const ca = a as any, cb = b as any;
    if (ca.colorSpace && cb.colorSpace) {
      if (ca.colorSpace !== cb.colorSpace) return false;
      const alpha = (x: any) => (x.alpha ?? 1);
      if (Math.abs(alpha(ca) - alpha(cb)) > 0.5 / 255) return false;
      if (alpha(ca) === 0) return true; // fully transparent: the channels don't show
      return ca.components.every((x: number, i: number) => Math.abs(x - cb.components[i]) <= 0.5 / 255);
    }
    const keys = new Set([...Object.keys(ca), ...Object.keys(cb)].filter((k) => k !== 'hex'));
    return [...keys].every((k) => sameValue(ca[k], cb[k]));
  }
  return a === b;
}
