// SPDX-License-Identifier: MIT
// What the receiver needs of a page, and how a browser gives it. All that touches the document is here, so the rest can be
// tested without a browser, with a page that fails where a test wants it to.

import type { Frame, Moving, Timing } from './animations.ts';
import { browserReserved, type ReservedPage } from './reserved.ts';
import { startOn, type Early, type How } from './start.ts';

/** A style sheet that isn't on the page until `show()` puts it there. */
export type Sheet = object;
export type Font = object;
/** An `<img>`'s own attributes that say what it shows; null for one it doesn't have. */
export type Stood = Record<string, string | null>;
export type Selected = How;

export interface Page extends ReservedPage {
  /** A style sheet of its own (R7); throws when it can't be made. */
  sheet(text: string): Sheet;
  /** Whether a pack's style sheets can be kept inside the app's content here (R8). */
  scopes: boolean;
  /** Throws for a list that isn't one of selectors. Says whether none of them takes in the whole page now, or the control. */
  contains(roots: string[]): boolean;
  /** A style sheet of the pack, kept inside these elements and out of every dialog and of what fills the screen (R8). `null` when its text breaks out of that. */
  extension(text: string, roots: string[]): Sheet | null;
  /** Empties a sheet, whether or not it is on the page. */
  empty(sheet: Sheet): void;
  /** Loads a font under this name. It is on the page before the sheets that name it, and changes nothing until then. */
  font(name: string, bytes: Uint8Array<ArrayBuffer>, face: { weight?: string; style?: string }): Promise<Font>;
  dropFont(font: Font): void;
  /** An address for a file that passed R7. */
  address(bytes: Uint8Array<ArrayBuffer>, media: string): string;
  dropAddress(address: string): void;
  /** What stands on an `<img>` of the app's, to give it back later. Throws for any other element, and for one in a `<picture>`, which chooses by itself. */
  picture(element: unknown): Stood;
  /** Shows a picture that `loadPicture()` has loaded, in the same step, or gives back what stood there. */
  putPicture(element: unknown, what: string | Stood): void;
  /** The app has put its own picture on an element that the pack's stood on: what only the pack's needed goes. */
  releasePicture(element: unknown, stood: Stood): void;
  /** Whether the app has left this address on it. */
  keepsPicture(element: unknown, address: string): boolean;
  /** Loads a picture beside the page, and tells whether it can be shown: a page policy may forbid its address. Gives back what lets it go. */
  loadPicture(address: string, done: (ok: boolean) => void): () => void;
  /** Puts exactly these sheets in place of the ones shown before, in this order and after the app's own, together with the attributes on the root element (`null` takes one away). All of it or, when it throws, nothing. */
  show(sheets: Sheet[], attributes: Record<string, string | null>): void;
  /** From now on no transition starts that anyone sees, until what this gives back is called. All of it in one step of the page. */
  calm(): () => void;
  /** The values of a pack that were drawn before the receiver was there (R9), or null. */
  start(): Early | null;
  /** Whether the page shows a context now: its root element meets the condition, and one of the media queries holds. */
  shows(how: Selected): boolean;
  /** Whether the system asks for reduced motion. */
  reducedMotion(): boolean;
  /** What a custom property holds on the root element. */
  value(name: string): string;
  /** Starts an animation on an element of the page. */
  animate(element: unknown, frames: Frame[], timing: Timing): Moving;
  /** Tells when `shows()` or `reducedMotion()` may have changed. Gives back what ends it. */
  watch(media: string[], changed: () => void): () => void;
}

/** Just what is used of the browser, so that the library needs no types of a browser to compile. */
interface Query { matches: boolean; addEventListener(type: 'change', f: () => void): void; removeEventListener(type: 'change', f: () => void): void }
interface Root { matches(selector: string): boolean; getAttribute(name: string): string | null; setAttribute(name: string, value: string): void; removeAttribute(name: string): void }
interface Img extends Root { tagName: string; parentNode: { nodeName: string } | null }
interface Window {
  Image: new () => { src: string; onload: (() => void) | null; onerror: (() => void) | null };
  CSSStyleSheet: new () => { replaceSync(text: string): void; cssRules: ArrayLike<object> };
  CSSScopeRule?: new () => object;
  FontFace: new (name: string, bytes: ArrayBuffer, face: object) => { load(): Promise<unknown> };
  MutationObserver: new (f: () => void) => { observe(target: Root, options: object): void; disconnect(): void };
  Blob: new (parts: Uint8Array<ArrayBuffer>[], options: { type: string }) => object;
  URL: { createObjectURL(blob: object): string; revokeObjectURL(url: string): void };
  matchMedia(query: string): Query;
  getComputedStyle(e: Root): { getPropertyValue(name: string): string };
}
export interface BrowserDocument { defaultView: unknown; documentElement: unknown; adoptedStyleSheets: unknown[]; fonts: unknown; querySelector(selector: string): unknown }

/** What decides which picture an `<img>` shows. `src` comes last, so that the others hold when it is read. */
const SHOWS = ['crossorigin', 'decoding', 'sizes', 'srcset', 'src'];
/** How often transitions are stopped that stopping others has started: an inherited value goes down the page one element at a time. */
const DEEP = 50;
const REDUCED = '(prefers-reduced-motion: reduce)';

/** What a pack's sheets never reach by themselves: what is in front of the content, and the control in it. */
const LIMIT = 'dialog, :fullscreen';

