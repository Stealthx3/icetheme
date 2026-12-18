// SPDX-License-Identifier: MIT
// The checker: every rule in the policy's `checker.rules`, run over a pack model.
// Each finding carries the rule id, its severity for the pack's state, and the rule's fix hint.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { PackModel, Finding } from '../model.ts';
import { leavesPack, manifestPaths } from '../model.ts';
import { aliasesIn, aliasTarget, roleById, type Resolved } from '../tokens.ts';
import { contrast, type Color } from '../color.ts';
import { policy, roles, vocabulary, ruleById, capabilitiesOf, type State, type Trust } from '../spec.ts';
import { familiesUsed } from '../families.ts';
import { cssProblems } from './css.ts';
import { svgProblems } from './svg.ts';
import { parseWav, measurePcm, measureWithFfmpeg, type Loudness } from '../audio.ts';
import { MAX_VARIANTS } from '../resolver.ts';

export interface CheckOptions { state: State; trust: Trust; /** Measure audio (default true). */ audio?: boolean }
export interface CheckFinding { rule: string; severity: 'error' | 'warning'; message: string; path?: string; fix: string }

export const durationMs = (d: any): number | null => (d && typeof d.value === 'number' ? (d.unit === 's' ? d.value * 1000 : d.value) : null);

export function check(model: PackModel, opts: CheckOptions): CheckFinding[] {
  const found: Finding[] = [...model.findings];
  const add = (rule: string, message: string, where?: string) => found.push({ rule, message, path: where });
  const { source } = model;
  const m = model.manifest;

  checkArchive(model, add);
  if (!m) return finish(found, opts);

  // ---- manifest paths ----
  for (const { path: p, field } of manifestPaths(m)) {
    if (leavesPack(p)) { if (field !== 'resolver' && !field.startsWith('tokens')) add('archive', `reference leaves the pack: ${p}`, `theme.json#${field}`); continue; }
    if (!source.has(p) && field !== 'tokens' && field !== 'resolver') add('refs', `missing file ${p}`, `theme.json#${field}`);
  }

  checkVocabulary(model, add);

  // ---- variants ----
  if (model.tooManyVariants !== null) add('variants', `${model.tooManyVariants} variants, more than ${MAX_VARIANTS}: trim the contexts of ${model.plan.modifiers.map((x) => `${x.name} (${x.contexts.length})`).join(' × ')}`, m.resolver);

  // ---- refs ----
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

  const dflt = model.variants.find((v) => v.key === 'default') ?? model.variants[0];
  if (dflt) {
    checkContrast(model, add);
    checkMotion(model, add);
  }
  checkTrust(model, opts.trust, add);
  checkActions(model, add);
  checkLayout(model, add);

  // ---- CSS ----
  const fontFiles = (Array.isArray(m.fonts) ? m.fonts : []).map((f: any) => f?.src).filter((x: unknown) => typeof x === 'string');
  for (const f of (m.extensions?.web ?? []).filter((f: string) => !leavesPack(f) && source.has(f))) {
    for (const p of cssProblems(source.read(f).toString('utf8'), f, policy.trustLevels[opts.trust].css, (x) => source.has(x), fontFiles)) add(p.rule, p.message, p.line ? `${f}:${p.line}` : f);
  }
  // ---- SVG: every SVG file in the pack ----
  for (const f of source.files.filter((x) => x.rel.endsWith('.svg') && source.has(x.rel))) {
    for (const p of svgProblems(source.read(f.rel).toString('utf8'))) add('sanitize-svg', p, f.rel);
    if (f.bytes > policy.svg.maxBytes) add('sanitize-svg', `larger than ${policy.svg.maxBytes} bytes`, f.rel);
  }
  checkPreview(model, add);
  if (opts.audio !== false) checkLoudness(model, add);
  return finish(found, opts);
}

