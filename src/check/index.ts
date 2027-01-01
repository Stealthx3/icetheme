// SPDX-License-Identifier: MIT
// The checker: every rule in the policy's `checker.rules`, run over a pack model.
// Each finding carries the rule id, its severity for the pack's state, and the rule's fix hint.
import { moves } from '../compiled.ts';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PackModel, Finding } from '../model.ts';
import { flattenFiles, leavesPack, manifestPaths, resolutionFor } from '../model.ts';
import { aliasesIn, aliasTarget, roleById, type Resolution, type Resolved } from '../tokens.ts';
import { contrast, composite, luminance, srgbColor, toSrgb, type Color } from '../color.ts';
import { fromWoff2, readSfnt } from '../fonts.ts';
import { apps, policy, roles, vocabulary, ruleById, capabilitiesOf, type State, type Trust } from '../spec.ts';
import { familiesUsed, minTrust } from '../families.ts';
import { perSecond, tooMany } from '../animations.ts';
import { staysFar } from '../staying.ts';
import { flashesOf } from '../flashes.ts';
import { ANIMATION, EFFECT, animationOf, durationMs, longToken, motionDifferences, type Mode } from '../motion.ts';
import { sortCss } from './css.ts';
import { looksEmpty, stillDrawing } from '../still.ts';
import { pictureProblem, movesIn, svgProblems, svgSize, pngSize, utf8Text } from './svg.ts';
import { isAudio, parseWav, measurePcm, measureWithFfmpeg, type Loudness } from '../audio.ts';
import { MAX_VARIANTS } from '../resolver.ts';
import { isGeneric } from '../targets.ts';

export interface CheckOptions { state: State; trust: Trust; /** Measure audio (default true). */ audio?: boolean }
export interface CheckFinding { rule: string; severity: 'error' | 'warning'; message: string; path?: string; fix: string }

export { durationMs };

