// SPDX-License-Identifier: MIT
// What the pack's tokens are as CSS, and where they go (R4, R5): each block of the reference plan (`src/webplan.ts`) with the
// values of its variant. The result is one style sheet, written whole before any of it is used.
import { derive, toSrgb, type Color } from '../../../src/color.ts';
import { policy, roles, vocabulary } from '../../../src/data.ts';
import type { ReceiverLike } from '../../../src/contexts.ts';
import { isDocumentTarget, targetsOf, type Target } from '../../../src/targets.ts';
import { blockPlan, fontStack, type Block } from '../../../src/webplan.ts';
import { variantOf } from './pack.ts';

interface Token { type: string; value: any; relative?: any }
type Tokens = Record<string, Token>;
/** What the page gives: the receiver's names for the pack's fonts, and the font list a target holds without a pack, as CSS; '' when nobody knows it. */
export interface Fonts { registered: Record<string, string>; without: (target: string) => string }

/** As RFC 8785 writes it. A sum that left the range of numbers becomes one that CSS still reads and limits. */
export const number = (n: number) => JSON.stringify(Number.isFinite(n) ? n + 0 : n > 0 ? 1e30 : n < 0 ? -1e30 : 0);
const clean = (c: Color) => c.components.map((x) => number(x === 'none' ? 0 : Math.abs(x) < 1e9 ? Math.round(x * 1e6) / 1e6 : x));
const WEIGHTS: Record<string, number> = {
  thin: 100, hairline: 100, 'extra-light': 200, 'ultra-light': 200, light: 300, normal: 400, regular: 400, book: 400, medium: 500,
  'semi-bold': 600, 'demi-bold': 600, bold: 700, 'extra-bold': 800, 'ultra-bold': 800, black: 900, heavy: 900, 'extra-black': 950, 'ultra-black': 950,
};

/** A colour by its components and never by its `hex`. One outside sRGB stays as it is, for a screen that can show it. */
export function cssColor(c: Color): string {
  const alpha = c.alpha ?? 1, end = alpha < 1 ? ` / ${number(alpha)}` : '', [a, b, d] = clean(c);
  switch (c.colorSpace) {
    case 'srgb': case 'hsl': case 'hwb': return `rgb(${toSrgb(c).map((x) => number(Math.round(x * 255e3) / 1e3)).join(' ')}${end})`;
    case 'lab': case 'oklab': case 'lch': case 'oklch': return `${c.colorSpace}(${a} ${b} ${d}${end})`;
    default: return `color(${c.colorSpace} ${a} ${b} ${d}${end})`;
  }
}
const channels = (c: Color, by: string) => toSrgb(c).map((x) => number(Math.round(x * 255))).join(by);

/** `dp` and `sp` are Compose's; CSS has no such lengths, so the target keeps the app's own value. */
export const cssLength = (d: any): string | null => (['px', 'rem', 'em', '%'].includes(d.unit) ? number(d.value) + d.unit : null);
const all = (parts: (string | null)[], by = ' ') => (parts.includes(null) ? null : parts.join(by));
const time = (d: any) => number(d.value) + d.unit;
export const curve = (v: number[]) => `cubic-bezier(${v.map(number).join(', ')})`;
const gradient = (stops: any[], angle = 180) => `linear-gradient(${number(angle)}deg, ${stops.map((s) => `${cssColor(s.color)} ${number(Math.round(s.position * 1e6) / 1e4)}%`).join(', ')})`;
const layer = (s: any) => all([...(s.inset ? ['inset'] : []), cssLength(s.offsetX), cssLength(s.offsetY), cssLength(s.blur), cssLength(s.spread), cssColor(s.color)]);

/** The value and type of one part of a composite; null where the token has none. */
function partOf(t: Token, part: string): Token | null {
  const of = t.type === 'shadow' ? [t.value].flat()[0] : t.type === 'gradient' ? { first: t.value[0]?.color, last: t.value.at(-1)?.color } : t.value;
  const type: Record<string, string> = { fontFamily: 'fontFamily', fontWeight: 'fontWeight', lineHeight: 'number', color: 'color', first: 'color', last: 'color', duration: 'duration', delay: 'duration', timingFunction: 'cubicBezier' };
  const value = of?.[part];
  return value === undefined ? null : { type: type[part] ?? 'dimension', value };
}