function finish(found: Finding[], opts: CheckOptions): CheckFinding[] {
  const seen = new Set<string>();
  const out: CheckFinding[] = [];
  for (const f of found) {
    const key = `${f.rule}|${f.message}|${f.path}`;
    if (seen.has(key)) continue;
    seen.add(key);
    const rule = ruleById(f.rule);
    out.push({ rule: f.rule, severity: rule.severity[opts.state], message: f.message, ...(f.path ? { path: f.path } : {}), fix: rule.fix });
  }
  return out;
}

type Add = (rule: string, message: string, where?: string) => void;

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
    if (s.kind === 'image-list' && Array.isArray(v) && s.max && v.length > s.max) add('schema', `slot ${k} takes at most ${s.max} files`, 'theme.json#slots');
  }
  for (const k of [...Object.keys(m.sounds ?? {}), ...Object.keys(m.haptics ?? {})]) if (!isApp(k) && !vocabulary.soundEvents.some((s: any) => s.id === k)) add('schema', `unknown sound event ${k}`, 'theme.json');
  for (const mod of [...model.plan.modifiers, ...(model.plan.receiver ? [model.plan.receiver] : [])]) {
    const v = vocabulary.modifiers[mod.name];
    if (!v || v.open) continue;
    for (const c of mod.contexts) if (!v.contexts.includes(c)) add('schema', `modifier ${mod.name} has no context ${c} (allowed: ${v.contexts.join(', ')})`, m.resolver);
  }
  for (const p of m.preferences ?? []) {
    const c = p?.controls ?? {};
    if (c.modifier && !model.plan.modifiers.some((x) => x.name === c.modifier)) add('schema', `preference ${p.id} controls modifier ${c.modifier}, which the pack does not use`, 'theme.json#preferences');
    if (c.option && !(c.option in (m.options ?? {}))) add('schema', `preference ${p.id} controls option ${c.option}, which the pack does not set`, 'theme.json#preferences');
  }
}

// ---------------------------------------------------------------- contrast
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
      const a = col(fg), b = col(bg);
      if (!a || !b) continue;
      const ratio = contrast(a, b);
      if (ratio + 1e-9 < min) add('contrast', `${fg} on ${bg} is ${ratio.toFixed(2)}:1, needs ${min}:1${v.key === 'default' ? '' : ` (variant ${v.key})`}`, 'tokens');
    }
  }
}

// ---------------------------------------------------------------- motion
const TRANSFORMS = ['translateX', 'translateY', 'scale', 'rotate'];
const IDENTITY: Record<string, number> = { scale: 1, rotate: 0 };
const isIdentity = (k: string, v: any) => (k === 'translateX' || k === 'translateY' ? (v?.value ?? 0) === 0 : v === undefined || v === IDENTITY[k]);

