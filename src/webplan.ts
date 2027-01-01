// SPDX-License-Identifier: MIT
// The blocks a web receiver writes for a compiled pack and a web app profile, in write order (spec 0.2,
// receiver standard R4; app profiles: contexts, scopes, pins). The web receiver follows this plan; the
// compiler uses it to test the order and specificity rules before any receiver exists.
//
// Order: the base block (the pack's default, with every `fixed` context applied); then one block per variant
// the app can select, from fewer contexts that differ from the base to more, ties in the pack's modifier
// order (`modifiersOf` in compiled.ts); then pins, which fix only the modifiers they name, later pins over earlier ones; then the user's overrides,
// under every selector so far. Every block's selectors have at least the specificity of the base block's selector from
// the same scope, so the later block wins.
//
// A context is selected on the page by the profile's `condition` or `media` for it, or by the attribute
// `data-ice-context-<modifier>="<context>"` the receiver itself sets on the root: where the profile gives
// neither (a pack preferences page, reduced motion under R6, a platform setting the receiver reads in script),
// and in a scope that can't carry the page's condition. So every scope gets every variant.
import { selectableContexts, type ReceiverLike } from './fit.ts';
import { isGeneric } from './check/index.ts';
import { targetsOf, isDocumentTarget } from './profile.ts';
import { modifiersOf, tokensAt, variantAt } from './compiled.ts';
import { composite, derive, srgbColor, toSrgb, type Color } from './color.ts';

export interface Block {
  kind: 'base' | 'variant' | 'user' | 'pin';
  key: string;                // the variant whose values the block holds ('' for the user's overrides)
  selectors: string[];
  scopes: number[];           // for each selector, the index of the scope it came from
  media: string[][];          // nested @media: one group per modifier, any query in a group matches
  targets?: string[];         // a pin's targets, when it names some; the user's overridden targets
  values?: Record<string, string>; // a pin's: target → the app token that gives its value here, instead of its usual source (exchange row 17)
}
export interface Scope { template: string; for?: string[] }
type Part = [string, string];

export const scopesOf = (profile: any): Scope[] => (profile?.web?.scopes ?? [':root&']).map((s: any) => (typeof s === 'string' ? { template: s } : s));
const mediaList = (m: string | string[] | undefined): string[] => (m === undefined ? [] : [m].flat());
/**
 * The attribute a receiver sets on the root element for an active context; the prefix keeps a modifier's name from
 * colliding with the receiver's own `data-ice-pack` and `data-ice-command`. Dots become `_`, which no name holds: as
 * dashes, `app.icetome.reader-x` and `app.icetome-reader.x` would share one.
 */
export const contextAttribute = (m: string) => `data-ice-context-${m.replace(/\./g, '_')}`;
export const receiverCondition = (m: string, c: string) => `[${contextAttribute(m)}="${c}"]`;

/**
 * Expand a scope template: `&` takes the page's own conditions, the root element the receiver's attributes. A `{name}`
 * placeholder is the page's state, not the pack's: it expands to `bound[name]`, else to every value the app may show.
 */
function expand(template: string, conditions: string, attributes: string, bound: Record<string, string>, shown: Record<string, string[]>): string[] {
  let out = [template.replace('&', () => conditions).replace(/^:root/, () => `:root${attributes}`)];
  for (const name of new Set((template.match(/\{([a-z.0-9-]+)\}/g) ?? []).map((x) => x.slice(1, -1)))) {
    const values = bound[name] !== undefined ? [bound[name]] : shown[name] ?? [];
    out = out.flatMap((sel) => values.map((v) => sel.replaceAll(`{${name}}`, v)));
  }
  return out;
}

/** The selector, made at least as specific as `floor` by conditions the root element always meets. */
function raise(selector: string, floor: [number, number, number]): string {
  let s = selector;
  while (specificity(s)[0] < floor[0]) s = s.replace(/^:root/, ':root:not(#ice-none)');
  while (!atLeast(specificity(s), floor)) s = s.replace(/^:root/, ':root:root');
  return s;
}

/** The highest specificity among the blocks' selectors. */
const strongest = (blocks: Block[]) => blocks.flatMap((b) => b.selectors.map(specificity)).reduce((a, b) => (atLeast(a, b) ? a : b));

type Placed = Pick<Block, 'selectors' | 'scopes' | 'media'>;