export function check(model: PackModel, opts: CheckOptions): CheckFinding[] {
  const found: Finding[] = [...model.findings];
  const add: Add = (rule, message, where, fix) => { found.push({ rule, message, path: where, ...(fix ? { fix } : {}) }); };
  /** Run one rule's checks; anything it throws on (malformed input) becomes a finding of that rule. */
  const guard = (rule: string, fn: () => void, where?: string) => {
    try { fn(); } catch (e) { add(rule, `could not be checked: ${(e as Error).message}`.slice(0, 300), where); }
  };
  const { source } = model;
  const m = model.manifest;
  const list = (v: unknown): string[] => (Array.isArray(v) ? v.filter((x): x is string => typeof x === 'string') : []);

  guard('archive', () => checkArchive(model, add));
  if (!m) return finish(found, opts);

  guard('refs', () => {
    for (const { path: p, field } of manifestPaths(m)) {
      if (leavesPack(p)) { if (field !== 'resolver' && !field.startsWith('tokens')) add('archive', `reference leaves the pack: ${p}`, `theme.json#${field}`); continue; }
      if (!source.has(p) && field !== 'tokens' && field !== 'resolver') add('refs', `missing file ${p}`, `theme.json#${field}`);
    }
  });
  guard('schema', () => checkVocabulary(model, add));
  if (model.tooManyVariants !== null) add('variants', `${model.tooManyVariants} variants, more than ${MAX_VARIANTS}: trim the contexts of ${model.plan.modifiers.map((x) => `${x.name} (${x.contexts.length})`).join(' × ')}`, m.resolver);

  guard('refs', () => {
    const known = (p: string) => model.union.has(p) || roleById.has(p);
    for (const d of model.union.values()) {
      for (const a of [...aliasesIn(d.value), ...aliasesIn(d.ext)]) {
        if (!known(a)) add('refs', `unresolved {${a}}`, `${d.file}#${d.path}`);
        else if (!d.path.startsWith('app.') && a.startsWith('app.')) add('refs', `shared token ${d.path} refers to app namespace {${a}}`, `${d.file}#${d.path}`);
      }
    }
    for (const v of model.variants) {
      for (const p of [...v.resolution.defs.keys(), ...roleById.keys()]) v.resolution.get(p);
      for (const req of roles.roles.filter((r) => r.required)) if (!v.resolution.defs.has(req.id)) add('schema', `required role ${req.id} is not set${v.key === 'default' ? '' : ` in variant ${v.key}`}`, 'tokens');
      for (const e of v.resolution.errors) if (!/^required role/.test(e.message)) add('refs', e.message, e.path);
    }
  });
  guard('schema', () => checkColorObjects(model, add));

  if (model.variants.length) {
    guard('contrast', () => checkContrast(model, add));
    guard('flash', () => checkMotion(model, add));
    guard('motion-modes', () => checkMotionModes(model, add));
  }
  guard('trust', () => checkTrust(model, opts.trust, add));
  guard('reserved', () => checkActions(model, add));
  guard('way-back', () => checkLayout(model, add));

  const moves = movesIn((x) => source.read(x).toString('utf8'));
  let token: string | null | undefined; // worked out once, and only for a pack with style sheets
  const long = () => (token === undefined ? token = longToken(resolutionsOf(model).map(({ resolution: r }) => [...new Set([...r.defs.keys(), ...roleById.keys()])].flatMap((p) => { const t = r.get(p); return t ? [[p, t] as [string, Resolved]] : []; }))) : token);
  const fontFiles = list((Array.isArray(m.fonts) ? m.fonts : []).map((f: any) => f?.src));
  for (const f of [...new Set(list(m.extensions?.web))].filter((f) => !leavesPack(f) && source.has(f))) guard('sanitize-css', () => {
    const src = utf8Text(source.read(f));
    if (src === null) { add('sanitize-css', 'not UTF-8', f); return; }
    const { problems, motion, mixed } = sortCss(src, f, policy.trustLevels[opts.trust].css, (x) => source.has(x), fontFiles, moves, long());
    for (const p of problems) add(p.rule, p.message, p.line ? `${f}:${p.line}` : f);
    if (problems.length) return;
    // a pack that ships with an app is the app's own
    if (opts.state !== 'built-in' && policy.consent['style-sheet'].trust.includes(opts.trust)) add('consent', 'needs the `style-sheet` answer: until an administrator trusts this pack, each person is asked before the sheet is used', f);
    if (!motion.length) return;
    const first = motion.slice(0, 3).map((x) => x.message).join('; '), more = motion.length - 3;
    add('consent', `needs the \`motion\` answer, since nobody can judge how fast it may flash: ${first}${more > 0 ? `; and ${more} more` : ''}${mixed ? '. Without that answer the other rules of this sheet are left out too: put the animations into a sheet of their own, listed last in `extensions.web`' : ''}`, motion[0].line ? `${f}:${motion[0].line}` : f);
  }, f);
  if (opts.state !== 'built-in' && policy.consent.animations.trust.includes(opts.trust)) {
    const own = [...model.union.values()].filter((d) => d.ext[ANIMATION]);
    if (own.length) add('consent', `${own.length > 1 ? `the pack's ${own.length} animations need` : "the pack's animation needs"} the \`animations\` answer: until an administrator trusts this pack, each person is asked before one is played`, own[0].file);
    for (const f of new Set(list(Object.values(m.slots ?? {}).flat()))) if (/\.svg$/i.test(f) && source.has(f) && moves(f)) add('consent', 'this picture moves, so it needs the `animations` answer: until an administrator trusts this pack, it stands still for each person who has not said yes', f);
  }
  // still-picture: what may not move is drawn without its animations (R7), unless its slot has a still picture of its own
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) if (k.endsWith('.still') || !(`${k}.still` in m.slots)) for (const f of new Set(list([v].flat()))) if (/\.svg$/i.test(f) && source.has(f)) guard('still-picture', () => {
    const src = utf8Text(source.read(f));
    if (src === null || svgProblems(src).length || !moves(f)) return;
    const still = stillDrawing(src);
    if (still === null || looksEmpty(still)) add('still-picture', `${still === null ? "this picture can't be drawn without its animations" : 'without its animations nothing of this picture seems to be there'}, and that is how everyone sees it who hasn't said yes, or has reduced motion on`, f);
  }, f);
  for (const f of source.files.filter((x) => x.rel.toLowerCase().endsWith('.svg') && source.has(x.rel))) guard('sanitize-svg', () => {
    if (f.bytes > policy.svg.maxBytes) { add('sanitize-svg', `larger than ${policy.svg.maxBytes} bytes`, f.rel); return; }
    const src = utf8Text(source.read(f.rel));
    for (const p of src === null ? ['not UTF-8'] : svgProblems(src)) add('sanitize-svg', p, f.rel);
  }, f.rel);
  for (const f of fontFiles.filter((x) => !leavesPack(x) && source.has(x))) guard('schema', () => {
    const buf = source.read(f), ext = path.posix.extname(f).slice(1).toLowerCase();
    if (ext === 'woff2') { if (fromWoff2(buf) === null) add('schema', 'WOFF2 with transformed tables: give a TTF or OTF so every receiver gets a font', f); }
    else readSfnt(buf);
  }, f);
  guard('font-files', () => checkFontFiles(model, add));
  guard('license-files', () => checkLicenseFiles(model, add));
  guard('preview-layout', () => checkPreview(model, add));
  if (opts.audio !== false) guard('loudness', () => checkLoudness(model, add));
  return finish(found, opts);
}

/** Colour objects: an sRGB `hex` must agree with its components. Receivers draw the components, never `hex` (R4), which is there for people reading the file. */
function checkColorObjects(model: PackModel, add: Add) {
  const visit = (v: unknown, where: string) => {
    if (Array.isArray(v)) { v.forEach((x) => visit(x, where)); return; }
    if (!v || typeof v !== 'object') return;
    const c = v as any;
    if (typeof c.colorSpace === 'string' && Array.isArray(c.components)) {
      if (c.colorSpace === 'srgb' && typeof c.hex === 'string' && c.components.every((x: unknown) => typeof x === 'number')) {
        const want = srgbColor(c.components).hex;
        const diff = [1, 3, 5].some((i) => Math.abs(parseInt(c.hex.slice(i, i + 2), 16) - parseInt(want!.slice(i, i + 2), 16)) > 1);
        if (diff) add('schema', `hex ${c.hex} does not match the components (${want})`, where);
      }
      return;
    }
    Object.values(c).forEach((x) => visit(x, where));
  };
  for (const d of model.union.values()) { visit(d.value, `${d.file}#${d.path}`); visit(d.ext, `${d.file}#${d.path}`); }
  for (const v of model.variants) for (const d of v.resolution.defs.values()) for (const [k, p] of Object.entries<any>((d.ext['org.icesuite.effect'] as any)?.parameters ?? {})) {
    const to = aliasTarget(p), type = to ? v.resolution.get(to)?.type : undefined; // rule refs reports a missing one
    if (type && !['color', 'number', 'dimension', 'duration'].includes(type)) add('schema', `${d.path}: effect parameter ${k} refers to a ${type}; it takes a color, number, dimension or duration`, d.file);
  }
  // a shared role keeps its own type in every variant and for every receiver: apps read it as that type
  for (const v of resolutionsOf(model)) for (const role of roles.roles) {
    const d = v.resolution.defs.get(role.id), type = d ? v.resolution.get(role.id)?.type : undefined;
    if (type && type !== role.type) add('schema', `${role.id} is a ${role.type} role, not a ${type}`, d!.file);
  }
  checkLengths(model, add);
}

