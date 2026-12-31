// SPDX-License-Identifier: MIT
// The blocks a web receiver writes for a compiled pack and a web app profile, in write order (spec 0.2,
// receiver standard R4; app profiles: contexts, scopes, pins). The web receiver follows this plan; the
// compiler uses it to test the order and specificity rules before any receiver exists.
//
// Order: the base block (the pack's default, with every `fixed` context applied); then one block per variant
// the app can select, from fewer contexts that differ from the base to more, ties in the pack's modifier
// order; then the user's overrides; then pins, which fix only the modifiers they name. Every block's selectors
// have at least the specificity of the base block's selector from the same scope, so the later block wins.
//
// A context is selected on the page by the profile's `condition` or `media` for it, or, where the profile
// gives none (a pack preferences page, reduced motion under R6, a platform setting the receiver reads in
// script), by the attribute `data-ice-<modifier>="<context>"` the receiver itself sets on the root.
import { selectableContexts, type ReceiverLike } from './fit.ts';

export interface Block {
  kind: 'base' | 'variant' | 'user' | 'pin';
  key: string;                // the variant whose values the block holds ('' for the user's overrides)
  selectors: string[];
  scopes: number[];           // for each selector, the index of the scope it came from
  media: string[][];          // nested @media: one group per modifier, any query in a group matches
  targets?: string[];         // a pin's targets, when it names some; the user's overridden targets
}
export interface Scope { template: string; for?: string[] }
type Part = [string, string];

export const scopesOf = (profile: any): Scope[] => (profile?.web?.scopes ?? [':root&']).map((s: any) => (typeof s === 'string' ? { template: s } : s));
const mediaList = (m: string | string[] | undefined): string[] => (m === undefined ? [] : [m].flat());
/** The attribute a receiver sets on the root for a context the profile gives no page condition. */
export const receiverCondition = (m: string, c: string) => `[data-ice-${m.replace(/\./g, '-')}="${c}"]`;

/** Expand a scope template for one set of contexts; `{name}` placeholders not in `ctx` expand to every listed value. */
function expand(template: string, conditions: string, ctx: Record<string, string>, listed: Record<string, string[]>): string[] {
  let out = [template.replace('&', conditions)];
  for (const name of new Set((template.match(/\{([a-z.0-9-]+)\}/g) ?? []).map((x) => x.slice(1, -1)))) {
    const values = ctx[name] !== undefined ? [ctx[name]] : listed[name] ?? [];
    out = out.flatMap((sel) => values.map((v) => sel.replaceAll(`{${name}}`, v)));
  }
  return out;
}

