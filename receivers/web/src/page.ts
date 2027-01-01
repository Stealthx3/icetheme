// SPDX-License-Identifier: MIT
// What the receiver needs of a page, and how a browser gives it. All that touches the document is here, so the rest can be
// tested without a browser, with a page that fails where a test wants it to.

import type { Frame, Moving, Timing } from './animations.ts';
import { browserReserved, type ReservedPage } from './reserved.ts';

/** A style sheet that isn't on the page until `show()` puts it there. */
export type Sheet = object;
export type Font = object;
export interface Selected { condition?: string; media?: string | string[] }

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
  /** Puts exactly these sheets in place of the ones shown before, in this order and after the app's own, together with the attributes on the root element (`null` takes one away). All of it or, when it throws, nothing. */
  show(sheets: Sheet[], attributes: Record<string, string | null>): void;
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
interface Window {
  CSSStyleSheet: new () => { replaceSync(text: string): void; cssRules: ArrayLike<object> };
  CSSScopeRule?: new () => object;
  FontFace: new (name: string, bytes: ArrayBuffer, face: object) => { load(): Promise<unknown> };
  MutationObserver: new (f: () => void) => { observe(target: Root, options: object): void; disconnect(): void };
  Blob: new (parts: Uint8Array<ArrayBuffer>[], options: { type: string }) => object;
  URL: { createObjectURL(blob: object): string; revokeObjectURL(url: string): void };
  matchMedia(query: string): Query;
  getComputedStyle(e: Root): { getPropertyValue(name: string): string };
}
export interface BrowserDocument { defaultView: unknown; documentElement: unknown; adoptedStyleSheets: unknown[]; fonts: unknown }

const REDUCED = '(prefers-reduced-motion: reduce)';

/** What a pack's sheets never reach by themselves: what is in front of the content, and the control in it. */
const LIMIT = 'dialog, :fullscreen';

export function browserPage(given: BrowserDocument): Page {
  const document = given as BrowserDocument & { documentElement: Root; fonts: { add(f: object): void; delete(f: object): void } }, window = given.defaultView as Window, root = document.documentElement, reserved = browserReserved(given), all = given as unknown as { body: Root | null; querySelector(s: string): unknown; createElement(name: string): Root };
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