export function blockPlan(doc: any, profile: any, receiver: ReceiverLike = 'web', userTargets?: string[]): Block[] {
  const mods = modifiersOf(doc);
  const order = new Map(mods.map(([m], i) => [m, i]));
  const contexts = profile?.contexts ?? {};
  // what the app's page can show for each modifier, whether or not the pack has it: the fixed context, or every listed value
  const shown: Record<string, string[]> = Object.fromEntries(Object.entries<any>(contexts).filter(([, c]) => c.source === 'fixed' || c.values).map(([m, c]) => [m, c.source === 'fixed' ? [c.value] : Object.keys(c.values)]));
  const scopes = scopesOf(profile);
  const sel = selectableContexts(doc, profile, receiver);
  // the base: each modifier's fixed context, else the pack's default
  const base: Record<string, string> = Object.fromEntries(mods.map(([m, def]) => [m, contexts[m]?.source === 'fixed' ? sel[m][0] : def.default]));
  const keyOf = (ctx: Record<string, string>) => variantAt(doc, ctx);
  const how = (m: string, c: string) => contexts[m]?.values?.[c] ?? {};
  /** Where a block for these contexts goes. Every scope gets it: a scope that can't show a context through the page reaches it by the receiver's attribute. */
  const place = (parts: Part[], bySwitch = false): Placed => {
    const selectors: string[] = [], from: number[] = [];
    for (const [i, s] of scopes.entries()) {
      let conditions = '', attributes = '';
      for (const [m, c] of parts) {
        const h = how(m, c);
        if (bySwitch && m === 'motion') attributes += receiverCondition(m, c);
        else if (m in shown && s.template.includes(`{${m}}`)) continue;
        else if (h.condition && s.template.includes('&') && (!s.for || s.for.includes(m))) conditions += h.condition;
        else if (h.condition || !h.media) attributes += receiverCondition(m, c);
      }
      const out = expand(s.template, conditions, attributes, Object.fromEntries(parts.filter(([m]) => !(bySwitch && m === 'motion'))), shown);
      selectors.push(...out); from.push(...out.map(() => i));
    }
    return { selectors, scopes: from, media: parts.filter(([m]) => !(bySwitch && m === 'motion')).map(([m, c]) => mediaList(how(m, c).media)).filter((g) => g.length) };
  };
  /** A block's places: where the profile chooses a `motion` context by class or media, once more under the attribute. Either the app's own switch or the system alone is enough for reduced motion (R6). */
  const places = (parts: Part[]): Placed[] => (parts.some(([m, c]) => m === 'motion' && (how(m, c).condition || mediaList(how(m, c).media).length)) ? [place(parts), place(parts, true)] : [place(parts)]);

  const blocks: Block[] = [];
  // 1. the base block: every scope, no conditions
  blocks.push({ kind: 'base', key: keyOf(base), ...place([]) });
  // 2. every combination of selectable contexts that differs from the base, as the pack has variants for it
  let combos: Part[][] = [[]];
  // Where two contexts of one modifier hold at once the later counts, and reduced motion, whoever asked for it, counts last.
  // So it has a block even as the pack's default: the base block alone would give way to any other context the page shows.
  const later = (m: string) => sel[m].filter((c) => c !== base[m] || (m === 'motion' && c === 'reduced' && sel[m].length > 1)).sort((a, b) => Number(m === 'motion' && a === 'reduced') - Number(m === 'motion' && b === 'reduced'));
  for (const [m] of mods) combos = combos.flatMap((parts) => [parts, ...later(m).map((c) => [...parts, [m, c] as Part])]);
  const variants = combos.filter((p) => p.length)
    .map((parts) => ({ parts, ctx: { ...base, ...Object.fromEntries(parts) } }))
    .sort((a, b) => a.parts.length - b.parts.length || cmp(a.parts.map(([m]) => order.get(m)!), b.parts.map(([m]) => order.get(m)!)));
  // Two blocks for the same modifiers can hold at once only through two contexts of one of them. The later one must win
  // then, so it is at least as specific as the earlier ones in its scope: one context may have a class, the next only media.
  const placed = new Map<string, Placed[]>([['', places([])]]), before = new Map<string, [number, number, number]>();
  for (const v of variants) {
    const mine = places(v.parts), at = (i: number) => `${i} ${v.parts.map(([m]) => m).join(' ')}`;
    for (const p of mine) p.selectors = p.selectors.map((s, i) => raise(s, before.get(at(p.scopes[i])) ?? [0, 0, 0]));
    for (const p of mine) p.selectors.forEach((s, i) => { const k = at(p.scopes[i]), n = specificity(s), was = before.get(k); if (!was || atLeast(n, was)) before.set(k, n); });
    placed.set(String(v.parts), mine);
    for (const p of mine) blocks.push({ kind: 'variant', key: keyOf(v.ctx), ...p });
  }
  // 3. pins: fix only the modifiers they name; the others follow the active contexts (high contrast still reaches a pinned screen).
  // The page around a pinned element still shows the app's own state, so placeholders of pinned modifiers stay unbound.
  // A scope's own element that is inside the pinned one (a Vuetify theme element on the sign-in screen), or is it, gets its
  // values straight from the blocks above, not from the pinned element. `<scope>:is(<pin>, <pin> *)` is exactly those,
  // however the two selectors interleave, and is made at least as specific as anything above it. The pinned element itself
  // gets `<scope> :is(<pin>)`: without `:is()`, what the pin names above it would have to be inside the scope's element too.
  // When no scope names that element, it meets only other pins, so its selector is raised from the second pin on: a later pin wins.
  for (const pin of profile?.pins ?? []) {
    if (!pin.selector) continue;
    const floor = strongest(blocks), again = blocks.some((b) => b.kind === 'pin');
    const under = (p: Placed): Placed => ({
      ...p,
      selectors: p.selectors.flatMap((r) => [again ? raise(`${r} :is(${pin.selector})`, floor) : `${r} :is(${pin.selector})`, raise(`${r}:is(${pin.selector}, ${pin.selector} *)`, floor)]),
      scopes: p.scopes.flatMap((i) => [i, i]),
    });
    const pinned = (m: string) => pin.contexts?.[m] !== undefined;
    const fixed = Object.fromEntries(mods.filter(([m]) => pinned(m)).map(([m, def]) => [m, def.contexts.includes(pin.contexts[m]) ? pin.contexts[m] : def.default]));
    const all = [{ parts: [] as Part[] }, ...variants];
    const keysOf = (v: { parts: Part[] }) => { const ctx = { ...base, ...Object.fromEntries(v.parts) }; return { active: keyOf(ctx), pinnedKey: keyOf({ ...ctx, ...fixed }) }; };
    const sets = (key: string, token: string) => token in (doc.variants?.[key] ?? {}) || token in (doc.overlays?.web?.[key] ?? {});
    // targets that take an app token here, when the pack sets it anywhere the app can be: they follow the active contexts
    const own = Object.entries<string>(pin.values ?? {}).filter(([, token]) => all.some((v) => sets(keysOf(v).active, token)));
    const targets: string[] | undefined = pin.targets?.filter((t: string) => !own.some(([o]) => o === t));
    if (!targets || targets.length) for (const v of all.filter((x) => !x.parts.some(([m]) => pinned(m)))) {
      const { pinnedKey: key } = keysOf(v);
      for (const p of placed.get(String(v.parts))!) blocks.push({ kind: 'pin', key, ...under(p), ...(targets ? { targets } : {}) });
    }
    for (const v of own.length ? all : []) {
      const { active, pinnedKey } = keysOf(v);
      const has = own.filter(([, token]) => sets(active, token)), not = own.filter(([, token]) => !sets(active, token)).map(([t]) => t);
      for (const p of placed.get(String(v.parts))!) {
        if (has.length) blocks.push({ kind: 'pin', key: active, ...under(p), targets: has.map(([t]) => t), values: Object.fromEntries(has) });
        if (not.length) blocks.push({ kind: 'pin', key: pinnedKey, ...under(p), targets: not });
      }
    }
  }
  // 4. the user's overrides, over everything (R4.5): a pin fixes contexts, not the user's choices. They go under the
  // selectors and media of every block above, the pins' included, so none is more specific
  if (userTargets?.length) {
    const groups = new Map<string, Placed>();
    for (const b of blocks) {
      const id = JSON.stringify(b.media);
      const g = groups.get(id) ?? groups.set(id, { selectors: [], scopes: [], media: b.media }).get(id)!;
      b.selectors.forEach((x, i) => { if (!g.selectors.includes(x)) { g.selectors.push(x); g.scopes.push(b.scopes[i]); } });
    }
    for (const g of groups.values()) blocks.push({ kind: 'user', key: '', ...g, targets: userTargets });
  }
  return blocks;
}