/** Every variant as the pack's default receiver sees it, then, where tokens differ by receiver, as each receiver does (`on`). */
export function resolutionsOf(model: PackModel): { key: string; on: string; resolution: Resolution }[] {
  const receivers: string[] = model.plan.receiver ? model.manifest?.targets?.receivers ?? ['web', 'qml', 'compose'] : [];
  return [...model.variants.map((v) => ({ key: v.key, on: '', resolution: v.resolution })),
    ...receivers.flatMap((r) => model.variants.map((v) => ({ key: v.key, on: r, resolution: resolutionFor(model, model.plan.order({ ...v.ctx, receiver: r })) })))];
}

/** Lengths CSS would refuse, taking the whole declaration with them, and relative lengths nobody draws (exchange row 9). */
function checkLengths(model: PackModel, add: Add) {
  const all = resolutionsOf(model), fileOf = (r: Resolution, p: string) => r.defs.get(p)?.file ?? 'tokens';
  for (const { key, on, resolution: r } of all) for (const p of new Set([...r.defs.keys(), ...roleById.keys()])) {
    const t = r.get(p), rel = t?.relative as { value: number; unit: string } | undefined;
    if (!t) continue;
    if (rel && t.type !== 'dimension') { add('schema', `${p}: org.icesuite.relative goes on a dimension, not a ${t.type}`, fileOf(r, p)); continue; }
    if (rel?.unit === '%' && !/^(radius|app)\./.test(p)) add('schema', `${p}: a relative length in % works only on radius.* and app.*; anywhere else CSS may refuse it, so use em`, fileOf(r, p));
    if (/^(radius\.|size\.focus\.width$)/.test(p) && [rel?.value, (t.value as any)?.value].some((n) => typeof n === 'number' && n < 0)) add('schema', `${p}: a radius or focus width can't be negative`, fileOf(r, p));
    if (rel && (on === 'qml' || on === 'compose') && !all.find((x) => x.key === key && x.on === 'web')?.resolution.get(p)?.relative) add('relative-length', `${p}: a relative length only in the ${on} context is never drawn: ${on} uses the fixed length, and only the web draws em and %`, fileOf(r, p));
  }
}

