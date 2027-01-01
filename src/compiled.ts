// SPDX-License-Identifier: MIT
// Reading a compiled pack the way every receiver must (receiver standard R2 and R4): which variant holds a set of
// contexts, in what order the pack's modifiers count, and whether every name in the document leads somewhere.

import { aliasTarget } from './tokens.ts';

type Contexts = Record<string, string>;
export interface ModifierDef { contexts: string[]; default: string }

const pairsOf = (key: string): string[] => (key === 'default' ? [] : key.split(','));
const nameOf = (pair: string) => pair.slice(0, pair.indexOf('='));
const own = <T>(o: Record<string, T> | undefined, k: string): T | undefined => (o && Object.hasOwn(o, k) ? o[k] : undefined);

/**
 * The pack's modifiers in the order that decides ties (R4). It is the order inside the variant key with the most pairs,
 * never the member order of `modifiers`: the hash doesn't cover that order, and some JSON readers lose it. A modifier
 * with a single context is in no key; those come last, by name, and decide nothing.
 */
export function modifiersOf(doc: any): [string, ModifierDef][] {
  const mods: Record<string, ModifierDef> = doc?.modifiers ?? {};
  const longest = Object.keys(doc?.variants ?? {}).map(pairsOf).reduce((a, b) => (b.length > a.length ? b : a), []).map(nameOf).filter((m) => own(mods, m));
  return [...longest, ...Object.keys(mods).filter((m) => !longest.includes(m)).sort()].map((m) => [m, mods[m]]);
}

/** The key of the variant for these contexts, found by its set of `modifier=context` pairs, whatever their order. A context the pack doesn't have, or none, counts as the modifier's default. */
export function variantFor(doc: any, ctx: Contexts): string | undefined {
  const want = modifiersOf(doc).filter(([m, d]) => ctx[m] !== undefined && ctx[m] !== d.default && d.contexts.includes(ctx[m])).map(([m]) => `${m}=${ctx[m]}`);
  const key = want.join(',') || 'default';
  if (own(doc.variants, key)) return key;
  const same = (k: string) => { const have = pairsOf(k); return have.length === want.length && want.every((p) => have.includes(p)); };
  return Object.keys(doc.variants ?? {}).find(same);
}

/** The same for a pack that passed R2, which always has the variant. */
export function variantAt(doc: any, ctx: Contexts): string {
  const key = variantFor(doc, ctx);
  if (key === undefined) throw new Error('the pack has no variant for these contexts; R2 refuses such a pack');
  return key;
}

/** What a receiver draws from for these contexts: the variant's tokens, with the receiver's overlay on top (R4). */
export function tokensAt(doc: any, receiver: string, ctx: Contexts): Record<string, any> {
  const key = variantAt(doc, ctx);
  return { ...doc.variants[key], ...(doc.overlays?.[receiver]?.[key] ?? {}) };
}

/** An app token for these contexts: one the variant lacks takes the profile's `fallback`, else the value in the pack's default variant (R4). */
export const appTokenAt = (doc: any, receiver: string, ctx: Contexts, id: string, fallback?: any): any => tokensAt(doc, receiver, ctx)[id] ?? fallback ?? tokensAt(doc, receiver, {})[id];

const TRANSFORMS = ['translateX', 'translateY', 'scale', 'rotate'];
const IDENTITY: Record<string, number> = { scale: 1, rotate: 0 };
const isIdentity = (k: string, v: any) => (k === 'translateX' || k === 'translateY' ? (v?.value ?? 0) === 0 : v === undefined || v === IDENTITY[k]);
/** Whether an animation moves, scales or turns something, so that it can't stand in under reduced motion (R6). */
export const moves = (animation: any): boolean => (animation?.keyframes ?? []).some((k: any) => TRANSFORMS.some((p) => p in k && !isIdentity(p, k[p])));

/** The user's motion setting, `low` for the receiver's low-power mode, and `lost` when the caller already knows which effects lack a token. */
export interface PlayOptions { reduced?: boolean; low?: boolean; lost?: (effect: any) => boolean }

/**
 * What a receiver plays for an effect (R5, R6): the effect itself or the first one down its fallbacks that `draws`
 * accepts, or the animation they end at; null for nothing. `draws` says whether the receiver may and can draw an
 * effect: it refuses all of them when the pack's trust, the receiver's capabilities or the user rule effects out.
 * An effect whose parameter names a token the pack lacks plays nothing and ends the walk, in every mode (R4).
 * With `reduced` no effect plays, with `low` no heavy one, and an animation they rule out gives way to its own alternative.
 */
export function standInFor(doc: any, id: string, receiver: string, draws: (effect: any) => boolean, { reduced = false, low = false, lost = (e) => lostParameters(doc, e, receiver).length > 0 }: PlayOptions = {}): { effect: string } | { animation: string } | null {
  let at = id;
  for (let e = own<any>(doc.effects, at); e && at !== 'none'; e = own<any>(doc.effects, at)) {
    if (lost(e)) return null;
    if (!reduced && !(low && e.cost === 'heavy') && draws(e)) return { effect: at };
    at = e.fallback;
  }
  const a = at === 'none' ? undefined : own<any>(doc.animations, at), plays = a && (reduced || (low && a.cost === 'heavy')) ? a.reduced : at;
  return a && plays !== 'none' ? { animation: plays } : null;
}
/** The tokens an effect's parameters name that some variant lacks for this receiver (R4). */
export const lostParameters = (doc: any, effect: any, receiver: string): string[] => Object.values<any>(effect.parameters ?? {})
  .filter((x) => typeof x === 'string' && Object.keys(doc.variants).some((v) => !own(doc.variants[v], x) && !own(own<any>(doc.overlays?.[receiver], v), x)));

