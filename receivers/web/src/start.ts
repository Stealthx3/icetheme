// SPDX-License-Identifier: MIT
// The start of a page (R9): a pack's values, drawn before the pack is checked. This file stands alone, since an app runs it
// in a small script that holds up the first draw; the receiver comes later and takes over. What it draws was written by the
// receiver's own writer at an earlier check, and what comes out of storage is tested again here, sign by sign.

/** The version of what checks a pack and writes its values: a hash of all that code and data, so it changes with them. `test/web-start.test.ts` says what to write here. */
export const CHECKER = '0.2.0-draft.a2caaa5eb010';
/** What an app knows of its own early values. `startKey()` makes it when the app is built. */
export interface StartKey {
  /** What wrote the values: the checker, the app, its profile by a hash, and its build. */
  by: string;
  /** Every variable that the writer can write for this profile. */
  names: string[];
  /** Every place that it can write them in, without the contexts. */
  places: string[];
  /** How the app's page shows a context, which the writer puts into a place. */
  conditions: string[];
  /** The modifiers that the profile names, and how the page shows each of their contexts. */
  modifiers: Record<string, Record<string, How>>;
}
/** A selector of the writer without what it puts in for the contexts and for the order of the rules. */
export const bare = (selector: string, conditions: string[]): string => conditions.reduce((s, c) => s.split(c).join(''), selector.replace(/^(?::root|:not\(#ice-none\)|\[data-ice-context-[\w-]+="[\w.-]*"\])+/, ':root'));

// ---- the writer ----
/** One rule of the style sheet: where it holds, and what each target takes there. */
export interface ValueBlock { selectors: string[]; media: string[][]; values: [target: string, value: string][] }
export const writeBlocks = (blocks: ValueBlock[]): string => blocks.map(({ selectors, media, values }) =>
  media.reduceRight((inner, group) => `@media ${group.join(', ')} {\n${inner}\n}`, `${selectors.join(',\n')} {\n${values.map(([n, v]) => `${n}: ${v};`).join('\n')}\n}`)).join('\n');

/** What a value may be made of. No two of these begin alike, so a text is read once from front to back. */
const TOKEN = /[\s,/]+|"(?:[^"\\\n\r\f]|\\[^\n\r\f])*"|'(?:[^'\\\n\r\f]|\\[^\n\r\f])*'|(?:rgb|lab|oklab|lch|oklch|color|linear-gradient|cubic-bezier|var)\(|\)|[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(?:%|[a-z]{1,4})?(?![\w%.-])|-{0,2}[a-z_\u0080-\uffff][\w\u0080-\uffff-]*(?![\w(-])/iy;
const LONGEST = 20000;
/** Whether the receiver's writer can have written this value. An address, another function, a second declaration or the end of the rule can't be in one. */
export function isValue(text: unknown): text is string {
  if (typeof text !== 'string' || !text.trim() || text.length > LONGEST) return false;
  let depth = 0;
  for (TOKEN.lastIndex = 0; TOKEN.lastIndex < text.length;) {
    const t = TOKEN.exec(text)?.[0];
    if (!t) return false;
    if (t.endsWith('(') && !/^["']/.test(t)) depth++; else if (t === ')' && --depth < 0) return false;
  }
  return depth === 0;
}
const isList = (x: unknown): x is unknown[] => Array.isArray(x);
/** More than any pack here needs, several times over, and little enough to be read before the first draw. */
export const LIMITS = { characters: 262144, values: 5000, selectors: 2000 };
/** Whether the writer can have written these rules for the app that has this key, and for a pack with these contexts. */
function isBlocks(blocks: unknown, { names, places, conditions, modifiers }: StartKey, plan: ContextPlan[]): blocks is ValueBlock[] {
  if (!isList(blocks) || !blocks.length) return false;
  const known = new Set(names), where = new Set(places), queries = new Set(Object.values(modifiers).flatMap((m) => Object.values(m).flatMap((how) => how.media ?? [])));
  const contexts = new Set(plan.flatMap((p) => p.contexts.map((c) => `[${p.attribute}="${c}"]`))), own = (s: string) => (s.match(/\[data-ice-context-[^\]]*\]/g) ?? []).every((a) => contexts.has(a)); let values = 0, selectors = 0;
  return blocks.every((b: any) => isList(b?.selectors) && b.selectors.length > 0 && (selectors += b.selectors.length) <= LIMITS.selectors && b.selectors.every((s: unknown) => typeof s === 'string' && where.has(bare(s, conditions)) && own(s))
    && isList(b.media) && b.media.every((g: unknown) => isList(g) && g.length > 0 && g.every((q) => queries.has(q as string))) && isList(b.values) && (values += b.values.length) <= LIMITS.values && b.values.every((v: unknown) => isList(v) && v.length === 2 && known.has(v[0] as string) && isValue(v[1])));
}

// ---- the contexts (R4) ----
export interface How { condition?: string; media?: string | string[] }
/** How one modifier of a pack gets its context on this app's page. */
export interface ContextPlan {
  modifier: string; attribute: string; default: string; contexts: string[];
  /** The one that the profile fixes. */
  fixed?: string;
  /** Those that the page shows, and how. */
  page: [context: string, how: How][];
  /** Those that the app may name itself. */
  app: string[];
}
/**
 * The contexts that hold now: what the profile fixes, what the page shows, what the app said, else the pack's default.
 * Where the profile ties a context to the page, the page decides, as it does in the style sheet; were the app's word to
 * count there, the root element would name one context while the blocks show another. Of two that the page shows at once
 * the last in the pack's list counts, as in the blocks; the pack's default gives way, and reduced motion wins over all.
 */
export function contextsFrom(plan: ContextPlan[], said: Record<string, string>, reduced: boolean, shows: (how: How) => boolean): Record<string, string> {
  return Object.fromEntries(plan.map((p) => {
    const m = p.modifier;
    if (p.fixed !== undefined) return [m, p.fixed];
    if (m === 'motion' && reduced && p.contexts.includes('reduced')) return [m, 'reduced'];
    const holds = p.page.filter(([, how]) => shows(how)).map(([c]) => c);
    if (holds.length) return [m, m === 'motion' && holds.includes('reduced') ? 'reduced' : holds.filter((x) => x !== p.default).at(-1) ?? p.default];
    return [m, Object.hasOwn(said, m) && p.app.includes(said[m]) ? said[m] : p.default];
  }));
}
const isText = (x: unknown): x is string => typeof x === 'string', texts = (x: unknown): x is string[] => isList(x) && x.every(isText);
const WORD = /^[\w.-]{1,200}$/, sameHow = (a: any, b: How) => !!a && typeof a === 'object' && Object.keys(a).every((k) => k === 'condition' || k === 'media') && a.condition === b.condition && JSON.stringify(a.media) === JSON.stringify(b.media);
/** Whether the writer can have written this for a modifier of a pack. Its name and contexts are the pack's; how the page shows them is the profile's. */
function isPlan(p: any, { modifiers }: StartKey): p is ContextPlan {
  if (!isText(p?.modifier) || !WORD.test(p.modifier) || p.attribute !== `data-ice-context-${p.modifier.replace(/\./g, '_')}` || !texts(p.contexts) || !p.contexts.every((c: string) => WORD.test(c))) return false;
  const has = (c: unknown) => p.contexts.includes(c), ways = Object.hasOwn(modifiers, p.modifier) ? modifiers[p.modifier] : {};
  return has(p.default) && (p.fixed === undefined || has(p.fixed)) && texts(p.app) && p.app.every(has) && isList(p.page) && p.page.every((x: any) => isList(x) && has(x[0]) && Object.hasOwn(ways, x[0] as string) && sameHow(x[1], ways[x[0] as string]));
}

// ---- what is stored ----
/** The values of one pack for one person, as the receiver gives them to the app to store. */
export interface StartRecord {
  format: 'icetheme-start'; by: string; person: string;
  pack: string;
  /** What the root element says of the pack: its id and version. */
  name: string;
  blocks: ValueBlock[]; plan: ContextPlan[];
  /** What the app had said last: the contexts it chose, and its own switch for reduced motion. */
  said: Record<string, string>; reduced: boolean;
}
/** What is stored in place of nothing: a note that is another one each time, so that a tab that is still loading sees that another one chose meanwhile. It names no pack and no person, and is never drawn. */
export const nothing = (): string => JSON.stringify({ format: 'icetheme-start', none: String(Math.random()).slice(2) });
/** Whether a stored text is somebody else's than this person's, or can't be read at all. */
export function isOthers(text: string, person: string | null): boolean {
  try { const r = JSON.parse(text); return r.none === undefined && r.person !== person; } catch { return true; }
}
const NAME = /^[a-z0-9.-]{1,200}@[\w.+-]{1,200}$/, HASH = /^sha256:[0-9a-f]{64}$/;
/** Reads a stored record and tests all of it; null for one that the receiver of this app can't have written. */
export function readRecord(text: unknown, key: StartKey): StartRecord | null {
  let r: any;
  try { r = isText(text) && text.length <= LIMITS.characters ? JSON.parse(text) : null; } catch { return null; }
  return r?.format === 'icetheme-start' && r.by === key.by && isText(r.person) && HASH.test(r.pack) && isText(r.name) && NAME.test(r.name)
    && isList(r.plan) && r.plan.every((p: unknown) => isPlan(p, key)) && isBlocks(r.blocks, key, r.plan as ContextPlan[]) && !!r.said && typeof r.said === 'object' && Object.values(r.said).every(isText) && typeof r.reduced === 'boolean' ? r : null;
}

// ---- the page ----
interface Root { matches(selector: string): boolean; getAttributeNames(): string[]; setAttribute(name: string, value: string): void; removeAttribute(name: string): void }
interface Link { getAttribute(name: string): string | null; remove(): void; sheet: Ruled | null }
/** What holds rules: a sheet, or a rule such as `@media`. */
interface Ruled { cssRules?: ArrayLike<Ruled & { style?: { removeProperty(name: string): string } }> }
export interface StartDocument { defaultView: unknown; documentElement: unknown; adoptedStyleSheets: unknown[]; querySelector(selector: string): unknown }
interface Window { performance: { now(): number }; setTimeout(f: () => void, ms: number): unknown; clearTimeout(timer: any): void; CSSStyleSheet: new () => { replaceSync(text: string): void }; matchMedia(query: string): { matches: boolean } }
/** Where the early script leaves its sheet and its clock for the receiver, which may come from another bundle. */
const LEFT = Symbol.for('icetheme.start');
interface Left { by: string; pack: string | null; sheet: object | null; /** Stops the clock, and says how many milliseconds were left on it. */ rest: () => number }
/** How long early values stand unchecked: thirty times the slowest `load()` from storage that was measured (328 ms), and enough for 2 MB at 2 Mbit/s. */
export const UNCHECKED = 10000;
/** The longest time that a browser's timer takes. */
export const LONGEST_WAIT = 2 ** 31 - 1;
export const PACK = 'data-ice-pack';
/** What a host writes on the `<link>` to its file of values. */
export const LINK = { by: 'data-ice-start', pack: 'data-ice-start-pack', name: 'data-ice-start-name', plan: 'data-ice-start-contexts' } as const;
const marksOn = (document: StartDocument) => (document.documentElement as Root).getAttributeNames().filter((n) => n === PACK || n.startsWith('data-ice-context-'));
const linkOf = (document: StartDocument) => document.querySelector(`link[${LINK.by}]`) as Link | null;

export interface StartOptions {
  /** What `startKey(profile, build)` gave when the app was built, with the profile and the build that the receiver gets. */
  key: StartKey;
  /** Who uses the app, as the app stores it beside the values. An opaque key and no name. */
  person?: string;
  /** What `start.keep` stored last, or how to read it: a browser that blocks its storage throws there, and then the page starts without. Left out where the app's server gives the values by a `<link>`. */
  stored?: string | null | (() => string | null);
  /** The pack that is chosen now, by its hash, where the app knows it already. `null`: none. */
  pack?: string | null;
  /** What the app chooses itself, as in `setContexts()`. Without it, what it chose last. */
  contexts?: Record<string, string>;
  /** The app's own switch, as in `setReducedMotion()`. Without it, as it stood last. The system's setting counts beside it. */
  reducedMotion?: boolean;
  /** How long the values may stand until the pack is checked, in milliseconds. Then they go by themselves, also where the receiver never comes. Ten seconds without it. */
  limit?: number;
}
/**
 * Draws a pack's values before the first draw of the page. Call it in a script in the `<head>` that is no module and has
 * neither `async` nor `defer`, after the app's style sheets and after the root element has its classes. Gives back whether
 * they are there; when not, the page is as it was. What is stored stays: only the receiver, which is told who is there,
 * lets go of it. Never throws.
 */
export function drawStart(given: object, { key, person, stored, pack, contexts, reducedMotion, limit }: StartOptions): boolean {
  const document = given as StartDocument, root = document.documentElement as Root, window = document.defaultView as Window, link = linkOf(document), held = document as unknown as Record<symbol, Left | undefined>;
  /** Leaves what was drawn for the receiver. If that doesn't come in time, it goes, and a note stays that it did. */
  const leave = (by: string, pack: string | null, sheet: object | null) => {
    const ms = Math.min(limit! > 0 ? limit! : UNCHECKED, LONGEST_WAIT), from = window.performance.now();
    const timer = window.setTimeout(() => {
      held[LEFT] = { by, pack: null, sheet: null, rest: () => 0 };
      if (sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== sheet); else linkOf(document)?.remove();
      for (const name of marksOn(document)) root.removeAttribute(name);
    }, ms);
    held[LEFT] = { by, pack, sheet, rest: () => { window.clearTimeout(timer); return Math.max(0, ms - (window.performance.now() - from)); } };
  };
  const set = (name: string, plan: ContextPlan[], said: Record<string, string>, reduced: boolean) => {
    const shows = ({ condition, media }: How) => (condition !== undefined || media !== undefined) && (condition === undefined || root.matches(condition)) && (media === undefined || [media].flat().some((q) => window.matchMedia(q).matches));
    const now = contextsFrom(plan, said, reduced || said.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches, shows);
    return () => { root.setAttribute(PACK, name); for (const p of plan) root.setAttribute(p.attribute, now[p.modifier]); };
  };
  try {
    if (link) {
      const plan: unknown = JSON.parse(link.getAttribute(LINK.plan) ?? '[]'), name = link.getAttribute(LINK.name) ?? '', hash = link.getAttribute(LINK.pack);
      if (link.getAttribute(LINK.by) !== key.by || (pack !== undefined && pack !== hash) || !NAME.test(name) || !isList(plan) || !plan.every((p) => isPlan(p, key))) { link.remove(); return false; }
      const mark = set(name, plan, contexts ?? {}, reducedMotion === true); leave(key.by, hash, null); mark();
      return true;
    }
    const record = readRecord(typeof stored === 'function' ? stored() : stored, key);
    if (!record || record.person !== person || (pack !== undefined && pack !== record.pack)) return false;
    const mark = set(record.name, record.plan, contexts ?? record.said, reducedMotion ?? record.reduced), sheet = new window.CSSStyleSheet();
    sheet.replaceSync(writeBlocks(record.blocks));
    leave(record.by, record.pack, sheet);
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet]; mark();
    return true;
  } catch { held[LEFT]?.rest(); delete held[LEFT]; return false; }
}

/** Values that stand on the page from its start, for the receiver to take over. */
export interface Early {
  by: string; pack: string | null;
  /** What was set on the root element with them. */
  attributes: string[];
  /** How many milliseconds are left of the time that they may stand unchecked; null where no early script has started a clock. */
  left: number | null;
  /** Takes only these variables out, so that the page says what the app's own hold while all else stays as it is drawn. False where the sheet can't be changed, such as one from another origin. */
  without(names: string[]): boolean;
  /** Takes the values off the page. The attributes are the receiver's. */
  drop(): void;
}
/** What the early script or the server left, for the receiver. From here on its own clock counts, and the early script's is stopped. */
export function startOn(given: object): Early | null {
  const document = given as StartDocument & Record<symbol, Left | undefined>, left = document[LEFT], link = linkOf(document);
  if (!left && !link) return null;
  const clear = (from: Ruled, names: string[]): void => { for (const r of Array.from(from.cssRules ?? [])) { for (const n of names) r.style?.removeProperty(n); clear(r, names); } };
  return {
    without(names) { try { const sheet = (left ? left.sheet as Ruled | null : null) ?? linkOf(document)?.sheet; if (sheet && !sheet.cssRules) return false; if (sheet) clear(sheet, names); return true; } catch { return false; } },
    by: (left ? left.by : link!.getAttribute(LINK.by)) ?? '', pack: left ? left.pack : link!.getAttribute(LINK.pack), left: left ? left.rest() : null, attributes: marksOn(document),
    drop() { if (left?.sheet) document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== left.sheet); delete document[LEFT]; link?.remove(); },
  };
}