function finish(found: Finding[], opts: CheckOptions): CheckFinding[] {
  const seen = new Set<string>();
  const out: CheckFinding[] = [];
  for (const f of found) {
    const key = `${f.rule}|${f.message}|${f.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rule = ruleById(f.rule);
    out.push({ rule: f.rule, severity: rule.severity[opts.state], message: f.message, ...(f.path ? { path: f.path } : {}), fix: f.fix ?? rule.fix });
  }
  return out;
}

type Add = (rule: string, message: string, where?: string, fix?: string) => void;

// ---------------------------------------------------------------- archive
function checkArchive(model: PackModel, add: Add) {
  const A = policy.archive, { source } = model;
  const kind = (ext: string) => (['png', 'webp', 'jpg', 'jpeg', 'svg'].includes(ext) ? 'image' : ['ogg', 'opus', 'mp3', 'wav'].includes(ext) ? 'audio' : ['woff2', 'ttf', 'otf'].includes(ext) ? 'font' : ext === 'css' ? 'css' : ext === 'json' ? 'json' : null);
  for (const p of source.problems ?? []) add('archive', p, '.');
  let total = 0;
  const lower = new Map<string, string>();
  for (const f of source.files) {
    total += f.bytes;
    const ext = path.posix.extname(f.rel).slice(1).toLowerCase();
    if (f.symlink) add('archive', 'symlink', f.rel);
    else if (f.rel.split('/').some((s) => s.startsWith('.'))) add('archive', 'hidden file', f.rel);
    else if (!new RegExp(A.pathPattern).test(f.rel) || f.rel.length > A.maxPathLength || f.rel.split('/').includes('..')) add('archive', 'path not allowed', f.rel);
    else if (!A.allowedExtensions.includes(ext)) add('archive', 'file type not allowed', f.rel);
    const k = kind(ext);
    if (k && f.bytes > A.maxFileBytes[k]) add('archive', `${f.bytes} bytes, more than the ${k} limit of ${A.maxFileBytes[k]}`, f.rel);
    if (f.compressed !== undefined && f.compressed > 0 && f.bytes / f.compressed > A.maxCompressionRatio) add('archive', `compression ratio ${(f.bytes / f.compressed).toFixed(0)}:1, more than ${A.maxCompressionRatio}:1`, f.rel);
    const lc = f.rel.toLowerCase();
    if (lower.has(lc) && lower.get(lc) !== f.rel) add('archive', `names differ only in case: ${lower.get(lc)}`, f.rel);
    lower.set(lc, f.rel);
  }
  if (source.files.length > A.maxFiles) add('archive', `${source.files.length} files, more than ${A.maxFiles}`, '.');
  if (total > A.maxUncompressedBytes) add('archive', `${total} bytes unpacked, more than ${A.maxUncompressedBytes}`, '.');
  if (source.archiveBytes !== undefined && source.archiveBytes > A.maxBytes) add('archive', `archive is ${source.archiveBytes} bytes, more than ${A.maxBytes}`, '.');
}

// ---------------------------------------------------------------- vocabulary (schema)
function checkVocabulary(model: PackModel, add: Add) {
  const m = model.manifest;
  const isApp = (k: string) => k.startsWith('app.');
  for (const [k, v] of Object.entries<any>(m.options ?? {})) {
    if (isApp(k)) continue;
    const o = vocabulary.componentOptions.find((x: any) => x.id === k);
    if (!o) add('schema', `unknown component option ${k}`, 'theme.json#options');
    else if (!o.values.includes(v)) add('schema', `option ${k}: ${v} is not one of ${o.values.join(', ')}`, 'theme.json#options');
  }
  const checkLayout = (l: any, where: string) => {
    if (!l || typeof l.preset !== 'string' || isApp(l.preset)) return;
    const p = vocabulary.layoutPresets.find((x: any) => x.id === l.preset);
    if (!p) { add('schema', `unknown layout preset ${l.preset}`, where); return; }
    for (const [k, v] of Object.entries<any>(l.parameters ?? {})) {
      const spec = p.parameters[k];
      if (!spec) { add('schema', `preset ${l.preset} has no parameter ${k}`, where); continue; }
      const ok = spec.type === 'boolean' ? typeof v === 'boolean'
        : spec.type === 'integer' ? Number.isInteger(v) && (spec.minimum === undefined || v >= spec.minimum) && (spec.maximum === undefined || v <= spec.maximum)
        : typeof v === 'string' && (!spec.enum || spec.enum.includes(v));
      if (!ok) add('schema', `preset ${l.preset}: ${k} = ${JSON.stringify(v)} is not allowed`, where);
    }
  };
  checkLayout(m.layout, 'theme.json#layout');
  for (const [app, l] of Object.entries<any>(m.layout?.byApp ?? {})) checkLayout(l, `theme.json#layout.byApp.${app}`);
  for (const k of Object.keys(m.slots ?? {})) if (!isApp(k) && !vocabulary.slots.some((s: any) => s.id === k)) add('schema', `unknown slot ${k}`, 'theme.json#slots');
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) {
    const s = vocabulary.slots.find((x: any) => x.id === k);
    if (!s) continue;
    for (const p of [v].flat()) if (typeof p === 'string' && !s.formats.includes(path.posix.extname(p).slice(1).toLowerCase())) add('schema', `slot ${k} takes ${s.formats.join(', ')}, not ${p}`, 'theme.json#slots');
    // icons (exchange row 5): the receiver makes every size from one picture, so it must be square and large enough
    if (s.square) for (const p of [v].flat()) {
      if (typeof p !== 'string' || leavesPack(p) || !model.source.has(p)) continue;
      const ext = path.posix.extname(p).slice(1).toLowerCase();
      if (!s.formats.includes(ext)) continue;
      const size = ext === 'svg' ? svgSize(model.source.read(p).toString('utf8')) : pngSize(model.source.read(p));
      if (!size) add('schema', `slot ${k}: ${ext === 'svg' ? 'the SVG gives neither a viewBox nor a width and height' : 'not a readable PNG'}`, p);
      else if (Math.abs(size.width - size.height) > 1e-6 * size.width) add('schema', `slot ${k} takes a square picture, not ${size.width}×${size.height}`, p);
      else if (ext === 'png' && s.minSide && size.width < s.minSide) add('schema', `slot ${k} needs a PNG of at least ${s.minSide}×${s.minSide} pixels, not ${size.width}×${size.height}`, p);
    }
    if (s.kind === 'image-list' && Array.isArray(v) && s.max && v.length > s.max) add('schema', `slot ${k} takes at most ${s.max} files`, 'theme.json#slots');
  }
  for (const k of [...Object.keys(m.sounds ?? {}), ...Object.keys(m.haptics ?? {})]) if (!isApp(k) && !vocabulary.soundEvents.some((s: any) => s.id === k)) add('schema', `unknown sound event ${k}`, 'theme.json');
  // pictures are still, and are what their names say: one that isn't what its name says could be an SVG that nobody checked (R7)
  for (const f of model.source.files) { const media = PICTURES[path.posix.extname(f.rel).toLowerCase()]; const problem = media && model.source.has(f.rel) ? pictureProblem(media, model.source.read(f.rel)) : null; if (problem) add('schema', `${f.rel}: ${problem}`, f.rel); }
  // sounds and music are what their names say, before any player opens them (R7)
  for (const { path: p, field } of manifestPaths(m)) if (/^(sounds|slots)\./.test(field) && ['ogg', 'opus', 'mp3', 'wav'].includes(path.posix.extname(p).slice(1).toLowerCase()) && !leavesPack(p) && model.source.has(p) && !isAudio(path.posix.extname(p).slice(1), model.source.read(p))) add('schema', `${p} is not the audio its name says`, `theme.json#${field}`);
  for (const mod of [...model.plan.modifiers, ...(model.plan.receiver ? [model.plan.receiver] : [])]) {
    const v = vocabulary.modifiers[mod.name], app = isApp(mod.name) ? mod.name.split('.')[1] : null;
    if (app !== null && !apps.includes(app)) add('schema', `modifier ${mod.name}: ${app} is not one of the apps in spec/apps.json (${apps.join(', ')})`, m.resolver);
    if (!v || v.open) continue;
    for (const c of mod.contexts) if (!v.contexts.includes(c)) add('schema', `modifier ${mod.name} has no context ${c} (allowed: ${v.contexts.join(', ')})`, m.resolver);
  }
  for (const p of m.preferences ?? []) {
    const c = p?.controls ?? {};
    if (c.modifier && !model.plan.modifiers.some((x) => x.name === c.modifier)) add('schema', `preference ${p.id} controls modifier ${c.modifier}, which the pack does not use`, 'theme.json#preferences');
    const known = vocabulary.componentOptions.find((o: any) => o.id === c.option)?.values;
    for (const v of known ? c.values ?? [] : []) if (!known.includes(v)) add('schema', `preference ${p.id}: ${v} is not a value of ${c.option} (${known.join(', ')})`, 'theme.json#preferences');
    if (c.option && !(c.option in (m.options ?? {}))) add('schema', `preference ${p.id} controls option ${c.option}, which the pack does not set`, 'theme.json#preferences');
  }
}

