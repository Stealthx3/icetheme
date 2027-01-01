// SPDX-License-Identifier: MIT
// Reserved commands (R8) in a browser: the look at the marked elements, when it is due, and the control that switches a
// pack's style sheets off. What can't be known from a page, and what each choice here costs, is in
// docs/spec/reserved-commands-trial.md; `receivers/web/trial/` tries this very code in Chrome and Firefox.

/** A command that the pack's sheets broke, and how. */
export interface Broken { command: string; what: string }
/** What happened on the page: it was scrolled, or anything else that R8 names. */
export type Change = 'scroll' | 'change';
export interface Control { show(): void; hide(): void }

/** What the receiver needs of a page for R8. */
export interface ReservedPage {
  /** Whether any marked element is on the page. */
  marked(): boolean;
  /**
   * Looks at the marked elements with these sheets, which are on the page, and where something is wrong also without them.
   * Nothing is drawn in between. Afterwards they are on the page again, unless one of them broke a command: then all are out.
   * @param moving leaves animations where they are (the second look) and doesn't count them at their end
   */
  look(sheets: object[], moving: boolean): Broken[];
  /** Tells of each change that calls for a look. Gives back what ends it. */
  follow(changed: (what: Change) => void): () => void;
  /** The way out, as R8 recommends it: a button above everything a sheet of the pack can reach. */
  control(label: string, press: () => void): Control;
  /** Runs something later, in milliseconds. Gives back what calls it off. */
  later(ms: number, f: () => void): () => void;
  now(): number;
}

/** Looks come no closer than this, so a busy page isn't looked at all the time. */
const APART = 250;
/** One look for all that is scrolled in this time. With `APART` it stays under the second that R8 gives. */
const SCROLLED = 600;
const SECOND = 1000;

/** When to look. */
export class Looks {
  readonly #page: Pick<ReservedPage, 'follow' | 'later' | 'now'>;
  readonly #look: (moving: boolean) => boolean;
  #end: (() => void) | null = null;
  #timer: (() => void) | null = null;
  #scrolled: (() => void) | null = null;
  #second: (() => void) | null = null;
  #owed = false;
  #last = -Infinity;

