// SPDX-License-Identifier: MIT
// The start of a page (R9): a pack's values, drawn before the pack is checked. This file stands alone, since an app runs it
// in a small script that holds up the first draw; the receiver comes later and takes over. What it draws was written by the
// receiver's own writer at an earlier check, and what comes out of storage is tested again here, sign by sign.

/** The version of what checks a pack and writes its values. It goes up with every change that could give other values. */
export const CHECKER = '0.2.0-draft.1';
/** What wrote some values: this checker, and the app's build, which has the profile in it. */
export const writtenBy = (build: string) => `${CHECKER} ${build}`;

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
/** A selector or a media query of a profile: nothing in it can end it, or begin a rule or a comment. An escaped sign is always part of a name. */
const isPlace = (text: unknown): text is string => typeof text === 'string' && /^(?:[\w\s.#:()[\]=~|^$*>+&,<-]|[\u0080-\uffff]|\/(?!\*)|\\[^\n\r\f]|"(?:[^"\\\n\r\f]|\\[^\n\r\f])*"|'(?:[^'\\\n\r\f]|\\[^\n\r\f])*')+$/.test(text);
const TARGET = /^--[\w-]+$/;
const isList = (x: unknown): x is unknown[] => Array.isArray(x);
const isBlock = (b: any): b is ValueBlock => isList(b?.selectors) && b.selectors.length > 0 && b.selectors.every(isPlace) && isList(b.media) && b.media.every((g: unknown) => isList(g) && g.length > 0 && g.every(isPlace)) && isList(b.values) && b.values.every((v: unknown) => isList(v) && v.length === 2 && typeof v[0] === 'string' && TARGET.test(v[0]) && isValue(v[1]));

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
const isPlan = (p: any): p is ContextPlan => isText(p?.modifier) && /^data-ice-context-[\w-]+$/.test(p.attribute) && isText(p.default) && texts(p.contexts) && (p.fixed === undefined || isText(p.fixed)) && texts(p.app)
  && isList(p.page) && p.page.every((x: any) => isList(x) && isText(x[0]) && !!x[1] && ((x[1] as How).condition === undefined || isPlace((x[1] as How).condition)) && [(x[1] as How).media ?? []].flat().every(isPlace));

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
  /** What the app's own font targets hold without a pack, since the page can't be asked once these values are on it. */
  own: [target: string, value: string][];
}
const NAME = /^[a-z0-9.-]+@[\w.+-]+$/, HASH = /^sha256:[0-9a-f]{64}$/;
/** Reads a stored record and tests all of it; null for one that the receiver can't have written. */
export function readRecord(text: unknown): StartRecord | null {
  let r: any;
  try { r = isText(text) ? JSON.parse(text) : null; } catch { return null; }
  const pairs = (x: unknown) => isList(x) && x.every((v) => isList(v) && v.length === 2 && isText(v[0]) && TARGET.test(v[0]) && isValue(v[1]));
  return r?.format === 'icetheme-start' && isText(r.by) && isText(r.person) && HASH.test(r.pack) && isText(r.name) && NAME.test(r.name) && isList(r.blocks) && r.blocks.length > 0 && r.blocks.every(isBlock)
    && isList(r.plan) && r.plan.every(isPlan) && !!r.said && typeof r.said === 'object' && Object.values(r.said).every(isText) && typeof r.reduced === 'boolean' && pairs(r.own) ? r : null;
}

// ---- the page ----
interface Root { matches(selector: string): boolean; getAttributeNames(): string[]; setAttribute(name: string, value: string): void; removeAttribute(name: string): void }
interface Link { getAttribute(name: string): string | null; remove(): void }
export interface StartDocument { defaultView: unknown; documentElement: unknown; adoptedStyleSheets: unknown[]; querySelector(selector: string): unknown }
interface Window { CSSStyleSheet: new () => { replaceSync(text: string): void }; matchMedia(query: string): { matches: boolean } }
/** Where the early script leaves its sheet for the receiver, which may come from another bundle. */
const LEFT = Symbol.for('icetheme.start');
interface Left { record: StartRecord; sheet: object }
export const PACK = 'data-ice-pack';
/** What a host writes on the `<link>` to its file of values. */
export const LINK = { by: 'data-ice-start', pack: 'data-ice-start-pack', name: 'data-ice-start-name', plan: 'data-ice-start-contexts' } as const;
const linkOf = (document: StartDocument) => document.querySelector(`link[${LINK.by}]`) as Link | null;

export interface StartOptions {
  /** The app's build, the same that the receiver gets: it changes with every release, and so with the profile and the receiver. */
  build: string;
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
}
/**
 * Draws a pack's values before the first draw of the page. Call it in a script in the `<head>` that is no module and has
 * neither `async` nor `defer`, after the app's style sheets and after the root element has its classes. Gives back whether
 * they are there; when not, the page is as it was, and the app lets go of what it stored. Never throws.
 */
export function drawStart(given: object, { build, person, stored, pack, contexts, reducedMotion }: StartOptions): boolean {
  const document = given as StartDocument, root = document.documentElement as Root, window = document.defaultView as Window, link = linkOf(document);
  const set = (name: string, plan: ContextPlan[], said: Record<string, string>, reduced: boolean) => {
    const shows = ({ condition, media }: How) => (condition !== undefined || media !== undefined) && (condition === undefined || root.matches(condition)) && (media === undefined || [media].flat().some((q) => window.matchMedia(q).matches));
    const now = contextsFrom(plan, said, reduced || said.motion === 'reduced' || window.matchMedia('(prefers-reduced-motion: reduce)').matches, shows);
    return () => { root.setAttribute(PACK, name); for (const p of plan) root.setAttribute(p.attribute, now[p.modifier]); };
  };
  try {
    if (link) {
      const plan: unknown = JSON.parse(link.getAttribute(LINK.plan) ?? '[]'), name = link.getAttribute(LINK.name) ?? '', hash = link.getAttribute(LINK.pack);
      if (link.getAttribute(LINK.by) !== writtenBy(build) || (pack !== undefined && pack !== hash) || !NAME.test(name) || !isList(plan) || !plan.every(isPlan)) { link.remove(); return false; }
      set(name, plan, contexts ?? {}, reducedMotion === true)();
      return true;
    }
    const record = readRecord(typeof stored === 'function' ? stored() : stored);
    if (!record || record.by !== writtenBy(build) || record.person !== person || (pack !== undefined && pack !== record.pack)) return false;
    const mark = set(record.name, record.plan, contexts ?? record.said, reducedMotion ?? record.reduced), sheet = new window.CSSStyleSheet();
    sheet.replaceSync(writeBlocks(record.blocks));
    document.adoptedStyleSheets = [...document.adoptedStyleSheets, sheet];
    (document as unknown as Record<symbol, Left>)[LEFT] = { record, sheet };
    mark();
    return true;
  } catch { return false; }
}

/** Values that stand on the page from its start, for the receiver to take over. */
export interface Early {
  by: string; pack: string | null;
  /** What was set on the root element with them. */
  attributes: string[];
  /** What one of the app's own font targets holds without a pack; undefined where the early values leave it alone, so that the page still says it. */
  own(target: string): string | undefined;
  /** Takes the values off the page. The attributes are the receiver's. */
  drop(): void;
}
export function startOn(given: object): Early | null {
  const document = given as StartDocument & Record<symbol, Left | undefined>, left = document[LEFT], link = linkOf(document);
  if (!left && !link) return null;
  return {
    own: (target) => (left?.record.blocks.some((b) => b.values.some(([n]) => n === target)) ? left.record.own.find(([n]) => n === target)?.[1] ?? '' : undefined),
    by: (left ? left.record.by : link!.getAttribute(LINK.by)) ?? '', pack: left ? left.record.pack : link!.getAttribute(LINK.pack),
    attributes: (document.documentElement as Root).getAttributeNames().filter((n) => n === PACK || n.startsWith('data-ice-context-')),
    drop() { if (left) { document.adoptedStyleSheets = document.adoptedStyleSheets.filter((s) => s !== left.sheet); delete document[LEFT]; } link?.remove(); },
  };
}