function checkMotion(model: PackModel, add: Add) {
  const r = (model.variants.find((v) => v.key === 'default') ?? model.variants[0]).resolution;
  const anims = [...model.union.values()].filter((d) => d.ext['org.icesuite.animation']);
  for (const d of anims) {
    const an = d.ext['org.icesuite.animation'];
    const where = `${d.file}#${d.path}`;
    const tv = r.get(d.path)?.value as any;
    const dur = durationMs(tv?.duration);
    const kf: any[] = Array.isArray(an.keyframes) ? an.keyframes : [];
    // flash (WCAG 2.3.1): large opacity or brightness swings per second
    let big = 0;
    for (let i = 1; i < kf.length; i++) {
      const a = kf[i - 1], b = kf[i];
      if (Math.abs((b.opacity ?? a.opacity ?? 1) - (a.opacity ?? 1)) >= 0.5 || Math.abs((b.brightness ?? 1) - (a.brightness ?? 1)) >= 0.5) big++;
    }
    const repeats = an.iterations === 'infinite' || an.iterations > 1;
    const flashes = repeats ? big / 2 : Math.floor(big / 2);
    if (dur && flashes / (dur / 1000) > policy.motion.maxFlashesPerSecond) add('flash', `${(flashes / (dur / 1000)).toFixed(1)} flashes a second, more than ${policy.motion.maxFlashesPerSecond}`, where);
    // motion-reduced: the alternative exists, is an animation, and is itself calm
    if (an.reduced === undefined) add('motion-reduced', 'no reduced alternative', where);
    else if (an.reduced !== 'none') {
      const t = aliasTarget(an.reduced);
      const alt = t ? model.union.get(t) : undefined;
      if (!alt || !alt.ext['org.icesuite.animation']) add('refs', `reduced alternative ${an.reduced} is not an animation token`, where);
      else {
        const ra = alt.ext['org.icesuite.animation'];
        const moves = (ra.keyframes ?? []).some((k: any) => TRANSFORMS.some((p) => p in k && !isIdentity(p, k[p])));
        if (moves) add('motion-reduced', `reduced alternative ${t} moves (translate, scale or rotate)`, where);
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
  for (const d of [...model.union.values()].filter((x) => x.ext['org.icesuite.effect'])) {
    const ef = d.ext['org.icesuite.effect'];
    if (ef.cost !== 'light' && ef.cost !== 'heavy') add('motion-cost', 'effect not marked light or heavy', `${d.file}#${d.path}`);
    if (ef.fallback && ef.fallback !== 'none') {
      const t = aliasTarget(ef.fallback), alt = t ? model.union.get(t) : undefined;
      if (!alt || !(alt.ext['org.icesuite.effect'] || alt.ext['org.icesuite.animation'])) add('refs', `effect fallback ${ef.fallback} is not an effect or animation token`, `${d.file}#${d.path}`);
    }
  }
}

// ---------------------------------------------------------------- trust
function checkTrust(model: PackModel, trust: Trust, add: Add) {
  const caps = capabilitiesOf(trust);
  for (const [fam, why] of familiesUsed(model)) if (!caps.has(fam)) add('trust', `${why.slice(0, 3).join(', ')} needs ${fam}, not allowed for ${trust} packs`, 'theme.json');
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
        else total += durationMs((r?.get(t!)?.value as any)?.duration) ?? 0;
      }
      if (k === 'wait') total += durationMs(v.duration) ?? 0;
      if (k === 'hide') hidden.add(v.region);
      if (k === 'show') hidden.delete(v.region);
      if (k === 'move-focus') focus = v.target;
    }
    if (focus && hidden.has(focus)) add('way-back', `leaves focus in ${focus}, which it hides: the user cannot reach back`, where);
    if (total > policy.actions.maxDurationMs) add('schema', `runs ${total} ms, more than the policy's ${policy.actions.maxDurationMs} ms`, where);
  }
}

// ---------------------------------------------------------------- layout: way-back
function checkLayout(model: PackModel, add: Add) {
  const m = model.manifest;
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
  for (const [k, v] of Object.entries<any>(m.slots ?? {})) if (/^music\.|^app\.[a-z-]+\.music\./.test(k)) for (const p of [v].flat()) if (typeof p === 'string') clips.push({ rel: p, music: true });
  for (const c of clips) {
    if (leavesPack(c.rel) || !model.source.has(c.rel)) continue;
    let l: Loudness | null;
    try { l = measure(model, c.rel); } catch (e) { add('loudness', `cannot measure: ${(e as Error).message}`, c.rel); continue; }
    if (!l) { add('loudness', 'not measured: compressed audio needs ffmpeg on the checking machine', c.rel); continue; }
    if (l.integratedLufs > S.maxIntegratedLufs) add('loudness', `integrated loudness ${l.integratedLufs.toFixed(1)} LUFS, above ${S.maxIntegratedLufs} LUFS`, c.rel);
    if (l.truePeakDbtp > S.maxTruePeakDbtp) add('loudness', `true peak ${l.truePeakDbtp.toFixed(1)} dBTP, above ${S.maxTruePeakDbtp} dBTP`, c.rel);
    const max = c.music ? S.maxMusicSeconds : S.maxEventSeconds;
    if (l.seconds > max) add('loudness', `${l.seconds.toFixed(1)} s long, more than ${max} s`, c.rel);
  }
}

export type { Resolved };
