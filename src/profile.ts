// SPDX-License-Identifier: MIT
// App profiles (spec/schema/app-profile.schema.json): validation beyond the schema, the list of targets a
// profile writes, and `profile-check` against an app's own catalog of names (spike gaps G3, G8).
import { validate, roles, registry, vocabulary } from './spec.ts';

export interface ProfileProblem { rule: 'schema' | 'target'; message: string; path?: string }
export interface Target { name: string; part?: string; format?: string; from: string; path: string }

const COMPOSITE_PARTS: Record<string, string[]> = {
  typography: ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'],
  shadow: ['color', 'offsetX', 'offsetY', 'blur', 'spread'],
  transition: ['duration', 'delay', 'timingFunction'],
};
const roleType = new Map(roles.roles.map((r) => [r.id, r.type]));
const ids = (list: { id: string }[]) => new Set(list.map((x) => x.id));
const SLOTS = ids(vocabulary.slots), SOUNDS = ids(vocabulary.soundEvents), OPTIONS = ids(vocabulary.componentOptions), PRESETS = ids(vocabulary.layoutPresets);
const MODIFIERS = new Set(Object.keys(vocabulary.modifiers));
const FAMILIES = new Set(registry.families.map((f) => f.id));

const asTarget = (t: any): { name: string; part?: string; format?: string } => (typeof t === 'string' ? { name: t } : t);

/** Every target the profile writes, with the role, app token or derivation it comes from. */
export function targetsOf(profile: any): Target[] {
  const out: Target[] = [];
  for (const [role, list] of Object.entries<any[]>(profile.roles ?? {})) list.forEach((t, i) => out.push({ ...asTarget(t), from: role, path: `/roles/${role}/${i}` }));
  (profile.appTokens ?? []).forEach((a: any, j: number) => (a.targets ?? []).forEach((t: any, i: number) => out.push({ ...asTarget(t), from: a.path, path: `/appTokens/${j}/targets/${i}` })));
  (profile.derive ?? []).forEach((d: any, j: number) => out.push({ ...asTarget(d.target), from: `derive ${j}`, path: `/derive/${j}/target` }));
  return out;
}

