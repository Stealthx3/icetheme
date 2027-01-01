// SPDX-License-Identifier: MIT
// Fit reports (spec/schema/fit-report.schema.json) and compiled-pack verification.
// At build time the compiler writes the report a receiver would: for one receiver declaration,
// optionally one app profile, at one trust level. Receivers make the same report at run time (R2, R3, R5).
import fs from 'node:fs';
import path from 'node:path';
import { packHash, sha256 } from './hash.ts';
import { couldPlay, perSecond, sortAnimations, together, type Now } from './animations.ts';
import { consentNeeds, sortFiles, type ConsentNeed, type Need, type Reason } from './sanitize.ts';
import { validate, compiledSchemaFor, SPEC_VERSION, SPEC_MINORS, roles, registry, vocabulary, trustAtLeast, capabilitiesOf, policy, ruleById, type Trust, type State } from './spec.ts';
import { contrast, composite, type Color } from './color.ts';
import { PLATFORM_SETTINGS, declarationOf, platformReads, selectableContexts, type ReceiverLike } from './contexts.ts';
import { targetsOf } from './targets.ts';
import { fontListsIn, faceFor, familySet, isGeneric } from './check/index.ts';
import { strictJsonBytes } from './json.ts';
import { slotFamily } from './still.ts';
import { assetsOf, modifiersOf, variantFor, referenceProblems, standInFor, lostParameters } from './compiled.ts';

export interface Problem { rule: string; message: string }
type Status = 'applied' | 'adapted' | 'declined';
export interface FitItem { kind: string; id: string; status: Status; how?: string; why?: string; missing?: string[]; family?: string; rule?: string; provisional?: true }

const minor = (v: string) => /^(\d+)\.(\d+)/.exec(v)?.slice(1, 3).join('.') ?? v;

export { assetsOf } from './compiled.ts';

/** The policy's limits on a compiled pack that its document alone can show: the document's size (`bytes`, when known), each asset and their total. */
export function limitProblems(doc: any, bytes?: number, limits: any = policy.receiver): Problem[] {
  const out: Problem[] = [];
  if (bytes !== undefined && bytes > limits.maxCompiledBytes) out.push({ rule: 'schema', message: `compiled pack: ${bytes} bytes, over the ${limits.maxCompiledBytes}-byte limit` });
  const assets = assetsOf(doc);
  if (assets.length > limits.maxAssets) out.push({ rule: 'integrity', message: `${assets.length} assets, over the limit of ${limits.maxAssets}` });
  for (const { where, asset } of assets) if (asset.bytes > limits.maxAssetBytes) out.push({ rule: 'integrity', message: `${where}: ${asset.path} is ${asset.bytes} bytes, over the ${limits.maxAssetBytes}-byte limit` });
  const total = assets.reduce((n, { asset }) => n + asset.bytes, 0);
  if (total > limits.maxTotalAssetBytes) out.push({ rule: 'integrity', message: `the assets add up to ${total} bytes, over the ${limits.maxTotalAssetBytes}-byte limit` });
  return out;
}

/** Schema, references inside the document, spec version, hash, and (with `assetsDir`) every asset's own hash. Empty when the pack may be used. */
export function verifyCompiled(doc: any, assetsDir?: string, specs: string[] = SPEC_MINORS): Problem[] {
  const out: Problem[] = [];
  // the version first: a pack for a minor this receiver doesn't declare is refused for that, plainly
  if (doc && typeof doc === 'object' && typeof doc.spec === 'string' && !specs.includes(minor(doc.spec))) return [{ rule: 'integrity', message: `spec ${doc.spec} is not supported (supported: ${specs.join(', ')})` }];
  const errors = validate(compiledSchemaFor(specs), doc);
  for (const e of errors.slice(0, 10)) out.push({ rule: 'schema', message: `compiled pack: ${e}` });
  if (errors.length) return out;
  // the document agrees with itself: every variant is there and R2's references lead somewhere. A rule of 0.2, and only 0.2's schema makes the walk safe
  const dangling = specs.includes('0.2') ? referenceProblems(doc) : [];
  if (dangling.length) return dangling.slice(0, 10).map((e) => ({ rule: 'schema', message: `compiled pack: ${e}` }));
  if (!specs.includes(minor(doc.spec))) out.push({ rule: 'integrity', message: `spec ${doc.spec} is not supported (supported: ${specs.join(', ')})` });
  if (packHash(doc) !== doc.hash) out.push({ rule: 'integrity', message: 'hash does not match the compiled pack\'s canonical JSON' });
  const assets = assetsOf(doc);
  // the sizes the document gives, before any file is opened
  const over = limitProblems(doc);
  if (over.length) return [...out, ...over];
  if (assetsDir) for (const { where, asset } of assets) {
    const rel = String(asset.path);
    if (rel.split('/').includes('..') || path.isAbsolute(rel)) { out.push({ rule: 'integrity', message: `${where}: ${rel} leaves the pack` }); continue; }
    // every component under the pack's folder is looked at without following it: a linked folder leaves the pack as surely as a linked file
    let f = assetsDir, st: fs.Stats | undefined, linked = false;
    for (const part of rel.split('/')) {
      f = path.join(f, part);
      st = fs.lstatSync(f, { throwIfNoEntry: false });
      if (st?.isSymbolicLink()) linked = true;
      if (linked || !st) break;
    }
    if (linked) { out.push({ rule: 'integrity', message: `${where}: ${rel} goes through a symbolic link` }); continue; }
    if (!st || !st.isFile()) { out.push({ rule: 'integrity', message: `${where}: ${rel} is missing` }); continue; }
    // the size first, so an oversized or wrong file is refused before it is read
    if (st.size > policy.receiver.maxAssetBytes) { out.push({ rule: 'integrity', message: `${where}: ${rel} is ${st.size} bytes, over the ${policy.receiver.maxAssetBytes}-byte limit` }); continue; }
    if (st.size !== asset.bytes) { out.push({ rule: 'integrity', message: `${where}: ${rel} is ${st.size} bytes, not the ${asset.bytes} its entry says` }); continue; }
    if (sha256(fs.readFileSync(f)) !== asset.hash) out.push({ rule: 'integrity', message: `${where}: ${rel} does not match its hash` });
  }
  return out;
}

