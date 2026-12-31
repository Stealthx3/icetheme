// SPDX-License-Identifier: MIT
// Colour maths for DTCG 2025.10 colour objects: conversion of the 14 colour spaces to sRGB,
// WCAG contrast, and the role derivations in spec/roles.json (copy, alpha, over, mix, contrast-pick).
// Matrices and transfer functions follow the sample code of CSS Color 4 (W3C Candidate Recommendation Draft, 17 December
// 2026), the draft receiver standard R4 names; OKLab follows its published definition.

export interface Color {
  colorSpace: string;
  components: (number | 'none')[];
  alpha?: number;
  hex?: string;
}

type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

const mul = (m: Mat3, v: Vec3): Vec3 => [
  m[0][0] * v[0] + m[0][1] * v[1] + m[0][2] * v[2],
  m[1][0] * v[0] + m[1][1] * v[1] + m[1][2] * v[2],
  m[2][0] * v[0] + m[2][1] * v[1] + m[2][2] * v[2],
];

const XYZ_TO_LIN_SRGB: Mat3 = [
  [3.2409699419045226, -1.537383177570094, -0.4986107602930034],
  [-0.9692436362808796, 1.8759675015077202, 0.04155505740717559],
  [0.05563007969699366, -0.20397695888897652, 1.0569715142428786],
];
const LIN_SRGB_TO_XYZ: Mat3 = [
  [0.41239079926595934, 0.357584339383878, 0.1804807884018343],
  [0.21263900587151027, 0.715168678767756, 0.07219231536073371],
  [0.01933081871559182, 0.11919477979462598, 0.9505321522496607],
];
const LIN_P3_TO_XYZ: Mat3 = [
  [0.4865709486482162, 0.26566769316909306, 0.1982172852343625],
  [0.2289745640697488, 0.6917385218365064, 0.079286914093745],
  [0, 0.04511338185890264, 1.043944368900976],
];
const LIN_A98_TO_XYZ: Mat3 = [
  [0.5766690429101305, 0.1855582379065463, 0.1882286462349947],
  [0.29734497525053605, 0.6273635662554661, 0.07529145849399788],
  [0.02703136138641234, 0.07068885253582723, 0.9913375368376388],
];
const LIN_REC2020_TO_XYZ: Mat3 = [
  [0.6369580483012914, 0.14461690358620832, 0.1688809751641721],
  [0.2627002120112671, 0.6779980715188708, 0.05930171646986196],
  [0, 0.028072693049087428, 1.060985057710791],
];
const LIN_PROPHOTO_TO_XYZ_D50: Mat3 = [
  [0.7977666449006423, 0.13518129740053308, 0.0313477341283922],
  [0.2880748288194013, 0.711835234241873, 0.00008993693872564],
  [0, 0, 0.8251046025104602],
];
const D50_TO_D65: Mat3 = [
  [0.955473421488075, -0.02309845494876471, 0.06325924320057072],
  [-0.0283697093338637, 1.0099953980813041, 0.021041441191917323],
  [0.012314014864481998, -0.020507649298898964, 1.330365926242124],
];
const D50_WHITE: Vec3 = [0.3457 / 0.3585, 1, (1 - 0.3457 - 0.3585) / 0.3585];

const srgbToLinear = (x: number) => { const a = Math.abs(x); return a <= 0.04045 ? x / 12.92 : Math.sign(x) * ((a + 0.055) / 1.055) ** 2.4; };
const linearToSrgb = (x: number) => { const a = Math.abs(x); return a <= 0.0031308 ? x * 12.92 : Math.sign(x) * (1.055 * a ** (1 / 2.4) - 0.055); };
const a98ToLinear = (x: number) => Math.sign(x) * Math.abs(x) ** (563 / 256);
const prophotoToLinear = (x: number) => (Math.abs(x) <= 16 / 512 ? x / 16 : Math.sign(x) * Math.abs(x) ** 1.8);
const rec2020ToLinear = (x: number) => Math.sign(x) * Math.abs(x) ** 2.4; // §10.8: gamma 2.40 (BT.1886); older drafts had BT.2020's camera curve

function labToXyzD50([l, a, b]: Vec3): Vec3 {
  const k = 24389 / 27, e = 216 / 24389;
  const f1 = (l + 16) / 116, f0 = a / 500 + f1, f2 = f1 - b / 200;
  const x = f0 ** 3 > e ? f0 ** 3 : (116 * f0 - 16) / k;
  const y = l > k * e ? ((l + 16) / 116) ** 3 : l / k;
  const z = f2 ** 3 > e ? f2 ** 3 : (116 * f2 - 16) / k;
  return [x * D50_WHITE[0], y * D50_WHITE[1], z * D50_WHITE[2]];
}
const polarToRect = (l: number, c: number, h: number): Vec3 => [l, c * Math.cos((h * Math.PI) / 180), c * Math.sin((h * Math.PI) / 180)];

export function oklabToLinearSrgb([L, a, b]: Vec3): Vec3 {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [
    4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s,
    -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s,
    -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s,
  ];
}
export function linearSrgbToOklab([r, g, b]: Vec3): Vec3 {
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [
    0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s,
    1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s,
    0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s,
  ];
}

function hslToSrgb(h: number, s: number, l: number): Vec3 {
  h = ((h % 360) + 360) % 360; s /= 100; l /= 100;
  const f = (n: number) => { const k = (n + h / 30) % 12; const a = s * Math.min(l, 1 - l); return l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)); };
  return [f(0), f(8), f(4)];
}
function hwbToSrgb(h: number, w: number, bl: number): Vec3 {
  w /= 100; bl /= 100;
  if (w + bl >= 1) { const g = w / (w + bl); return [g, g, g]; }
  return hslToSrgb(h, 100, 50).map((c) => c * (1 - w - bl) + w) as Vec3;
}

