// SPDX-License-Identifier: MIT
// Reads a pack once into a model the checker rules and the compiler share:
// the manifest, its resolver plan, every token file, and each variant's resolution.
import type { PackSource } from './source.ts';
import { flatten, mergeTrees, Resolution, type TokenDef } from './tokens.ts';
import { planFromList, planFromResolver, combinations, variantCount, variantKey, MAX_VARIANTS, type ResolverPlan } from './resolver.ts';
import { validate, SPEC_VERSION } from './spec.ts';

const SPEC_MINOR = SPEC_VERSION.split('.').slice(0, 2).join('.');

export interface Finding { rule: string; message: string; path?: string }

export interface Variant { key: string; ctx: Record<string, string>; files: string[]; resolution: Resolution }

export interface PackModel {
  source: PackSource;
  manifest: any | null;
  plan: ResolverPlan;
  tokenFiles: Map<string, any>;       // file → parsed tree (only files that parsed)
  union: Map<string, TokenDef>;       // every token any file defines (last file wins), for reference checks
  variants: Variant[];                // empty when there are too many
  tooManyVariants: number | null;
  receiverOrder?: (receiver: string, ctx: Record<string, string>) => string[];
  actions: any | null;
  /** Problems found while reading (schema, refs, archive); the checker reports them. */
  findings: Finding[];
}

export function parseJson(source: PackSource, rel: string, findings: Finding[]): any | null {
  if (!source.has(rel)) return null;
  let v: any;
  try { v = JSON.parse(source.read(rel).toString('utf8')); } catch (e) {
    findings.push({ rule: 'schema', message: `not valid JSON: ${(e as Error).message}`.slice(0, 300), path: rel });
    return null;
  }
  const problem = shapeProblem(v);
  if (problem) { findings.push({ rule: 'schema', message: problem, path: rel }); return null; }
  return v;
}

export const MAX_JSON_DEPTH = 32;
/** Too deep to walk safely, or a string a canonical hash cannot hold (a lone surrogate). Iterative, so it cannot overflow. */
export function shapeProblem(root: unknown): string | null {
  const stack: [unknown, number][] = [[root, 0]];
  while (stack.length) {
    const [v, d] = stack.pop()!;
    if (typeof v === 'string') { if (!v.isWellFormed()) return 'a string holds a lone surrogate'; continue; }
    if (!v || typeof v !== 'object') continue;
    if (d > MAX_JSON_DEPTH) return `nested deeper than ${MAX_JSON_DEPTH} levels`;
    for (const [k, x] of Object.entries(v)) { if (!k.isWellFormed()) return 'a name holds a lone surrogate'; stack.push([x, d + 1]); }
  }
  return null;
}

/** Is a manifest path a reference outside the pack (a URL, absolute, or with `..`)? */
export const leavesPack = (p: string) => /^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('/') || p.split('/').includes('..');

export function loadModel(source: PackSource): PackModel {
  const findings: Finding[] = [];
  const model = emptyModel(source, findings);
  try { readInto(model); } catch (e) {
    findings.push({ rule: 'schema', message: `could not be read: ${(e as Error).message}`.slice(0, 300), path: '.' });
    model.variants = [];
  }
  return model;
}

function emptyModel(source: PackSource, findings: Finding[]): PackModel {
  return { source, manifest: null, plan: planFromList([]), tokenFiles: new Map(), union: new Map(), variants: [], tooManyVariants: null, actions: null, findings };
}