/** R2 from the file's bytes: strict JSON (UTF-8, no duplicate names, no lone surrogates), then verifyCompiled. */
export function verifyCompiledBytes(buf: Uint8Array, assetsDir?: string, specs: string[] = SPEC_MINORS): { doc: any; problems: Problem[] } {
  const over = limitProblems({}, buf.length);
  if (over.length) return { doc: null, problems: over };
  const r = strictJsonBytes(buf);
  if (!r.ok) return { doc: null, problems: [{ rule: 'schema', message: `compiled pack: ${r.problem}` }] };
  return { doc: r.value, problems: verifyCompiled(r.value, assetsDir, specs) };
}

const GROUP_FAMILY: Record<string, string> = { surfaces: 'color', text: 'color', accent: 'color', 'lines-focus-states': 'color', status: 'color', shape: 'shape', type: 'typography', elevation: 'elevation', motion: 'motion-basics' };
const OPTION_FAMILY = (k: string) => (k === 'density' ? 'density' : k === 'focus.effect' ? 'focus-effects' : 'component-options');
const MATERIAL_CHAIN = ['glass', 'translucent', 'solid'];

export interface FitOptions { profile?: any; trust: Trust; assetsDir?: string; state?: State }
export interface FitFinding { rule: string; severity: 'error' | 'warning'; message: string; path?: string; variant?: string; ratio?: number; fix?: string }

export { platformReads, selectableContexts, type ReceiverLike } from './contexts.ts';

/**
 * The variants the receiver can show while the app is in the contexts `when` names (ruling 1): for a modifier
 * the pack defines, the named context if the app can select it, else the pack's default (R4.1's fallback);
 * a modifier the pack doesn't define changes nothing; an app fixed at another context is never there.
 */
export function variantsWhen(doc: any, profile: any, receiver: ReceiverLike, when: Record<string, string> = {}): string[] {
  const sel = selectableContexts(doc, profile, receiver);
  for (const [m, c] of Object.entries(when)) {
    const fixed = profile?.contexts?.[m];
    if (fixed?.source === 'fixed' && fixed.value !== c) return [];
    if (sel[m]) sel[m] = sel[m].includes(c) ? [c] : [doc.modifiers[m].default];
  }
  let combos: Record<string, string>[] = [{}];
  for (const [m, list] of Object.entries(sel)) combos = combos.flatMap((ctx) => list.map((c) => ({ ...ctx, [m]: c })));
  return [...new Set(combos.map((ctx) => variantFor(doc, ctx)))].filter((k) => k !== undefined);
}

/**
 * What a fixed pair's role is drawn with while the app shows variant `key`: the role itself, or, on a pinned screen, for
 * each of the role's targets: the pin's app token when the pack sets it (exchange row 17), the pinned context's value,
 * or the active one for a target the pin leaves alone.
 */
function drawnAs(doc: any, profile: any, receiver: string, pair: any, key: string): { key: string; tokens: Record<string, any>; path: string }[] {
  const at = (k: string, path: string) => ({ key: k, tokens: { ...doc.variants[k], ...(doc.overlays?.[receiver]?.[k] ?? {}) }, path });
  const pins = pair.screen ? (profile.pins ?? []).filter((p: any) => p.screen === pair.screen) : [];
  if (!pins.length) return [at(key, pair.role)];
  const active = Object.fromEntries(key === 'default' ? [] : key.split(',').map((p) => p.split('=')));
  const names: string[] = pair.target ? [pair.target] : targetsOf(profile).filter((t) => t.from === pair.role).map((t) => t.name);
  const out = new Map<string, ReturnType<typeof at>>();
  for (const name of names.length ? names : [null]) {
    let drawn = at(key, pair.role);
    for (const pin of pins) { // written in order, so the last pin that names the target wins
      if (pin.targets && !(name !== null && pin.targets.includes(name))) continue;
      const token = name === null ? undefined : pin.values?.[name];
      const fixed = Object.fromEntries(Object.entries<string>(pin.contexts).filter(([m]) => doc.modifiers?.[m]).map(([m, c]) => [m, doc.modifiers[m].contexts.includes(c) ? c : doc.modifiers[m].default]));
      const pinnedKey = variantFor(doc, { ...active, ...fixed });
      if (token && token in at(key, token).tokens) drawn = at(key, token);
      else if (pinnedKey !== undefined) drawn = at(pinnedKey, pair.role);
    }
    out.set(`${drawn.key} ${drawn.path}`, drawn);
  }
  return [...out.values()];
}

/** Rule `contrast-app`: each fixed pair the profile declares, in every variant the app can show then (G15). */
export function fixedPairFindings(doc: any, receiverLike: ReceiverLike, profile: any, state: State = 'draft'): FitFinding[] {
  const receiver = declarationOf(receiverLike).id;
  const out: FitFinding[] = [];
  const rule = ruleById('contrast-app');
  const hex = (h: string): Color => ({ colorSpace: 'srgb', components: [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255) as [number, number, number] });
  (profile?.fixedPairs ?? []).forEach((pair: any, i: number) => {
    const min = pair.min ?? 4.5, fixed = hex(pair.against);
    for (const { key, tokens, path } of variantsWhen(doc, profile, receiverLike, pair.when).flatMap((k) => drawnAs(doc, profile, receiver, pair, k))) {
      const tok = tokens[path];
      if (tok?.type !== 'color') continue;
      const role = tok.value as Color;
      let ratio: number;
      if (pair.layer === 'role-on-top') ratio = contrast(role, fixed); // a translucent role is composited over the fixed colour
      else {
        const bg = tokens['color.background']?.value as Color | undefined; // a translucent role underneath sits on the background
        const under: Color = (role.alpha ?? 1) < 1 && bg ? { colorSpace: 'srgb', components: composite(role, bg) } : role;
        ratio = contrast(fixed, under);
      }
      if (ratio + 1e-9 < min) out.push({
        rule: 'contrast-app', severity: rule.severity[state],
        message: `${profile.app}: ${pair.layer === 'role-on-top' ? `${pair.role} on ${pair.against.toLowerCase()}` : `${pair.against.toLowerCase()} on ${pair.role}`} (${pair.where}${path === pair.role ? '' : `, drawn there from ${path}`}) is ${ratio.toFixed(2)}:1 in variant ${key}; it needs ${min}:1`,
        path: `profile/fixedPairs/${i}`, variant: key, ratio, fix: rule.fix,
      });
    }
  });
  return out.filter((f, i) => out.findIndex((x) => x.message === f.message && x.path === f.path) === i); // on a pinned screen several variants draw the same
}