// ---------------------------------------------------------------- contrast
/** What a surface role may lie on: a raised surface on a card or straight on the backdrop, an accent fill on any of them. */
const UNDER: Record<string, string[]> = {
  'color.surface': ['color.background'],
  'color.surface.raised': ['color.background', 'color.surface'],
  'color.accent': ['color.background', 'color.surface', 'color.surface.raised'],
};

/**
 * The opaque colours a surface role really shows as (exchange row 3): a translucent one is composited over everything
 * it may lie on. A translucent backdrop has the app's image or window behind it, so it counts over black and over white.
 */
export const groundsOf = (id: string, col: (id: string) => Color | null): Color[] => stacksOf(id, col).flat();

/** `groundsOf`, one entry per thing the surface may lie on: a single colour, or the two extremes of everything it can show as. */
function stacksOf(id: string, col: (id: string) => Color | null): Color[][] {
  const c = col(id);
  if (!c) return [];
  if ((c.alpha ?? 1) >= 1) return [[c]];
  const under = (UNDER[id] ?? []).flatMap((u) => stacksOf(u, col));
  const below = under.length ? under : [[srgbColor([0, 0, 0]), srgbColor([1, 1, 1])]];
  return below.map((stack) => stack.map((b) => srgbColor(composite(c, b))));
}

/** The worst contrast of `fg` on a surface role. Between two extremes the surface can take any luminance, so text whose own lies there can vanish: 1:1. */
export function worstContrast(fg: Color, bg: string, col: (id: string) => Color | null): number {
  const own = luminance(toSrgb(fg));
  return Math.min(...stacksOf(bg, col).map((stack) => {
    const lit = stack.map((b) => luminance(toSrgb(b)));
    return stack.length > 1 && own >= Math.min(...lit) && own <= Math.max(...lit) ? 1 : Math.min(...stack.map((b) => contrast(fg, b)));
  }));
}

function checkContrast(model: PackModel, add: Add) {
  for (const v of model.variants) {
    const r = v.resolution;
    const col = (id: string) => { const x = r.get(id); return x && x.type === 'color' ? (x.value as Color) : null; };
    const set = (id: string) => r.provenance.get(id) === 'set';
    const pairs: [string, string, number, boolean][] = [
      ['color.text', 'color.background', 4.5, true],
      ['color.text', 'color.surface', 4.5, true],
      ['color.text', 'color.surface.raised', 4.5, true],
      ['color.focus', 'color.background', 3, true],
      ['color.focus', 'color.surface', 3, true],
      ['color.text.on-accent', 'color.accent', 4.5, set('color.text.on-accent')],
      ...(['success', 'warning', 'error', 'info'].map((s) => [`color.status.${s}`, 'color.surface', 4.5, set(`color.status.${s}`)] as [string, string, number, boolean])),
    ];
    for (const [fg, bg, min, applies] of pairs) {
      if (!applies) continue;
      const a = col(fg);
      if (!a || !col(bg)) continue;
      const ratio = worstContrast(a, bg, col);
      if (ratio + 1e-9 < min) add('contrast', `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${min}:1${v.key === 'default' ? '' : ` (variant ${v.key})`}`, 'tokens');
    }
  }
}

// ---------------------------------------------------------------- motion

