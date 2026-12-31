// SPDX-License-Identifier: MIT
// The IceBreaker converter (theme thread): IceBreaker's default look → an IceTheme pack for the Compose
// receiver, driven by IceBreaker's app profile. Part of that look is a token file and part is Kotlin, so
// `drawnColours` repeats the Kotlin exactly, single precision and truncation included, and the pack carries
// the results as values. When someone picks their own accent, IceBreaker works its colours out again itself:
// the pack's values are right for the pack's accent only.
import { derive, srgbColor } from '../color.ts';
import { parseColor, sameValue, type Color } from './css.ts';
import { json, LICENSE_TEXT, licenseLine, NOTICE, roleType, semver, toTree, type Expected, type Scheme } from './icerom.ts';

const f = Math.fround;
type Rgb = [number, number, number];
const rgbOf = (hex: string): Rgb => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)) as Rgb;
const hexOf = (c: Rgb) => `#${c.map((v) => v.toString(16).padStart(2, '0')).join('')}`;

/** Theme.kt `colorToHsv`: a Compose colour back to 0–255 by truncation, then PlatformColor.desktop.kt `colorToHSV`. */
function toHsv(hex: string): [number, number, number] {
  const [r, g, b] = rgbOf(hex).map((v) => f(Math.trunc(f(f(v / 255) * 255)) / 255));
  const max = Math.max(r, g, b), min = Math.min(r, g, b), delta = f(max - min);
  let h = 0;
  if (delta !== 0) h = max === r ? f(60 * f(f(f(g - b) / delta) % 6)) : max === g ? f(60 * f(f(f(b - r) / delta) + 2)) : f(60 * f(f(f(r - g) / delta) + 4));
  if (h < 0) h = f(h + 360);
  return [h, max === 0 ? 0 : f(delta / max), max];
}
/** PlatformColor.desktop.kt `HSVToColor`. */
function fromHsv([h0, s0, v0]: [number, number, number]): string {
  const h = f(f(f(h0 % 360) + 360) % 360), s = Math.min(1, Math.max(0, s0)), v = Math.min(1, Math.max(0, v0));
  const c = f(v * s), x = f(c * f(1 - Math.abs(f(f(f(h / 60) % 2) - 1)))), m = f(v - c);
  const [r, g, b] = [[c, x, 0], [x, c, 0], [0, c, x], [0, x, c], [x, 0, c], [c, 0, x]][Math.trunc(f(h / 60))] ?? [c, 0, x];
  return hexOf([r, g, b].map((ch) => Math.min(255, Math.max(0, Math.floor(f(f(ch + m) * 255) + 0.5)))) as Rgb);
}
/** Theme.kt `toContainerDark`, `toContainerLight` and `darken`. */
export const containerDark = (hex: string) => { const [h, s] = toHsv(hex); return fromHsv([h, f(s * f(0.3)), f(0.22)]); };
export const containerLight = (hex: string) => { const [h, s] = toHsv(hex); return fromHsv([h, f(s * f(0.2)), f(0.95)]); };
export const darken = (hex: string) => { const [h, s, v] = toHsv(hex); return fromHsv([h, s, f(v * f(0.6))]); };

/** Material 3's own error colours, which IceBreaker never sets: Compose Material 3 1.7.3, the version it pins (tokens/PaletteTokens, ColorDarkTokens, ColorLightTokens). */
export const MATERIAL_ERROR: Record<Scheme, Record<string, string>> = {
  dark: { error: '#f2b8b5', onError: '#601410', errorContainer: '#8c1d18', onErrorContainer: '#f9dedc' },
  light: { error: '#b3261e', onError: '#ffffff', errorContainer: '#f9dedc', onErrorContainer: '#410e0b' },
};

export interface TextStyle { fontFamily: string; fontSize: number; lineHeight: number; fontWeight: number; letterSpacing?: number }