/** A token as CSS for one target; null where CSS has nothing for it, and the app keeps its own value. A part of an empty shadow is unset (R4): left out, the target would keep another variant's value. */
export function cssValue(token: Token, target: Pick<Target, 'name' | 'part' | 'format' | 'angle' | 'relative' | 'ownFonts'>, fonts: Fonts): string | null {
  const t = target.part ? partOf(token, target.part) : token;
  if (!t) return token.type === 'shadow' && ![token.value].flat().length ? 'initial' : null;
  const v = t.value;
  /** The pack's list and then the app's own (R5), from the profile or from the page. The page has a whole `font` where a target takes a typography token, so that is no list. */
  const family = (list: unknown, whole = false) => {
    const pack = [list].flat() as string[];
    if (target.ownFonts) return fontStack(pack, fonts.registered, target.ownFonts);
    const last = whole ? '' : fonts.without(target.name).trim();
    return fontStack(pack, fonts.registered) + (last ? `, ${last}` : '');
  };
  const weight = (w: number | string) => number(typeof w === 'number' ? w : WEIGHTS[w]);
  switch (t.type) {
    case 'color': return target.format === 'rgb-channels' ? channels(v, ' ') : target.format === 'rgb-channels-comma' ? channels(v, ',') : cssColor(v);
    case 'dimension': return cssLength(t.relative && target.relative !== false ? t.relative : v);
    case 'number': return number(v);
    case 'duration': return time(v);
    case 'cubicBezier': return curve(v);
    case 'fontFamily': return family(v);
    case 'fontWeight': return weight(v);
    case 'shadow': { const layers = [v].flat(); return layers.length ? all(layers.map(layer), ', ') : 'none'; }
    case 'transition': return `${time(v.duration)} ${curve(v.timingFunction)} ${time(v.delay)}`;
    case 'gradient': return gradient(v, target.angle);
    case 'strokeStyle': return typeof v === 'string' ? v : 'dashed';
    case 'border': return all([cssLength(v.width), typeof v.style === 'string' ? v.style : 'dashed', cssColor(v.color)]);
    case 'typography': { const size = cssLength(v.fontSize); return size && `${weight(v.fontWeight)} ${size}${v.lineHeight === undefined ? '' : `/${number(v.lineHeight)}`} ${family(v.fontFamily, true)}`; }
    default: return null;
  }
}

/** What a profile gives in a token's place: a role, a value of its own, or a colour made from roles. */
function instead(f: any, tokens: Tokens, type?: string): Token | null {
  if (!f) return null;
  if (f.role !== undefined) return tokens[f.role] ?? null;
  if (f.value !== undefined) return { type: type ?? (typeof f.value === 'number' ? 'number' : f.value.colorSpace ? 'color' : 'dimension'), value: f.value };
  const col = (id?: string): Color | null => (id !== undefined && tokens[id]?.type === 'color' ? tokens[id].value : null);
  const of = col(f.of), made = (...need: unknown[]) => need.every(Boolean), toward = col(f.toward), base = col(f.base), against = col(f.against);
  const value = f.derive === 'copy' ? of : f.derive === 'alpha' ? made(of) && derive.alpha(of!, f.amount ?? 1) : f.derive === 'over' ? made(of, base) && derive.over(of!, base!, f.amount ?? 1)
    : f.derive === 'mix' ? made(of, toward) && derive.mix(of!, toward!, f.amount ?? 0) : f.derive === 'contrast-pick' ? made(against, f.candidates?.length) && derive.contrastPick(against!, f.candidates) : null;
  return value ? { type: 'color', value } : f.derive === 'copy' && f.of !== undefined ? tokens[f.of] ?? null : null;
}

/** The variant's tokens with the web's overlay on top (R4, layers 1 and 2). */
export const tokensOf = (doc: any, key: string): Tokens => Object.assign(Object.create(null), doc.variants[key], doc.overlays.web && Object.hasOwn(doc.overlays.web, key) ? doc.overlays.web[key] : {});
export const tokensIn = (doc: any, contexts: Record<string, string>) => tokensOf(doc, variantOf(doc, contexts));