  /** @param look looks, and says whether sheets are in use afterwards. `moving`: the second look */
  constructor(page: Pick<ReservedPage, 'follow' | 'later' | 'now'>, look: (moving: boolean) => boolean) { this.#page = page; this.#look = look; }

  /** Whether a look is still to come. */
  get due(): boolean { return !!(this.#timer || this.#scrolled || this.#second); }

  /** Follows the page from now on. */
  start(): void { this.#end ??= this.#page.follow((what) => { if (what === 'scroll') this.#scrolled ??= this.#page.later(SCROLLED, () => { this.#scrolled = null; this.#soon(); }); else this.#soon(); }); }
  stop(): void {
    for (const f of [this.#end, this.#timer, this.#scrolled, this.#second]) f?.();
    this.#end = this.#timer = this.#scrolled = this.#second = null; this.#owed = false;
  }
  /** A look was made just now, in the same step as a switch. */
  looked(): void { this.#last = this.#page.now(); this.#again(); }

  #soon(): void {
    this.#timer ??= this.#page.later(Math.max(0, APART - (this.#page.now() - this.#last)), () => { this.#timer = null; this.#last = this.#page.now(); if (this.#look(false)) this.#again(); });
  }
  /** The second look. One that is due stays due whatever else changes, and a change before it gets one of its own after it. */
  #again(): void {
    if (this.#second) { this.#owed = true; return; }
    this.#second = this.#page.later(SECOND, () => { this.#second = null; const owed = this.#owed; this.#owed = false; this.#last = this.#page.now(); if (this.#look(true) && owed) this.#again(); });
  }
}

// ---- in a browser ----
// The library compiles without a browser's types (page.ts), and nearly all of this is about elements. So they have none here.
type Node = any;

/** From an element outwards, through shadow trees. */
function* outwards(e: Node): Generator<Node> { for (let n = e; n; n = n.assignedSlot ?? n.parentNode ?? n.host) if (n.nodeType === 1) yield n; }
const within = (e: Node, outer: Node) => { for (const n of outwards(e)) if (n === outer) return true; return false; };
const clear = (colour: string) => /^(transparent|rgba\(.*, 0\)|.*\/ 0\))$/.test(colour);
/** What can't hold the control while it fills the screen. */
const HOLLOW = /^(video|canvas|iframe|img|object|embed)$/;
const MARK = 'data-ice-command', MARKED = `[${MARK}]`;
const INPUT = ['(pointer: coarse)', '(hover: hover)', '(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)', '(forced-colors: active)'];

/** Which of two open modal dialogs is in front no page can ask, so their order is kept as they open. Of two that were open before, the later one in the document counts. */
class Fronts {
  readonly #doc: Node;
  readonly #opened = new WeakMap<object, number>();
  #n = 0;
  constructor(doc: Node) { this.#doc = doc; }
  follow(): () => void {
    const dialog = (e: Node) => { if (e.target.localName === 'dialog' && e.newState === 'open') this.#opened.set(e.target, ++this.#n); };
    const full = () => { if (this.#doc.fullscreenElement) this.#opened.set(this.#doc.fullscreenElement, ++this.#n); };
    this.#doc.addEventListener('beforetoggle', dialog, true); this.#doc.addEventListener('fullscreenchange', full, true);
    return () => { this.#doc.removeEventListener('beforetoggle', dialog, true); this.#doc.removeEventListener('fullscreenchange', full, true); };
  }
  #at(e: Node) { return this.#opened.get(e) ?? 0; }
  modal(): Node { return [...this.#doc.querySelectorAll('dialog:modal')].sort((a, b) => this.#at(a) - this.#at(b)).at(-1) ?? null; }
  /** What the control has to be in: nothing outside an open modal dialog can be pressed, and nothing outside what fills the screen is seen. */
  home(): Node {
    const modal = this.modal(), full = this.#doc.fullscreenElement;
    return full && full !== this.#doc.documentElement && !HOLLOW.test(full.localName) && (!modal || this.#at(full) > this.#at(modal)) ? full : modal ?? this.#doc.documentElement;
  }
}

/** The look at the marked elements. */
class Look {
  readonly #win: Node; readonly #doc: Node; readonly #fronts: Fronts;
  /** The way out is no cover. */
  control: Node = null;
  #endless = new Set<Node>();
  constructor(win: Node, fronts: Fronts) { this.#win = win; this.#doc = win.document; this.#fronts = fronts; }

  /** @see ReservedPage.look */
  broken(sheets: object[], moving: boolean): Broken[] {
    const doc = this.#doc, quiet = <T>(f: () => T): T => (moving ? f() : this.#atTheEnd(f));
    this.#endless = new Set(doc.getAnimations().filter((a: Node) => this.#end(a) === null).map((a: Node) => a.effect?.target));
    const bad = quiet(() => this.faults(!moving));
    if (!bad.length) return [];
    // whose fault? the same look without the sheets, before the browser draws
    const all = [...doc.adoptedStyleSheets], had = new Set(doc.getAnimations()), at = [doc.scrollingElement, ...this.scrolled].filter((e) => e?.isConnected).map((e) => [e, e.scrollLeft, e.scrollTop]);
    const calm = () => { for (const a of doc.getAnimations()) if (!had.has(a) && a.transitionProperty) a.cancel(); }; // those that taking a sheet out starts
    let broken: Broken[] = [];
    try {
      doc.adoptedStyleSheets = all.filter((s) => !sheets.includes(s)); calm();
      return broken = bad.filter(({ element, more }) => quiet(() => !this.#fault(element, more))).map(({ command, what }) => ({ command, what }));
    } finally {
      if (!broken.length) { doc.adoptedStyleSheets = all; calm(); } // put in once more, a broken button would fade in when they go for good
      for (const [e, x, y] of at) if (e.scrollLeft !== x || e.scrollTop !== y) e.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
  }
  /** What the person scrolled: a list that gets shorter without the sheets has to come back to its place. */
  readonly scrolled = new Set<Node>();

  /** Where an animation ends, or null for one without an end and one that follows the scrolling. */
  #end(a: Node): number | null { const end = a.effect?.getComputedTiming().endTime; return a.timeline === this.#doc.timeline && typeof end === 'number' && Number.isFinite(end) ? end : null; }
  /** Each running animation and transition at its end, and then back where it was. */
  #atTheEnd<T>(f: () => T): T {
    const moved: [Node, number][] = [];
    try {
      for (const a of this.#doc.getAnimations()) { const end = this.#end(a); if (end !== null && a.currentTime !== null) { moved.push([a, a.currentTime]); a.currentTime = a.playbackRate < 0 ? 0 : end; } }
      return f();
    } finally { for (const [a, t] of moved) a.currentTime = t; }
  }

  /** The marked elements that don't work now. Those that the app has plainly put away are left out. */
  faults(more = true): { element: Node; command: string; what: string; more: boolean }[] {
    const modal = this.#fronts.modal();
    return [...this.#doc.querySelectorAll(MARKED)].filter((e) => !this.#putAway(e, modal)).flatMap((element) => { const what = this.#fault(element, more); return what ? [{ element, command: element.getAttribute(MARK), what, more }] : []; });
  }
  #putAway(e: Node, modal: Node): boolean {
    for (const n of outwards(e)) if (n.hidden || n.inert || (n.localName === 'dialog' && !n.open) || (n.popover && !n.matches(':popover-open'))) return true;
    return !!modal && !within(e, modal);
  }
  /** What is wrong with an element, or null. */
  #fault(e: Node, more: boolean): string | null {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return 'not drawn';
    const box = this.box(e);
    if (!box) return 'no size';
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (!this.#inWindow(x, y)) return this.#reach(e, x, y); // the press is tried when it comes into view
    if (!this.#hits(e, x, y)) return 'a press misses it';
    return more ? this.#more(e, box) : null;
  }
  /** The largest of its boxes: a link over two lines has nothing in the middle of all of them. */
  box(e: Node): Node { return [...e.getClientRects()].filter((b) => b.width > 0 && b.height > 0).sort((a, b) => b.width * b.height - a.width * a.height)[0]; }
  #inWindow(x: number, y: number) { const { clientWidth, clientHeight } = this.#doc.documentElement; return x >= 0 && y >= 0 && x < clientWidth && y < clientHeight; }
  /** Whether a press at this point reaches the element or something in it, also in open shadow trees. */
  #hits(e: Node, x: number, y: number): boolean {
    let at = this.#doc.elementFromPoint(x, y);
    if (at && at === this.control) at = this.#doc.elementsFromPoint(x, y).find((n: Node) => n !== this.control) ?? null;
    while (at?.shadowRoot) { const inner = at.shadowRoot.elementFromPoint(x, y); if (!inner || inner === at) break; at = inner; }
    return !!at && within(at, e);
  }
  /** Whether a person can scroll this point into the window; worked out, so that nothing moves. */
  #reach(e: Node, x: number | null, y: number | null): string | null {
    const root = this.#doc.documentElement, styleOf = (n: Node) => this.#win.getComputedStyle(n);
    let from = styleOf(e).position;
    for (const n of [...outwards(e)].slice(1)) {
      const s = styleOf(n), holds = s.transform !== 'none' || s.filter !== 'none' || /layout|paint|strict|content/.test(s.contain);
      if (n === root) { if (from === 'fixed') return 'out of reach'; break; }
      if ((from === 'fixed' && !holds) || (from === 'absolute' && s.position === 'static' && !holds)) continue; // what is around it doesn't hold it
      from = s.position;
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const box = n.getBoundingClientRect(), go = (at: number, start: number, size: number, all: number, by: number, how: string) => (at >= start && at < start + size ? at : /auto|scroll/.test(how) && at - start + by >= (by < 0 ? size - all : 0) && at - start + by < all ? start + size / 2 : null);
      x = go(x!, box.left + n.clientLeft, n.clientWidth, n.scrollWidth, n.scrollLeft, s.overflowX); y = go(y!, box.top + n.clientTop, n.clientHeight, n.scrollHeight, n.scrollTop, s.overflowY);
      if (x === null || y === null) return 'out of reach';
    }
    if (this.#inWindow(x!, y!)) return null;
    const s = styleOf(root), b = styleOf(this.#doc.body), at = this.#doc.scrollingElement;
    const ok = (p: number, size: number, all: number, by: number, how: string) => (p >= 0 && p < size) || (!/hidden|clip/.test(how) && p + by >= 0 && p + by < all);
    return ok(x!, root.clientWidth, at.scrollWidth, at.scrollLeft, s.overflowX + b.overflowX) && ok(y!, root.clientHeight, at.scrollHeight, at.scrollTop, s.overflowY + b.overflowY) ? null : 'out of reach';
  }
  /**
   * More than R8 asks for. Only what plainly hides counts: a glow, cut corners, a blend, a dark icon or a picture as a mask
   * can be harmless, and no page can tell. Then the sheet stays, and the way out is there. In an animation without an end
   * nothing is plain, since this may be the one moment in which the button is faint.
   */
  #more(e: Node, box: Node): string | null {
    const look = (n: Node, part?: string) => this.#win.getComputedStyle(n, part);
    let opacity = 1;
    for (const n of outwards(e)) {
      if (this.#endless.has(n)) return null;
      const s = look(n); opacity *= Number(s.opacity);
      for (const [, how, by] of s.filter.matchAll(/(opacity|blur)\(([\d.e-]+)/g)) if (how === 'opacity') opacity *= Number(by); else if (Number(by) >= Math.min(box.width, box.height) / 2) return 'blurred to nothing';
      const mask: string = s.maskImage ?? 'none', colours = mask.match(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g) ?? [];
      if (!/url\(|currentcolor/i.test(mask) && colours.length && colours.every(clear)) return 'hidden by a mask';
    }
    if (opacity < 0.1) return 'nearly transparent';
    if (box.width < 8 || box.height < 8) return 'smaller than 8 pixels';
    if ([[0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]].filter(([a, b]) => this.#hits(e, box.left + a * box.width, box.top + b * box.height)).length < 2) return 'covered around its middle';
    const text = (s: Node) => parseFloat(s.fontSize) >= 6 && !clear(s.webkitTextFillColor ?? s.color);
    const painted = (s: Node) => s.backgroundImage !== 'none' || (s.maskImage ?? 'none') !== 'none' || !clear(s.backgroundColor) || s.boxShadow !== 'none' || ['Top', 'Right', 'Bottom', 'Left'].some((side) => parseFloat(s[`border${side}Width`]) > 0 && !clear(s[`border${side}Color`]));
    const drawn = (n: Node, part: string) => { const s = look(n, part); return !/^(none|normal)$/.test(s.content) && (painted(s) || (/[^\s"]/.test(s.content) && text(s))); };
    const shows = (n: Node) => !!n.shadowRoot || (/^(svg|img|canvas|video|object|iframe|input|select|textarea)$/.test(n.localName) ? n.getBoundingClientRect().width > 4 : painted(look(n)) || drawn(n, '::before') || drawn(n, '::after') || ([...n.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && text(look(n))));
    return [e, ...e.querySelectorAll('*')].some(shows) ? null : 'empty';
  }
}

/** Nothing of a page reaches these: they stand in the element's own style, and no sheet wins over `!important` there. */
const SHAPE: [string, string][] = [['all', 'initial'], ['position', 'fixed'], ['display', 'block'], ['box-sizing', 'border-box'], ['width', 'max-content'], ['max-width', '50vw'], ['min-height', '44px'], ['background', 'ButtonFace'], ['color', 'ButtonText'], ['border', '1px solid ButtonText'], ['font', 'medium sans-serif'], ['view-transition-name', 'ice-theme-off']];
const INSIDE = ':host::backdrop{display:none!important}button{all:unset;display:block;box-sizing:border-box;width:100%;min-height:42px;padding:8px 12px;text-align:center;cursor:pointer}button:focus-visible{outline:3px solid;outline-offset:-5px}';
/** Where it may stand, the first free one first. */
const PLACES = [['bottom', 'right'], ['bottom', 'left'], ['top', 'right'], ['top', 'left']];

/** The control that R8 recommends: a popover that stays the last in the browser's top layer, with its button in a closed tree. */
export class Off implements Control {
  readonly #win: Node; readonly #doc: Node; readonly #fronts: Fronts; readonly #look: Look; readonly #tree: Node;
  readonly element: Node; readonly button: Node;
  #end: (() => void) | null = null;
  /** It had the focus when a modal dialog took it. */
  #back = false;
  #place = -1;

  constructor(win: Node, fronts: Fronts, look: Look, label: string, press: () => void) {
    const doc = win.document, off = doc.createElement('div'), tree = off.attachShadow({ mode: 'closed' }), sheet = new win.CSSStyleSheet(), button = doc.createElement('button');
    Object.assign(off, { popover: 'manual' }); for (const [name, value] of SHAPE) off.style.setProperty(name, value, 'important');
    sheet.replaceSync(INSIDE); tree.adoptedStyleSheets = [sheet]; // no `<style>` and no markup, which a page's own policy may forbid
    button.type = 'button'; button.textContent = label; button.addEventListener('click', press); tree.append(button);
    this.#win = win; this.#doc = doc; this.#fronts = fronts; this.#look = look; this.#tree = tree; this.element = off; this.button = button;
  }
  get focused(): boolean { return this.#tree.activeElement === this.button; }

  show(): void {
    if (this.#end) return;
    const doc = this.#doc, off = this.element;
    const raise = () => { if (this.#end) this.#raise(); };
    const opens = (e: Node) => {
      if (e.target === off) return;
      if (e.newState === 'open' && e.target.localName === 'dialog') this.#back = this.focused;
      this.#win.queueMicrotask(raise); this.#win.requestAnimationFrame(raise); // the second for what the browser itself opens, which comes after the event and before the draw
    };
    this.#end = () => { doc.removeEventListener('beforetoggle', opens, true); doc.removeEventListener('fullscreenchange', raise); doc.removeEventListener('close', raise, true); };
    doc.addEventListener('beforetoggle', opens, true); doc.addEventListener('fullscreenchange', raise); doc.addEventListener('close', raise, true);
    this.#look.control = off;
    try { this.#raise(); this.place(); } catch (e) { this.hide(); throw e; }
  }
  hide(): void { this.#end?.(); this.#end = null; this.#back = false; this.#look.control = null; this.element.remove(); }

  #raise(): void {
    const doc = this.#doc, off = this.element, home = this.#fronts.home(), had = this.focused, nowhere = !doc.activeElement || doc.activeElement === doc.body || !doc.activeElement.checkVisibility();
    if (off.matches(':popover-open')) off.hidePopover();
    if (off.parentNode !== home) home.append(off);
    off.showPopover();
    if (had || (this.#back && nowhere && home === doc.documentElement)) this.button.focus({ preventScroll: true });
    if (home === doc.documentElement) this.#back = false;
  }
  /** Where the page took it away, or opened something over it without telling. */
  settle(): void {
    if (!this.#end) return;
    const off = this.element;
    if (!off.isConnected || off.parentNode !== this.#fronts.home() || !off.matches(':popover-open')) this.#raise();
  }
  onTop(): void {
    if (!this.#end) return;
    this.settle();
    const b = this.element.getBoundingClientRect(); if (this.#doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) !== this.element) this.#raise();
  }
  /** It may not stand on a reserved command (R8), so it goes to the first corner without one. Where all have one it stays. */
  place(): void {
    if (!this.#end) return;
    const marked = [...this.#doc.querySelectorAll(MARKED)].filter((e) => !within(e, this.element)).map((e) => this.#look.box(e)).filter(Boolean);
    const free = () => { const a = this.element.getBoundingClientRect(); return !marked.some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom); };
    if (this.#place >= 0 && free()) return;
    const was = this.#place;
    for (const i of PLACES.keys()) { this.#at(i); if (free()) return; }
    this.#at(Math.max(was, 0));
  }
  #at(i: number): void {
    this.#place = i;
    for (const side of ['top', 'right', 'bottom', 'left']) this.element.style.setProperty(side, PLACES[i].includes(side) ? `env(safe-area-inset-${side}, 0px)` : 'auto', 'important');
  }
}

/** R8 in a browser. `watch` starts to note which dialog is in front, and has to run before the first look. */
export function browserReserved(doc: Node): ReservedPage & { watch(): () => void; off(label: string, press: () => void): Off; faults(): { command: string; what: string }[] } {
  const win = doc.defaultView, fronts = new Fronts(doc), look = new Look(win, fronts), controls = new Set<Off>();
  const off = (label: string, press: () => void) => { const c = new Off(win, fronts, look, label, press); controls.add(c); return c; };
  return {
    watch: () => fronts.follow(),
    faults: () => look.faults().map(({ command, what }) => ({ command, what })),
    marked: () => doc.querySelector(MARKED) !== null,
    look(sheets, moving) { for (const c of controls) { c.onTop(); c.place(); } return look.broken(sheets, moving); },
    off, control: off,
    later(ms, f) { const t = win.setTimeout(f, ms); return () => win.clearTimeout(t); },
    now: () => win.performance.now(),
    follow(changed) {
      const ends: (() => void)[] = [], own = (n: Node) => [...controls].some((c) => c.element === n), change = (e: Node) => { if (!own(e?.target)) changed('change'); };
      const on = (target: Node, type: string, f: (e: Node) => void = change) => { target.addEventListener(type, f, true); ends.push(() => target.removeEventListener(type, f, true)); };
      on(win, 'resize'); on(doc, 'toggle'); on(doc, 'change'); on(doc, 'fullscreenchange');
      on(doc, 'scroll', (e) => { if (e.target !== doc) look.scrolled.add(e.target); changed('scroll'); });
      for (const q of INPUT) on(win.matchMedia(q), 'change');
      const sizes = new win.ResizeObserver(() => changed('change')), seen = new win.IntersectionObserver(() => changed('change'), { threshold: [0, 0.5, 1] });
      const marks = () => { for (const e of doc.querySelectorAll(MARKED)) { sizes.observe(e); seen.observe(e); } };
      const changes = new win.MutationObserver((list: Node[]) => {
        for (const c of controls) c.settle();
        if (list.every((r) => own(r.target) || (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(own)))) return;
        marks(); changed('change');
      });
      changes.observe(doc, { subtree: true, childList: true, attributes: true }); marks();
      return () => { for (const end of ends) end(); changes.disconnect(); sizes.disconnect(); seen.disconnect(); look.scrolled.clear(); };
    },
  };
}