/** Every colour slot IceBreaker's theme code fills with default settings, for one scheme and accent (the pack's: `scheme.primary`). */
export function drawnColours(tokens: any, scheme: Scheme, accent?: string): Record<string, string> {
  const s = tokens.color.scheme[scheme], sem = tokens.color.semantic[scheme], dark = scheme === 'dark';
  const hex = (v: string) => { const c = parseColor(v); if (!c) throw new Error(`tokens.json: ${v} is not a colour`); return c.hex; };
  const at = (v: string, alpha: number) => { const [r, g, b] = rgbOf(hex(v)); return `rgba(${r}, ${g}, ${b}, ${alpha})`; };
  const line = (v: any) => at(v.color, v.alpha);
  const primary = hex(accent ?? s.primary), text = hex(s.onSurface);
  const container = dark ? containerDark : containerLight, onContainer = (c: string) => (dark ? c : darken(c));
  // `effectiveSecondary` is the accent until the user picks a second colour, so `scheme.secondary` is never drawn
  const group = (name: string, c: string) => ({ [`cs.${name}`]: c, [`cs.on${name[0].toUpperCase()}${name.slice(1)}`]: '#ffffff', [`cs.${name}Container`]: container(c), [`cs.on${name[0].toUpperCase()}${name.slice(1)}Container`]: onContainer(c) });
  const difficulty = hex(tokens.color.domain.difficulty);
  // Compose's `lerp` for colours mixes in OKLab
  const lightened = derive.mix(srgbColor(rgbOf(difficulty).map((v) => v / 255) as Rgb), srgbColor([1, 1, 1]), 0.25).hex!;
  const semantic = Object.fromEntries(['success', 'warning', 'info', 'progress'].flatMap((n) => {
    const c = hex(sem[n]), k = `launcher.semanticColors.`, N = n[0].toUpperCase() + n.slice(1);
    return [[`${k}${n}`, c], [`${k}${n}Container`, container(c)], [`${k}on${N}Container`, onContainer(c)]];
  }));
  return {
    'palette.effectivePrimary': primary, 'palette.effectiveSecondary': primary,
    ...group('primary', primary), ...group('secondary', primary), ...group('tertiary', primary),
    'cs.background': hex(s.background), 'cs.onBackground': text, 'cs.surface': hex(s.surface), 'cs.onSurface': text,
    'cs.surfaceVariant': hex(s.surfaceVariant), 'cs.onSurfaceVariant': at(text, 0.8), 'cs.outline': line(s.outline), 'cs.outlineVariant': line(s.outlineVariant),
    ...Object.fromEntries(Object.entries(MATERIAL_ERROR[scheme]).map(([k, v]) => [`cs.${k}`, v])),
    'argosy.focusAccent': primary, 'argosy.destructive': dark ? lightened : difficulty,
    'argosy.surfaceBase': hex(s.surface), 'argosy.surfaceRaised': hex(s.surfaceVariant), 'argosy.surfaceElevated': hex(s.surfaceElevated),
    'argosy.hairlineLow': line(s.outlineVariant), 'argosy.hairlineHigh': line(s.outline),
    'argosy.textPrimary': text, 'argosy.textDim': at(text, 0.7), 'argosy.textMute': at(text, dark ? 0.45 : 0.55),
    'launcher.focusGlowColor': at(primary, 0.4), 'launcher.overlayLight': 'rgba(0, 0, 0, 0.3)', 'launcher.overlayDark': 'rgba(0, 0, 0, 0.7)',
    ...semantic,
  };
}

export interface IceBreakerOptions { license: string; licenseText?: Buffer; source: { repository: string; ref: string } }
export interface IceBreakerResult { files: Map<string, string | Buffer>; expected: Expected[]; problems: string[] }