function readInto(model: PackModel): void {
  const { source, findings } = model;
  if (!source.has('theme.json')) { findings.push({ rule: 'schema', message: 'theme.json missing', path: '.' }); return; }
  const m = parseJson(source, 'theme.json', findings);
  if (!m || typeof m !== 'object' || Array.isArray(m)) return;
  model.manifest = m;
  if (typeof m.spec === 'string' && !m.spec.startsWith(`${SPEC_MINOR}.`)) findings.push({ rule: 'schema', message: `written for spec ${m.spec}; this compiler reads spec ${SPEC_MINOR}`, path: 'theme.json#spec' });
  else for (const e of validate('theme.schema.json', m)) findings.push({ rule: 'schema', message: e, path: 'theme.json' });

  // resolver or plain token list
  if (typeof m.resolver === 'string' && !leavesPack(m.resolver)) {
    const res = parseJson(source, m.resolver, findings);
    if (res) {
      for (const e of validate('resolver.schema.json', res)) findings.push({ rule: 'schema', message: e, path: m.resolver });
      model.plan = planFromResolver(res, m.resolver);
      for (const p of model.plan.problems) findings.push({ rule: p.kind, message: p.message, path: m.resolver });
    }
  } else {
    model.plan = planFromList(Array.isArray(m.tokens) ? m.tokens : ['tokens/base.tokens.json']);
  }

  // token files
  for (const f of model.plan.files) {
    if (leavesPack(f)) { findings.push({ rule: 'archive', message: `reference leaves the pack: ${f}`, path: m.resolver ?? 'theme.json' }); continue; }
    if (!source.has(f)) { findings.push({ rule: 'refs', message: `missing file ${f}`, path: m.resolver ?? 'theme.json' }); continue; }
    const tree = parseJson(source, f, findings);
    if (!tree) continue;
    for (const e of validate('tokens.schema.json', tree)) findings.push({ rule: 'schema', message: e, path: f });
    model.tokenFiles.set(f, tree);
  }
  model.union = flattenFiles(model, [...model.plan.files]);

  // variants
  const n = variantCount(model.plan.modifiers);
  if (n > MAX_VARIANTS) model.tooManyVariants = n;
  else {
    const merge = (files: string[]) => flattenFiles(model, files);
    for (const ctx of combinations(model.plan.modifiers)) {
      const full = Object.fromEntries(model.plan.modifiers.map((mm) => [mm.name, ctx[mm.name]]));
      const files = model.plan.order(model.plan.receiver ? { ...full, receiver: model.plan.receiver.default } : full);
      model.variants.push({ key: variantKey(model.plan.modifiers, full), ctx: full, files, resolution: new Resolution(merge(files)) });
    }
    if (model.plan.receiver) model.receiverOrder = (receiver, ctx) => model.plan.order({ ...ctx, receiver });
  }

  // scripted actions
  if (typeof m.actions === 'string' && !leavesPack(m.actions)) {
    const a = parseJson(source, m.actions, findings);
    if (a) { for (const e of validate('actions.schema.json', a)) findings.push({ rule: 'schema', message: e, path: m.actions }); model.actions = a; }
  }
}

/** Merge the token files of one context assignment into resolvable defs. */
export function resolutionFor(model: PackModel, files: string[]): Resolution {
  return new Resolution(flattenFiles(model, files));
}

/** Merge token files in order into one tree (as the DTCG resolver does, so group `$type`s carry across files), then flatten. */
export function flattenFiles(model: PackModel, files: string[]): Map<string, TokenDef> {
  const trees = files.map((f) => [f, model.tokenFiles.get(f)] as const).filter((x): x is readonly [string, any] => !!x[1]);
  return flatten(mergeTrees(trees), '');
}

/** Every asset path the manifest names, with where it is named. */
export function manifestPaths(m: any): { path: string; field: string }[] {
  if (!m) return [];
  const out: { path: string; field: string }[] = [];
  const add = (p: unknown, field: string) => { if (typeof p === 'string') out.push({ path: p, field }); };
  for (const t of Array.isArray(m.tokens) ? m.tokens : []) add(t, 'tokens');
  add(m.resolver, 'resolver'); add(m.actions, 'actions');
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) for (const p of [v].flat()) add(p, `slots.${k}`);
  for (const [k, v] of Object.entries<any>(m.sounds ?? {})) add(v, `sounds.${k}`);
  for (const f of Array.isArray(m.fonts) ? m.fonts : []) add(f?.src, 'fonts');
  for (const [k, v] of Object.entries<any>(m.extensions ?? {})) for (const p of [v].flat()) add(p, `extensions.${k}`);
  add(m.preview?.layout, 'preview.layout');
  for (const [k, v] of Object.entries<any>(m.preview?.layoutByReceiver ?? {})) add(v, `preview.layoutByReceiver.${k}`);
  return out;
}
