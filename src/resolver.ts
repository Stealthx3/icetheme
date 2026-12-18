// SPDX-License-Identifier: MIT
// A pack's contexts: the DTCG Resolver module document (or the manifest's plain `tokens` list),
// turned into its modifiers, the token files each combination of contexts merges, and the variant keys.

export interface Modifier { name: string; contexts: string[]; default: string }
export interface ResolverPlan {
  /** Modifiers in resolution order; `receiver` is listed separately because it becomes overlays. */
  modifiers: Modifier[];
  receiver?: Modifier;
  /** Every file any context may load. */
  files: Set<string>;
  /** Token files, in merge order, for one assignment of contexts (missing modifiers take their default). */
  order(ctx: Record<string, string>): string[];
  problems: { kind: 'refs' | 'schema'; message: string }[];
}

export const MAX_VARIANTS = 64;
/** Sources one resolutionOrder entry may expand to; a deeper web of sets is refused rather than walked. */
export const MAX_EXPANSION = 2000;

export function planFromList(tokens: string[]): ResolverPlan {
  return { modifiers: [], files: new Set(tokens), order: () => [...tokens], problems: [] };
}

export function planFromResolver(res: any, where: string): ResolverPlan {
  const problems: ResolverPlan['problems'] = [];
  const files = new Set<string>();
  const mods = new Map<string, Modifier>();
  for (const [name, m] of Object.entries<any>(res.modifiers && typeof res.modifiers === 'object' ? res.modifiers : {})) {
    const contexts = Object.keys(m?.contexts && typeof m.contexts === 'object' ? m.contexts : {});
    if (!contexts.length) continue;
    const def = m.default ?? contexts[0];
    if (!contexts.includes(def)) problems.push({ kind: 'schema', message: `${where}: modifier ${name}'s default ${def} is not one of its contexts` });
    mods.set(name, { name, contexts, default: contexts.includes(def) ? def : contexts[0] });
  }
  let report = true;
  const problem = (kind: 'refs' | 'schema', message: string) => { if (report && !problems.some((p) => p.message === message)) problems.push({ kind, message }); };
  let budget = 0;
  const expand = (ref: string, ctx: Record<string, string> | null, trail: string[]): string[] => {
    if (typeof ref !== 'string') { problem('schema', `${where}: a source without a $ref`); return []; }
    if (++budget > MAX_EXPANSION) { problem('refs', `${where}: sets expand to more than ${MAX_EXPANSION} sources`); return []; }
    if (trail.includes(ref)) { problem('refs', `${where}: cycle ${[...trail, ref].join(' → ')}`); return []; }
    const next = [...trail, ref];
    if (ref.startsWith('#/sets/')) {
      const set = res.sets?.[ref.slice(7)];
      if (!set) { problem('refs', `${where}: unknown ${ref}`); return []; }
      return (Array.isArray(set.sources) ? set.sources : []).flatMap((s: any) => expand(s?.$ref, ctx, next));
    }
    if (ref.startsWith('#/modifiers/')) {
      const name = ref.slice(12), m = res.modifiers?.[name];
      if (!m || !mods.has(name)) { problem('refs', `${where}: unknown ${ref}`); return []; }
      if (ctx === null) { // collect every file
        for (const c of Object.values<any>(m.contexts)) for (const s of Array.isArray(c) ? c : []) expand(s?.$ref, null, next);
        return [];
      }
      const chosen = ctx[name] ?? mods.get(name)!.default;
      return (Array.isArray(m.contexts[chosen]) ? m.contexts[chosen] : []).flatMap((s: any) => expand(s?.$ref, ctx, next));
    }
    files.add(ref);
    return [ref];
  };
  const order = (Array.isArray(res.resolutionOrder) ? res.resolutionOrder : []).map((r: any) => r?.$ref as string);
  for (const r of order) { budget = 0; expand(r, null, []); budget = 0; expand(r, {}, []); }
  const used = order.filter((r: unknown) => typeof r === 'string' && r.startsWith('#/modifiers/')).map((r: string) => r.slice(12)).filter((n: string) => mods.has(n));
  for (const n of mods.keys()) if (!used.includes(n)) problems.push({ kind: 'refs', message: `${where}: modifier ${n} is not in resolutionOrder` });
  const seen = new Set<string>();
  const ordered = used.filter((n: string) => !seen.has(n) && seen.add(n)).map((n: string) => mods.get(n)!);
  report = false;
  const plan: ResolverPlan = {
    modifiers: ordered.filter((m: Modifier) => m.name !== 'receiver'),
    receiver: ordered.find((m: Modifier) => m.name === 'receiver'),
    files,
    order: (ctx) => order.flatMap((r: string) => { budget = 0; return expand(r, ctx, []); }),
    problems,
  };
  return plan;
}

/** Every combination of the modifiers' contexts (receiver excluded). */
export function combinations(mods: Modifier[]): Record<string, string>[] {
  let out: Record<string, string>[] = [{}];
  for (const m of mods) out = out.flatMap((c) => m.contexts.map((x) => ({ ...c, [m.name]: x })));
  return out;
}
export const variantCount = (mods: Modifier[]) => mods.reduce((n, m) => n * m.contexts.length, 1);

/** `default`, or the contexts that differ from their defaults as `modifier=context,…` in resolution order. */
export function variantKey(mods: Modifier[], ctx: Record<string, string>): string {
  const parts = mods.filter((m) => ctx[m.name] && ctx[m.name] !== m.default).map((m) => `${m.name}=${ctx[m.name]}`);
  return parts.length ? parts.join(',') : 'default';
}
