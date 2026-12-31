// SPDX-License-Identifier: MIT
// The compiler: a checked pack source → one compiled pack (compiled.json) plus the asset files it binds.
// Output depends only on the pack's bytes and this compiler's version: no timestamps, no trust level or pack
// state, no checker warnings (they depend on both, and on the tools installed); the CLI prints those.
import path from 'node:path';
import type { PackSource } from './source.ts';
import { loadModel, leavesPack, resolutionFor, type PackModel } from './model.ts';
import { resolutionsOf, check, durationMs, type CheckFinding, type CheckOptions } from './check/index.ts';
import { aliasTarget, roleById, type Resolution, type Resolved } from './tokens.ts';
import { asSrgb, type Color } from './color.ts';
import { familiesUsed, familyVersion, minTrust } from './families.ts';
import { sha256, packHash } from './hash.ts';
import { COMPILER, SPEC_VERSION, SPEC_0_1, roles, compiledSchemaFor, validate } from './spec.ts';
import { convertFont, type FontFormat } from './fonts.ts';
import { limitProblems } from './fit.ts';
import { referenceProblems } from './compiled.ts';

export type Receiver = 'web' | 'qml' | 'compose';
export const RECEIVERS: Receiver[] = ['web', 'qml', 'compose'];
export interface Asset { path: string; hash: string; bytes: number; media?: string }
export type TokenMap = Record<string, Resolved>;

export interface CompileResult {
  ok: boolean;
  findings: CheckFinding[];
  compiled?: Record<string, any>;
  /** Output path → bytes, for every asset the compiled pack names (including converted fonts). */
  files: Map<string, Buffer>;
}

export const MEDIA: Record<string, string> = {
  svg: 'image/svg+xml', png: 'image/png', webp: 'image/webp', jpg: 'image/jpeg', jpeg: 'image/jpeg',
  woff2: 'font/woff2', ttf: 'font/ttf', otf: 'font/otf', ogg: 'audio/ogg', opus: 'audio/opus', mp3: 'audio/mpeg', wav: 'audio/wav',
  css: 'text/css', qml: 'text/x-qml', qsb: 'application/octet-stream', json: 'application/json',
};

/**
 * The lowest spec a compiled pack needs, so recompiling a 0.1 pack never locks out 0.1 receivers (ruling of the
 * coordinating session, 31 Dec). Licence files need 0.2, the pack's or a font's, and so do a relative length, in a
 * variant or in a receiver's overlay, and an effect parameter that refers to a token. A font's `license` id is 0.2 too,
 * but it never raises the stamp on its own: it is carried only in a pack that is 0.2 for another reason. The compiler
 * then raises the stamp of a pack that 0.1's own schema refuses, such as one with a digit in a modifier's name.
 */
export function lowestSpecFor(manifest: any, maps: TokenMap[], effects: Record<string, any> = {}): string {
  return maps.some((map) => Object.values(map).some((t) => t.relative)) || Object.values(effects).some((e) => Object.values(e.parameters ?? {}).some((p) => typeof p === 'string')) || manifest.licenseFiles?.length || (manifest.fonts ?? []).some((f: any) => f.licenseFile !== undefined) ? SPEC_VERSION : SPEC_0_1;
}

/** `compiled.json` as it is written: the bytes the receivers' size limit counts. */
export const compiledBytes = (compiled: unknown): Buffer => Buffer.from(`${JSON.stringify(compiled, null, 2)}\n`);

/** `receiverLimits` replaces the policy's `receiver` limits, for tests. */
export interface CompileOptions extends CheckOptions { receiverLimits?: Record<string, number> }

export function compile(source: PackSource, opts: CompileOptions): CompileResult {
  try { return compileChecked(source, opts); } catch (e) {
    const message = `could not be compiled: ${(e as Error).message}`.slice(0, 300);
    return { ok: false, findings: [{ rule: 'schema', severity: 'error', message, fix: 'Fix the file the message names, then check the pack again' }], files: new Map() };
  }
}