function checkMotion(model: PackModel, add: Add) {
  const r = (model.variants.find((v) => v.key === 'default') ?? model.variants[0]).resolution;
  // a token only some modes make an animation or effect is `motion-modes`' to report, not a broken reference
  const is = (t: string | null, ...kinds: string[]) => !!t && [model.union, ...model.variants.map((v) => v.resolution.defs)].some((defs) => kinds.some((k) => defs.get(t)?.ext[k]));
  const anims = [...model.union.values()].filter((d) => d.ext[ANIMATION] && r.defs.has(d.path));
  // no receiver plays one of too many, or counts them, so neither is done here
  const many = tooMany(anims.length);
  if (many) add('motion-limits', many, 'tokens');
  for (const d of anims) {
    const an = d.ext['org.icesuite.animation'];
    const where = `${d.file}#${d.path}`;
    const tv = r.get(d.path)?.value as any;
    const dur = durationMs(tv?.duration);
    const kf: any[] = Array.isArray(an.keyframes) ? an.keyframes : [];
    // flash (WCAG 2.3.1): what a receiver will count in the compiled pack
    const compiled = tv && kf.length > 1 && !many ? animationOf(r, d) : null, flashes = compiled ? flashesOf([compiled]) : 0, far = compiled && staysFar(compiled);
    if (flashes > policy.motion.maxFlashesPerSecond) add('flash', `${flashes === Infinity ? 'it takes no time, so all its changes come at once' : `${flashes >= 12 ? '12 or more' : flashes} flashes in one second`}, more than ${policy.motion.maxFlashesPerSecond}`, where);
    // motion-limits: what goes far is over soon (R8)
    if (far) add('motion-limits', far, where);
    // motion-reduced: the alternative exists, is an animation, and is itself calm
    if (an.reduced === undefined) add('motion-reduced', 'no reduced alternative', where);
    else if (an.reduced !== 'none') {
      const t = aliasTarget(an.reduced);
      const alt = t ? model.union.get(t) : undefined;
      if (!is(t, ANIMATION)) add('refs', `reduced alternative ${an.reduced} is not an animation token`, where);
      else if (alt?.ext[ANIMATION]) {
        const ra = alt.ext['org.icesuite.animation'];
        if (moves(ra)) add('motion-reduced', `reduced alternative ${t} moves (translate, scale or rotate)`, where);
        if (ra.iterations === 'infinite') add('motion-reduced', `reduced alternative ${t} repeats forever`, where);
        if (ra.cost === 'heavy') add('motion-reduced', `reduced alternative ${t} is heavy`, where);
      }
    }
    // motion-cost: marked, and light ones stay light
    if (an.cost !== 'light' && an.cost !== 'heavy') add('motion-cost', 'not marked light or heavy', where);
    const heavyUsed = kf.some((k) => 'blur' in k && (k.blur?.value ?? 0) !== 0);
    if (an.cost === 'light' && heavyUsed) add('motion-cost', 'marked light but animates blur (a heavy property)', where);
    const iters = an.iterations === 'infinite' ? null : (an.iterations ?? 1);
    if (dur && iters !== null && (dur * iters) / 1000 > policy.motion.maxAnimationSeconds) add('motion-cost', `runs ${((dur * iters) / 1000).toFixed(1)} s, more than ${policy.motion.maxAnimationSeconds} s`, where);
  }
  // what one hook starts plays together, so it is counted together, and so are the alternatives that stand in for it
  const max = policy.motion.maxFlashesPerSecond, calm = new Map((many ? [] : anims).flatMap((d): [string, Record<string, any>][] => { const a = Array.isArray(d.ext[ANIMATION].keyframes) && r.get(d.path)?.value ? animationOf(r, d) : null; return a && flashesOf([a]) <= max && !staysFar(a) ? [[d.path, a]] : []; }));
  for (const hook of new Set(anims.map((d) => d.ext[ANIMATION].trigger).filter((h) => typeof h === 'string'))) {
    const own = anims.filter((d) => d.ext[ANIMATION].trigger === hook);
    for (const [what, ids] of [['animations', own.map((d) => d.path)], ['reduced alternatives', own.map((d) => aliasTarget(d.ext[ANIMATION].reduced))]] as const) {
      const all = [...new Set(ids)].flatMap((id) => (id && calm.has(id) ? [calm.get(id)!] : [])), flashes = flashesOf(all);
      if (all.length > 1 && flashes > max) add('flash', `the ${all.length} ${what} for ${hook} flash ${perSecond(flashes)}, when they play together; in one animation, changes at the same moments count once`, hook);
    }
  }
  for (const d of [...model.union.values()].filter((x) => x.ext['org.icesuite.effect'])) {
    const ef = d.ext['org.icesuite.effect'];
    if (ef.cost !== 'light' && ef.cost !== 'heavy') add('motion-cost', `the effect has no \`cost\`: a submitted pack marks each one \`light\` or \`heavy\`, so that low-power mode can pass over the heavy ones`, `${d.file}#${d.path}`);
    if (ef.fallback && ef.fallback !== 'none') {
      if (!is(aliasTarget(ef.fallback), EFFECT, ANIMATION)) add('refs', `effect fallback ${ef.fallback} is not an effect or animation token`, `${d.file}#${d.path}`);
    }
  }
}

const PICTURES: Record<string, string> = { '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.webp': 'image/webp' };

/** An animation or effect is compiled once, so it must be the same in every mode, the receivers' own contexts included. */
function checkMotionModes(model: PackModel, add: Add) {
  const moving = [...model.tokenFiles.keys()].some((f) => [...flattenFiles(model, [f]).values()].some((d) => d.ext[ANIMATION] || d.ext[EFFECT]));
  if (!moving) return;
  const modes: Mode[] = [];
  for (const v of model.variants) {
    const name = v.key === 'default' ? 'the default mode' : v.key;
    modes.push({ name, resolution: v.resolution });
    if (model.receiverOrder) for (const r of ['web', 'qml', 'compose']) modes.push({ name: `${name} on ${r}`, resolution: resolutionFor(model, model.receiverOrder(r, v.ctx)) });
  }
  for (const d of motionDifferences(modes)) add('motion-modes', d.message, `${d.file}#${d.path}`);
}

