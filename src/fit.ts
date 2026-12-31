// SPDX-License-Identifier: MIT
// Fit reports (spec/schema/fit-report.schema.json) and compiled-pack verification.
// At build time the compiler writes the report a receiver would: for one receiver declaration,
// optionally one app profile, at one trust level. Receivers make the same report at run time (R2, R3, R5).
import fs from 'node:fs';
import path from 'node:path';
import { packHash, sha256 } from './hash.ts';
import { validate, SPEC_VERSION, SPEC_MINORS, roles, registry, vocabulary, trustAtLeast, capabilitiesOf, policy, ruleById, type Trust, type State } from './spec.ts';
import { contrast, type Color } from './color.ts';
import { GENERIC_FAMILIES } from './check/index.ts';
import { strictJsonBytes } from './json.ts';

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
export function verifyCompiled(doc: any, assetsDir?: string, specs: string[] = SPEC_MINORS): Problem[] {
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

/** R2 from the file's bytes: strict JSON (UTF-8, no duplicate names, no lone surrogates), then verifyCompiled. */
export function verifyCompiledBytes(buf: Uint8Array, assetsDir?: string, specs: string[] = SPEC_MINORS): { doc: any; problems: Problem[] } {
  const r = strictJsonBytes(buf);
  if (!r.ok) return { doc: null, problems: [{ rule: 'schema', message: `compiled pack: ${r.problem}` }] };
  return { doc: r.value, problems: verifyCompiled(r.value, assetsDir, specs) };
}

const GROUP_FAMILY: Record<string, string> = { surfaces: 'color', text: 'color', accent: 'color', 'lines-focus-states': 'color', status: 'color', shape: 'shape', type: 'typography', elevation: 'elevation', motion: 'motion-basics' };
const OPTION_FAMILY = (k: string) => (k === 'density' ? 'density' : k === 'focus.effect' ? 'focus-effects' : 'component-options');
const SLOT_FAMILY = (k: string) => (/^(background\.|wallpaper$)/.test(k) ? 'backgrounds' : /^music\.|^app\.[a-z-]+\.music\./.test(k) ? 'music' : k === 'font.files' ? 'fonts' : 'image-slots');
const MATERIAL_CHAIN = ['glass', 'translucent', 'solid'];

export interface FitOptions { profile?: any; trust: Trust; assetsDir?: string; state?: State }
export interface FitFinding { rule: string; severity: 'error' | 'warning'; message: string; path?: string; fix?: string }

/** A variant key's contexts, with every modifier the key leaves out at its default. */
function contextsOf(doc: any, key: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [m, def] of Object.entries<any>(doc.modifiers ?? {})) out[m] = def.default;
  if (key !== 'default') for (const part of key.split(',')) { const [m, c] = part.split('='); out[m] = c; }
  return out;
}