/** CSSOM's "serialize a string": the only way a family name, the one free text that reaches CSS, is written. */
export const cssString = (s: string) => `"${s.replace(/[\u0000-\u001f\u007f"\\]/g, (c) => (c === '\0' ? '\ufffd' : c === '"' || c === '\\' ? `\\${c}` : `\\${c.charCodeAt(0).toString(16)} `))}"`;
/**
 * The CSS name of a pack's animation or effect (R4): `ice-<pack>__<id>`, dots as `_`. Neither a pack id nor a token
 * path may hold a `_`, so two different ones never get the same name.
 */
export const cssName = (packId: string, id: string) => `ice-${packId.replace(/\./g, '_')}__${id.replace(/\./g, '_')}`;
const SYSTEM_NAMES = new Set(['-apple-system', 'blinkmacsystemfont']);

/**
 * A `font-family` value on the web (R5): the pack's whole list in order, then the app's own list, because the browser
 * picks a font for each character. `registered` maps the pack fonts this receiver registered to their namespaced names;
 * a declined one isn't in it and keeps its original name.
 */
export function fontStack(list: string[], registered: Record<string, string> = {}, appList: string[] = []): string {
  const names = new Map(Object.entries(registered).map(([family, name]) => [family.toLowerCase(), name]));
  const own = (f: string) => (isGeneric(f) || SYSTEM_NAMES.has(f.toLowerCase()) ? f : cssString(f));
  return [...list.map((f) => (names.has(f.toLowerCase()) ? cssString(names.get(f.toLowerCase())!) : own(f))), ...appList.map(own)].join(', ');
}