/** The schema, then what the schema can't say: every id the profile names exists in the spec. Empty when valid. */
export function validateProfile(profile: any): ProfileProblem[] {
  const errors = validate('app-profile.schema.json', profile);
  if (errors.length) return errors.slice(0, 20).map((message) => ({ rule: 'schema', message }));
  const out: ProfileProblem[] = [];
  const bad = (message: string, path?: string) => out.push({ rule: 'schema', message, ...(path ? { path } : {}) });
  const app: string = profile.app;
  const own = (id: string) => id.startsWith(`app.${app}.`);
  if (!vocabulary.apps.includes(app)) bad(`unknown app ${app} (vocabulary: ${vocabulary.apps.join(', ')})`, '/app');
  for (const role of Object.keys(profile.roles)) if (!roleType.has(role)) bad(`unknown role ${role}`, `/roles/${role}`);
  for (const t of targetsOf(profile)) {
    const type = roleType.get(t.from) ?? profile.appTokens?.find((a: any) => a.path === t.from)?.type;
    if (t.part && type && !(COMPOSITE_PARTS[type] ?? []).includes(t.part)) bad(`${t.name}: a ${type} has no part ${t.part}`, t.path);
    if (t.format && t.format !== 'value' && type && type !== 'color' && !(type === 'shadow' && t.part === 'color')) bad(`${t.name}: format ${t.format} needs a colour`, t.path);
  }
  for (const a of profile.appTokens ?? []) if (!own(a.path)) bad(`app token ${a.path} is outside app.${app}.`, '/appTokens');
  for (const s of profile.slots ?? []) if (!SLOTS.has(s) && !own(s)) bad(`unknown slot ${s}`, '/slots');
  for (const s of profile.soundEvents ?? []) if (!SOUNDS.has(s) && !own(s)) bad(`unknown sound event ${s}`, '/soundEvents');
  for (const s of profile.neutralArt ?? []) {
    if (!(profile.slots ?? []).includes(s)) bad(`neutral art for ${s}, which is not in slots`, '/neutralArt');
    if (s === 'brand.logo' || s === 'brand.mark') bad(`${s} can't have neutral art: the app's logo always stays unless the pack supplies one`, '/neutralArt');
  }
  for (const o of Object.keys(profile.options ?? {})) if (!OPTIONS.has(o) && !own(o)) bad(`unknown option ${o}`, `/options/${o}`);
  for (const p of profile.layoutPresets ?? []) if (!PRESETS.has(p.id) && !own(p.id)) bad(`unknown layout preset ${p.id}`, '/layoutPresets');
  for (const f of Object.keys(profile.capabilities)) if (!FAMILIES.has(f)) bad(`unknown capability family ${f}`, `/capabilities/${f}`);
  const modifierOk = (m: string) => MODIFIERS.has(m) || own(m);
  for (const m of [...Object.keys(profile.contexts ?? {}), ...Object.keys(profile.keepAppValues ?? {})]) if (!modifierOk(m)) bad(`unknown modifier ${m}`, `/contexts/${m}`);
  for (const [m, c] of Object.entries<any>(profile.contexts ?? {})) {
    if (c.values && profile.receiver !== 'web') bad(`contexts.${m}.values are web only`, `/contexts/${m}/values`);
    if (c.values && !['app', 'platform'].includes(c.source)) bad(`contexts.${m}.values need source app or platform`, `/contexts/${m}/values`);
    for (const [v, cond] of Object.entries<any>(c.values ?? {})) if (!cond.condition && !cond.media) bad(`contexts.${m}.values.${v} needs a condition or a media query`, `/contexts/${m}/values/${v}`);
  }
  if (profile.web && profile.receiver !== 'web') bad('`web` is for web profiles only', '/web');
  if (profile.readsPrefix && profile.receiver !== 'web') bad('`readsPrefix` is for web profiles only', '/readsPrefix');
  for (const s of profile.web?.scopes ?? []) {
    if (!s.includes('&') && !/\{[a-z.0-9-]+\}/.test(s)) bad(`web scope ${s} has neither & nor a {modifier} placeholder, so every variant would land on it`, '/web/scopes');
    for (const m of s.match(/\{([a-z.0-9-]+)\}/g) ?? []) if (!modifierOk(m.slice(1, -1))) bad(`web scope ${s} names unknown modifier ${m}`, '/web/scopes');
  }
  (profile.pins ?? []).forEach((p: any, i: number) => {
    if (!p.screen && !p.selector) bad('a pin needs a screen or a selector', `/pins/${i}`);
    if (p.screen && !(profile.screens ?? []).includes(p.screen)) bad(`pin names screen ${p.screen}, which is not in screens`, `/pins/${i}/screen`);
    if (p.selector && profile.receiver !== 'web') bad('a pin selector is web only', `/pins/${i}/selector`);
    for (const m of Object.keys(p.contexts)) if (!modifierOk(m)) bad(`unknown modifier ${m}`, `/pins/${i}/contexts`);
  });
  (profile.fixedPairs ?? []).forEach((p: any, i: number) => {
    if (roleType.get(p.role) !== 'color') bad(`fixed pair role ${p.role} is not a colour role`, `/fixedPairs/${i}/role`);
    for (const m of Object.keys(p.when ?? {})) if (!modifierOk(m)) bad(`unknown modifier ${m}`, `/fixedPairs/${i}/when`);
  });
  return out;
}

/**
 * The names in an app's catalog: a JSON array of strings, an array of objects with `name`, an object whose
 * `targets` or `tokens` holds either, or plain text with one name per line (blank lines and `#` lines skipped).
 */
export function readCatalog(text: string): Set<string> {
  const names = new Set<string>();
  const add = (list: unknown[]) => { for (const x of list) { if (typeof x === 'string') names.add(x); else if (x && typeof (x as any).name === 'string') names.add((x as any).name); } };
  let data: any;
  try { data = JSON.parse(text); } catch { data = undefined; }
  if (Array.isArray(data)) add(data);
  else if (data && typeof data === 'object') add([...(data.targets ?? []), ...(data.tokens ?? [])]);
  else for (const line of text.split(/\r?\n/)) { const t = line.trim(); if (t && !t.startsWith('#')) names.add(t); }
  return names;
}

/** `icetheme profile-check`: the profile is valid and every target it writes is a name the app has. */
export function profileCheck(profile: any, catalog: Set<string>): ProfileProblem[] {
  const out = validateProfile(profile);
  if (out.some((p) => p.rule === 'schema' && !p.path)) return out; // the schema failed; targets can't be read
  const seen = new Set<string>();
  for (const t of targetsOf(profile)) {
    if (seen.has(t.path)) continue;
    seen.add(t.path);
    if (!catalog.has(t.name)) out.push({ rule: 'target', message: `${t.name} (from ${t.from}) is not in the app's catalog`, path: t.path });
  }
  return out;
}