/**
 * What someone who adds this pack gets while nobody has trusted it, in one line; null when trust changes nothing.
 * It comes from the fit reports of a receiver that can do everything, so only trust is left to hold something back.
 */
export function untrustedView(doc: any, assetsDir?: string): string | null {
  const capabilities = { ...Object.fromEntries(registry.families.map((f) => [f.id, f.version])), ...doc.coverage?.families };
  const effects = [...new Set(Object.values<any>(doc.effects ?? {}).map((x) => x.use))];
  const held = new Map<string, FitItem>();
  const sheets = new Set<string>(), moving = new Set<string>(), pictures = new Set<string>(); // what each person is asked about
  for (const id of ['web', 'qml', 'compose']) {
    const r = fitReport(doc, { id, version: '0', spec: SPEC_MINORS, capabilities, effects }, { trust: 'untrusted', assetsDir });
    for (const i of r.items as FitItem[]) if (i.rule === 'trust') held.set(`${i.kind} ${i.id}`, i);
    for (const c of (r.consent ?? []) as ConsentNeed[]) for (const f of c.files) (c.for === 'animations' ? pictures : sheets).add(f);
    for (const a of (r.consent ?? []).flatMap((c: ConsentNeed) => c.animations ?? [])) moving.add(a.id);
  }
  const n = (kind: string, status?: string) => [...held.values()].filter((i) => i.kind === kind && (!status || i.status === status)).length;
  const s = (count: number, one: string, many = `${one}s`) => (count ? [`${count} ${count > 1 ? many : one}`] : []);
  const asked = sheets.size;
  const off = [...s(n('effect', 'declined'), 'effect'), ...s(n('action'), 'scripted action'), ...s(n('extension'), 'extension file'), ...[...held.values()].filter((i) => i.kind === 'capability').map((i) => i.id)];
  const said = [...s(n('effect', 'adapted'), 'effect gives way to its fallback', 'effects give way to their fallback'), ...(off.length ? [`off: ${off.join(', ')}`] : []), ...(asked ? [`each person is asked before ${asked > 1 ? `${asked} style sheets are` : 'a style sheet is'} used`] : []), ...(moving.size + pictures.size ? [`each person is asked before ${[...(moving.size ? [moving.size > 1 ? `${moving.size} animations` : 'an animation'] : []), ...(pictures.size ? [pictures.size > 1 ? `${pictures.size} moving pictures` : 'a moving picture'] : [])].join(' and ')} ${moving.size + pictures.size > 1 ? 'are' : 'is'} played`] : [])];
  return said.length ? `until an administrator trusts this pack, users get it as untrusted: ${said.join('; ')}` : null;
}