/** A profile's fallback or derivation as a colour, from one variant's tokens; null when it gives none. */
function fallbackColor(f: any, col: (id: string) => Color | null): Color | null {
  if (!f) return null;
  if (f.role) return col(f.role);
  if (f.value) return typeof f.value === 'object' && f.value.colorSpace ? f.value : null;
  const of = f.of ? col(f.of) : null, other = (id?: string) => (id ? col(id) : null);
  switch (f.derive) {
    case 'copy': return of;
    case 'alpha': return of && derive.alpha(of, f.amount ?? 1);
    case 'over': { const base = other(f.base); return of && base && derive.over(of, base, f.amount ?? 1); }
    case 'mix': { const toward = other(f.toward); return of && toward && derive.mix(of, toward, f.amount ?? 0); }
    case 'contrast-pick': { const against = other(f.against); return against && f.candidates?.length ? derive.contrastPick(against, f.candidates) : null; }
    default: return null;
  }
}

/** The chosen contexts, with the ones the profile fixes in place of whatever was chosen. */
const withFixed = (profile: any, chosen: Record<string, string>): Record<string, string> => ({ ...chosen, ...Object.fromEntries(Object.entries<any>(profile?.contexts ?? {}).filter(([, c]) => c.source === 'fixed').map(([m, c]) => [m, c.value])) });
/** What the web draws from for these contexts: the variant, with the web's overlay on top. */
const tokensFor = (doc: any, active: Record<string, string>) => tokensAt(doc, 'web', active);

/** A dimension token as CSS (R4): its relative length, or its plain one in a target marked `relative: false`. */
export function cssLength(token: { value: any; relative?: any }, target: { relative?: false } = {}): string {
  const l = token.relative && target.relative !== false ? token.relative : token.value;
  return `${l.value}${l.unit}`;
}

/**
 * What the web writes into each target of a `dimension` role or app token for the active contexts, or inside one of the
 * profile's pins: the reference for R4's relative lengths, and for a pin's `values` (exchange row 17). A target the app
 * keeps, or one without a value from the pack or the profile, is left out. Derived targets, aliases and the `--ice-`
 * names aren't covered.
 */
