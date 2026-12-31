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

const TRANSFORMS = ['translateX', 'translateY', 'scale', 'rotate'];
const IDENTITY: Record<string, number> = { scale: 1, rotate: 0 };
const isIdentity = (k: string, v: any) => (k === 'translateX' || k === 'translateY' ? (v?.value ?? 0) === 0 : v === undefined || v === IDENTITY[k]);
/** Whether an animation moves, scales or turns something, so that it can't stand in under reduced motion (R6). */
export const moves = (animation: any): boolean => (animation?.keyframes ?? []).some((k: any) => TRANSFORMS.some((p) => p in k && !isIdentity(p, k[p])));

/**
 * What the schema can't see (R2, spec 0.2): every name in a compiled pack leads somewhere, so no receiver has to guess.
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
      for (const [m, d] of mods) all = all.flatMap((c) => d.contexts.map((x) => ({ ...c, [m]: x })));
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
  for (const [id, e] of Object.entries<any>(effects)) if (e.fallback !== 'none') {
    if (!own(effects, e.fallback) && !own(animations, e.fallback)) { out.push(`effect ${id}: its fallback ${e.fallback} is not one of the pack's effects or animations`); continue; }
    const seen = new Set([id]);
    for (let next: string | undefined = e.fallback; next && own<any>(effects, next); next = own<any>(effects, next)!.fallback) {
      if (seen.has(next)) { out.push(`effect ${id}: its fallbacks go round in a circle`); break; }
      seen.add(next);
    }
  }
  for (const a of doc.actions ?? []) for (const step of a.steps) {
    const ref: string | undefined = step['play-animation']?.animation;
    if (ref && !own(animations, aliasTarget(ref) ?? ref)) out.push(`action ${a.id}: ${ref} is not one of the pack's animations`);
  }
  return out;
}