export function blockPlan(doc: any, profile: any, receiver: ReceiverLike = 'web', userTargets?: string[]): Block[] {
  const mods = Object.entries<any>(doc.modifiers ?? {});
  const order = new Map(mods.map(([m], i) => [m, i]));
  const contexts = profile?.contexts ?? {};
  const listed: Record<string, string[]> = Object.fromEntries(Object.entries<any>(contexts).filter(([, c]) => c.values).map(([m, c]) => [m, Object.keys(c.values)]));
  const scopes = scopesOf(profile);
  const sel = selectableContexts(doc, profile, receiver);
  // the base: each modifier's fixed context, else the pack's default
  const base: Record<string, string> = Object.fromEntries(mods.map(([m, def]) => [m, contexts[m]?.source === 'fixed' ? sel[m][0] : def.default]));
  const keyOf = (ctx: Record<string, string>) => mods.filter(([m, def]) => ctx[m] !== def.default).map(([m]) => `${m}=${ctx[m]}`).join(',') || 'default';
  const how = (m: string, c: string) => contexts[m]?.values?.[c] ?? { condition: receiverCondition(m, c) };
  const blockFor = (parts: Part[], ctx: Record<string, string>) => {
    const selectors: string[] = [], from: number[] = [];
    for (const [i, s] of scopes.entries()) {
      const covered = s.for ?? mods.map(([m]) => m);
      if (parts.some(([m]) => !covered.includes(m))) continue; // this scope doesn't follow that modifier
      // without `&` a scope can tell a context apart only by its {placeholder} or its media
      if (!s.template.includes('&') && parts.some(([m, c]) => !(m in listed && s.template.includes(`{${m}}`)) && !how(m, c).media)) continue;
      const conditions = parts.map(([m, c]) => how(m, c).condition ?? '').join('');
      const out = expand(s.template, conditions, ctx, listed);
      selectors.push(...out); from.push(...out.map(() => i));
    }
    return { selectors, scopes: from, media: parts.map(([m, c]) => mediaList(how(m, c).media)).filter((g) => g.length) };
  };
  const blocks: Block[] = [];
  // 1. the base block: every scope, no conditions, placeholders of unfixed modifiers expanded to every listed value
  const fixedCtx = Object.fromEntries(mods.filter(([m]) => contexts[m]?.source === 'fixed').map(([m]) => [m, base[m]]));
  const b0 = scopes.map((s, i) => expand(s.template, '', fixedCtx, listed).map((x) => [x, i] as const)).flat();
  blocks.push({ kind: 'base', key: keyOf(base), selectors: b0.map(([x]) => x), scopes: b0.map(([, i]) => i), media: [] });
  // 2. every combination of selectable contexts that differs from the base, as the pack has variants for it
  let combos: Part[][] = [[]];
  for (const [m] of mods) combos = combos.flatMap((parts) => [parts, ...sel[m].filter((c) => c !== base[m]).map((c) => [...parts, [m, c] as Part])]);
  const variants = combos.filter((p) => p.length)
    .map((parts) => ({ parts, ctx: { ...base, ...Object.fromEntries(parts) } }))
    .filter((v) => keyOf(v.ctx) in (doc.variants ?? {}))
    .sort((a, b) => a.parts.length - b.parts.length || cmp(a.parts.map(([m]) => order.get(m)!), b.parts.map(([m]) => order.get(m)!)));
  for (const v of variants) {
    const b = blockFor(v.parts, v.ctx);
    if (b.selectors.length) blocks.push({ kind: 'variant', key: keyOf(v.ctx), ...b });
  }
  // 3. the user's overrides, over every variant (R4.5)
  if (userTargets?.length) blocks.push({ kind: 'user', key: '', selectors: blocks[0].selectors, scopes: blocks[0].scopes, media: [], targets: userTargets });
  // 4. pins: fix only the modifiers they name; the others follow the active contexts (high contrast still reaches a pinned screen)
  for (const pin of profile?.pins ?? []) {
    if (!pin.selector) continue;
    const pinned = (m: string) => pin.contexts?.[m] !== undefined;
    const pinCtx = (ctx: Record<string, string>) => ({ ...ctx, ...Object.fromEntries(mods.filter(([m]) => pinned(m)).map(([m, def]) => [m, def.contexts.includes(pin.contexts[m]) ? pin.contexts[m] : def.default])) });
    const seen = new Set<string>();
    for (const v of [{ parts: [] as Part[], ctx: base }, ...variants]) {
      const parts = v.parts.filter(([m]) => !pinned(m));
      const id = JSON.stringify(parts);
      if (seen.has(id)) continue;
      seen.add(id);
      const ctx = pinCtx({ ...base, ...Object.fromEntries(parts) });
      if (!(keyOf(ctx) in (doc.variants ?? {}))) continue;
      const b = parts.length ? blockFor(parts, ctx) : { selectors: blocks[0].selectors, scopes: blocks[0].scopes, media: [] };
      blocks.push({ kind: 'pin', key: keyOf(ctx), selectors: b.selectors.map((r) => `${r} ${pin.selector}`), scopes: b.scopes, media: b.media, ...(pin.targets ? { targets: pin.targets } : {}) });
    }
  }
  return blocks;
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/** CSS specificity (ids, classes/attributes/pseudo-classes, types) of a selector from the profile patterns. */
export function specificity(selector: string): [number, number, number] {
  const s = selector.replace(/"[^"]*"/g, '""');
  const ids = (s.match(/#[A-Za-z_-][A-Za-z0-9_-]*/g) ?? []).length;
  const classes = (s.match(/\.[A-Za-z_-][A-Za-z0-9_-]*|\[[^\]]*\]|:(?!:)[a-z-]+/g) ?? []).length;
  const types = (s.replace(/[.#:][A-Za-z_-][A-Za-z0-9_-]*|\[[^\]]*\]/g, ' ').match(/(^|[\s>+~])[A-Za-z][A-Za-z0-9-]*/g) ?? []).length;
  return [ids, classes, types];
}
export const atLeast = (a: [number, number, number], b: [number, number, number]) => a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] >= b[2];