export function lengthValues(doc: any, profile: any, chosen: Record<string, string> = {}, pin?: any): Record<string, string> {
  const active = withFixed(profile, chosen), page = tokensFor(doc, active);
  const drawn = pin ? tokensFor(doc, { ...active, ...pin.contexts }) : page;
  const first = tokensFor(doc, {}); // what an app token falls back to when neither this variant nor the profile has a value (R4)
  const kept = new Set(Object.entries<string[]>(profile.keepAppValues ?? {}).filter(([m]) => !(m in (doc.modifiers ?? {}))).flatMap(([, l]) => l));
  const out: Record<string, string> = {};
  for (const t of targetsOf(profile)) {
    if (kept.has(t.name) || (pin?.targets && !pin.targets.includes(t.name))) continue;
    const app = t.kind === 'appToken' ? profile.appTokens[t.path.split('/')[2]] : null, instead = app?.fallback;
    const token = page[pin?.values?.[t.name]] ?? drawn[t.from] ?? (instead?.role ? drawn[instead.role] : instead?.value ? { type: app.type, value: instead.value } : undefined) ?? (app && first[t.from]);
    if (token?.type === 'dimension') out[t.name] = cssLength(token, t);
  }
  return out;
}

/**
 * The document targets' values for the active contexts (exchange row 6): `meta:theme-color` is one opaque `#rrggbb`.
 * They aren't in any block, since they aren't CSS: the receiver sets them by script and again whenever a context
 * changes. A context the profile fixes counts as active whatever `active` says. A translucent colour is drawn over the
 * same variant's `color.background`, whose own alpha is ignored. The hex is made from the components: a colour's own
 * `hex` is only a hint for people, and may not match them.
 */
export function documentValues(doc: any, profile: any, chosen: Record<string, string> = {}): Record<string, string> {
  const tokens = tokensFor(doc, withFixed(profile, chosen));
  const col = (id: string): Color | null => (tokens[id]?.type === 'color' ? tokens[id].value : null);
  const out: Record<string, string> = {};
  for (const t of targetsOf(profile).filter((x) => isDocumentTarget(x.name))) {
    const at = t.path.split('/'), first = tokensFor(doc, {})[t.from];
    const value = (t.kind === 'derive' ? null : col(t.from)) ?? fallbackColor(t.kind === 'derive' ? profile.derive[at[2]].from : t.kind === 'appToken' ? profile.appTokens[at[2]].fallback : null, col) ?? (t.kind === 'appToken' && first?.type === 'color' ? first.value : null);
    const under = col('color.background');
    if (value) out[t.name] = srgbColor((value.alpha ?? 1) < 1 && under ? composite(value, under) : toSrgb(value)).hex!;
  }
  return out;
}

function cmp(a: number[], b: number[]): number {
  for (let i = 0; i < Math.min(a.length, b.length); i++) if (a[i] !== b[i]) return a[i] - b[i];
  return a.length - b.length;
}

/** CSS specificity (ids, classes/attributes/pseudo-classes, types) of a selector from the profile patterns, `:is()` included: it counts as its strongest argument. */
export function specificity(selector: string): [number, number, number] {
  const s = selector.replace(/"[^"]*"/g, '""');
  const at = s.indexOf(':is(');
  if (at >= 0) {
    let end = at + 4;
    for (let depth = 1; depth && end < s.length; end++) depth += s[end] === '(' ? 1 : s[end] === ')' ? -1 : 0;
    const best = s.slice(at + 4, end - 1).split(',').map(specificity).reduce((a, b) => (atLeast(a, b) ? a : b));
    return specificity(s.slice(0, at) + s.slice(end)).map((n, i) => n + best[i]) as [number, number, number];
  }
  const ids = (s.match(/#[A-Za-z_-][A-Za-z0-9_-]*/g) ?? []).length;
  const classes = (s.match(/\.[A-Za-z_-][A-Za-z0-9_-]*|\[[^\]]*\]|:(?!:|not\()[a-z-]+/g) ?? []).length;
  const types = (s.replace(/[.#:][A-Za-z_-][A-Za-z0-9_-]*|\[[^\]]*\]/g, ' ').match(/(^|[\s>+~])[A-Za-z][A-Za-z0-9-]*/g) ?? []).length;
  return [ids, classes, types];
}
export const atLeast = (a: [number, number, number], b: [number, number, number]) => a[0] !== b[0] ? a[0] > b[0] : a[1] !== b[1] ? a[1] > b[1] : a[2] >= b[2];