export function convertIceBreaker(tokens: any, profile: any, opts: IceBreakerOptions): IceBreakerResult {
  if (!opts?.license) throw new Error('a licence for the converted pack is required (--license)');
  const problems: string[] = [], expected: Expected[] = [], files = new Map<string, string | Buffer>();
  const drawn: Record<Scheme, Record<string, string>> = { dark: drawnColours(tokens, 'dark'), light: drawnColours(tokens, 'light') };
  const base: Record<string, { type: string; value: unknown }> = {}, dark: typeof base = {}, light: typeof base = {};
  const entries = [
    ...Object.entries<any>(profile.roles ?? {}).filter(([, t]) => t.length).map(([path, targets]) => ({ path, type: roleType(path), targets })),
    ...(profile.appTokens ?? []).map((a: any) => ({ path: a.path, type: a.type, targets: a.targets ?? [] })),
  ];
  const mapped = new Set<string>();
  for (const e of entries) {
    const names: string[] = e.targets.map((t: any) => (typeof t === 'string' ? t : t.name));
    names.forEach((n) => mapped.add(n));
    if (e.type === 'typography') { // the same in both schemes
      const style: TextStyle | undefined = tokens.typography[names[0].replace(/^typography\./, '')];
      if (!style || names.length !== 1) { problems.push(`${e.path}: ${names.join(', ')} is not one of IceBreaker's text styles`); continue; }
      if (style.fontFamily !== 'SansSerif') { problems.push(`${e.path}: ${style.fontFamily} is not converted yet`); continue; }
      const css = JSON.stringify(style);
      expected.push({ target: { name: names[0] }, type: e.type, path: e.path, values: { dark: css, light: css } });
      base[e.path] = { type: e.type, value: { fontFamily: e.path === 'type.display' || e.path === 'type.title' ? '{font.display}' : '{font.body}', fontSize: { value: style.fontSize, unit: 'px' }, fontWeight: style.fontWeight, lineHeight: Math.round((style.lineHeight / style.fontSize) * 1e6) / 1e6, letterSpacing: { value: style.letterSpacing ?? 0, unit: 'px' } } };
      continue;
    }
    const per: Partial<Record<Scheme, Color>> = {};
    for (const scheme of ['dark', 'light'] as const) for (const n of names) {
      const css = drawn[scheme][n], v = css === undefined ? null : parseColor(css);
      if (!v) { problems.push(`${n}: IceBreaker's theme code fills no such slot`); continue; }
      if (!per[scheme]) per[scheme] = v;
      else if (!sameValue(per[scheme], v)) problems.push(`${e.path}: its targets disagree in ${scheme} (${names.join(', ')}); give ${n} its own app token`);
    }
    for (const n of names) if (drawn.dark[n] !== undefined) expected.push({ target: { name: n }, type: e.type, path: e.path, values: { dark: drawn.dark[n], light: drawn.light[n] } });
    if (!per.dark || !per.light) continue;
    if (sameValue(per.dark, per.light)) base[e.path] = { type: e.type, value: per.dark };
    else { dark[e.path] = { type: e.type, value: per.dark }; light[e.path] = { type: e.type, value: per.light }; }
  }
  for (const n of Object.keys(drawn.dark)) if (!mapped.has(n)) problems.push(`${n}: not in IceBreaker's profile`);

  // Android's sans-serif, which IceBreaker draws with the Roboto it bundles; the pack ships no font
  for (const r of ['font.body', 'font.display']) base[r] = { type: 'fontFamily', value: ['sans-serif'] };
  const rad = tokens.dimension.radius; // compile-time constants today, so not in the profile; true of the look all the same
  for (const [role, v] of [['radius.small', rad.sm], ['radius.medium', rad.md], ['radius.large', rad.lg], ['radius.card', rad.md]] as const) base[role] = { type: 'dimension', value: { value: v, unit: 'px' } };

  files.set('tokens/base.tokens.json', json(toTree(base)));
  files.set('tokens/dark.tokens.json', json(toTree(dark)));
  files.set('tokens/light.tokens.json', json(toTree(light)));
  files.set('pack.resolver.json', json({
    version: '2025.10', name: 'IceBreaker',
    sets: { base: { sources: [{ $ref: 'tokens/base.tokens.json' }] } },
    modifiers: { scheme: { contexts: { dark: [{ $ref: 'tokens/dark.tokens.json' }], light: [{ $ref: 'tokens/light.tokens.json' }] }, default: 'dark' } },
    resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/scheme' }],
  }));
  files.set('theme.json', json({
    $schema: '../../spec/schema/theme.schema.json', spec: '0.2.0-draft', id: 'icebreaker-default', name: 'IceBreaker', version: semver('1.0.0'),
    description: "IceBreaker's own look with its default settings, converted so that applying it changes nothing. Values only: IceBreaker brings its own font, sounds and art.",
    author: { name: 'IceBreaker' }, license: opts.license, licenseFiles: [...(opts.licenseText ? [LICENSE_TEXT] : []), NOTICE], tags: ['icebreaker', 'dark', 'light'],
    targets: { receivers: ['compose'], apps: ['icebreaker'] }, resolver: 'pack.resolver.json', preview: { layout: 'preview/layout.svg' },
  }));
  if (opts.licenseText) files.set(LICENSE_TEXT, opts.licenseText);
  files.set(NOTICE, [
    'IceBreaker (icebreaker-default): from IceBreaker', '', `Source: ${opts.source.repository}, commit ${opts.source.ref}`,
    licenseLine(opts.license, opts.licenseText), '',
    'IceBreaker is an independent fork of Argosy (https://github.com/rommapp/argosy-launcher) by the rommapp team, under the same licence.',
    'The pack holds colours and text sizes read from design-system-docs/tokens.json and worked out as the theme code',
    '(shared/src/commonMain/kotlin/com/nendo/argosy/ui/theme) does. No files are copied.', '',
  ].join('\n'));
  return { files, expected, problems };
}
