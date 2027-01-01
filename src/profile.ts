// SPDX-License-Identifier: MIT
// App profiles (spec/schema/app-profile.schema.json): validation beyond the schema, the list of targets a
// profile writes, and `profile-check` against an app's own catalog of names (spike gaps G3, G8).
import { apps, validate, roles, registry, vocabulary } from './spec.ts';

export interface ProfileProblem { rule: 'schema' | 'target'; message: string; path?: string }
export interface Target { name: string; part?: string; format?: string; angle?: number; relative?: false; ownFonts?: string[]; from: string; path: string; kind: 'role' | 'appToken' | 'derive' | 'alias' }

const COMPOSITE_PARTS: Record<string, string[]> = {
  typography: ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing'],
  shadow: ['color', 'offsetX', 'offsetY', 'blur', 'spread'],
  transition: ['duration', 'delay', 'timingFunction'],
  gradient: ['first', 'last'],
};
const COLOUR_PARTS: Record<string, string[]> = { shadow: ['color'], gradient: ['first', 'last'] };
const roleType = new Map(roles.roles.map((r) => [r.id, r.type]));
const ids = (list: { id: string }[]) => new Set(list.map((x) => x.id));
const SLOTS = ids(vocabulary.slots), SOUNDS = ids(vocabulary.soundEvents), OPTIONS = ids(vocabulary.componentOptions), PRESETS = ids(vocabulary.layoutPresets);
const MODIFIERS = new Set(Object.keys(vocabulary.modifiers));
const FAMILIES = new Set(registry.families.map((f) => f.id));
/** The targets that aren't styles: the receiver sets them by script, never in CSS (exchange row 6). */
export const DOCUMENT_TARGETS: any[] = vocabulary.documentTargets ?? [];
export const isDocumentTarget = (name: string) => name.startsWith('meta:');
export const PLATFORM_SETTINGS: any[] = vocabulary.platformSettings ?? [];

const asTarget = (t: any): { name: string; part?: string; format?: string; angle?: number; relative?: false; ownFonts?: string[] } => (typeof t === 'string' ? { name: t } : t);

/** Every target the profile writes, with the role, app token, derivation or alias it comes from. */
export function targetsOf(profile: any): Target[] {
  const out: Target[] = [];
  for (const [role, list] of Object.entries<any[]>(profile.roles ?? {})) list.forEach((t, i) => out.push({ ...asTarget(t), from: role, path: `/roles/${role}/${i}`, kind: 'role' }));
  (profile.appTokens ?? []).forEach((a: any, j: number) => (a.targets ?? []).forEach((t: any, i: number) => out.push({ ...asTarget(t), from: a.path, path: `/appTokens/${j}/targets/${i}`, kind: 'appToken' })));
  (profile.derive ?? []).forEach((d: any, j: number) => out.push({ ...asTarget(d.target), from: `derive ${j}`, path: `/derive/${j}/target`, kind: 'derive' }));
  for (const alias of Object.keys(profile.aliases ?? {})) out.push({ name: alias, from: `alias of ${profile.aliases[alias]}`, path: `/aliases/${alias}`, kind: 'alias' });
  return out;
}

/** The contexts a profile may name for a modifier: the vocabulary's, or any for an open or app modifier. */
function knownContexts(m: string): Set<string> | null {
  const v = vocabulary.modifiers[m];
  return v && !v.open ? new Set<string>(v.contexts) : null;
}

/** The role ids a fallback or derivation names. */
const rolesIn = (f: any): string[] => (f ? ['role', 'of', 'toward', 'base', 'against'].map((k) => f[k]).filter((x) => typeof x === 'string') : []);

/** Whether a value has the resolved shape of a token type, as a compiled pack would hold it. */
const valueOf = (value: unknown, type: string) => !validate('compiled-pack.schema.json#/$defs/resolved', { type, value }).length;

