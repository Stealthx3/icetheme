// SPDX-License-Identifier: MIT
// The blocks a web receiver writes for a compiled pack and a web app profile, in write order (spec 0.2,
// receiver standard R4; app profiles: contexts, scopes, pins). The web receiver follows this plan; the
// compiler uses it to test the order and specificity rules before any receiver exists.
//
// Order: the unconditional default block first; then one block per variant the app can select, from fewer
// non-default contexts to more, ties in the pack's modifier order; then pins. Every variant block's
// selectors have at least the specificity of the default block's, so the later block wins.
import { selectableContexts } from './fit.ts';

export interface Block {
  kind: 'default' | 'variant' | 'pin';
  key: string;                // the variant whose values the block holds
  selectors: string[];
  scopes: number[];           // for each selector, the index of the scope it came from
  media: string[][];          // nested @media: one group per modifier, any query in a group matches
  targets?: string[];         // a pin's targets, when it names some
}
export interface Scope { template: string; for?: string[] }

export const scopesOf = (profile: any): Scope[] => (profile?.web?.scopes ?? [':root&']).map((s: any) => (typeof s === 'string' ? { template: s } : s));
const mediaList = (m: string | string[] | undefined): string[] => (m === undefined ? [] : [m].flat());

/** Expand a scope template for one set of contexts; `{name}` placeholders not in `ctx` expand to every listed value. */
function expand(template: string, conditions: string, ctx: Record<string, string>, listed: Record<string, string[]>): string[] {
  let out = [template.replace('&', conditions)];
  for (const name of new Set((template.match(/\{([a-z.0-9-]+)\}/g) ?? []).map((x) => x.slice(1, -1)))) {
    const values = ctx[name] !== undefined ? [ctx[name]] : listed[name] ?? [];
    out = out.flatMap((sel) => values.map((v) => sel.replaceAll(`{${name}}`, v)));
  }
  return out;
}

export function blockPlan(doc: any, profile: any): Block[] {
  const mods = Object.entries<any>(doc.modifiers ?? {});
  const order = new Map(mods.map(([m], i) => [m, i]));
  const contexts = profile?.contexts ?? {};
  const listed: Record<string, string[]> = Object.fromEntries(Object.entries<any>(contexts).filter(([, c]) => c.values).map(([m, c]) => [m, Object.keys(c.values)]));
  const scopes = scopesOf(profile);
  const blocks: Block[] = [];
  // 1. the default block: every scope, conditions empty, placeholders expanded to every listed value
  const d = scopes.map((s, i) => expand(s.template, '', {}, listed).map((sel) => [sel, i] as const)).flat();
  blocks.push({ kind: 'default', key: 'default', selectors: d.map(([sel]) => sel), scopes: d.map(([, i]) => i), media: [] });
  // 2. variants the app can select on the page, fewer non-default contexts first, ties by modifier order
  const sel = selectableContexts(doc, profile, 'web');
  const parse = (key: string): [string, string][] => (key === 'default' ? [] : key.split(',').map((p) => p.split('=') as [string, string]));
  const variants = Object.keys(doc.variants ?? {}).filter((k) => k !== 'default')
    .map((k) => ({ key: k, parts: parse(k) }))
    .filter((v) => v.parts.every(([m, c]) => sel[m]?.includes(c) && contexts[m]?.values?.[c]))
    .sort((a, b) => a.parts.length - b.parts.length || cmp(a.parts.map(([m]) => order.get(m)!), b.parts.map(([m]) => order.get(m)!)));
  for (const v of variants) {
    const ctx: Record<string, string> = Object.fromEntries(mods.map(([m, def]) => [m, def.default]));
    for (const [m, c] of v.parts) ctx[m] = c;
    const selectors: string[] = [], from: number[] = [];
    for (const [i, s] of scopes.entries()) {
      const covered = s.for ?? mods.map(([m]) => m);
      if (v.parts.some(([m]) => !covered.includes(m))) continue; // this scope doesn't follow that modifier
      const conditions = v.parts.filter(([m]) => covered.includes(m)).map(([m, c]) => contexts[m].values[c].condition ?? '').join('');
      const out = expand(s.template, conditions, Object.fromEntries(Object.entries(ctx).filter(([m]) => m in listed)), listed);
      selectors.push(...out); from.push(...out.map(() => i));
    }
    const media = v.parts.map(([m, c]) => mediaList(contexts[m].values[c].media)).filter((g) => g.length);
    if (selectors.length) blocks.push({ kind: 'variant', key: v.key, selectors, scopes: from, media });
  }
  // 3. pins: under their selector, after everything else
  for (const pin of profile?.pins ?? []) {
    if (!pin.selector) continue;
    const ctx: Record<string, string> = {};
    for (const [m, def] of mods) ctx[m] = pin.contexts?.[m] !== undefined && def.contexts.includes(pin.contexts[m]) ? pin.contexts[m] : def.default;
    const key = mods.filter(([m, def]) => ctx[m] !== def.default).map(([m]) => `${m}=${ctx[m]}`).join(',') || 'default';
    const roots = blocks[0].selectors;
    blocks.push({ kind: 'pin', key, selectors: roots.map((r) => `${r} ${pin.selector}`), scopes: blocks[0].scopes, media: [], ...(pin.targets ? { targets: pin.targets } : {}) });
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
