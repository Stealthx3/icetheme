// SPDX-License-Identifier: MIT
// The colour nearest to a given one that reaches a contrast on every ground named. All 16.7 million sRGB colours are
// tried; nearest is by distance in OKLab, where equal steps look about equally large. The hue stays within 2 degrees.
import { linearSrgbToOklab } from '../../dist/src/color.js';

export const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
export const hexOf = (c) => '#' + c.map((x) => Math.round(x).toString(16).padStart(2, '0')).join('');
/** `hex` at strength `a` over an opaque ground, as a screen draws it. */
export const over = (hex, a, ground) => hexOf(rgb(hex).map((x, i) => a * x + (1 - a) * rgb(ground)[i]));

const LIN = Array.from({ length: 256 }, (_, i) => { const x = i / 255; return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4; });
const lum = ([r, g, b]) => 0.2126 * LIN[r] + 0.7152 * LIN[g] + 0.0722 * LIN[b];
const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
export const contrast = (a, b) => ratio(lum(rgb(a)), lum(rgb(b)));
const lab = (c) => linearSrgbToOklab(c.map((x) => LIN[x]));
/** Distance in OKLab times 100: about 2 is just visible side by side. */
export const distance = (a, b) => { const p = lab(rgb(a)), q = lab(rgb(b)); return 100 * Math.hypot(p[0] - q[0], p[1] - q[1], p[2] - q[2]); };

/** `need` is a list of [ground, ratio]; the colour found reaches each by `spare` more, since a mix on screen rounds. */
export function nearest(from, need, spare = 0.03) {
  const o = lab(rgb(from)), lit = need.map(([g, min]) => [lum(rgb(g)), min + spare]), hue = Math.atan2(o[2], o[1]), grey = Math.hypot(o[1], o[2]) < 0.02;
  let best = null, d = Infinity;
  for (let r = 0; r < 256; r++) for (let g = 0; g < 256; g++) for (let b = 0; b < 256; b++) {
    const l = lum([r, g, b]);
    if (!lit.every(([x, min]) => ratio(l, x) >= min)) continue;
    const [L, A, B] = lab([r, g, b]), e = (L - o[0]) ** 2 + (A - o[1]) ** 2 + (B - o[2]) ** 2;
    if (e >= d) continue;
    if (!grey) { const t = Math.abs(Math.atan2(B, A) - hue); if (Math.min(t, 2 * Math.PI - t) > Math.PI / 90) continue; }
    d = e; best = [r, g, b];
  }
  return best && hexOf(best);
}
/** The lowest strength, in whole percent, at which a translucent colour reaches `min` on every ground. */
export function strength(hex, grounds, min, spare = 0.03) {
  for (let a = 1; a <= 100; a++) if (grounds.every((g) => contrast(over(hex, a / 100, g), g) >= min + spare)) return a / 100;
  return null;
}
