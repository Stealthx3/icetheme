// SPDX-License-Identifier: MIT
// The IceFin Player converter (theme thread): one of IceFin's themes → an IceTheme pack, driven by IceFin's
// app profile. The theme's screens stay IceFin's code, chosen by the pack's layout `app.icefin.layout.<id>`
// (G1, option (a)); the pack carries its colours per scheme, its sounds and its music. IceFin's own colours
// are the theme without a scheme, which is the pack's default. A value the format can't hold exactly is never
// approximated silently: it is listed in `pending`, and left to IceFin's own theme wherever that is possible.
import { parseAs, parseRelative, sameValue, type Dimension } from './css.ts';
import { json, LICENSE_TEXT, licenseLine, NOTICE, parsePart, roleType, semver, toTree, type Expected, type Scheme, type Target } from './icerom.ts';

export interface IceFinTheme {
  manifest: { id: string; name: string; version?: string; description?: string; sounds?: Record<string, string>; music?: { startup?: string; ambient?: string; jingles?: Record<string, string> }; schemes?: Record<string, { tokens?: any }> };
  tokens: any;                          // tokens.json
  extra?: Record<string, string>;       // colours the mapping patch adds: token name → #rrggbb
}
export interface IceFinOptions {
  license: string; licenseText?: Buffer;
  source: { repository: string; ref: string; path: string; credit: string };
  recipe: (rel: string) => string;      // what makes a generated asset, for the notice
}
export interface Pending { target: string; value: string; why: string; now: string }
export interface IceFinResult { files: Map<string, string | Buffer>; expected: Expected[]; pending: Pending[]; problems: string[] }

const REF = /\{([A-Za-z][A-Za-z0-9]*(?:\.[A-Za-z][A-Za-z0-9]*)*)\}/g;
const kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);

/** IceFin's flatten (Tokens.cpp): dotted names, `$` keys skipped, `$value` read. */
export function flattenTokens(o: any, prefix = '', out: Record<string, string> = {}): Record<string, string> {
  for (const [k, v0] of Object.entries<any>(o ?? {})) {
    if (k.startsWith('$')) continue;
    const v = v0 && typeof v0 === 'object' && '$value' in v0 ? v0.$value : v0;
    if (v && typeof v === 'object') flattenTokens(v, `${prefix}${k}.`, out); else out[prefix + k] = String(v);
  }
  return out;
}

/** One scheme's tokens as IceFin resolves them: base, then the scheme's own, then references (and channel expressions). */
export function resolveTheme(theme: IceFinTheme, scheme: string | null): Record<string, string> {
  const raw = { ...flattenTokens(theme.tokens), ...Object.fromEntries(Object.entries(theme.extra ?? {}).map(([k, v]) => [`color.${k}`, v])), ...(scheme ? flattenTokens(theme.manifest.schemes?.[scheme]?.tokens) : {}) };
  const get = (name: string, trail: string[]): string => {
    if (trail.includes(name)) throw new Error(`reference cycle: ${[...trail, name].join(' → ')}`);
    if (!(name in raw)) throw new Error(`unknown reference {${name}}`);
    return raw[name].replace(REF, (_, r) => get(r, [...trail, name]));
  };
  const out = Object.fromEntries(Object.keys(raw).map((k) => [k, get(k, [])]));
  const rgb = (css: string) => { const c = parseAs('color', css) as any; return c ? c.components.map((x: number) => Math.round(x * 255)).join(', ') : null; };
  for (const [k, v] of Object.entries(out)) { // `rgb(var(--icefin-color-surface-channel) / 0.94)`: the scheme's own surface at 94%
    const m = /^rgb\(var\(--icefin-color-([A-Za-z0-9]+)-channel\) \/ ([\d.]+)\)$/.exec(v), c = m && out[`color.${m[1]}`] ? rgb(out[`color.${m[1]}`]) : null;
    if (m && c) out[k] = `rgba(${c}, ${m[2]})`;
  }
  return out;
}

/** What a receiver that draws no relative length shows instead: em as rem, and a radius in % as fully round. */
export const standIn = (css: string): Dimension => { const r = parseRelative(css)!; return r.unit === 'em' ? { value: r.value, unit: 'rem' } : { value: 9999, unit: 'px' }; };

