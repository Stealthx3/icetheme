// SPDX-License-Identifier: MIT
// The IceRom converter (theme thread): an IceRom theme (a romm-themeable pack, or IceRom's stock look)
// → an IceTheme pack, driven by IceRom's app profile. The profile says where each role and app token
// lands among IceRom's variables; the converter reads it backwards. For every target it takes the value
// IceRom would show in each scheme (the pack's, else IceRom's own), so a converted theme writes exactly
// what the original did. What it can't carry over it reports instead of approximating.
import { parseAs, parseDimension, parseFontFamily, parseGradient, parseNumber, sameValue } from './css.ts';

export type Scheme = 'dark' | 'light';
export const SCHEMES: Scheme[] = ['dark', 'light'];

/** A romm-themeable pack (theme.json and the files it names), or IceRom's stock look. */
export interface IceRomTheme {
  id: string; name: string; version?: string; author?: string; description?: string; tags?: string[];
  tokens?: Partial<Record<'common' | Scheme | 'input-key' | 'input-pad', Record<string, string>>>;
  vuetify?: Partial<Record<Scheme, Record<string, string>>>;
  covers?: { colors?: Record<string, string>; missing?: string[]; unmatched?: string[] };
  assets?: Record<string, string>;     // stock URL → file in the theme
  rootFiles?: Record<string, string>;
  fonts?: { family: string; src: string; weight?: number | string; style?: string }[];
  pwa?: { themeColor?: string };
  extraCss?: string;
}

/** IceRom's own values at the pinned commit: the token catalog, the Vuetify themes (with the text colours Vuetify adds) and the browser bar. */
export interface IceRomStock {
  ref: string;
  catalog: { name: string; group: string; defaults: Record<string, string> }[];
  vuetify: Record<Scheme, Record<string, string>>;
  themeColor: string;
}

export interface Target { name: string; part?: string; format?: string; angle?: number }
export interface Expected { target: Target; type: string; path: string; values: Record<Scheme, string | null> }
/** Something IceRom shows that the format can't carry yet: until it can, IceRom's own shows instead. */
export interface PendingItem { what: string; value: string; why: string }
export interface ConvertResult {
  files: Map<string, string | Buffer>;
  /** What IceRom draws for every target the profile writes, per scheme (null: the receiver leaves it alone). */
  expected: Expected[];
  problems: string[];
  notes: string[];
  pending: PendingItem[];
  /** What IceRom draws on a pinned screen for the targets the pin gives an app token, per scheme. */
  pinned: Expected[];
  /** Focus-ring widths per input mode, when the theme sets them: what IceRom draws, per context. */
  inputs?: Record<string, string>;
}

const targetOf = (t: any): Target => (typeof t === 'string' ? { name: t } : t);

/** Stock URLs and the slots they become. */
export const ASSET_SLOTS: Record<string, string> = {
  '/assets/logotipo.svg': 'brand.logo', '/assets/logotipo.png': 'brand.logo',
  '/assets/isotipo.svg': 'brand.mark', '/assets/isotipo.png': 'brand.mark',
  '/assets/logos/romm_logo_xbox_one_circle_grayscale.svg': 'app.icerom.loading-logo',
  '/assets/auth_background.svg': 'background.signin',
  '/favicon.svg': 'brand.icon', '/apple-touch-icon.png': 'brand.icon.touch',
  '/assets/auth_background_static.svg': 'background.signin.still', '/assets/auth_background_static.png': 'background.signin.still',
};

/** The licence text and notice a pack ships (manifest `licenseFiles`), with what else the pack's files need. */
export const LICENSE_TEXT = 'assets/license.txt', NOTICE = 'assets/notice.txt';
export const licenseLine = (license: string, text: unknown) => `Licence: ${license}${text ? ' (full text in license.txt, beside this file)' : ''}`;

/** Where a theme comes from and under what licence: never guessed, since an app's themes and art may differ. */
export interface ConvertOptions {
  license: string;                     // SPDX expression for the converted pack
  licenseText?: Buffer;                // written as assets/license.txt
  source: { app: string; repository: string; ref: string; credit?: string };
}