function compileChecked(source: PackSource, opts: CompileOptions): CompileResult {
  const model = loadModel(source);
  const findings = check(model, opts);
  const files = new Map<string, Buffer>();
  const m = model.manifest;
  if (m && (m.extends || m.imports?.length)) findings.push({ rule: 'refs', severity: 'error', message: 'extends and imports need the pack library, which this compiler does not have yet; compile a pack without them', path: 'theme.json', fix: 'Copy the parent pack\'s or motion library\'s tokens into this pack for now' });
  if (findings.some((f) => f.severity === 'error') || !m || !model.variants.length) return { ok: false, findings, files };

  const asset = (rel: string, out = rel, bytes?: Buffer): Asset => {
    const buf = bytes ?? source.read(rel);
    files.set(out, buf);
    const ext = path.posix.extname(out).slice(1).toLowerCase();
    return { path: out, hash: sha256(buf), bytes: buf.length, ...(MEDIA[ext] ? { media: MEDIA[ext] } : {}) };
  };

  // ---- variants ----
  const variants: Record<string, TokenMap> = {};
  for (const v of model.variants) variants[v.key] = tokenMap(v.resolution);
  const dflt = model.variants.find((v) => v.key === 'default')!;

  // ---- overlays: the receiver context, then unit and colour conversion ----
  const targets: Receiver[] = (m.targets?.receivers ?? RECEIVERS).filter((r: string) => RECEIVERS.includes(r as Receiver));
  const overlays: Record<string, Record<string, TokenMap>> = {};
  for (const r of targets) {
    const perVariant: Record<string, TokenMap> = {};
    for (const v of model.variants) {
      const base = variants[v.key];
      const own = model.plan.receiver ? tokenMap(resolutionFor(model, model.plan.order({ ...v.ctx, receiver: r }))) : base;
      const diff: TokenMap = {};
      for (const [p, t] of Object.entries(own)) {
        const conv = convertFor(r, p, t);
        if (JSON.stringify(conv) !== JSON.stringify(base[p])) diff[p] = conv;
      }
      if (Object.keys(diff).length) perVariant[v.key] = sortKeys(diff);
    }
    if (Object.keys(perVariant).length) overlays[r] = perVariant;
  }

  // ---- motion ----
  const animations: Record<string, any> = {};
  const effects: Record<string, any> = {};
  for (const [p, d] of [...dflt.resolution.defs].sort(([a], [b]) => (a < b ? -1 : 1))) {
    const an = d.ext['org.icesuite.animation'];
    const ef = d.ext['org.icesuite.effect'];
    if (an) {
      const t = dflt.resolution.get(p)!.value as any;
      animations[p] = {
        duration: durationMs(t.duration) ?? 0,
        delay: durationMs(t.delay) ?? 0,
        timingFunction: t.timingFunction,
        keyframes: an.keyframes.map((k: any) => Object.fromEntries(Object.entries(k).map(([kk, vv]) => [kk, resolveInline(dflt.resolution, vv)]))),
        ...(an.iterations !== undefined ? { iterations: an.iterations } : {}),
        ...(an.direction ? { direction: an.direction } : {}),
        ...(an.fill ? { fill: an.fill } : {}),
        cost: an.cost,
        reduced: an.reduced === 'none' ? 'none' : aliasTarget(an.reduced)!,
        ...(an.trigger ? { trigger: an.trigger } : {}),
      };
    }
    if (ef) {
      effects[p] = {
        use: ef.use,
        intensity: dflt.resolution.get(p)!.value as number,
        // a reference stays the token's path, so the receiver takes the active variant's value
        ...(ef.parameters ? { parameters: Object.fromEntries(Object.entries(ef.parameters).map(([k, v]) => [k, aliasTarget(v) ?? v])) } : {}),
        fallback: ef.fallback === 'none' ? 'none' : aliasTarget(ef.fallback)!,
        ...(ef.cost ? { cost: ef.cost } : {}),
      };
    }
  }

  // ---- assets ----
  const slots: Record<string, Asset | Asset[]> = {};
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) slots[k] = Array.isArray(v) ? v.map((p: string) => asset(p)) : asset(v);
  const sounds: Record<string, Asset> = {};
  for (const [k, v] of Object.entries<any>(m.sounds ?? {})) sounds[k] = asset(v);
  const lowest = lowestSpecFor(m, [...Object.values(variants), ...Object.values(overlays).flatMap((o) => Object.values(o))], effects);
  const fonts = (m.fonts ?? []).map((f: any) => {
    const src = source.read(f.src);
    const files: Record<string, Asset> = {};
    for (const r of targets) {
      const conv = convertFont(src, path.posix.extname(f.src).slice(1).toLowerCase() as FontFormat, r);
      if (!conv) continue;
      const out = conv.format === path.posix.extname(f.src).slice(1).toLowerCase() ? f.src : `${f.src.replace(/\.[a-z0-9]+$/i, '')}.${conv.format}`;
      files[r] = asset(f.src, out, conv.bytes);
    }
    return { family: f.family, ...(f.weight !== undefined ? { weight: f.weight } : {}), ...(f.style ? { style: f.style } : {}), ...(f.license ? { license: f.license } : {}), ...(f.licenseFile ? { licenseFile: asset(f.licenseFile) } : {}), files };
  });
  const extensions: Record<string, Asset[]> = {};
  for (const [k, v] of Object.entries<any>(m.extensions ?? {})) if (Array.isArray(v) && v.length) extensions[k] = v.filter((p: string) => !leavesPack(p)).map((p: string) => asset(p));
  const preview: Record<string, any> = { layout: asset(m.preview.layout) };
  if (m.preview.layoutByReceiver) preview.layoutByReceiver = Object.fromEntries(Object.entries<string>(m.preview.layoutByReceiver).map(([r, p]) => [r, asset(p)]));

  // ---- coverage ----
  const used = familiesUsed(model);
  const seen = resolutionsOf(model);
  /** The shared roles the pack gives itself, in any variant as this receiver sees it: one the pack isn't for sees what the default receiver does. */
  const givenFor = (r: Receiver) => {
    const own = seen.filter((v) => v.on === r), sets = own.length ? own : seen.filter((v) => !v.on);
    return roles.roles.map((x) => x.id).filter((id) => sets.some((v) => v.resolution.defs.has(id)));
  };
  const coverage = (needs: string) => ({
    roles: Object.fromEntries(roles.roles.map((r) => [r.id, dflt.resolution.provenance.get(r.id) ?? 'fallback'])),
    // 0.2 only: 0.1's schema takes no other member here, and the field never raises a pack's spec by itself
    ...(needs !== SPEC_0_1 ? { given: Object.fromEntries(RECEIVERS.map((r) => [r, givenFor(r)])) } : {}),
    families: Object.fromEntries([...used.keys()].sort().map((f) => [f, familyVersion(f)])),
    minTrust: minTrust(used.keys()),
  });

  const document = (needs: string): Record<string, any> => { const d: Record<string, any> = {
    format: 'icetheme-compiled',
    spec: needs,
    compiler: COMPILER,
    pack: {
      id: m.id, name: m.name, version: m.version,
      ...(m.author?.name ? { author: m.author.name } : {}),
      ...(m.license ? { license: m.license } : {}),
    },
    hash: '',
    modifiers: Object.fromEntries(model.plan.modifiers.map((x) => [x.name, { contexts: x.contexts, default: x.default }])),
    variants,
    overlays,
    ...(Object.keys(animations).length ? { animations } : {}),
    ...(Object.keys(effects).length ? { effects } : {}),
    ...(Object.keys(slots).length ? { slots } : {}),
    ...(Object.keys(sounds).length ? { sounds } : {}),
    ...(m.haptics ? { haptics: m.haptics } : {}),
    ...(fonts.length ? { fonts: needs === SPEC_0_1 ? fonts.map(({ license, ...f }: any) => f) : fonts } : {}),
    ...(m.licenseFiles?.length ? { licenseFiles: m.licenseFiles.map((p: string) => asset(p)) } : {}),
    ...(m.options ? { options: m.options } : {}),
    ...(m.layout ? { layout: m.layout } : {}),
    ...(model.actions ? { actions: model.actions.actions ?? [] } : {}),
    ...(Object.keys(extensions).length ? { extensions } : {}),
    ...(m.preferences ? { preferences: m.preferences } : {}),
    preview,
    coverage: coverage(needs),
  }; d.hash = packHash(d); return d; };
  let compiled = document(lowest);
  // a stamp is a promise that receivers of that minor can load the pack
  if (lowest === SPEC_0_1 && validate(compiledSchemaFor(['0.1']), compiled).length) compiled = document(SPEC_VERSION);
  // never write a pack that receivers would refuse: a value the token schemas can't see (a type set on a group) shows up here
  // or in the document as a whole (a reduced alternative that only one mode defines)
  const wrong = validate('compiled-pack.schema.json', compiled), invalid = wrong.length ? wrong : referenceProblems(compiled);
  if (invalid.length) return { ok: false, findings: [...findings, ...invalid.slice(0, 10).map((e) => ({ rule: 'schema', severity: 'error' as const, message: `the compiled pack would be refused: ${e}`.slice(0, 300), fix: 'Correct the value the message names' }))], files: new Map() };
  const over = limitProblems(compiled, compiledBytes(compiled).length, opts.receiverLimits);
  if (over.length) return { ok: false, findings: [...findings, ...over.map((p) => ({ rule: p.rule, severity: 'error' as const, message: `every receiver would refuse the compiled pack: ${p.message}`, fix: 'Use fewer modifiers or tokens, or smaller files' }))], files: new Map() };
  return { ok: true, findings, compiled, files };
}

