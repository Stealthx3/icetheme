// SPDX-License-Identifier: MIT
// Fit reports (spec/schema/fit-report.schema.json) and compiled-pack verification.
// At build time the compiler writes the report a receiver would: for one receiver declaration,
// optionally one app profile, at one trust level. Receivers make the same report at run time (R2, R3, R5).
import fs from 'node:fs';
import path from 'node:path';
import { packHash, sha256 } from './hash.ts';
import { validate, SPEC_VERSION, roles, registry, vocabulary, trustAtLeast, capabilitiesOf, policy, type Trust } from './spec.ts';

export interface Problem { rule: string; message: string }
type Status = 'applied' | 'adapted' | 'declined';
export interface FitItem { kind: string; id: string; status: Status; how?: string; why?: string; family?: string; rule?: string }

const minor = (v: string) => /^(\d+)\.(\d+)/.exec(v)?.slice(1, 3).join('.') ?? v;

/** Every asset a compiled pack names, with where it is named. */
export function assetsOf(doc: any): { where: string; asset: any }[] {
  const out: { where: string; asset: any }[] = [];
  for (const [k, v] of Object.entries<any>(doc.slots ?? {})) for (const a of [v].flat()) out.push({ where: `slots.${k}`, asset: a });
  for (const [k, v] of Object.entries<any>(doc.sounds ?? {})) out.push({ where: `sounds.${k}`, asset: v });
  for (const f of doc.fonts ?? []) for (const [r, a] of Object.entries<any>(f.files ?? {})) out.push({ where: `fonts.${f.family}.${r}`, asset: a });
  for (const [k, v] of Object.entries<any>(doc.extensions ?? {})) for (const a of v) out.push({ where: `extensions.${k}`, asset: a });
  if (doc.preview?.layout) out.push({ where: 'preview.layout', asset: doc.preview.layout });
  for (const [r, a] of Object.entries<any>(doc.preview?.layoutByReceiver ?? {})) out.push({ where: `preview.layoutByReceiver.${r}`, asset: a });
  return out;
}

/** Schema, spec version, hash, and (with `assetsDir`) every asset's own hash. Empty when the pack may be used. */
export function verifyCompiled(doc: any, assetsDir?: string, specs: string[] = [minor(SPEC_VERSION)]): Problem[] {
  const out: Problem[] = [];
  const errors = validate('compiled-pack.schema.json', doc);
  for (const e of errors.slice(0, 10)) out.push({ rule: 'schema', message: `compiled pack: ${e}` });
  if (errors.length) return out;
  if (!specs.includes(minor(doc.spec))) out.push({ rule: 'integrity', message: `spec ${doc.spec} is not supported (supported: ${specs.join(', ')})` });
  if (packHash(doc) !== doc.hash) out.push({ rule: 'integrity', message: 'hash does not match the compiled pack\'s canonical JSON' });
  if (assetsDir) for (const { where, asset } of assetsOf(doc)) {
    const rel = String(asset.path);
    if (rel.split('/').includes('..') || path.isAbsolute(rel)) { out.push({ rule: 'integrity', message: `${where}: ${rel} leaves the pack` }); continue; }
    const f = path.join(assetsDir, ...rel.split('/'));
    if (!fs.existsSync(f)) { out.push({ rule: 'integrity', message: `${where}: ${rel} is missing` }); continue; }
    if (sha256(fs.readFileSync(f)) !== asset.hash) out.push({ rule: 'integrity', message: `${where}: ${rel} does not match its hash` });
  }
  return out;
}

const GROUP_FAMILY: Record<string, string> = { surfaces: 'color', text: 'color', accent: 'color', 'lines-focus-states': 'color', status: 'color', shape: 'shape', type: 'typography', elevation: 'elevation', motion: 'motion-basics' };
const OPTION_FAMILY = (k: string) => (k === 'density' ? 'density' : k === 'focus.effect' ? 'focus-effects' : 'component-options');
const SLOT_FAMILY = (k: string) => (/^(background\.|wallpaper$)/.test(k) ? 'backgrounds' : /^music\.|^app\.[a-z-]+\.music\./.test(k) ? 'music' : k === 'font.files' ? 'fonts' : 'image-slots');
const MATERIAL_CHAIN = ['glass', 'translucent', 'solid'];

export interface FitOptions { profile?: any; trust: Trust; assetsDir?: string }