// ---------------------------------------------------------------- trust
function checkTrust(model: PackModel, trust: Trust, add: Add) {
  const caps = capabilitiesOf(trust);
  for (const [fam, why] of familiesUsed(model)) {
    if (caps.has(fam)) continue;
    const needs = minTrust([fam]), who = needs === 'built-in' ? 'in a pack that doesn\'t ship with an app' : 'for users whose administrator hasn\'t trusted this pack';
    add('trust', `capability ${fam} needs a ${needs} pack (${why.slice(0, 3).join(', ')}${why.length > 3 ? ', …' : ''}); ${who}, ${fam === 'effects' ? 'each effect gives way to its fallback' : 'it is left out'}`, 'theme.json');
  }
}

// ---------------------------------------------------------------- actions: reserved, way-back, refs, limits
const reservedTarget = (s: unknown) => typeof s === 'string' && (/^command\./.test(s) || (policy.reservedCommands as string[]).includes(s));

function checkActions(model: PackModel, add: Add) {
  if (!model.actions) return;
  const file = model.manifest.actions;
  const r = (model.variants.find((v) => v.key === 'default') ?? model.variants[0])?.resolution;
  for (const a of model.actions.actions ?? []) {
    const where = `${file}#${a.id}`;
    const hidden = new Set<string>();
    let focus: string | null = null, total = 0;
    for (const st of a.steps ?? []) for (const [k, v] of Object.entries<any>(st)) {
      if ([v?.target, v?.region].some(reservedTarget)) add('reserved', `${k} targets a reserved command`, where);
      if (k === 'play-animation') {
        const t = aliasTarget(v.animation), def = t ? model.union.get(t) : undefined;
        if (!def || !def.ext['org.icesuite.animation']) add('refs', `${v.animation} is not an animation token`, where);
        else total += def.ext['org.icesuite.animation'].iterations === 'infinite' ? Infinity : (durationMs((r?.get(t!)?.value as any)?.duration) ?? 0) * (Number(def.ext['org.icesuite.animation'].iterations) || 1);
      }
      if (k === 'wait') total += durationMs(v.duration) ?? 0;
      if (k === 'hide') hidden.add(v.region);
      if (k === 'show') hidden.delete(v.region);
      if (k === 'move-focus') focus = v.target;
    }
    if (focus && hidden.has(focus)) add('way-back', `leaves focus in ${focus}, which it hides: the user cannot reach back`, where);
    if (total > policy.actions.maxDurationMs) add('schema', `runs ${total === Infinity ? 'forever' : `${total} ms`}, more than the policy's ${policy.actions.maxDurationMs} ms`, where);
  }
}

// ---------------------------------------------------------------- layout: way-back
function checkLayout(model: PackModel, add: Add) {
  const m = model.manifest;
  // the schemas take any app's name, so a new app needs no new spec version; the compiler knows the apps there are
  for (const app of m.targets?.apps ?? []) if (!apps.includes(app)) add('schema', `targets.apps: ${app} is not one of the apps in spec/apps.json (${apps.join(', ')})`, 'theme.json#targets');
  for (const app of Object.keys(m.layout?.byApp ?? {})) if (!apps.includes(app)) add('schema', `layout.byApp: ${app} is not one of the apps in spec/apps.json (${apps.join(', ')})`, `theme.json#layout.byApp.${app}`);
  if (m.options?.['navigation.position'] !== 'hidden') return;
  const covers = (l: any) => l?.preset === 'hero' && l?.parameters?.['hero.height'] === 'full';
  if (covers(m.layout)) add('way-back', 'navigation is hidden and the hero covers the whole screen: no visible way back', 'theme.json#layout');
  for (const [app, l] of Object.entries<any>(m.layout?.byApp ?? {})) if (covers(l)) add('way-back', `navigation is hidden and ${app}'s hero covers the whole screen: no visible way back`, `theme.json#layout.byApp.${app}`);
}

// ---------------------------------------------------------------- preview
function checkPreview(model: PackModel, add: Add) {
  const m = model.manifest, { source } = model;
  const previews: string[] = [m.preview?.layout, ...Object.values<string>(m.preview?.layoutByReceiver ?? {})].filter((x) => typeof x === 'string');
  if (!previews.length) add('preview-layout', 'no layout preview (preview.layout)', 'theme.json');
  const P = policy.preview;
  for (const p of previews.filter((x) => !leavesPack(x) && source.has(x))) {
    const src = source.read(p).toString('utf8');
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(src);
    if (!vb) add('preview-layout', 'no viewBox', p);
    else if (+vb[1] < P.minViewBox.width || +vb[2] < P.minViewBox.height) add('preview-layout', `viewBox ${vb[1]}×${vb[2]} is smaller than ${P.minViewBox.width}×${P.minViewBox.height}`, p);
    if (!/<title>[^<]+<\/title>/.test(src)) add('preview-layout', 'no <title>', p);
    if (!/<desc>[^<]+<\/desc>/.test(src)) add('preview-layout', 'no <desc>', p);
    if (/<\s*(image|text|animate\w*|set)\b|@keyframes/i.test(src)) add('preview-layout', 'image, text or animation in the preview', p);
    if (svgProblems(src).length) add('preview-layout', 'preview fails the SVG sanitizer', p);
    if (Buffer.byteLength(src) > P.maxBytes) add('preview-layout', `larger than ${P.maxBytes} bytes`, p);
  }
}