/** Every token and role of a resolution, resolved, keyed by path in sorted order. */
function tokenMap(r: Resolution): TokenMap {
  const out: TokenMap = {};
  const paths = [...new Set([...r.defs.keys(), ...roleById.keys()])].sort();
  for (const p of paths) { const t = r.get(p); if (t) out[p] = { type: t.type, value: t.value, ...(t.relative ? { relative: t.relative } : {}) }; }
  return out;
}

const sortKeys = <T extends Record<string, unknown>>(o: T): T => Object.fromEntries(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1))) as T;

function resolveInline(r: Resolution, v: unknown): unknown {
  const t = aliasTarget(v);
  return t ? r.get(t)?.value : v;
}

// ---- receiver conversion ----
// web keeps the pack's units (px, rem); qml gets px at 1× (1rem = 16px); compose gets dp, and sp for type sizes.
// Colours outside sRGB become sRGB for qml and compose (clamped to the gamut; the hex fallback is recomputed).
const REM = 16;

function dim(d: any, r: Receiver, text: boolean): any {
  if (!d || typeof d !== 'object' || typeof d.value !== 'number' || !d.unit) return d;
  const px = d.unit === 'rem' ? d.value * REM : d.value;
  if (r === 'qml') return { value: px, unit: 'px' };
  if (r === 'compose') return { value: px, unit: text ? 'sp' : 'dp' };
  return d;
}
function color(c: any, r: Receiver): any {
  return r === 'web' || !c || typeof c !== 'object' || !c.colorSpace ? c : asSrgb(c as Color);
}

export function convertFor(r: Receiver, p: string, t: Resolved): Resolved {
  if (r === 'web') return t;
  const v: any = t.value;
  switch (t.type) {
    case 'color': return { type: t.type, value: color(v, r) };
    case 'dimension': return { type: t.type, value: dim(v, r, false) };
    case 'typography': return { type: t.type, value: { ...v, fontSize: dim(v.fontSize, r, true), letterSpacing: dim(v.letterSpacing, r, true) } };
    case 'shadow': {
      const one = (s: any) => ({ ...s, color: color(s.color, r), offsetX: dim(s.offsetX, r, false), offsetY: dim(s.offsetY, r, false), blur: dim(s.blur, r, false), spread: dim(s.spread, r, false) });
      return { type: t.type, value: Array.isArray(v) ? v.map(one) : one(v) };
    }
    case 'border': return { type: t.type, value: { ...v, color: color(v.color, r), width: dim(v.width, r, false) } };
    case 'gradient': return { type: t.type, value: Array.isArray(v) ? v.map((s: any) => ({ ...s, color: color(s.color, r) })) : v };
    default: void p; return t;
  }
}