/** The schema, then what the schema can't say: every id and name the profile uses exists. Empty when valid. */
export function validateProfile(profile: any): ProfileProblem[] {
  if (profile === null || typeof profile !== 'object' || Array.isArray(profile)) return [{ rule: 'schema', message: 'an app profile is a JSON object' }];
  const errors = validate('app-profile.schema.json', profile);
  if (errors.length) return errors.slice(0, 20).map((message) => ({ rule: 'schema', message }));
  const out: ProfileProblem[] = [];
  const bad = (message: string, path?: string) => out.push({ rule: 'schema', message, ...(path ? { path } : {}) });
  const app: string = profile.app;
  const web = profile.receiver === 'web';
  const own = (id: string) => id.startsWith(`app.${app}.`);
  const modifierOk = (m: string) => MODIFIERS.has(m) || own(m);
  /** A modifier name and, when the vocabulary closes its list, the context. */
  const contextOk = (m: string, c: string, path: string) => {
    if (!modifierOk(m)) { bad(`unknown modifier ${m}`, path); return; }
    const known = knownContexts(m);
    if (known && !known.has(c)) bad(`unknown context ${c} for ${m} (${[...known].join(', ')})`, path);
  };
  if (!apps.includes(app)) bad(`unknown app ${app} (spec/apps.json: ${apps.join(', ')})`, '/app');
  for (const role of Object.keys(profile.roles)) if (!roleType.has(role)) bad(`unknown role ${role}`, `/roles/${role}`);

  // targets: parts fit their token types; channel formats need colours; one entry per name (ruling 6)
  const targets = targetsOf(profile);
  const writers = new Map<string, string>();
  for (const t of targets) {
    const type = roleType.get(t.from) ?? profile.appTokens?.find((a: any) => a.path === t.from)?.type;
    if (t.part && type && !(COMPOSITE_PARTS[type] ?? []).includes(t.part)) bad(`${t.name}: a ${type} has no part ${t.part}`, t.path);
    if (t.relative === false) {
      if (!web) bad(`${t.name}: relative is web only; no other receiver draws em or %`, t.path);
      if ((type && type !== 'dimension') || t.part) bad(`${t.name}: relative goes with a whole dimension`, t.path);
    }
    if (t.ownFonts) {
      if (!web) bad(`${t.name}: ownFonts is web only; another receiver picks one family, and the app has its own font`, t.path);
      if (!(type === 'fontFamily' || (type === 'typography' && (!t.part || t.part === 'fontFamily')))) bad(`${t.name}: ownFonts goes with font families`, t.path);
    }
    if (t.angle !== undefined && t.format !== 'linear-gradient') bad(`${t.name}: angle goes with format linear-gradient`, t.path);
    if (t.format === 'linear-gradient') { // exchange row 7: the app fixes the direction, the pack gives the stops
      if (!web) bad(`${t.name}: format linear-gradient is web only; take the parts first and last`, t.path);
      if (type !== 'gradient' || t.part) bad(`${t.name}: format linear-gradient needs a whole gradient token`, t.path);
    } else if (t.format && t.format !== 'value' && type && type !== 'color' && !(COLOUR_PARTS[type] ?? []).includes(t.part ?? '')) bad(`${t.name}: format ${t.format} needs a colour`, t.path);
    if (t.format && !['value', 'linear-gradient'].includes(t.format) && !type) bad(`${t.name}: format ${t.format} on a derived value; a derivation is written as the receiver's usual form`, t.path);
    if (t.part && t.kind === 'derive') bad(`${t.name}: part on a derived value; a derivation gives one whole value`, t.path);
    if (isDocumentTarget(t.name)) {
      const known = DOCUMENT_TARGETS.find((d) => d.id === t.name && d.receivers.includes(profile.receiver));
      if (!known) bad(`${t.name}: not a document target of the ${profile.receiver} receiver (known: ${DOCUMENT_TARGETS.map((d) => `${d.id} on ${d.receivers.join(', ')}`).join('; ')})`, t.path);
      else if (type && type !== known.type) bad(`${t.name} takes one ${known.type}, not a ${type}`, t.path);
    } else if (web && !t.name.startsWith('--')) bad(`${t.name}: a web target is a CSS custom property (--name)`, t.path);
    if (writers.has(t.name)) bad(`${t.name} is written by both ${writers.get(t.name)} and ${t.path}; one entry per target`, t.path);
    else writers.set(t.name, t.path);
  }
  const prefix = profile.targetPrefix ?? '--ice-';
  for (const [alias, to] of Object.entries<string>(profile.aliases ?? {})) {
    const role = to.startsWith(prefix) ? to.slice(prefix.length) : null;
    if (!web) bad('`aliases` are web only', `/aliases/${alias}`);
    else if (!role || !roles.roles.some((r) => r.id.replace(/\./g, '-') === role)) bad(`alias ${alias} points at ${to}, which is not a role's ${prefix} name`, `/aliases/${alias}`);
  }

  // ids: app tokens, fallbacks, derivations, slots, sounds, options, presets, families
  (profile.appTokens ?? []).forEach((a: any, j: number) => {
    if (!own(a.path)) bad(`app token ${a.path} is outside app.${app}.`, `/appTokens/${j}/path`);
    for (const r of rolesIn(a.fallback)) if (!roleType.has(r)) bad(`unknown role ${r} in ${a.path}'s fallback`, `/appTokens/${j}/fallback`);
    if (a.fallback && 'value' in a.fallback && !valueOf(a.fallback.value, a.type)) bad(`${a.path}'s fallback value isn't a ${a.type}`, `/appTokens/${j}/fallback/value`);
  });
  (profile.derive ?? []).forEach((d: any, j: number) => {
    if ('value' in d.from && !['color', 'dimension', 'number'].some((t) => valueOf(d.from.value, t))) bad(`derive ${j}'s value is no colour, dimension or number`, `/derive/${j}/from/value`);
    for (const r of rolesIn(d.from)) if (!roleType.has(r)) bad(`unknown role ${r} in derive ${j}`, `/derive/${j}/from`);
  });
  const writes = new Set(targets.map((t) => t.name)), stood = new Set<string>();
  (profile.appComputed ?? []).forEach((c: any, j: number) => { // exchange row 15
    const at = `/appComputed/${j}`;
    if (c.when === 'user-override') {
      if (!writes.has(c.name)) bad(`${c.name} is worked out only while the user overrides ${c.from.join(' or ')}, so an entry must write it for the rest of the time`, `${at}/name`);
      if (c.role !== undefined) bad(`${c.name} is a target, so it stands in for no role`, `${at}/role`);
    } else if (writes.has(c.name)) bad(`${c.name} is worked out by the app, so no entry may write it (or say when: user-override)`, `${at}/name`);
    for (const r of c.from) if (roleType.get(r) !== 'color') bad(`${c.name}: ${r} is not a colour role`, `${at}/from`);
    if (c.role === undefined) return;
    if (roleType.get(c.role) !== 'color') bad(`${c.name}: ${c.role} is not a colour role`, `${at}/role`);
    if (c.from.includes(c.role)) bad(`${c.name} can't be worked out from the role it stands in for (${c.role})`, `${at}/from`);
    if ((profile.roles[c.role] ?? []).length) bad(`${c.role} has targets, so ${c.name} doesn't stand in for it`, `${at}/role`);
    if (stood.has(c.role)) bad(`${c.role} is stood in for twice`, `${at}/role`);
    stood.add(c.role);
  });
  for (const s of profile.slots ?? []) if (!SLOTS.has(s) && !own(s)) bad(`unknown slot ${s}`, '/slots');
  for (const s of profile.soundEvents ?? []) if (!SOUNDS.has(s) && !own(s)) bad(`unknown sound event ${s}`, '/soundEvents');
  for (const s of profile.neutralArt ?? []) {
    if (!(profile.slots ?? []).includes(s)) bad(`neutral art for ${s}, which is not in slots`, '/neutralArt');
    if (s.startsWith('brand.')) bad(`${s} can't have neutral art: the app's logo${s.startsWith('brand.icon') ? ' and icon' : ''} always stays unless the pack supplies one`, '/neutralArt');
  }
  for (const o of Object.keys(profile.options ?? {})) if (!OPTIONS.has(o) && !own(o)) bad(`unknown option ${o}`, `/options/${o}`);
  for (const p of profile.layoutPresets ?? []) if (!PRESETS.has(p.id) && !own(p.id)) bad(`unknown layout preset ${p.id}`, '/layoutPresets');
  for (const f of Object.keys(profile.capabilities)) if (!FAMILIES.has(f)) bad(`unknown capability family ${f}`, `/capabilities/${f}`);

  // contexts (G4, G5)
  for (const [m, c] of Object.entries<any>(profile.contexts ?? {})) {
    const at = `/contexts/${m}`;
    if (!modifierOk(m)) bad(`unknown modifier ${m}`, at);
    if (c.source === 'fixed') contextOk(m, c.value, `${at}/value`);
    if (c.source === 'fixed' && m === 'motion' && c.value !== 'reduced') bad(`motion can only be fixed at reduced, not ${c.value}: every app follows the user's reduced-motion setting (R6)`, `${at}/value`);
    if (c.source === 'platform') {
      const setting = PLATFORM_SETTINGS.find((s) => s.id === c.platform);
      if (!setting) bad(`unknown platform setting ${c.platform} (known: ${PLATFORM_SETTINGS.map((s) => s.id).join(', ')})`, `${at}/platform`);
      else if (setting.modifier !== m) bad(`platform setting ${c.platform} selects ${setting.modifier}, not ${m}`, `${at}/platform`);
    }
    if (c.values && !web) bad(`contexts.${m}.values are web only`, `${at}/values`);
    if (c.values && !['app', 'platform'].includes(c.source)) bad(`contexts.${m}.values need source app or platform`, `${at}/values`);
    if (web && ['app', 'platform'].includes(c.source) && !c.values) bad(`contexts.${m}: a web profile gives each context a condition or media query in values, or nothing can select it`, at);
    const seen = new Map<string, string>();
    for (const [v, cond] of Object.entries<any>(c.values ?? {})) {
      contextOk(m, v, `${at}/values/${v}`);
      if (!cond.condition && !cond.media) bad(`contexts.${m}.values.${v} needs a condition or a media query`, `${at}/values/${v}`);
      const key = `${cond.condition ?? ''}|${cond.media ?? ''}`;
      if (seen.has(key)) bad(`contexts.${m}.values.${v} is selected exactly like ${seen.get(key)}`, `${at}/values/${v}`);
      seen.set(key, v);
    }
  }

  // web scopes: each tells apart the values of every modifier the profile selects on the page (ruling 7)
  if (profile.web && !web) bad('`web` is for web profiles only', '/web');
  if (profile.readsPrefix && !web) bad('`readsPrefix` is for web profiles only', '/readsPrefix');
  const mediaKey = (m: any) => [m ?? []].flat().slice().sort().join('|');
  (profile.web?.scopes ?? []).forEach((scope: any, i: number) => {
    const at = `/web/scopes/${i}`;
    const t: string = typeof scope === 'string' ? scope : scope.template;
    const follows: string[] | null = typeof scope === 'string' ? null : scope.for;
    if (!/^:root(?![\w-])/.test(t)) bad(`web scope ${t} must start with :root: the receiver marks the active contexts on the root element`, at);
    if (t.split('&').length > 2) bad(`web scope ${t} has more than one &: the app shows its contexts on one element`, at);
    const names = (t.match(/\{([a-z.0-9-]+)\}/g) ?? []).map((x: string) => x.slice(1, -1));
    if (!t.includes('&') && !names.length) bad(`web scope ${t} has neither & nor a {modifier} placeholder, so every variant would land on it`, at);
    for (const m of names) {
      if (!modifierOk(m)) bad(`web scope ${t} names unknown modifier {${m}}`, at);
      else if (!profile.contexts?.[m]?.values && profile.contexts?.[m]?.source !== 'fixed') bad(`web scope ${t} uses {${m}}, but contexts.${m} lists no values (or fixed value) to expand it to`, at);
    }
    for (const m of names) for (const v of Object.keys(profile.contexts?.[m]?.values ?? {})) if (/^\d/.test(v) && new RegExp(`[.#]-?\\{${m.replaceAll('.', '\\.')}\\}`).test(t)) bad(`web scope ${t} would start a CSS name with the digit of ${m}'s ${v}`, at);
    for (const m of follows ?? []) if (!modifierOk(m)) bad(`web scope ${t} follows unknown modifier ${m}`, at);
    for (const [m, c] of Object.entries<any>(profile.contexts ?? {})) {
      if (!c.values || (follows && !follows.includes(m))) continue;
      const vals = Object.values<any>(c.values);
      const byMedia = vals.every((x) => x.media) && new Set(vals.map((x) => mediaKey(x.media))).size === vals.length;
      const byCondition = t.includes('&') && vals.every((x) => x.condition || x.media);
      if (!byMedia && !byCondition && !names.includes(m)) bad(`web scope ${t} can't tell ${m}'s contexts apart: two variants would land on one selector`, at);
    }
  });

  // pins, kept values, fixed pairs, partial regions
  const written = new Set(targets.map((t) => t.name));
  (profile.pins ?? []).forEach((p: any, i: number) => {
    if (!p.screen && !p.selector) bad('a pin needs a screen or a selector', `/pins/${i}`);
    if (web && !p.selector) bad('a web pin needs a selector: a screen id alone is nothing the page can select', `/pins/${i}`);
    if (p.screen && !(profile.screens ?? []).includes(p.screen)) bad(`pin names screen ${p.screen}, which is not in screens`, `/pins/${i}/screen`);
    if (p.selector && !web) bad('a pin selector is web only', `/pins/${i}/selector`);
    for (const t of p.targets ?? []) if (!written.has(t)) bad(`pin target ${t} is not a target the profile writes`, `/pins/${i}/targets`);
    for (const [t, token] of Object.entries<string>(p.values ?? {})) { // exchange row 17
      const at = `/pins/${i}/values/${t}`, writer = targets.find((x) => x.name === t), declared = profile.appTokens?.find((a: any) => a.path === token);
      if (!(p.targets ?? []).includes(t)) bad(`pin value for ${t}, which is not in the pin's targets`, at);
      if (!declared) bad(`pin value ${token} is not in appTokens`, at);
      const type = writer && (writer.kind === 'derive' ? 'color' : writer.kind === 'alias' ? roleType.get(roles.roles.find((r) => `${prefix}${r.id.replace(/\./g, '-')}` === profile.aliases[t])?.id ?? '') : roleType.get(writer.from) ?? profile.appTokens?.find((a: any) => a.path === writer.from)?.type);
      if (declared && type && declared.type !== type) bad(`${t} takes a ${type}, not the ${declared.type} ${token}`, at);
    }
    for (const [m, c] of Object.entries<string>(p.contexts)) {
      contextOk(m, c, `/pins/${i}/contexts/${m}`);
      if (m === 'motion' && c !== 'reduced') bad(`a pin can only fix motion at reduced, not ${c}: every screen follows the user's reduced-motion setting (R6)`, `/pins/${i}/contexts/motion`);
    }
  });
  for (const [m, list] of Object.entries<string[]>(profile.keepAppValues ?? {})) {
    if (!modifierOk(m)) bad(`unknown modifier ${m}`, `/keepAppValues/${m}`);
    for (const t of list) if (!written.has(t)) bad(`kept value ${t} is not a target the profile writes`, `/keepAppValues/${m}`);
  }
  (profile.fixedPairs ?? []).forEach((p: any, i: number) => {
    if (roleType.get(p.role) !== 'color') bad(`fixed pair role ${p.role} is not a colour role`, `/fixedPairs/${i}/role`);
    if (p.screen && !(profile.pins ?? []).some((x: any) => x.screen === p.screen)) bad(`fixed pair names screen ${p.screen}, which no pin covers`, `/fixedPairs/${i}/screen`);
    if (p.target && !p.screen) bad(`fixed pair target ${p.target} needs a screen`, `/fixedPairs/${i}/target`);
    if (p.target && !targets.some((t) => t.name === p.target && t.from === p.role)) bad(`fixed pair target ${p.target} is not a target of ${p.role}`, `/fixedPairs/${i}/target`);
    if (p.against.length === 9) bad(`alpha isn't supported in \`against\` (${p.against}): give the opaque colour the app's translucent one makes on its usual background`, `/fixedPairs/${i}/against`);
    for (const [m, c] of Object.entries<string>(p.when ?? {})) contextOk(m, c, `/fixedPairs/${i}/when/${m}`);
  });
  (profile.partial ?? []).forEach((p: any, i: number) => {
    if (p.when?.layout && !PRESETS.has(p.when.layout) && !own(p.when.layout)) bad(`partial: unknown layout preset ${p.when.layout}`, `/partial/${i}/when/layout`);
    for (const o of Object.keys(p.when?.option ?? {})) if (!OPTIONS.has(o) && !own(o)) bad(`partial: unknown option ${o}`, `/partial/${i}/when/option`);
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

/** `icetheme profile-check`: the profile is valid and every target it writes, aliases included, is a name the app has (document targets are the browser's, not the app's). */
export function profileCheck(profile: any, catalog: Set<string>): ProfileProblem[] {
  const out = validateProfile(profile);
  if (out.some((p) => p.rule === 'schema' && !p.path)) return out; // the schema failed; targets can't be read
  for (const t of targetsOf(profile)) if (!isDocumentTarget(t.name) && !catalog.has(t.name)) out.push({ rule: 'target', message: `${t.name} (from ${t.from}) is not in the app's catalog`, path: t.path });
  return out;
}