export function browserPage(given: BrowserDocument): Page {
  const document = given as BrowserDocument & { documentElement: Root; fonts: { add(f: object): void; delete(f: object): void } }, window = given.defaultView as Window, root = document.documentElement, reserved = browserReserved(given), all = given as unknown as { body: Root | null; querySelector(s: string): unknown; createElement(name: string): Root };
  const running = given as unknown as { getAnimations(): { transitionProperty?: string; cancel(): void }[] };
  let ours: Sheet[] = [];
  const put = (name: string, value: string | null) => { if (root.getAttribute(name) !== value) { if (value === null) root.removeAttribute(name); else root.setAttribute(name, value); } };
  const control_ = all.createElement('div'); control_.setAttribute('popover', 'manual'); // what the control looks like to a selector
  const { marked, holds, marks, look, follow, control, later, now } = reserved;
  return {
    marked, holds, marks, look, follow, control, later, now,
    scopes: typeof window.CSSScopeRule === 'function' && 'popover' in root,
    contains(roots) { for (const r of roots) { if (!r.trim()) throw new Error('an empty selector'); all.querySelector(r); } return roots.length > 0 && !roots.some((r) => root.matches(r) || all.body?.matches(r) || control_.matches(r)); },
    extension(text, roots) {
      const s = new window.CSSStyleSheet(); s.replaceSync(`@scope (${roots.join(', ')}) to (${LIMIT}) {${text}\n}`);
      return s.cssRules.length === 1 && s.cssRules[0] instanceof window.CSSScopeRule! ? s : null;
    },
    sheet(text) { const s = new window.CSSStyleSheet(); s.replaceSync(text); return s; },
    empty(sheet) { (sheet as { replaceSync(text: string): void }).replaceSync(''); },
    async font(name, bytes, face) {
      const font = new window.FontFace(name, bytes.slice().buffer, { ...face, display: 'block' });
      await font.load();
      document.fonts.add(font);
      return font;
    },
    dropFont(font) { document.fonts.delete(font); },
    address: (bytes, media) => window.URL.createObjectURL(new window.Blob([bytes], { type: media === 'image/svg+xml' ? `${media};charset=utf-8` : media })),
    dropAddress(address) { window.URL.revokeObjectURL(address); },
    picture(element) {
      const e = element as Img;
      if (e?.tagName !== 'IMG' || e.parentNode?.nodeName === 'PICTURE') throw new TypeError('a picture of the pack goes into an <img> that stands in no <picture>');
      return Object.fromEntries(SHOWS.map((n) => [n, e.getAttribute(n)]));
    },
    putPicture(element, what) {
      const e = element as Img, to: Stood = typeof what === 'string' ? { src: what, decoding: 'sync' } : what; // without it Firefox leaves the place empty until a large picture is decoded, and it forgets what it has decoded (docs/spec/background-trial.md)
      for (const n of SHOWS) { const v = to[n] ?? null; if (v !== e.getAttribute(n)) { if (v === null) e.removeAttribute(n); else e.setAttribute(n, v); } }
    },
    releasePicture(element, stood) { const e = element as Img, was = stood.decoding ?? null; if (e.getAttribute('decoding') === 'sync') { if (was === null) e.removeAttribute('decoding'); else e.setAttribute('decoding', was); } },
    keepsPicture: (element, address) => (element as Img).getAttribute('src') === address && (element as Img).getAttribute('srcset') === null,
    loadPicture(address, done) {
      const image = new window.Image(); // held as long as the picture may be shown, so that the browser has it at hand
      image.onload = () => done(true); image.onerror = () => done(false); image.src = address;
      return () => { image.onload = image.onerror = null; };
    },
    show(sheets, attributes) {
      const before = [...document.adoptedStyleSheets], was = Object.keys(attributes).map((n) => [n, root.getAttribute(n)] as const);
      try {
        for (const [n, v] of Object.entries(attributes)) put(n, v);
        document.adoptedStyleSheets = [...before.filter((s) => !ours.includes(s as Sheet)), ...sheets]; // one assignment, so no frame shows a part of it
        ours = [...sheets];
      } catch (e) {
        document.adoptedStyleSheets = before;
        for (const [n, v] of was) put(n, v);
        throw e;
      }
    },
    calm() {
      const had = new Set(running.getAnimations());
      return () => { for (let n = 0; n < DEEP; n++) { const more = running.getAnimations().filter((a) => !had.has(a) && a.transitionProperty !== undefined); if (!more.length) return; for (const a of more) a.cancel(); } };
    },
    start: () => startOn(given),
    shows: ({ condition, media }) => (condition !== undefined || media !== undefined) && (condition === undefined || root.matches(condition)) && (media === undefined || [media].flat().some((q) => window.matchMedia(q).matches)),
    reducedMotion: () => window.matchMedia(REDUCED).matches,
    value: (name) => window.getComputedStyle(root).getPropertyValue(name),
    animate(element, frames, timing) {
      const e = element as { isConnected: boolean; animate(frames: Frame[], timing: Timing): { cancel(): void; onfinish: (() => void) | null; oncancel: (() => void) | null } }, a = e.animate(frames, timing);
      return { cancel: () => a.cancel(), over: (f) => { a.onfinish = () => f(true); a.oncancel = () => f(false); }, gone: () => !e.isConnected };
    },
    watch(media, changed) {
      const queries = [...new Set([REDUCED, ...media])].map((q) => window.matchMedia(q)), seen = new window.MutationObserver(changed), unfollow = reserved.watch();
      for (const q of queries) q.addEventListener('change', changed);
      seen.observe(root, { attributes: true });
      return () => { for (const q of queries) q.removeEventListener('change', changed); seen.disconnect(); unfollow(); };
    },
  };
}