/** Rule `contrast-app`: each fixed pair the profile declares, in every variant it applies to (spike gap G15). */
export function fixedPairFindings(doc: any, receiver: string, profile: any, state: State = 'draft'): FitFinding[] {
  const out: FitFinding[] = [];
  const rule = ruleById('contrast-app');
  const hex = (h: string): Color => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number] });
  (profile?.fixedPairs ?? []).forEach((pair: any, i: number) => {
    const min = pair.min ?? 4.5;
    for (const key of Object.keys(doc.variants ?? {})) {
      const ctx = contextsOf(doc, key);
      if (Object.entries<string>(pair.when ?? {}).some(([m, c]) => (ctx[m] ?? 'default') !== c)) continue;
      const tok = { ...doc.variants[key], ...(doc.overlays?.[receiver]?.[key] ?? {}) }[pair.role];
      if (tok?.type !== 'color') continue;
      const ratio = contrast(tok.value as Color, hex(pair.against));
      if (ratio + 1e-9 < min) out.push({
        rule: 'contrast-app', severity: rule.severity[state],
        message: `${profile.app}: ${pair.role} against ${pair.against.toLowerCase()} (${pair.where}) is ${ratio.toFixed(2)}:1 in variant ${key}; it needs ${min}:1`,
        path: `profile/fixedPairs/${i}`, fix: rule.fix,
      });
    }
  });
  return out;
}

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
    // A role counts as drawn when the profile gives it a target, or when the app reads `--ice-` names (G7).
    const drawn = (id: string) => !profile || (profile.readsPrefix && rid === 'web') || (profile.roles?.[id] ?? []).length > 0;
    for (const g of groups) push('role-group', g, GROUP_FAMILY[g], () => {
      const inGroup = roles.roles.filter((r) => r.group === g);
      const missing = inGroup.filter((r) => !drawn(r.id)).map((r) => r.id);
      if (missing.length === inGroup.length) return { kind: 'role-group', id: g, status: 'declined', why: `${app} draws none of these roles`, family: GROUP_FAMILY[g] };
      const hows: string[] = [], whys: string[] = [];
      if (missing.length) { hows.push(`only ${inGroup.filter((r) => drawn(r.id)).map((r) => r.id).join(', ')} drawn`); whys.push(`${app} has no target for ${missing.join(', ')}`); }
      const wide = inGroup.filter((r) => base[r.id]?.type === 'color' && base[r.id].value?.colorSpace && base[r.id].value.colorSpace !== 'srgb');
      if (rid !== 'web' && wide.length) { hows.push(`${wide.map((r) => r.id).join(', ')} converted to sRGB`); whys.push(`the ${rid} receiver draws in sRGB`); }
      if (g === 'type' && receiver.systemFonts === false) { // G16: a named system font this receiver can't load
        const shipped = new Set((doc.fonts ?? []).map((f: any) => f.family));
        const named = [...new Set(['font.body', 'font.display'].map((id) => [base[id]?.value].flat()[0]).filter((f): f is string => typeof f === 'string' && !GENERIC_FAMILIES.has(f) && !shipped.has(f)))];
        if (named.length) { hows.push(`${app}'s own font for ${named.join(', ')}`); whys.push(`the ${rid} receiver can't load system fonts by name, and the pack doesn't ship ${named.join(', ')}`); }
      }
      return hows.length ? { kind: 'role-group', id: g, status: 'adapted', how: hows.join('; '), why: whys.join('; '), family: GROUP_FAMILY[g] } : null;
    });
    // contexts: how the app picks each of the pack's modifiers (G4, G5)
    if (profile) for (const [m, def] of Object.entries<any>(doc.modifiers ?? {})) {
      const c = profile.contexts?.[m];
      const pref = (doc.preferences ?? []).some((p: any) => p.controls?.modifier === m) && 'preference-pages' in (profile.capabilities ?? {});
      if (!c && m === 'motion') items.push({ kind: 'context', id: m, status: 'applied' }); // R6: every receiver follows reduced motion
      else if (!c || c.source === 'preference') {
        if (c?.source === 'preference' || pref) items.push({ kind: 'context', id: m, status: 'applied' });
        else items.push({ kind: 'context', id: m, status: 'adapted', how: `always ${def.default}`, why: `${app} has no way to pick ${m}` });
      } else if (c.source === 'fixed') {
        items.push(c.value === def.default || def.contexts.includes(c.value)
          ? { kind: 'context', id: m, status: 'adapted', how: `always ${def.contexts.includes(c.value) ? c.value : def.default}`, why: `${app} fixes ${m} at ${c.value}` }
          : { kind: 'context', id: m, status: 'adapted', how: `always ${def.default}`, why: `${app} fixes ${m} at ${c.value}, which the pack doesn't define` });
      } else {
        const never = c.values ? def.contexts.filter((x: string) => !(x in c.values)) : [];
        const via = c.source === 'app' ? `${app}'s own switch` : `the platform's ${c.platform} setting`;
        items.push(never.length
          ? { kind: 'context', id: m, status: 'adapted', how: `${def.contexts.filter((x: string) => !never.includes(x)).join(', ')} through ${via}`, why: `${app} never selects ${never.join(', ')}` }
          : { kind: 'context', id: m, status: 'applied' });
      }
    }
    // parts of the app a pack reaches only partly (G1, G7)
    for (const part of profile?.partial ?? []) items.push({ kind: 'region', id: part.where, status: 'adapted', how: 'partial', why: part.why });
    // app namespaces: only this app's (other apps' tokens are for other apps, not declined here)
    const apps = new Set(Object.keys(base).filter((p) => p.startsWith('app.')).map((p) => p.split('.')[1]));
    for (const a of apps) if (a === app) items.push({ kind: 'app-namespace', id: `app.${a}`, status: 'applied' });
    // slots and sounds
    for (const k of Object.keys(doc.slots ?? {})) push('slot', k, SLOT_FAMILY(k), () => (profile && !(profile.slots ?? []).includes(k) ? { kind: 'slot', id: k, status: 'declined', why: `${app} has no ${k} slot`, family: SLOT_FAMILY(k) } : null));
    // slots the app has that the pack leaves empty (G13): neutral art in the pack's colours, or the app's own art
    if (profile) for (const k of profile.slots ?? []) {
      const v = vocabulary.slots.find((x: any) => x.id === k);
      if (!v || !['image', 'image-list'].includes(v.kind) || k in (doc.slots ?? {}) || k === 'brand.logo' || k === 'brand.mark') continue;
      let fb = v.fallback; while (fb && !(fb in (doc.slots ?? {}))) fb = vocabulary.slots.find((x: any) => x.id === fb)?.fallback;
      if (fb) { items.push({ kind: 'slot', id: k, status: 'adapted', how: `the pack's ${fb}`, why: `the pack has no ${k}`, family: SLOT_FAMILY(k) }); continue; }
      items.push((profile.neutralArt ?? []).includes(k)
        ? { kind: 'slot', id: k, status: 'adapted', how: 'neutral art in the pack\'s colours', why: `the pack has no ${k}`, family: SLOT_FAMILY(k) }
        : { kind: 'slot', id: k, status: 'adapted', how: `${app}'s own art`, why: `the pack has no ${k}, and ${app} has no neutral art for it`, family: SLOT_FAMILY(k) });
    }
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

  const findings = !problems.length && profile ? fixedPairFindings(doc, rid, profile, opts.state ?? 'draft') : [];
  const count = (s: Status) => items.filter((i) => i.status === s).length;
  const outcome = problems.length ? 'refused' : count('adapted') + count('declined') + findings.length ? 'needs-review' : 'clean';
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
    ...(findings.length ? { findings } : {}),
    ...(doc.preview?.layout ? { preview: doc.preview.layoutByReceiver?.[rid]?.path ?? doc.preview.layout.path } : {}),
  };
}

export { trustAtLeast };