export function convertIceRom(theme: IceRomTheme, stock: IceRomStock, profile: any, readFile: (rel: string) => Buffer, opts: ConvertOptions): ConvertResult {
  const problems: string[] = [], notes: string[] = [];
  const files = new Map<string, string | Buffer>();
  const pending: PendingItem[] = [];
  if (!opts?.license) throw new Error('a licence for the converted pack is required (--license)');
  const copied: [string, string][] = []; // pack file ← source file
  const copy = (out: string, rel: string) => { files.set(out, readFile(rel)); copied.push([out, rel]); };
  const catalog = new Map(stock.catalog.map((t) => [t.name, t]));
  // How strong the classic screens' secondary text is, where a theme's own CSS sets it for a mode. It becomes a token as
  // well, so the text keeps its strength where the sheet isn't used. Vuetify's own is 0.7 (dark) and 0.6 (light).
  const ownCss = theme.extraCss ? readFile(theme.extraCss).toString('utf8').replace(/\/\*[\s\S]*?\*\//g, '') : '';
  const emphasis = (s: Scheme) => new RegExp(`\\.v-theme--${s}\\s*\\{[^{}]*--v-medium-emphasis-opacity:\\s*([\\d.]+)`).exec(ownCss)?.[1];
  const medium: Partial<Record<Scheme, string>> = emphasis('dark') || emphasis('light') ? { dark: emphasis('dark') ?? '0.7', light: emphasis('light') ?? '0.6' } : {};
  /** What IceRom shows for a variable in a scheme: the theme's scheme value, its common value, then IceRom's own. */
  const eff = (name: string, scheme: Scheme): string | null => {
    const t = theme.tokens ?? {};
    if (name.startsWith('--v-theme-')) { const k = name.slice(10); return theme.vuetify?.[scheme]?.[k] ?? stock.vuetify[scheme][k] ?? null; }
    if (name.startsWith('--themeable-cover-')) return theme.covers?.colors?.[name.slice(18)] ?? null;
    if (name === 'meta:theme-color') return theme.pwa?.themeColor ?? stock.themeColor;
    if (name === '--v-medium-emphasis-opacity') return medium[scheme] ?? null;
    const d = catalog.get(name)?.defaults ?? {};
    return t[scheme]?.[name] ?? t.common?.[name] ?? d[scheme] ?? d.common ?? null;
  };

  // ---- each role and app token: its value per scheme, read from its targets ----
  type Entry = { path: string; type: string; targets: Target[]; hasFallback: boolean };
  const entries: Entry[] = [
    ...Object.entries<any>(profile.roles ?? {}).map(([path, ts]) => ({ path, type: roleType(path), targets: ts.map(targetOf), hasFallback: true })),
    ...(profile.appTokens ?? []).map((a: any) => ({ path: a.path, type: a.type, targets: (a.targets ?? []).map(targetOf), hasFallback: a.fallback !== undefined })),
  ];
  const values = new Map<string, Record<Scheme, unknown>>(); // path → DTCG value per scheme
  const expected: Expected[] = [], pinned: Expected[] = [];
  // a pin's app token has no target of its own: it holds what IceRom draws there in each scheme (exchange row 17)
  const pinTokens = new Set<string>();
  for (const pin of profile.pins ?? []) for (const [name, path] of Object.entries<string>(pin.values ?? {})) {
    const e = entries.find((x) => x.path === path);
    const css = { dark: eff(name, 'dark'), light: eff(name, 'light') };
    const v = { dark: css.dark && e ? parseAs(e.type, css.dark) : null, light: css.light && e ? parseAs(e.type, css.light) : null };
    if (!e || v.dark === null || v.light === null) { problems.push(`${path}: no value for ${name} on the pinned screen`); continue; }
    pinTokens.add(path); values.set(path, v); pinned.push({ target: { name }, type: e.type, path, values: css });
  }
  for (const e of entries) {
    if (pinTokens.has(e.path)) continue;
    const per: Partial<Record<Scheme, unknown>> = {};
    for (const scheme of SCHEMES) {
      let chosen: unknown;
      for (const t of e.targets) {
        const css = eff(t.name, scheme);
        expected.push({ target: t, type: e.type, path: e.path, values: { dark: eff(t.name, 'dark'), light: eff(t.name, 'light') } });
        if (css === null) continue;
        const v = parsePart(e.type, t, css);
        if (v === null) { problems.push(`${t.name} = ${css} (${scheme}) cannot be written as a ${t.part ? `${e.type} ${t.part}` : e.type}`); continue; }
        if (chosen === undefined) chosen = v;
        else if (!sameValue(chosen, v)) problems.push(`${e.path}: its targets disagree in ${scheme} (${e.targets.map((x) => x.name).join(', ')}); give ${t.name} its own app token`);
      }
      if (chosen !== undefined) per[scheme] = chosen;
    }
    if (per.dark === undefined && per.light === undefined) {
      if (!e.hasFallback) continue; // IceRom keeps its own value; the receiver writes nothing
      problems.push(`${e.path}: IceRom has no value for it and the theme sets none`);
      continue;
    }
    if (per.dark === undefined || per.light === undefined) { problems.push(`${e.path}: a value in one scheme only`); continue; }
    values.set(e.path, per as Record<Scheme, unknown>);
  }
  // keep one expectation per target
  const seen = new Set<string>();
  const exp = expected.filter((x) => (seen.has(x.target.name) ? false : (seen.add(x.target.name), true)));

  // ---- composite roles: only the parts IceRom reads come from IceRom; the rest are IceRom's matching tokens ----
  const weight = (n: string) => parseNumber(eff(`--r-font-weight-${n}`, 'dark') ?? '') ?? 400;
  const line = (n: string) => parseNumber(eff(`--r-line-height-${n}`, 'dark') ?? '') ?? 1.4;
  const typeRest: Record<string, any> = {
    'type.display': { fontFamily: '{font.display}', fontWeight: weight('bold'), lineHeight: line('tight') },
    'type.title': { fontFamily: '{font.display}', fontWeight: weight('semibold'), lineHeight: line('normal') },
    'type.body': { fontFamily: '{font.body}', fontWeight: weight('regular'), lineHeight: line('normal') },
    'type.label': { fontFamily: '{font.body}', fontWeight: weight('medium'), lineHeight: line('normal') },
  };
  const finish = (path: string, type: string, v: any): unknown => {
    if (type === 'typography') return { ...typeRest[path], letterSpacing: { value: 0, unit: 'px' }, ...v };
    if (type === 'shadow' && Array.isArray(v) && v.length === 1) return v[0];
    return v;
  };

  // ---- token files: what both schemes share goes in base, the rest in dark and light ----
  const base: Record<string, { type: string; value: unknown }> = {}, dark: typeof base = {}, light: typeof base = {};
  for (const [path, per] of values) {
    const type = entries.find((e) => e.path === path)!.type;
    const d = finish(path, type, per.dark), l = finish(path, type, per.light);
    if (sameValue(d, l)) base[path] = { type, value: d };
    else { dark[path] = { type, value: d }; light[path] = { type, value: l }; }
  }

  // ---- what isn't tokens ----
  const slots: Record<string, string | string[]> = {};
  // the other icons are sizes of these two, which the receiver makes itself
  const icons = Object.entries(theme.rootFiles ?? {}).filter(([url]) => ASSET_SLOTS[url]);
  if (theme.rootFiles && icons.length !== 2) problems.push('rootFiles: /favicon.svg and /apple-touch-icon.png are both needed for the pack\'s icons');
  for (const [url, rel] of [...Object.entries(theme.assets ?? {}), ...icons]) {
    const slot = ASSET_SLOTS[url];
    if (!slot) { problems.push(`asset ${url} has no IceTheme slot yet`); continue; }
    if (slots[slot]) { notes.push(`${url}: ${slot} already has ${slots[slot]}; kept the first`); continue; }
    const out = `assets/${slot.replace(/\./g, '-')}${rel.slice(rel.lastIndexOf('.')).toLowerCase()}`;
    copy(out, rel);
    slots[slot] = out;
  }
  for (const kind of ['missing', 'unmatched'] as const) {
    const list = theme.covers?.[kind];
    if (!list?.length) continue;
    slots[`cover.${kind}`] = list.map((rel, i) => { const out = `assets/cover-${kind}-${i + 1}${rel.slice(rel.lastIndexOf('.')).toLowerCase()}`; copy(out, rel); return out; });
  }
  if (theme.fonts?.length) problems.push('fonts: not converted yet (the next theme that ships one adds it)');
  let extensions: Record<string, string[]> | undefined;
  if (theme.extraCss) {
    copy('extensions/web/extra.css', theme.extraCss);
    extensions = { web: ['extensions/web/extra.css'] };
    notes.push(`extraCss: the pack carries the theme's raw CSS as extensions/web/extra.css; review it. If it holds an animation (@keyframes, or an animation property that does more than end one), the sheet then waits for a person's yes to \`motion\`. IceRom puts the file inside a rule of its own, where @keyframes do nothing; here they work. Write animations as data in a transition token instead (docs/spec/guide.md)`);
  }
  // ---- input modes: IceRom widens its focus ring for keyboard and gamepad; a theme may set its own widths ----
  const FOCUS = '--r-focus-ring-width', focusRole = 'size.focus.width';
  const inputs: Record<string, Record<string, { type: string; value: unknown }>> = {};
  let widths: Record<string, string> | undefined;
  for (const scope of ['input-key', 'input-pad'] as const) for (const name of Object.keys(theme.tokens?.[scope] ?? {})) if (name !== FOCUS) problems.push(`${scope} ${name}: only the focus ring's width varies by input so far`);
  if (theme.tokens?.['input-key']?.[FOCUS] || theme.tokens?.['input-pad']?.[FOCUS]) {
    // a theme's common value outranks IceRom's own keyboard and gamepad values (compilePack's selectors)
    const of = (scope: string) => theme.tokens?.[scope as 'input-key']?.[FOCUS] ?? theme.tokens?.common?.[FOCUS] ?? catalog.get(FOCUS)?.defaults[scope] ?? '';
    widths = { pointer: eff(FOCUS, 'dark')!, keyboard: of('input-key'), gamepad: of('input-pad') };
    for (const [ctx, css] of Object.entries(widths)) { const v = parseDimension(css); if (!v) problems.push(`${FOCUS} (${ctx}) = ${css} is not a size`); else inputs[ctx] = { [focusRole]: { type: 'dimension', value: v } }; }
    delete base[focusRole];
  }
  const mapped = new Set(entries.flatMap((e) => e.targets.map((t) => t.name)));
  for (const scope of ['common', 'dark', 'light'] as const) for (const name of Object.keys(theme.tokens?.[scope] ?? {})) if (!mapped.has(name)) problems.push(`${name} (${scope}): not in IceRom's profile`);
  for (const scheme of SCHEMES) for (const name of Object.keys(theme.vuetify?.[scheme] ?? {})) if (!mapped.has(`--v-theme-${name}`)) problems.push(`vuetify.${scheme}.${name}: not in IceRom's profile`);

  // ---- the pack ----
  const tree = (m: typeof base) => toTree(m);
  files.set('tokens/base.tokens.json', json(tree(base)));
  files.set('tokens/dark.tokens.json', json(tree(dark)));
  files.set('tokens/light.tokens.json', json(tree(light)));
  for (const [ctx, m] of Object.entries(inputs)) files.set(`tokens/input-${ctx}.tokens.json`, json(tree(m)));
  files.set('pack.resolver.json', json({
    version: '2025.10', name: theme.name,
    sets: { base: { sources: [{ $ref: 'tokens/base.tokens.json' }] } },
    modifiers: { scheme: { contexts: { dark: [{ $ref: 'tokens/dark.tokens.json' }], light: [{ $ref: 'tokens/light.tokens.json' }] }, default: 'dark' },
      ...(widths ? { input: { contexts: Object.fromEntries(Object.keys(inputs).map((c) => [c, [{ $ref: `tokens/input-${c}.tokens.json` }]])), default: 'pointer' } } : {}) },
    resolutionOrder: [{ $ref: '#/sets/base' }, { $ref: '#/modifiers/scheme' }, ...(widths ? [{ $ref: '#/modifiers/input' }] : [])],
  }));
  const manifest: Record<string, unknown> = {
    $schema: '../../spec/schema/theme.schema.json', spec: '0.2.0', id: theme.id, name: theme.name, version: semver(theme.version),
    ...(theme.description ? { description: theme.description.slice(0, 500) } : {}),
    author: { name: theme.author ?? 'IceRom' }, license: opts.license,
    ...(opts.licenseText || copied.length ? { licenseFiles: [...(opts.licenseText ? [LICENSE_TEXT] : []), ...(copied.length ? [NOTICE] : [])] } : {}),
    ...(theme.tags?.length ? { tags: theme.tags.filter((t) => /^[a-z0-9-]{1,32}$/.test(t)).slice(0, 16) } : {}),
    targets: { receivers: ['web'], apps: ['icerom'] },
    resolver: 'pack.resolver.json',
    ...(Object.keys(slots).length ? { slots } : {}),
    ...(extensions ? { extensions } : {}),
    preview: { layout: 'preview/layout.svg' },
  };
  files.set('theme.json', json(manifest));
  if (opts.licenseText) files.set(LICENSE_TEXT, opts.licenseText);
  if (copied.length) {
    const { app, repository, ref, credit } = opts.source;
    files.set(NOTICE, [
      `${theme.name} (${theme.id}): files copied from ${app}`,
      '',
      `Source: ${repository}, commit ${ref}`,
      licenseLine(opts.license, opts.licenseText),
      ...(credit ? ['', credit] : []),
      '',
      'Files:',
      ...copied.map(([out, rel]) => `  ${out}  <-  ${rel}`),
      '',
    ].join('\n'));
  }
  return { files, expected: exp, pinned, problems, notes, pending, ...(widths ? { inputs: widths } : {}) };
}

export const json = (v: unknown) => `${JSON.stringify(v, null, 2)}\n`;
export const semver = (v?: string) => (v && /^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(v) ? v : v && /^\d+\.\d+$/.test(v) ? `${v}.0` : '1.0.0');

const ROLE_TYPES: [RegExp, string][] = [[/^color\./, 'color'], [/^(radius|size)\./, 'dimension'], [/^opacity\./, 'number'], [/^font\./, 'fontFamily'], [/^type\./, 'typography'], [/^shadow\./, 'shadow'], [/^motion\.duration\./, 'duration'], [/^motion\.easing\./, 'cubicBezier']];
export const roleType = (id: string) => ROLE_TYPES.find(([re]) => re.test(id))?.[1] ?? 'color';

/** One target's CSS as the DTCG value (or the part of a composite) it carries. */
export function parsePart(type: string, t: Target, css: string): unknown {
  if (t.part) {
    if (type === 'typography') {
      if (t.part === 'fontSize' || t.part === 'letterSpacing') { const d = parseDimension(css); return d ? { [t.part]: d } : null; }
      if (t.part === 'fontFamily') { const f = parseFontFamily(css); return f ? { fontFamily: f } : null; }
      if (t.part === 'fontWeight' || t.part === 'lineHeight') { const n = parseNumber(css); return n === null ? null : { [t.part]: n }; }
    }
    return null;
  }
  if (type === 'gradient') { const g = parseGradient(css); return g && g.angle === (t.angle ?? 180) ? g.stops : null; } // the angle is the profile's
  if (t.format === 'rgb-channels-comma' || t.format === 'rgb-channels') return parseAs('color', css); // the theme gives hex; the receiver writes channels
  return parseAs(type, css);
}

/** Dotted paths → a DTCG tree; a path with children below it goes under `$root`. */
export function toTree(map: Record<string, { type: string; value: unknown; relative?: unknown }>): Record<string, any> {
  const paths = Object.keys(map).sort();
  const out: Record<string, any> = {};
  for (const p of paths) {
    const parts = p.split('.');
    const hasChildren = paths.some((q) => q.startsWith(`${p}.`));
    let node = out;
    for (const k of parts) node = node[k] ??= {};
    const tok = { $type: map[p].type, $value: map[p].value, ...(map[p].relative ? { $extensions: { 'org.icesuite.relative': map[p].relative } } : {}) };
    if (hasChildren) node.$root = tok; else Object.assign(node, tok);
  }
  return out;
}