// ---------------------------------------------------------------- loudness
export function measure(model: PackModel, rel: string): Loudness | null {
  const buf = model.source.read(rel);
  if (rel.toLowerCase().endsWith('.wav')) return measurePcm(parseWav(buf));
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-audio-'));
  try {
    const f = path.join(dir, `clip${path.posix.extname(rel)}`);
    fs.writeFileSync(f, buf);
    return measureWithFfmpeg(f);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

function checkLoudness(model: PackModel, add: Add) {
  const m = model.manifest, S = policy.sound;
  const clips: { rel: string; music: boolean }[] = [];
  for (const v of Object.values<any>(m.sounds ?? {})) if (typeof v === 'string') clips.push({ rel: v, music: false });
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) if (/^music\.|^app\.[a-z0-9-]+\.music\./.test(k)) for (const p of [v].flat()) if (typeof p === 'string') clips.push({ rel: p, music: true });
  for (const c of clips) {
    if (leavesPack(c.rel) || !model.source.has(c.rel)) continue;
    let l: Loudness | null;
    try { l = measure(model, c.rel); } catch (e) { add('loudness', `cannot measure: ${(e as Error).message}`, c.rel); continue; }
    if (!l) { add('loudness', "couldn't be measured without ffmpeg, which compressed audio needs; this says nothing about how loud it is", c.rel, 'Install ffmpeg where the check runs, then check again'); continue; }
    if (l.integratedLufs > S.maxIntegratedLufs) add('loudness', `integrated loudness ${l.integratedLufs.toFixed(1)} LUFS, above ${S.maxIntegratedLufs} LUFS`, c.rel);
    if (l.truePeakDbtp > S.maxTruePeakDbtp) add('loudness', `true peak ${l.truePeakDbtp.toFixed(1)} dBTP, above ${S.maxTruePeakDbtp} dBTP`, c.rel);
    const max = c.music ? S.maxMusicSeconds : S.maxEventSeconds;
    if (l.seconds > max) add('loudness', `${l.seconds.toFixed(1)} s long, more than ${max} s`, c.rel);
  }
}

export type { Resolved };

export { GENERIC_FAMILIES, isGeneric } from '../targets.ts';

/** Every font-family list a set of resolved tokens names: `fontFamily` tokens and each `typography`'s family. */
export function fontListsIn(tokens: Iterable<[string, { type: string; value: any } | undefined]>): [string, string[]][] {
  const out: [string, string[]][] = [];
  for (const [p, r] of tokens) {
    const fam = r?.type === 'fontFamily' ? r.value : r?.type === 'typography' ? r.value?.fontFamily : undefined;
    const list = [fam].flat().filter((x: unknown): x is string => typeof x === 'string');
    if (list.length) out.push([p, list]);
  }
  return out;
}

/** The families of `fonts`, for comparing names without regard to case. */
export const familySet = (fonts: any): Set<string> => new Set((Array.isArray(fonts) ? fonts : []).map((f: any) => f?.family).filter((x: unknown): x is string => typeof x === 'string').map((x) => x.toLowerCase()));

/** The one face a receiver that must pick a single family takes (R5): the first the pack ships, then the first generic one, then null (the app's own font). */
export function faceFor(list: string[], shipped: Set<string>, systemFonts = false): string | null {
  return list.find((f) => shipped.has(f.toLowerCase())) ?? (systemFonts ? list[0] : list.find((f) => isGeneric(f))) ?? null;
}

/**
 * Whether an SPDX expression lets copies go without a text or notice: some `OR` choice whose every part does. A bracketed
 * expression that mixes AND and OR isn't worked out, so it always needs its file: `(MIT OR CC0-1.0) AND MIT` isn't free.
 */
const noticeFree = (expression: string) => !(/[()]/.test(expression) && /\sAND\s/i.test(expression) && /\sOR\s/i.test(expression)) && expression.replace(/[()]/g, ' ').split(/\sOR\s/i).some((choice) => choice.split(/\sAND\s/i).every((x) => (policy.licenses.noticeFree as string[]).includes(x.trim())));

/** Rule `license-files` (exchange rows 2 and 8): what a licence wants in every copy is in the pack, so compiled packs carry it. */
function checkLicenseFiles(model: PackModel, add: Add) {
  const m = model.manifest;
  if (typeof m?.license === 'string' && !noticeFree(m.license) && !m.licenseFiles?.length) add('license-files', `the pack is under ${m.license} and names no licence text (licenseFiles)`, 'theme.json');
  for (const f of Array.isArray(m?.fonts) ? m.fonts : []) if (typeof f?.license === 'string' && !noticeFree(f.license) && !f.licenseFile) add('license-files', `the font "${f.family}" is under ${f.license} and names no licence text (licenseFile)`, 'theme.json#fonts');
}

/** Rule `font-files` (spike gap G16): a family named first is generic or shipped in the pack. */
function checkFontFiles(model: PackModel, add: Add) {
  const shipped = familySet(model.manifest?.fonts);
  const seen = new Set<string>();
  // every variant, then every receiver's own version of it; and every typography token's family as well as fontFamily tokens
  for (const v of resolutionsOf(model)) {
    for (const [p, list] of fontListsIn([...v.resolution.defs.keys()].map((k) => [k, v.resolution.get(k)] as [string, any]))) {
      const first = list[0];
      if (isGeneric(first) || shipped.has(first.toLowerCase()) || seen.has(first)) continue;
      seen.add(first);
      const face = faceFor(list, shipped);
      add('font-files', `${p}${v.key === 'default' ? '' : ` (variant ${v.key})`}${v.on ? ` (${v.on} receiver)` : ''} names "${first}" first, but the pack doesn't ship it; where it isn't installed, or on a receiver that can't load system fonts by name, ${face ? `"${face}"` : "the app's own font"} is used`, 'tokens');
    }
  }
}