/** An app token's value in the pack's `default` variant, for the modes that lack it where the profile has no `fallback` (R4). */
export const inDefault = (doc: any, id: string): Token | undefined => { const own = (o: any) => (o && Object.hasOwn(o, id) ? o[id] : undefined); return own(doc.overlays.web?.default) ?? own(doc.variants.default); };

/** What goes into each target for a variant's tokens; with `from`, a target takes the app token named there. */
export function valuesFor(doc: any, profile: any, tokens: Tokens, fonts: Fonts, only?: string[], from: Record<string, string> = {}): Map<string, string> {
  const out = new Map<string, string>(), prefix: string = profile.targetPrefix ?? '--ice-';
  const kept = new Set(Object.entries<string[]>(profile.keepAppValues ?? {}).filter(([m]) => !Object.hasOwn(doc.modifiers, m)).flatMap(([, list]) => list));
  const wanted = (name: string) => !kept.has(name) && (!only || only.includes(name));
  const put = (target: Target, token: Token | null | undefined) => { const text = token ? cssValue(token, target, fonts) : null; if (text !== null) out.set(target.name, text); };
  // a role's own name carries the pack's value as given, and an alias is a second name for it
  if (!only) for (const r of roles.roles) if (tokens[r.id]) put({ name: prefix + r.id.replace(/\./g, '-') } as Target, tokens[r.id]);
  for (const t of targetsOf(profile)) {
    if (!wanted(t.name) || isDocumentTarget(t.name)) continue;
    const at = Number(t.path.split('/')[2]);
    if (t.kind === 'alias') out.set(t.name, `var(${profile.aliases[t.name]})`);
    else if (Object.hasOwn(from, t.name)) put(t, tokens[from[t.name]]);
    else if (t.kind === 'derive') put(t, instead(profile.derive[at].from, tokens));
    else put(t, tokens[t.from] ?? (t.kind === 'appToken' ? instead(profile.appTokens[at].fallback, tokens, profile.appTokens[at].type) ?? inDefault(doc, t.from) : null));
  }
  return out;
}

/** What each target holds for these contexts, on the page or inside one of the profile's pins: the final values an app works its own colours out from (R4). */
export function targetValues(doc: any, profile: any, contexts: Record<string, string>, fonts: Fonts, pin?: any): Map<string, string> {
  const fixed = Object.fromEntries(Object.entries<any>(profile.contexts ?? {}).filter(([, c]) => c.source === 'fixed').map(([m, c]) => [m, c.value])), active = { ...contexts, ...fixed };
  const page = tokensIn(doc, active);
  if (!pin) return valuesFor(doc, profile, page, fonts);
  const followed = Object.entries<string>(pin.values ?? {}).filter(([, token]) => page[token]);
  const inside = valuesFor(doc, profile, tokensIn(doc, { ...active, ...pin.contexts }), fonts, pin.targets ?? targetsOf(profile).map((t) => t.name));
  return new Map([...inside, ...valuesFor(doc, profile, page, fonts, followed.map(([t]) => t), Object.fromEntries(followed))]);
}

/** The whole style sheet of a pack's values. Selectors and media come from the profile, which meets its schema. */
export function valueSheet(doc: any, profile: any, receiver: ReceiverLike, fonts: Fonts): string {
  const known = new Map<string, Tokens>(), at = (key: string) => { let t = known.get(key); if (!t) known.set(key, t = tokensOf(doc, key)); return t; };
  const write = (b: Block) => {
    const values = valuesFor(doc, profile, at(b.key), fonts, b.targets, b.values);
    if (!values.size) return '';
    const rule = `${b.selectors.join(',\n')} {\n${[...values].map(([n, v]) => `${n}: ${v};`).join('\n')}\n}`;
    return b.media.reduceRight((inner, group) => `@media ${group.join(', ')} {\n${inner}\n}`, rule);
  };
  return blockPlan(doc, profile, receiver).map(write).filter(Boolean).join('\n');
}