export function fitReport(doc: any, receiver: any, opts: FitOptions): Record<string, any> {
  const rid: string = receiver.id, profile = opts.profile, app: string = profile?.app ?? 'any';
  const items: FitItem[] = [];
  const caps: Record<string, number> = receiver.capabilities ?? {};
  const allowed = capabilitiesOf(opts.trust);
  // the version the pack uses, which may be older than the registry's (R5)
  const famVersion = (f: string): number => doc.coverage?.families?.[f] ?? registry.families.find((x) => x.id === f)?.version ?? 1;
  const provisional = (f: string) => registry.families.some((x) => x.id === f && x.provisional);
  const fallbackOf = (f: string) => registry.families.find((x) => x.id === f)?.fallback ?? 'none';
  const familiesSeen = new Set<string>();
  /** Why a family cannot be applied here (receiver or trust), or null. */
  const blocked = (fam: string): { why: string; rule?: string } | null => {
    familiesSeen.add(fam);
    if (!allowed.has(fam)) return { why: `${fam} needs a more trusted pack than ${opts.trust}`, rule: 'trust' };
    if (!(fam in caps)) return { why: `the ${rid} receiver does not support ${fam}; ${fallbackOf(fam)}` };
    // a provisional family may change its meaning, so another version is no version to draw, higher or lower
    if (caps[fam] < famVersion(fam) || (provisional(fam) && caps[fam] !== famVersion(fam))) return { why: `the pack uses version ${famVersion(fam)} of ${fam} and the ${rid} receiver follows version ${caps[fam]}; ${fallbackOf(fam)}` };
    if (profile && profile.capabilities && !(fam in profile.capabilities)) return { why: `${app} does not use ${fam}; ${fallbackOf(fam)}` };
    return null;
  };
  const push = (kind: string, id: string, fam: string, ok: () => FitItem | null = () => null) => {
    const b = blocked(fam);
    if (b) items.push({ kind, id, status: 'declined', why: b.why, family: fam, ...(b.rule ? { rule: b.rule } : {}) });
    else items.push(ok() ?? { kind, id, status: 'applied', family: fam });
  };

  const problems = verifyCompiled(doc, opts.assetsDir, (receiver.spec ?? []).map(String));
  let consent: ConsentNeed[] = [];
  const base = doc.variants?.default ?? Object.values(doc.variants ?? {})[0] ?? {};
  if (!problems.length) {
    // role groups (adapted when wide-gamut colours become sRGB on this receiver)
    const groups = [...new Set(roles.roles.map((r) => r.group))];
    // A role counts as drawn when the profile gives it a target, or when the app reads `--ice-` names (G7).
    // Targets the app keeps for a modifier the pack doesn't vary are the app's own, not the pack's (ruling 6).
    const kept = new Set<string>(Object.entries<string[]>(profile?.keepAppValues ?? {}).filter(([m]) => !(m in (doc.modifiers ?? {}))).flatMap(([, l]) => l));
    const targetName = (t: any) => (typeof t === 'string' ? t : t.name);
    // A role is also drawn when an alias points at its --ice- name.
    const prefix = profile?.targetPrefix ?? '--ice-';
    const aliased = new Set(Object.values<string>(profile?.aliases ?? {}).map((to) => roles.roles.find((r) => `${prefix}${r.id.replace(/\./g, '-')}` === to)?.id).filter(Boolean));
    const drawn = (id: string) => !profile || (profile.readsPrefix && rid === 'web') || aliased.has(id) || (profile.roles?.[id] ?? []).some((t: any) => !kept.has(targetName(t)));
    // exchange row 9: only the web draws a length relative to its element; elsewhere the token's own value stands in
    // the roles the pack gives itself, as this receiver sees them; a pack stamped 0.1 says so for its default look alone
    const lists: string[] | undefined = doc.coverage.given?.[rid];
    const given = (id: string) => (lists ? lists.includes(id) : doc.coverage.roles[id] === 'set');
    const unsaid = !lists && (Object.keys(doc.variants ?? {}).length > 1 || !!doc.overlays?.[rid]);
    const relatives = (paths: string[]) => {
      if (rid === 'web') { // and only where the target's property takes one
        const plain = (profile ? targetsOf(profile) : []).filter((t) => t.relative === false && !kept.has(t.name));
        const at = (p: string) => plain.filter((t) => t.from === p || (profile.pins ?? []).some((pin: any) => pin.values?.[t.name] === p)).map((t) => t.name);
        const has = paths.filter((p) => at(p).length && Object.keys(doc.variants ?? {}).some((k) => (doc.overlays?.web?.[k]?.[p] ?? doc.variants[k][p])?.relative));
        const names = [...new Set(has.flatMap(at))];
        return has.length ? { how: `the fixed length for ${has.join(', ')} in ${names.join(', ')}`, why: `${app}'s ${names.join(', ')} ${names.length > 1 ? 'take' : 'takes'} no em or % lengths`, missing: has } : null;
      }
      const list = paths.filter((p) => Object.values<any>(doc.variants ?? {}).some((v) => v[p]?.relative));
      return list.length ? { how: `the fixed length for ${list.join(', ')}`, why: `the ${rid} receiver draws no em or % lengths`, missing: list } : null;
    };
    for (const g of groups) push('role-group', g, GROUP_FAMILY[g], () => {
      const inGroup = roles.roles.filter((r) => r.group === g);
      const own = (profile?.appComputed ?? []).filter((c: any) => c.role && !drawn(c.role) && inGroup.some((r) => r.id === c.role)); // exchange row 15: the app's own work, not a gap
      const missing = inGroup.filter((r) => !drawn(r.id) && !own.some((c: any) => c.role === r.id)).map((r) => r.id);
      const works = own.map((c: any) => `${app} works out ${c.role} itself, from ${c.from.join(', ')}${unsaid && !given(c.role) ? ' (the pack doesn\'t say whether another look or receiver sets it)' : ''}`).join('; ');
      const lost = own.map((c: any) => c.role).filter(given); // the pack chose it, and nobody draws it
      if (missing.length && missing.length + own.length === inGroup.length) return { kind: 'role-group', id: g, status: 'declined', why: `${app} draws none of these roles`, family: GROUP_FAMILY[g] };
      const hows: string[] = [], whys: string[] = [], gone: string[] = [...missing, ...lost];
      if (lost.length) whys.push(`the pack's own ${lost.join(', ')} ${lost.length > 1 ? "aren't" : "isn't"} drawn`);
      if (missing.length) {
        hows.push(`only ${inGroup.filter((r) => drawn(r.id)).map((r) => r.id).join(', ')} drawn`);
        const keptHere = missing.filter((id) => (profile.roles?.[id] ?? []).length > 0);
        const none = missing.filter((id) => !keptHere.includes(id));
        whys.push([none.length ? `${app} has no target for ${none.join(', ')}` : '', keptHere.length ? `${app} keeps its own values for ${keptHere.join(', ')}` : ''].filter(Boolean).join('; '));
      }
      const rel = relatives(inGroup.map((r) => r.id).filter(drawn));
      if (rel) { hows.push(rel.how); whys.push(rel.why); gone.push(...rel.missing); }
      const wide = inGroup.filter((r) => base[r.id]?.type === 'color' && base[r.id].value?.colorSpace && base[r.id].value.colorSpace !== 'srgb');
      if (rid !== 'web' && wide.length) { hows.push(`${wide.map((r) => r.id).join(', ')} converted to sRGB`); whys.push(`the ${rid} receiver draws in sRGB`); gone.push(...wide.map((r) => `${r.id} in ${base[r.id].value.colorSpace}`)); }
      // ruling 10: a target taking one part of a shadow gets the first layer of a list
      for (const r of inGroup) {
        const v = base[r.id]?.value;
        if (base[r.id]?.type !== 'shadow' || !Array.isArray(v) || v.length === 1 || !(profile?.roles?.[r.id] ?? []).some((t: any) => typeof t === 'object' && t.part)) continue;
        hows.push(v.length ? `first of ${v.length} layers of ${r.id}` : `${r.id} left unset (no layers)`);
        whys.push(`${app} takes one part of ${r.id}, a list of ${v.length} shadow layers`);
        gone.push(`${r.id} beyond its first layer`);
      }
      if (g === 'type' && receiver.systemFonts === false) { // G16: a named system font this receiver can't load
        const shipped = familySet([...(doc.fonts ?? []).filter((f: any) => f.files?.[rid]), ...(profile?.appFonts ?? []).map((family: string) => ({ family }))]); // what this receiver can register, and what the app supplies
        const lists = Object.keys(doc.variants ?? {}).flatMap((k) => fontListsIn(Object.entries<any>({ ...doc.variants[k], ...(doc.overlays?.[rid]?.[k] ?? {}) })));
        const swaps = new Map<string, string>();
        for (const [, list] of lists) if (!shipped.has(list[0].toLowerCase()) && !isGeneric(list[0])) swaps.set(list[0], faceFor(list, shipped) ?? `${app}'s own font`);
        if (swaps.size) { hows.push([...swaps].map(([f, to]) => `${to} for ${f}`).join(', ')); whys.push(`the ${rid} receiver can't load system fonts by name, and neither the pack nor ${app} ships ${[...swaps.keys()].join(', ')}`); gone.push(...swaps.keys()); }
      }
      if (hows.length || lost.length) return { kind: 'role-group', id: g, status: 'adapted', how: [...hows, ...(works ? [works] : [])].join('; '), why: whys.join('; '), missing: [...new Set(gone)], family: GROUP_FAMILY[g] };
      return works ? { kind: 'role-group', id: g, status: 'applied', how: works, family: GROUP_FAMILY[g] } : null;
    });
    // contexts: how the app picks each of the pack's modifiers (G4, G5)
    const selectable = profile ? selectableContexts(doc, profile, receiver) : {};
    // what a pack brings for another app by name is for that app: nothing is missing here
    const foreign = (id: string) => !!profile && id.startsWith('app.') && !id.startsWith(`app.${app}.`);
    if (profile) for (const [m, def] of modifiersOf(doc)) {
      if (foreign(m)) continue;
      const c = profile.contexts?.[m], sel = selectable[m];
      const never = def.contexts.filter((x: string) => !sel.includes(x));
      const via = !c ? (m === 'motion' ? 'the reduced-motion setting (R6)' : 'a pack preferences page') : c.source === 'app' ? `${app}'s own switch` : c.source === 'platform' ? `the platform's ${c.platform} setting` : c.source === 'preference' ? 'a pack preferences page' : `${app}'s fixed ${m}`;
      const reads = c?.source === 'platform' ? platformReads(c.platform, rid, receiver.platformSettings) : null;
      if (!never.length && reads !== 'conditional') items.push({ kind: 'context', id: m, status: 'applied' });
      else if (sel.length === 1) items.push({ kind: 'context', id: m, status: 'adapted', how: `always ${sel[0]}`, why: c?.source === 'fixed' ? `${app} fixes ${m} at ${c.value}` : reads && reads !== 'yes' ? `the ${rid} receiver can't read the ${c.platform} setting (${reads})` : `${app} has no way to pick ${m}`, missing: never });
      else items.push({ kind: 'context', id: m, status: 'adapted', how: `${sel.join(', ')} through ${via}`, why: [never.length ? `${app} never selects ${never.join(', ')}` : '', reads === 'conditional' ? `the ${rid} receiver reads ${c.platform} only where the platform allows (receiver standard §5)` : ''].filter(Boolean).join('; '), missing: never });
    }
    // parts of the app a pack reaches only partly (G1, G7): always, or when the pack picks that layout or option
    const layoutOf = (doc.layout?.byApp?.[app] ?? doc.layout)?.preset;
    for (const part of profile?.partial ?? []) {
      const w = part.when;
      const applies = !w || (w.layout !== undefined && w.layout === layoutOf) || Object.entries<any>(w.option ?? {}).some(([k, v]) => doc.options?.[k] === v);
      if (applies) items.push({ kind: 'region', id: part.where, status: 'adapted', how: 'partial', why: part.why });
    }
    // app namespaces: only this app's (other apps' tokens are for other apps, not declined here)
    const apps = new Set(Object.keys(base).filter((p) => p.startsWith('app.')).map((p) => p.split('.')[1]));
    for (const a of apps) if (a === app) {
      const rel = relatives(Object.keys(base).filter((p) => p.startsWith(`app.${a}.`)));
      items.push(rel ? { kind: 'app-namespace', id: `app.${a}`, status: 'adapted', ...rel } : { kind: 'app-namespace', id: `app.${a}`, status: 'applied' });
    }
    // slots and sounds; a picture that moves waits too, and is shown still until then (R7)
    const mine = (k: string) => !foreign(k) && (!profile || (profile.slots ?? []).includes(k)) && !blocked(slotFamily(k)), filesOf = (k: string): string[] => [doc.slots[k]].flat().map((a: any) => a?.path).filter((f: any) => typeof f === 'string');
    const drawings = new Set(Object.keys(doc.slots ?? {}).filter(mine).flatMap(filesOf)), dir = opts.assetsDir, pictures = dir && drawings.size ? sortFiles(doc, (f) => fs.readFileSync(path.join(dir, f)), opts.trust, (f) => drawings.has(f)) : null;
    /** Whether a picture of this slot moves by itself; undefined without the pack's files. */
    const moves = (k: string) => pictures && filesOf(k).some((f) => pictures.moving.has(f));
    for (const k of Object.keys(doc.slots ?? {})) if (foreign(k)) familiesSeen.add(slotFamily(k)); else push('slot', k, slotFamily(k), () => {
      const family = slotFamily(k), of = k.replace(/\.still$/, ''), quiet = `${k}.still`;
      if (!mine(k)) {
        // the still picture of a slot belongs to that slot, so it is used where the app has only the other one
        if (of !== k && mine(of) && of in doc.slots && moves(of) !== false) return { kind: 'slot', id: k, status: 'applied', how: `in ${of}, while the picture there may not move`, family };
        return { kind: 'slot', id: k, status: 'declined', why: `${app} has no ${k} slot`, family };
      }
      if (!filesOf(k).some((f) => pictures?.needs.has(f))) return null;
      return { kind: 'slot', id: k, status: 'adapted', how: quiet in doc.slots ? `the pack's ${quiet}` : 'standing still, or as if it were missing', why: "it moves by itself, and may not for everyone who hasn't said yes to `animations`", family, rule: 'consent' };
    });
    // slots the app uses that the pack leaves empty (G13). What the app covers well is information (`applied`
    // with `how`), so a pack can still be clean; only the app's own brand art in a pack's colours is `adapted`.
    if (profile) for (const k of profile.slots ?? []) {
      const v = vocabulary.slots.find((x: any) => x.id === k);
      if (!v || !['image', 'image-list'].includes(v.kind) || k in (doc.slots ?? {})) continue;
      const fam = slotFamily(k);
      let fb = v.fallback; while (fb && !(fb in (doc.slots ?? {}))) fb = vocabulary.slots.find((x: any) => x.id === fb)?.fallback;
      if (fb) items.push({ kind: 'slot', id: k, status: 'applied', how: `the pack's ${fb}`, family: fam });
      else if (k === 'brand.logo' || k === 'brand.mark') items.push({ kind: 'slot', id: k, status: 'applied', how: `${app}'s own logo`, family: fam });
      else if (k === 'brand.icon' || k === 'brand.icon.touch') items.push({ kind: 'slot', id: k, status: 'applied', how: `${app}'s own icon`, family: fam });
      else if (k === 'wallpaper') items.push({ kind: 'slot', id: k, status: 'applied', how: 'no wallpaper to offer', family: fam }); // only ever offered, so nothing is replaced
      else if (k === 'background.app') items.push({ kind: 'slot', id: k, status: 'applied', how: (profile.neutralArt ?? []).includes(k) ? "color.background, then neutral art in the pack's colours" : 'color.background', family: fam });
      else if ((profile.neutralArt ?? []).includes(k)) items.push({ kind: 'slot', id: k, status: 'applied', how: "neutral art in the pack's colours", family: fam });
      else items.push({ kind: 'slot', id: k, status: 'adapted', how: `${app}'s own art`, why: `the pack has no ${k}, and ${app} has no neutral art for it`, family: fam });
    }
    for (const k of Object.keys(doc.sounds ?? {})) if (foreign(k)) familiesSeen.add('sounds'); else push('sound', k, 'sounds', () => (profile && !(profile.soundEvents ?? []).includes(k) ? { kind: 'sound', id: k, status: 'declined', why: `${app} plays no ${k} sound`, family: 'sounds' } : null));
    for (const f of doc.fonts ?? []) push('font', f.family, 'fonts', () => (f.files?.[rid] ? null : { kind: 'font', id: f.family, status: 'adapted', how: 'the next family in the fontFamily list', why: `no ${rid} file for this font`, missing: [f.family], family: 'fonts' }));
    // options
    for (const [k, v] of Object.entries<any>(doc.options ?? {})) push('option', k, OPTION_FAMILY(k), () => {
      if (!profile || k.startsWith('app.') && !k.startsWith(`app.${app}.`)) return null;
      const supported: unknown[] | undefined = profile.options?.[k];
      if (!supported) return { kind: 'option', id: k, status: 'declined', why: `${app} has no ${k} option`, family: OPTION_FAMILY(k) };
      if (supported.includes(v)) return null;
      const chain = k === 'surface.material' ? MATERIAL_CHAIN.slice(MATERIAL_CHAIN.indexOf(v) + 1) : [vocabulary.componentOptions.find((o: any) => o.id === k)?.default];
      const to = chain.find((c) => supported.includes(c)) ?? supported[0];
      return { kind: 'option', id: k, status: 'adapted', how: `${String(to)} instead of ${String(v)}`, why: `${app} has no ${String(v)} ${k}`, missing: [v, ...chain.slice(0, Math.max(0, chain.indexOf(to)))].map(String), family: OPTION_FAMILY(k) };
    });
    // layout
    if (doc.layout) {
      const l = doc.layout.byApp?.[app] ?? doc.layout;
      push('layout', l.preset, 'layout-presets', () => (profile && !(profile.layoutPresets ?? []).some((p: any) => p.id === l.preset) ? { kind: 'layout', id: l.preset, status: 'adapted', how: `${app}'s default layout`, why: `${app} has no ${l.preset} preset`, family: 'layout-presets' } : null));
    }
    // motion
    const started = new Map<string, ReturnType<typeof together>>(), moving = sortAnimations(doc, opts.trust), ruledOut = new Map(moving.refused.map((r) => [r.id, r]));
    /** Why an animation doesn't play for everyone (R7): it flashes too fast or goes too far from its place for too long, there are too many, or it waits for a yes. */
    const still = (id: string) => (ruledOut.has(id) ? { why: ruledOut.get(id)!.message, rule: ruledOut.get(id)!.rule } : moving.waiting.includes(id) ? { why: "left out for everyone who hasn't said yes to `animations`", rule: 'consent' } : null);
    const starts = (hook: string, now: Now = {}) => { const key = `${!!now.reduced} ${!!now.low} ${hook}`; if (!started.has(key)) started.set(key, together(doc, moving, hook, now)); return started.get(key)!; };
    for (const [k, a] of Object.entries<any>(doc.animations ?? {})) push('animation', k, 'animations', () => {
      const no = still(k);
      const missing = profile && a.trigger && !(profile.animationHooks ?? []).includes(a.trigger);
      if (no && no.rule !== 'consent') return { kind: 'animation', id: k, status: 'declined', why: no.why, family: 'animations', rule: no.rule };
      if (missing) return { kind: 'animation', id: k, status: 'declined', why: `${app} has no ${a.trigger} hook`, family: 'animations' };
      const all = a.trigger ? starts(a.trigger).flashes : 0;
      if (all > policy.motion.maxFlashesPerSecond) return { kind: 'animation', id: k, status: 'declined', why: `the pack's animations for ${a.trigger} flash ${perSecond(all)}, when they play together`, family: 'animations', rule: 'flash' };
      return no && { kind: 'animation', id: k, status: 'declined', why: no.why, family: 'animations', rule: no.rule };
    });
    // an effect this receiver may not or can't draw gives way to its fallback, whatever the reason (R5)
    const effects = Object.entries<any>(doc.effects ?? {});
    if (effects.length) {
      const b = blocked('effects'), known: string[] = [...(receiver.effects ?? []), ...(profile?.effects ?? [])];
      const draws = (e: any) => !b && known.includes(e.use);
      const lacks = new Map(effects.map(([, e]) => [e, lostParameters(doc, e, rid)])); // once each: a long chain asks again and again
      for (const [k, e] of effects) {
        const gone = lacks.get(e)!, to = standInFor(doc, k, rid, draws, { lost: (x) => lacks.get(x)!.length > 0 });
        if (to && 'effect' in to && to.effect === k) { items.push({ kind: 'effect', id: k, status: 'applied', family: 'effects' }); continue; }
        const plays = to && ('effect' in to ? to.effect : blocked('animations') || still(to.animation) ? null : to.animation), held = to && 'animation' in to && !blocked('animations') ? still(to.animation) : null;
        // a parameter that names a token some variant lacks has no value to give the effect
        const why = (b?.why ?? (gone.length ? `the pack has no ${gone.join(', ')}, which the effect needs` : `the ${rid} receiver has no ${e.use} effect`)) + (held ? `, and its fallback ${(to as { animation: string }).animation} is ${held.rule === 'flash' ? 'too fast to be played' : held.rule === 'consent' ? held.why : `never played, as ${held.why}`}` : '');
        items.push({ kind: 'effect', id: k, status: plays ? 'adapted' : 'declined', ...(plays ? { how: `fallback ${plays}` } : {}), why, family: 'effects', ...(held?.rule === 'consent' ? { rule: 'consent' } : b?.rule ? { rule: b.rule } : {}) });
      }
    }
    const waiting = moving.waiting.length && !blocked('animations') ? couldPlay(doc, moving, rid, profile && (profile.animationHooks ?? []), starts) : [];
    // scripted actions: what the app has no screen, region, state, sound event or slot for (reserved commands never)
    for (const a of doc.actions ?? []) push('action', a.id, 'scripted-actions', () => {
      if (!profile) return null;
      const item = (rest: object) => ({ kind: 'action', id: a.id, family: 'scripted-actions', ...rest }) as FitItem;
      const has = (list: string, id: string) => (profile[list] ?? []).includes(id);
      const lacks = (what: string, list: string, id?: string) => (id === undefined || has(list, id) ? null : `no ${id} ${what}`);
      const never = [lacks('screen', 'screens', a.on?.screen), lacks('region', 'regions', a.on?.region), lacks('state', 'states', a.on?.state)].filter(Boolean);
      if (never.length) return item({ status: 'declined', why: `${app} has ${never.join(' and ')}, so the action never starts` });
      const place = (id: string) => (has('slots', id) ? null : lacks('region or slot', 'regions', id));
      const music = (profile.slots ?? []).some((s: string) => /^(app\.[a-z0-9-]+\.)?music\./.test(s));
      const can: Record<string, (v: any) => string | null> = {
        'play-animation': (v) => (blocked('animations') ? 'no animations' : { flash: 'no use for an animation that flashes too fast', 'motion-limits': 'no use for an animation that is over a limit' }[ruledOut.get(v.animation.replace(/[{}]/g, '').replace(/\.\$root$/, ''))?.rule as string] ?? place(v.target)),
        'play-sound': (v) => lacks('sound', 'soundEvents', v.event),
        'play-music': (v) => lacks('slot', 'slots', v.slot),
        'hold-music': () => (music ? null : 'no music'),
        'set-state': (v) => lacks('state', 'states', v.name),
        'move-focus': (v) => (['first', 'last', 'previous'].includes(v.target) ? null : place(v.target)),
        show: (v) => lacks('region', 'regions', v.region),
        hide: (v) => lacks('region', 'regions', v.region),
      };
      const missing = new Set<string>(), whys = new Set<string>();
      let works = 0;
      for (const step of a.steps ?? []) for (const [name, v] of Object.entries<any>(step)) {
        if (!can[name]) continue; // `wait` does nothing by itself
        const why = can[name](v);
        if (!why) { works++; continue; }
        missing.add(`${name} ${v.animation ? `${v.animation.replace(/[{}]/g, '')} on ` : ''}${v.event ?? v.slot ?? v.name ?? v.target ?? v.region ?? ''}`.trim());
        whys.add(why);
      }
      if (!missing.size) return null;
      const why = `${app} has ${[...whys].join(' and ')}`;
      return works ? item({ status: 'adapted', how: `without ${[...missing].join(', ')}`, why, missing: [...missing] }) : item({ status: 'declined', why });
    });
    // extensions: each receiver reads its own kind
    const extFamily: Record<string, string> = { web: 'web-css', qml: 'qml-extensions', shaders: 'shaders' };
    const reads: Record<string, string[]> = { web: ['web'], qml: ['web', 'qml', 'shaders'], compose: ['compose'] };
    // R7: a sheet may be refused, or wait for a person's yes. Without the files only the pack's trust is known, and no sheet may look as if it had passed
    const sheetPaths = new Set<string>((doc.extensions?.web ?? []).map((a: any) => a.path)), asks = policy.consent['style-sheet'].trust.includes(opts.trust), { assetsDir } = opts;
    const sorted = !sheetPaths.size || !reads[rid]?.includes('web') || blocked('web-css') ? null : assetsDir ? sortFiles(doc, (f) => fs.readFileSync(path.join(assetsDir, f)), opts.trust, (f) => sheetPaths.has(f))
      : { declined: [], needs: new Map(asks ? [...sheetPaths].map((f) => [f, new Map([['style-sheet' as Need, new Set<Reason>(['untrusted'])]])]) : []) };
    consent = consentNeeds({ needs: new Map([...pictures?.needs ?? [], ...sorted?.needs ?? []]) }, waiting);
    const sheetItem = (file: string): FitItem | null => {
      if (sorted && !assetsDir) return { kind: 'extension', id: file, status: 'declined', why: "not checked: the pack's files weren't there", family: 'web-css', rule: 'sanitize-css' };
      const no = sorted?.declined.find((d) => d.path === file), needs = [...sorted?.needs.get(file)?.keys() ?? []];
      if (no) return { kind: 'extension', id: file, status: 'declined', why: no.message, family: 'web-css', rule: no.rule };
      return needs.length ? { kind: 'extension', id: file, status: 'declined', why: `left out for everyone who hasn't said yes to ${needs.map((x) => `\`${x}\``).join(' and ')}`, family: 'web-css', rule: 'consent' } : null;
    };
    for (const [k, list] of Object.entries<any>(doc.extensions ?? {})) for (const a of list) {
      if (!reads[rid]?.includes(k)) { items.push({ kind: 'extension', id: a.path, status: 'declined', why: `the ${rid} receiver does not read ${k} extensions`, ...(extFamily[k] ? { family: extFamily[k] } : {}) }); continue; }
      if (k === 'web') push('extension', a.path, 'web-css', () => sheetItem(a.path));
      else if (extFamily[k]) push('extension', a.path, extFamily[k]);
      else items.push({ kind: 'extension', id: a.path, status: 'applied' });
    }
    // a pin that draws a target from an app token the pack sets (exchange row 17)
    for (const pin of profile?.pins ?? []) {
      const used = Object.entries<string>(pin.values ?? {}).filter(([, token]) => Object.keys(doc.variants ?? {}).some((k) => token in doc.variants[k] || token in (doc.overlays?.[rid]?.[k] ?? {})));
      if (used.length) items.push({ kind: 'region', id: pin.screen ?? pin.selector, status: 'applied', how: used.map(([t, token]) => `${t} from ${token}`).join(', ') });
    }
    // a preference whose modifier the app picks itself is honoured there, not on a pack page (G4)
    for (const p of doc.preferences ?? []) {
      const c = profile?.contexts?.[p.controls?.modifier], { modifier, option } = p.controls ?? {};
      // R3: it controls something the pack doesn't have, so there is nothing to choose
      const gone = modifier && !(modifier in (doc.modifiers ?? {})) ? `modifier ${modifier}` : option && !(option in (doc.options ?? {})) ? `option ${option}` : null;
      if (gone) { familiesSeen.add('preference-pages'); items.push({ kind: 'preference', id: p.id, status: 'declined', why: `it controls ${gone}, which the pack does not have`, family: 'preference-pages' }); continue; }
      if (c && c.source !== 'preference') {
        familiesSeen.add('preference-pages');
        const ctxItem = items.find((i) => i.kind === 'context' && i.id === p.controls.modifier);
        items.push(!ctxItem || ctxItem.status === 'applied'
          ? { kind: 'preference', id: p.id, status: 'applied', family: 'preference-pages' }
          : { kind: 'preference', id: p.id, status: 'adapted', how: ctxItem.how!, why: ctxItem.why!, missing: ctxItem.missing ?? [], family: 'preference-pages' });
      } else push('preference', p.id, 'preference-pages');
    }
    // families the pack uses that no item above covered
    for (const fam of Object.keys(doc.coverage?.families ?? {})) if (!familiesSeen.has(fam)) {
      const b = blocked(fam);
      if (b) items.push({ kind: 'capability', id: fam, status: 'declined', why: b.why, family: fam, ...(b.rule ? { rule: b.rule } : {}) });
    }
  }

  for (const i of items) if (i.family && provisional(i.family)) i.provisional = true;
  const findings = !problems.length && profile ? fixedPairFindings(doc, receiver, profile, opts.state ?? 'draft') : [];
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
    ...(consent.length ? { consent } : {}),
    ...(doc.preview?.layout ? { preview: doc.preview.layoutByReceiver?.[rid]?.path ?? doc.preview.layout.path } : {}),
  };
}

/**
 * What got worse since the report the user accepted (R9): empty when a receiver may apply the stored pack without
 * asking again, null when the accepted report can't be compared, so it asks as for a new pack: there is none, it isn't a
 * fit report, or it is for another pack, receiver or app. A file that waits for a person's yes isn't worse for that: the
 * report's `consent` names it, and the app holds the answers.
 */
export function fitGotWorse(accepted: any, now: any): string[] | null {
  if (validate('fit-report.schema.json', accepted).length || accepted.outcome === 'refused') return null;
  if (accepted.pack.hash !== now.pack.hash || accepted.receiver.id !== now.receiver.id || accepted.receiver.app !== now.receiver.app) return null;
  const STATUS: Status[] = ['applied', 'adapted', 'declined'];
  // an id can appear twice: the worst status counts, and everything missing in any of them
  const byItem = (items: FitItem[]) => {
    const m = new Map<string, { rank: number; missing: Set<string> }>();
    for (const i of items) {
      const k = `${i.kind} ${i.id}`, was = m.get(k) ?? { rank: 0, missing: new Set<string>() };
      m.set(k, { rank: Math.max(was.rank, i.rule === 'consent' ? 0 : STATUS.indexOf(i.status)), missing: new Set([...was.missing, ...(i.missing ?? [])]) });
    }
    return m;
  };
  const before = byItem(accepted.items), out: string[] = [];
  for (const [k, n] of byItem(now.items)) {
    const b = before.get(k) ?? { rank: 0, missing: new Set<string>() }, more = [...n.missing].filter((x) => !b.missing.has(x));
    if (n.rank > b.rank) out.push(`${k}: ${STATUS[b.rank]} before, ${STATUS[n.rank]} now`);
    else if (n.rank === b.rank && STATUS[n.rank] === 'adapted' && more.length) out.push(`${k}: now also without ${more.join(', ')}`);
  }
  // a finding is the same one when its rule, place and variant are, and worse when its contrast fell
  const keyed = (list: FitFinding[] = []) => {
    const m = new Map<string, FitFinding>();
    for (const f of list) { const k = JSON.stringify([f.rule, f.path, f.variant, f.path || f.variant ? null : f.message]), was = m.get(k); if (!was || (f.ratio ?? 0) < (was.ratio ?? 0)) m.set(k, f); }
    return m;
  };
  const had = keyed(accepted.findings);
  for (const [k, f] of keyed(now.findings)) { const was = had.get(k); if (!was || (f.ratio ?? 0) < (was.ratio ?? 0) - 1e-9) out.push(`${f.rule}: ${f.message}`); }
  return [...out, ...(now.refusals ?? []).map((f: FitFinding) => `${f.rule}: ${f.message}`)];
}

export { trustAtLeast };