/** Linear-light sRGB of a colour (unclamped; out-of-gamut values are kept). */
export function toLinearSrgb(c: Color): Vec3 {
  const [x, y, z] = c.components.map((v) => (v === 'none' ? 0 : v)) as Vec3;
  switch (c.colorSpace) {
    case 'srgb': return [x, y, z].map(srgbToLinear) as Vec3;
    case 'srgb-linear': return [x, y, z];
    case 'hsl': return hslToSrgb(x, y, z).map(srgbToLinear) as Vec3;
    case 'hwb': return hwbToSrgb(x, y, z).map(srgbToLinear) as Vec3;
    case 'display-p3': return mul(XYZ_TO_LIN_SRGB, mul(LIN_P3_TO_XYZ, [x, y, z].map(srgbToLinear) as Vec3));
    case 'a98-rgb': return mul(XYZ_TO_LIN_SRGB, mul(LIN_A98_TO_XYZ, [x, y, z].map(a98ToLinear) as Vec3));
    case 'rec2020': return mul(XYZ_TO_LIN_SRGB, mul(LIN_REC2020_TO_XYZ, [x, y, z].map(rec2020ToLinear) as Vec3));
    case 'prophoto-rgb': return mul(XYZ_TO_LIN_SRGB, mul(D50_TO_D65, mul(LIN_PROPHOTO_TO_XYZ_D50, [x, y, z].map(prophotoToLinear) as Vec3)));
    case 'xyz-d65': return mul(XYZ_TO_LIN_SRGB, [x, y, z]);
    case 'xyz-d50': return mul(XYZ_TO_LIN_SRGB, mul(D50_TO_D65, [x, y, z]));
    case 'lab': return mul(XYZ_TO_LIN_SRGB, mul(D50_TO_D65, labToXyzD50([x, y, z])));
    case 'lch': return mul(XYZ_TO_LIN_SRGB, mul(D50_TO_D65, labToXyzD50(polarToRect(x, y, z))));
    case 'oklab': return oklabToLinearSrgb([x, y, z]);
    case 'oklch': return oklabToLinearSrgb(polarToRect(x, y, z));
    default: throw new Error(`unknown colour space ${c.colorSpace}`);
  }
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const round4 = (x: number) => Math.round(x * 1e4) / 1e4 + 0; // + 0 turns -0 into 0
const hex2 = (x: number) => Math.round(clamp01(x) * 255).toString(16).padStart(2, '0');

/** Gamma-encoded sRGB components, clamped to the gamut. */
export function toSrgb(c: Color): Vec3 {
  if (c.colorSpace === 'srgb') return c.components.map((v) => clamp01(v === 'none' ? 0 : v)) as Vec3;
  return toLinearSrgb(c).map((v) => clamp01(linearToSrgb(v))) as Vec3;
}

/** A DTCG sRGB colour object with a 6-digit `hex` fallback. */
export function srgbColor(rgb: Vec3, alpha = 1): Color {
  const out: Color = { colorSpace: 'srgb', components: rgb.map((v) => round4(clamp01(v))) };
  if (alpha < 1) out.alpha = round4(clamp01(alpha));
  out.hex = `#${rgb.map(hex2).join('')}`;
  return out;
}

/** The same colour as an sRGB object (identity for sRGB input apart from adding `hex`). */
export function asSrgb(c: Color): Color {
  if (c.colorSpace === 'srgb' && c.hex) return c;
  return srgbColor(toSrgb(c), c.alpha ?? 1);
}

/** WCAG 2 relative luminance of an opaque colour. */
export const luminance = (rgb: Vec3) => {
  const [r, g, b] = rgb.map(srgbToLinear);
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
};

/** `fg` composited over the opaque `bg`, in gamma-encoded sRGB (as browsers composite). */
export function composite(fg: Color, bg: Color): Vec3 {
  const a = fg.alpha ?? 1, f = toSrgb(fg), b = toSrgb(bg);
  return [0, 1, 2].map((i) => f[i] * a + b[i] * (1 - a)) as Vec3;
}

/** WCAG contrast ratio of `fg` (alpha composited) on the opaque `bg`. */
export function contrast(fg: Color, bg: Color): number {
  const l1 = luminance(composite(fg, bg)), l2 = luminance(toSrgb(bg));
  return (Math.max(l1, l2) + 0.05) / (Math.min(l1, l2) + 0.05);
}

export const derive = {
  copy: (of: Color): Color => of,
  alpha: (of: Color, amount: number): Color => srgbColor(toSrgb(of), (of.alpha ?? 1) * amount),
  over: (of: Color, base: Color, amount: number): Color => srgbColor(composite({ ...of, alpha: (of.alpha ?? 1) * amount }, base)),
  mix(of: Color, toward: Color, amount: number): Color {
    const a = linearSrgbToOklab(toLinearSrgb(of)), b = linearSrgbToOklab(toLinearSrgb(toward));
    const m = [0, 1, 2].map((i) => a[i] + (b[i] - a[i]) * amount) as Vec3;
    const alpha = (of.alpha ?? 1) + ((toward.alpha ?? 1) - (of.alpha ?? 1)) * amount;
    return srgbColor(oklabToLinearSrgb(m).map((v) => linearToSrgb(v)) as Vec3, alpha);
  },
  contrastPick(against: Color, candidates: Color[]): Color {
    let best = candidates[0], bestRatio = -1;
    for (const c of candidates) { const r = contrast(c, against); if (r > bestRatio) { best = c; bestRatio = r; } }
    return best;
  },
};