export function fitReport(doc: any, receiver: any, opts: FitOptions): Record<string, any> {
  const rid: string = receiver.id, profile = opts.profile, app: string = profile?.app ?? 'any';
  const items: FitItem[] = [];
  const caps: Record<string, number> = receiver.capabilities ?? {};
  const allowed = capabilitiesOf(opts.trust);
  const famVersion = (f: string) => registry.families.find((x) => x.id === f)?.version ?? 1;
  const fallbackOf = (f: string) => registry.families.find((x) => x.id === f)?.fallback ?? 'none';
  const familiesSeen = new Set<string>();
  /** Why a family cannot be applied here (receiver or trust), or null. */
  const blocked = (fam: string): { why: string; rule?: string } | null => {
    familiesSeen.add(fam);
    if (!allowed.has(fam)) return { why: `${fam} needs a more trusted pack than ${opts.trust}`, rule: 'trust' };
    if (!(fam in caps) || caps[fam] < famVersion(fam)) return { why: `the ${rid} receiver does not support ${fam}; ${fallbackOf(fam)}` };
    if (profile && profile.capabilities && !(fam in profile.capabilities)) return { why: `${app} does not use ${fam}; ${fallbackOf(fam)}` };
    return null;
  };
  const push = (kind: string, id: string, fam: string, ok: () => FitItem | null = () => null) => {
    const b = blocked(fam);
    if (b) items.push({ kind, id, status: 'declined', why: b.why, family: fam, ...(b.rule ? { rule: b.rule } : {}) });
    else items.push(ok() ?? { kind, id, status: 'applied', family: fam });
  };

  const problems = verifyCompiled(doc, opts.assetsDir, (receiver.spec ?? []).map(String));
  const base = doc.variants?.default ?? Object.values(doc.variants ?? {})[0] ?? {};
  if (!problems.length) {
    // role groups (adapted when wide-gamut colours become sRGB on this receiver)
    const groups = [...new Set(roles.roles.map((r) => r.group))];
    for (const g of groups) push('role-group', g, GROUP_FAMILY[g], () => {
      const wide = roles.roles.filter((r) => r.group === g && base[r.id]?.type === 'color' && base[r.id].value?.colorSpace && base[r.id].value.colorSpace !== 'srgb');
      return rid !== 'web' && wide.length ? { kind: 'role-group', id: g, status: 'adapted', how: `${wide.map((r) => r.id).join(', ')} converted to sRGB`, why: `the ${rid} receiver draws in sRGB`, family: GROUP_FAMILY[g] } : null;
    });
    // app namespaces: only this app's (other apps' tokens are for other apps, not declined here)
    const apps = new Set(Object.keys(base).filter((p) => p.startsWith('app.')).map((p) => p.split('.')[1]));
    for (const a of apps) if (a === app) items.push({ kind: 'app-namespace', id: `app.${a}`, status: 'applied' });
    // slots and sounds
    for (const k of Object.keys(doc.slots ?? {})) push('slot', k, SLOT_FAMILY(k), () => (profile && !(profile.slots ?? []).includes(k) ? { kind: 'slot', id: k, status: 'declined', why: `${app} has no ${k} slot`, family: SLOT_FAMILY(k) } : null));
    for (const k of Object.keys(doc.sounds ?? {})) push('sound', k, 'sounds', () => (profile && !(profile.soundEvents ?? []).includes(k) ? { kind: 'sound', id: k, status: 'declined', why: `${app} plays no ${k} sound`, family: 'sounds' } : null));
    for (const f of doc.fonts ?? []) push('font', f.family, 'fonts', () => (f.files?.[rid] ? null : { kind: 'font', id: f.family, status: 'adapted', how: 'the next family in the fontFamily list', why: `no ${rid} file for this font`, family: 'fonts' }));
    // options
    for (const [k, v] of Object.entries<any>(doc.options ?? {})) push('option', k, OPTION_FAMILY(k), () => {
      if (!profile || k.startsWith('app.') && !k.startsWith(`app.${app}.`)) return null;
      const supported: unknown[] | undefined = profile.options?.[k];
      if (!supported) return { kind: 'option', id: k, status: 'declined', why: `${app} has no ${k} option`, family: OPTION_FAMILY(k) };
      if (supported.includes(v)) return null;
      const chain = k === 'surface.material' ? MATERIAL_CHAIN.slice(MATERIAL_CHAIN.indexOf(v) + 1) : [vocabulary.componentOptions.find((o: any) => o.id === k)?.default];
      const to = chain.find((c) => supported.includes(c)) ?? supported[0];
      return { kind: 'option', id: k, status: 'adapted', how: `${String(to)} instead of ${String(v)}`, why: `${app} has no ${String(v)} ${k}`, family: OPTION_FAMILY(k) };
    });
    // layout
    if (doc.layout) {
      const l = doc.layout.byApp?.[app] ?? doc.layout;
      push('layout', l.preset, 'layout-presets', () => (profile && !(profile.layoutPresets ?? []).some((p: any) => p.id === l.preset) ? { kind: 'layout', id: l.preset, status: 'adapted', how: `${app}'s default layout`, why: `${app} has no ${l.preset} preset`, family: 'layout-presets' } : null));
    }
    // motion
    for (const [k, a] of Object.entries<any>(doc.animations ?? {})) push('animation', k, 'animations', () => (profile && a.trigger && !(profile.animationHooks ?? []).includes(a.trigger) ? { kind: 'animation', id: k, status: 'declined', why: `${app} has no ${a.trigger} hook`, family: 'animations' } : null));
    for (const [k, e] of Object.entries<any>(doc.effects ?? {})) push('effect', k, 'effects', () => {
      const known: string[] = [...(receiver.effects ?? []), ...(profile?.effects ?? [])];
      if (known.includes(e.use)) return null;
      return { kind: 'effect', id: k, status: e.fallback === 'none' ? 'declined' : 'adapted', ...(e.fallback !== 'none' ? { how: `fallback ${e.fallback}` } : {}), why: `the ${rid} receiver has no ${e.use} effect`, family: 'effects' } as FitItem;
    });
    // scripted actions (targets: regions and slots the profile declares; reserved commands never)
    for (const a of doc.actions ?? []) push('action', a.id, 'scripted-actions', () => {
      if (!profile) return null;
      const targets = (a.steps ?? []).flatMap((s: any) => Object.values<any>(s).map((v) => v?.target ?? v?.region).filter(Boolean));
      const declared = new Set<string>([...(profile.regions ?? []), ...(profile.slots ?? []), 'first', 'last', 'previous']);
      const bad = targets.filter((t: string) => !declared.has(t));
      return bad.length ? { kind: 'action', id: a.id, status: 'declined', why: `${app} does not declare ${bad.join(', ')}`, family: 'scripted-actions' } : null;
    });
    // extensions: each receiver reads its own kind
    const extFamily: Record<string, string> = { web: 'web-css', qml: 'qml-extensions', shaders: 'shaders' };
    const reads: Record<string, string[]> = { web: ['web'], qml: ['web', 'qml', 'shaders'], compose: ['compose'] };
    for (const [k, list] of Object.entries<any>(doc.extensions ?? {})) for (const a of list) {
      if (!reads[rid]?.includes(k)) { items.push({ kind: 'extension', id: a.path, status: 'declined', why: `the ${rid} receiver does not read ${k} extensions`, ...(extFamily[k] ? { family: extFamily[k] } : {}) }); continue; }
      if (extFamily[k]) push('extension', a.path, extFamily[k]);
      else items.push({ kind: 'extension', id: a.path, status: 'applied' });
    }
    for (const p of doc.preferences ?? []) push('preference', p.id, 'preference-pages');
    // families the pack uses that no item above covered
    for (const fam of Object.keys(doc.coverage?.families ?? {})) if (!familiesSeen.has(fam)) {
      const b = blocked(fam);
      if (b) items.push({ kind: 'capability', id: fam, status: 'declined', why: b.why, family: fam, ...(b.rule ? { rule: b.rule } : {}) });
    }
  }

  const count = (s: Status) => items.filter((i) => i.status === s).length;
  const outcome = problems.length ? 'refused' : count('adapted') + count('declined') ? 'needs-review' : 'clean';
  const severityOf = (rule: string) => policy.checker.rules.find((r: any) => r.id === rule)?.severity?.published ?? 'error';
  return {
    format: 'icetheme-fit-report',
    spec: SPEC_VERSION,
    pack: { id: doc.pack?.id ?? 'unknown', version: doc.pack?.version ?? '0.0.0', hash: /^sha256:[0-9a-f]{64}$/.test(doc.hash) ? doc.hash : `sha256:${'0'.repeat(64)}` },
    receiver: { id: rid, version: receiver.version, app, ...(profile ? { profile: `${profile.app}@${profile.version}` } : {}), capabilities: caps },
    trust: opts.trust,
    producedBy: 'compiler',
    outcome,
    summary: { applied: count('applied'), adapted: count('adapted'), declined: count('declined') },
    items,
    ...(problems.length ? { refusals: problems.map((p) => ({ rule: p.rule, severity: severityOf(p.rule), message: p.message })) } : {}),
    ...(doc.preview?.layout ? { preview: doc.preview.layoutByReceiver?.[rid]?.path ?? doc.preview.layout.path } : {}),
  };
}

export { trustAtLeast };