/**
 * What the schema can't see (R2, spec 0.2): the references in a compiled pack that must lead somewhere, so no receiver
 * has to guess. Any other name the pack lacks is ignored and reported (R3).
 * `doc` already meets the schema.
 */
export function referenceProblems(doc: any): string[] {
  const out: string[] = [];
  const mods = modifiersOf(doc), variants = Object.keys(doc.variants);
  for (const [m, d] of mods) if (!d.contexts.includes(d.default)) out.push(`modifier ${m}: its default ${d.default} is not one of its contexts`);
  // one variant for every combination, each once: counted before it is walked, since a hostile pack may promise billions
  const count = mods.reduce((n, [, d]) => n * d.contexts.length, 1);
  if (!out.length) {
    if (count !== variants.length) out.push(`${variants.length} variants for the ${count} combinations of its contexts`);
    else {
      let all: Contexts[] = [{}];
      for (const [m, d] of mods.filter(([, x]) => x.contexts.length > 1)) all = all.flatMap((c) => d.contexts.map((x) => ({ ...c, [m]: x })));
      const missing = all.find((c) => variantFor(doc, c) === undefined);
      if (missing) out.push(`no variant for ${Object.entries(missing).map(([m, c]) => `${m}=${c}`).join(',')}`);
      // two keys that name their modifiers in different orders would leave ties open
      const order = mods.map(([m]) => m);
      for (const k of variants) { const at = pairsOf(k).map((p) => order.indexOf(nameOf(p))); if (at.some((n, i) => i > 0 && n <= at[i - 1])) out.push(`variant ${k} names its modifiers in another order than the longest key does`); }
    }
  }
  for (const [r, o] of Object.entries<any>(doc.overlays)) for (const k of Object.keys(o)) if (!own(doc.variants, k)) out.push(`overlays.${r}: ${k} is not a variant`);
  const animations = doc.animations ?? {}, effects = doc.effects ?? {};
  for (const [id, a] of Object.entries<any>(animations)) if (a.reduced !== 'none') {
    const alternative = own<any>(animations, a.reduced);
    if (!alternative) out.push(`animation ${id}: its reduced alternative ${a.reduced} is not one of the pack's animations`);
    else if (moves(alternative)) out.push(`animation ${id}: its reduced alternative ${a.reduced} moves (translate, scale or rotate)`);
  }
  const walked = new Map<string, string>(); // each effect with the one its walk began at, so a long chain is walked once
  for (const [id, e] of Object.entries<any>(effects)) {
    if (e.fallback !== 'none' && !own(effects, e.fallback) && !own(animations, e.fallback)) out.push(`effect ${id}: its fallback ${e.fallback} is not one of the pack's effects or animations`);
    if (walked.has(id)) continue;
    let at = id;
    while (own<any>(effects, at) && !walked.has(at)) { walked.set(at, id); at = own<any>(effects, at)!.fallback; }
    if (walked.get(at) === id) out.push(`effect ${at}: its fallbacks go round in a circle`);
  }
  for (const a of doc.actions ?? []) for (const step of a.steps) {
    const ref: string | undefined = step['play-animation']?.animation;
    if (ref && !own(animations, aliasTarget(ref) ?? ref)) out.push(`action ${a.id}: ${ref} is not one of the pack's animations`);
  }
  return out;
}

/** The media type each file name's ending means. */
export const MEDIA: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', ogg: 'audio/ogg', opus: 'audio/opus', mp3: 'audio/mpeg', wav: 'audio/wav',
  css: 'text/css', qml: 'text/x-qml', qsb: 'application/octet-stream', json: 'application/json',
};

/** An asset's media type: what the pack says, else what its name's ending means (R2). */
export const mediaOf = ({ path, media }: { path: string; media?: string }): string | undefined => media ?? MEDIA[path.slice(path.lastIndexOf('.') + 1)];

/** Every asset a compiled pack names, with where it is named. */
export function assetsOf(doc: any): { where: string; asset: any }[] {
  const out: { where: string; asset: any }[] = [];
  for (const [k, v] of Object.entries<any>(doc.slots ?? {})) for (const a of [v].flat()) out.push({ where: `slots.${k}`, asset: a });
  for (const [k, v] of Object.entries<any>(doc.sounds ?? {})) out.push({ where: `sounds.${k}`, asset: v });
  for (const f of doc.fonts ?? []) {
    for (const [r, a] of Object.entries<any>(f.files ?? {})) out.push({ where: `fonts.${f.family}.${r}`, asset: a });
    if (f.licenseFile) out.push({ where: `fonts.${f.family}.licenseFile`, asset: f.licenseFile });
  }
  (doc.licenseFiles ?? []).forEach((a: any, i: number) => out.push({ where: `licenseFiles.${i}`, asset: a }));
  for (const [k, v] of Object.entries<any>(doc.extensions ?? {})) for (const a of v) out.push({ where: `extensions.${k}`, asset: a });
  if (doc.preview?.layout) out.push({ where: 'preview.layout', asset: doc.preview.layout });
  for (const [r, a] of Object.entries<any>(doc.preview?.layoutByReceiver ?? {})) out.push({ where: `preview.layoutByReceiver.${r}`, asset: a });
  return out;
}