export function convertIceFin(theme: IceFinTheme, profile: any, read: (rel: string) => Buffer, opts: IceFinOptions): IceFinResult {
  if (!opts?.license) throw new Error('a licence for the converted pack is required (--license)');
  const problems: string[] = [], pending: Pending[] = [], expected: Expected[] = [];
  const files = new Map<string, string | Buffer>();
  const { manifest: m } = theme;
  const extraSchemes = Object.keys(m.schemes ?? {}).filter((s) => s !== 'dark');
  if (extraSchemes.length) problems.push(`schemes ${extraSchemes.join(', ')} are not converted yet`);
  const maps: Record<Scheme, Record<string, string>> = { light: resolveTheme(theme, null), dark: resolveTheme(theme, m.schemes?.dark ? 'dark' : null) };

  const entries = [
    ...Object.entries<any>(profile.roles ?? {}).filter(([, t]) => t.length).map(([path, targets]) => ({ path, type: roleType(path), targets, role: true, fallback: true })),
    ...(profile.appTokens ?? []).map((a: any) => ({ path: a.path, type: a.type, targets: a.targets ?? [], role: false, fallback: a.fallback !== undefined })),
  ];
  const nameOf = (t: Target) => t.name.replace(/^--icefin-/, '').replace(/-channel$/, '').replace('-', '.');
  const base: Record<string, { type: string; value: unknown; relative?: unknown }> = {}, light: typeof base = {}, dark: typeof base = {};
  const mapped = new Set<string>();
  for (const e of entries) {
    const targets: Target[] = e.targets.filter((t: any) => typeof t === 'string' || !t.name.startsWith('meta:')).map((t: any) => (typeof t === 'string' ? { name: t } : t));
    const names = new Set(targets.map(nameOf));
    names.forEach((n) => mapped.add(n));
    if (names.size !== 1) { problems.push(`${e.path}: its targets are different IceFin tokens (${[...names].join(', ')})`); continue; }
    const css = { light: maps.light[[...names][0]] ?? null, dark: maps.dark[[...names][0]] ?? null };
    let relative: Record<Scheme, unknown> = { light: null, dark: null };
    let v: Record<Scheme, any> = { light: null, dark: null }, kept = css.light === null;
    if (css.light !== null) {
      const read = (c: string) => (e.type === 'dimension' && parseRelative(c) ? standIn(c) : parsePart(e.type, targets[0], c));
      v = { light: read(css.light), dark: read(css.dark!) };
      relative = e.type === 'dimension' ? { light: parseRelative(css.light), dark: parseRelative(css.dark!) } : relative;
      if (v.light === null || v.dark === null) {
        if (e.role || e.fallback) { problems.push(`${e.path}: ${css.light} can't be written as a ${e.type}`); continue; }
        else { pending.push({ target: targets[0].name, value: css.light.slice(0, 60), why: `a ${e.type} the format can't hold`, now: "left to IceFin's own theme, so it is unchanged" }); kept = true; }
      }
    } else if (e.role || e.fallback) { problems.push(`${e.path}: the theme sets no ${[...names][0]}, but the receiver would write one`); continue; }
    for (const t of targets) expected.push({ target: t, type: e.type, path: e.path, values: kept ? { dark: null, light: null } : css as Record<Scheme, string> });
    if (kept) continue;
    const tok = (s: Scheme) => ({ type: e.type, value: v[s], ...(relative[s] ? { relative: relative[s] } : {}) });
    if (sameValue(tok('light'), tok('dark'))) base[e.path] = tok('light');
    else { light[e.path] = tok('light'); dark[e.path] = tok('dark'); }
  }
  // palette.* only feeds the theme's own references: no stylesheet or script reads it
  for (const n of Object.keys(maps.light)) if (!mapped.has(n) && !n.startsWith('palette.')) problems.push(`${n}: not in IceFin's profile`);

  // ---- sounds and music ----
  const made: string[] = [];
  const copy = (out: string, rel: string) => { files.set(out, read(rel)); made.push(`  ${out}  <-  ${opts.source.path}/${rel}, made by ${opts.recipe(rel)}`); return out; };
  const sounds = Object.fromEntries(Object.entries(m.sounds ?? {}).map(([event, rel]) => [event, copy(`assets/${rel.toLowerCase()}`, rel)]));
  const slots: Record<string, string> = {};
  const music = { ...(m.music?.startup ? { startup: m.music.startup } : {}), ...(m.music?.jingles ?? {}) };
  if (m.music?.ambient) slots['music.ambient'] = copy(`assets/${m.music.ambient.toLowerCase()}`, m.music.ambient);
  for (const [key, rel] of Object.entries(music)) slots[`app.icefin.music.${kebab(key)}`] = copy(`assets/${rel.toLowerCase()}`, rel);
  const known = new Set<string>(profile.slots ?? []), events = new Set<string>(profile.soundEvents ?? []);
  for (const s of Object.keys(slots)) if (!known.has(s)) problems.push(`slot ${s} is not in IceFin's profile`);
  for (const s of Object.keys(sounds)) if (!events.has(s)) problems.push(`sound event ${s} is not in IceFin's profile`);

  // ---- the pack ----
  files.set('tokens/base.tokens.json', json(toTree(base)));
  files.set('tokens/light.tokens.json', json(toTree(light)));
  files.set('tokens/dark.tokens.json', json(toTree(dark)));
  files.set('pack.resolver.json', json({
    version: '2025.10', name: m.name,
    sets: { base: { sources: [{ $ref: 'tokens/base.tokens.json' }] } },
    modifiers: { scheme: { contexts: { light: [{ $ref: 'tokens/light.tokens.json' }], dark: [{ $ref: 'tokens/dark.tokens.json' }] }, default: 'light' } },
    resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/scheme' }],
  }));
  files.set('theme.json', json({
    $schema: '../../spec/schema/theme.schema.json', spec: '0.2.0-draft', id: `icefin-${m.id}`, name: m.name, version: semver(m.version),
    description: `IceFin Player's ${m.name} theme: its colours in light and dark, its sounds and its music, over IceFin's own ${m.name} screens.`,
    author: { name: 'IceFin Player' }, license: opts.license, licenseFiles: [...(opts.licenseText ? [LICENSE_TEXT] : []), NOTICE], tags: ['icefin', 'light', 'dark'],
    targets: { receivers: ['web'], apps: ['icefin'] }, resolver: 'pack.resolver.json',
    ...(Object.keys(slots).length ? { slots } : {}), ...(Object.keys(sounds).length ? { sounds } : {}),
    layout: { preset: `app.icefin.layout.${m.id}` }, preview: { layout: 'preview/layout.svg' },
  }));
  if (opts.licenseText) files.set(LICENSE_TEXT, opts.licenseText);
  files.set(NOTICE, [`${m.name} (icefin-${m.id}): from IceFin Player`, '', `Source: ${opts.source.repository}, commit ${opts.source.ref}`, licenseLine(opts.license, opts.licenseText), '', opts.source.credit, '', 'Files and the recipes that make them (paths in the source repository):', ...made, ''].join('\n'));
  return { files, expected, pending, problems };
}