/** The targets whose own font list nobody knows, neither the profile nor the page (R5): a letter that no font of the pack has may lose its font there. */
export function unknownFonts(profile: any, without: Fonts['without']): string[] {
  const typeOf = new Map(roles.roles.map((r) => [r.id, r.type])), prefix: string = profile.targetPrefix ?? '--ice-';
  const fontRole = new Set(roles.roles.filter((r) => r.type === 'fontFamily').map((r) => prefix + r.id.replace(/\./g, '-')));
  return targetsOf(profile).filter((t) => {
    if (t.kind === 'alias') return fontRole.has(profile.aliases[t.name]); // a second name for the pack's list, which nothing follows
    const type = t.kind === 'role' ? typeOf.get(t.from) : t.kind === 'appToken' ? profile.appTokens[Number(t.path.split('/')[2])].type : undefined;
    return !t.ownFonts && ((type === 'typography' && !t.part) || ((type === 'fontFamily' || t.part === 'fontFamily') && !without(t.name).trim()));
  }).map((t) => t.name);
}

/**
 * The contexts that hold now (R4): what the profile fixes, what the page shows, what the app said, else the pack's default.
 * Where the profile ties a context to the page, the page decides, as it does in the style sheet; were the app's word to
 * count there, the root element would name one context while the blocks show another. Of two that the page shows at once
 * the last in the pack's list counts, as in the blocks; the pack's default gives way, and reduced motion wins over all.
 */
export function contextsNow(doc: any, profile: any, said: Record<string, string>, reduced: boolean, shows: (how: { condition?: string; media?: string | string[] }) => boolean): Record<string, string> {
  return Object.fromEntries(Object.entries<any>(doc.modifiers).map(([m, def]) => {
    const c = profile.contexts?.[m], has = (x: unknown): x is string => typeof x === 'string' && def.contexts.includes(x);
    if (c?.source === 'fixed') return [m, has(c.value) ? c.value : def.default];
    if (m === 'motion' && reduced && has('reduced')) return [m, 'reduced'];
    const setting = c?.source === 'platform' ? vocabulary.platformSettings.find((s: any) => s.id === c.platform) : null;
    const holds = (def.contexts as string[]).filter((x) => c?.values && Object.hasOwn(c.values, x) && (c.source !== 'platform' || setting?.selects.includes(x)) && shows(c.values[x]));
    if (holds.length) return [m, m === 'motion' && holds.includes('reduced') ? 'reduced' : holds.filter((x) => x !== def.default).at(-1) ?? def.default];
    return [m, Object.hasOwn(said, m) && has(said[m]) && !Object.hasOwn(c?.values ?? {}, said[m]) ? said[m] : def.default];
  }));
}

/** How large a raster picture is, from its header; null when the header doesn't say. */
export function pictureSize(media: string, b: Uint8Array): { width: number; height: number } | null {
  const v = new DataView(b.buffer, b.byteOffset, b.byteLength), name = (at: number) => String.fromCharCode(...b.subarray(at, at + 4));
  if (media === 'image/png') return b.length >= 24 && name(12) === 'IHDR' ? { width: v.getUint32(16), height: v.getUint32(20) } : null;
  if (media === 'image/webp') {
    if (b.length < 30) return null;
    if (name(12) === 'VP8X') return { width: 1 + (v.getUint32(24, true) & 0xffffff), height: 1 + (v.getUint32(26, true) >>> 8) };
    if (name(12) === 'VP8L') { const bits = v.getUint32(21, true); return { width: 1 + (bits & 0x3fff), height: 1 + ((bits >>> 14) & 0x3fff) }; }
    return name(12) === 'VP8 ' ? { width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff } : null;
  }
  if (media === 'image/jpeg') for (let at = 2; at + 9 <= b.length;) {
    if (b[at] !== 0xff) return null;
    const mark = b[at + 1];
    if (mark === 0xff) { at++; continue; }
    if (mark >= 0xc0 && mark <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(mark)) return { width: v.getUint16(at + 7), height: v.getUint16(at + 5) };
    at += mark === 0x01 || (mark >= 0xd0 && mark <= 0xd8) ? 2 : 2 + v.getUint16(at + 2);
  }
  return null;
}
/** Why a raster picture is too large to decode, or whose size nobody can tell; null when it may be drawn (R2, decoding). */
export function sizeProblem(media: string, bytes: Uint8Array): string | null {
  const size = pictureSize(media, bytes), { maxImagePixels, maxImageSide } = policy.receiver;
  if (!size || !size.width || !size.height) return 'its header gives no size';
  return Math.max(size.width, size.height) > maxImageSide || size.width * size.height > maxImagePixels ? `${size.width} × ${size.height} pixels, more than this app draws` : null;
}
