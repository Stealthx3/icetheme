// SPDX-License-Identifier: MIT
// Reserved commands (R8) in a browser: the look at the marked elements, when it is due, and the control that switches a
// pack's style sheets off. What can't be known from a page, and what each choice here costs, is in
// docs/spec/reserved-commands-trial.md; `receivers/web/trial/` tries this very code in Chrome and Firefox.

/** A command that the pack's sheets broke, and how. */
export interface Broken { command: string; what: string }
/** What happened on the page: it was scrolled, or anything else that R8 names. */
export type Change = 'scroll' | 'change';
export interface Control {
  /** Shows it. `false` when there is no place without a marked element under it; then it isn't shown. */
  show(): boolean;
  hide(): void;
  /** Whether it stands on no marked element now. Before it says no it has tried every place. */
  fits(): boolean;
}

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

/** An element lies under these parts, which stay in place when `by` is scrolled, and it can be scrolled out from under them. That is no fault, unless the sheets put one there. */
interface Under { by: Node; covers: [Node, Node][] }
type Fault = string | Under;
/** Whether a person can scroll something, and how far: for each axis the start and the size of what is seen of it, where it is, and the least and the most. */
type Scrolls = Record<'x' | 'y', { start: number; size: number; by: number; least: number; most: number }>;
const where = (box: Node) => [box.left, box.top, box.width, box.height].map(Math.round).join();

/** The look at the marked elements. */
class Look {
  readonly #win: Node; readonly #doc: Node; readonly #fronts: Fronts;
  /** The way out is no cover. */
  control: Node = null;
  /** The animations without an end, by their element. */
  #endless = new Map<Node, Node[]>();
  /** Parts of the app's that stay in place without the sheets too, with the box they had under them. True until the page changes; scrolling changes nothing about it. */
  #known = new WeakMap<Node, string>();
  #sheets: object[] = [];
  constructor(win: Node, fronts: Fronts) { this.#win = win; this.#doc = win.document; this.#fronts = fronts; }

  /** @see ReservedPage.look */
  broken(sheets: object[], moving: boolean): Broken[] {
    const doc = this.#doc, quiet = <T>(f: () => T): T => (moving ? f() : this.#atTheEnd(f));
    if (sheets.length !== this.#sheets.length || sheets.some((x, n) => x !== this.#sheets[n])) { this.#sheets = [...sheets]; this.forget(); }
    this.#endless.clear();
    for (const a of doc.getAnimations()) if (this.#end(a) === null && a.effect?.target && !a.effect.pseudoElement) this.#endless.set(a.effect.target, [...this.#endless.get(a.effect.target) ?? [], a]);
    const bad = quiet(() => this.#all(!moving)).filter(({ fault }) => typeof fault === 'string' || !fault.covers.every(([n, box]) => this.#known.get(n) === where(box)));
    if (!bad.length) return [];
    // whose fault? the same look without the sheets, before the browser draws
    const all = [...doc.adoptedStyleSheets], had = new Set(doc.getAnimations()), at = [doc.scrollingElement, ...this.scrolled].filter((e) => e?.isConnected).map((e) => [e, e.scrollLeft, e.scrollTop]);
    const calm = () => { for (const a of doc.getAnimations()) if (!had.has(a) && a.transitionProperty) a.cancel(); }; // those that taking a sheet out starts
    let broken: Broken[] = [];
    try {
      doc.adoptedStyleSheets = all.filter((s) => !sheets.includes(s)); calm();
      // an element under a part that stays in place counts only if the sheets put that part there
      const left = bad.filter(({ fault }) => typeof fault === 'string' || !quiet(() => fault.covers.every(([n, box]) => this.#stays(n, fault.by, box))));
      for (const { fault } of bad) if (typeof fault !== 'string' && !left.some((b) => b.fault === fault)) for (const [n, box] of fault.covers) this.#known.set(n, where(box));
      return broken = left.filter(({ element, more }) => quiet(() => typeof this.#fault(element, more) !== 'string')).map(({ command, fault }) => ({ command, what: typeof fault === 'string' ? fault : 'under what the sheets keep in place' }));
    } finally {
      if (!broken.length) { doc.adoptedStyleSheets = all; calm(); } // put in once more, a broken button would fade in when they go for good
      for (const [e, x, y] of at) if (e.scrollLeft !== x || e.scrollTop !== y) e.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
  }
  /** Something other than the scrolling changed on the page. */
  forget(): void { this.#known = new WeakMap(); }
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
  faults(): { command: string; what: string }[] { return this.#all(true).flatMap(({ command, fault }) => (typeof fault === 'string' ? [{ command, what: fault }] : [])); }
  #all(more: boolean): { element: Node; command: string; fault: Fault; more: boolean }[] {
    return this.#inUse().flatMap((element) => { const fault = this.#fault(element, more); return fault ? [{ element, command: element.getAttribute(MARK), fault, more }] : []; });
  }
  #inUse(): Node[] { const modal = this.#fronts.modal(); return [...this.#doc.querySelectorAll(MARKED)].filter((e) => !this.#putAway(e, modal)); }
  #putAway(e: Node, modal: Node): boolean {
    for (const n of outwards(e)) if (n.hidden || n.inert || (n.localName === 'dialog' && !n.open) || (n.popover && !n.matches(':popover-open'))) return true;
    return !!modal && !within(e, modal);
  }
  /** What is wrong with an element, or null. */
  #fault(e: Node, more: boolean): Fault | null {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return 'not drawn';
    for (const n of outwards(e)) if (/opacity\(0%?\)/.test(this.#style(n).filter)) return 'not drawn'; // a filter makes it as transparent as `opacity` does
    const box = this.box(e);
    if (!box) return 'no size';
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (this.#inWindow(x, y) && this.#hits(e, x, y)) return more ? this.#more(e, box) : null;
    const reach = this.#reach(e, x, y);
    return reach === 'later' ? null : reach === null ? 'out of reach' : this.#under(e, box, x, y) ?? 'a press misses it'; // `later`: the press is tried when it comes into view
  }
  #style(n: Node, part?: string): Node { return this.#win.getComputedStyle(n, part); }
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
  /** What an element moves with, from the inside out. One that is fixed stays where it is, and an absolute one passes what isn't positioned. Ends with the root element, unless something is fixed on the way. */
  *#around(e: Node): Generator<Node> {
    const root = this.#doc.documentElement;
    let from = this.#style(e).position;
    for (const n of [...outwards(e)].slice(1)) {
      if (n === root) { if (from !== 'fixed') yield n; return; }
      const s = this.#style(n), holds = s.transform !== 'none' || s.filter !== 'none' || /layout|paint|strict|content/.test(s.contain);
      if ((from === 'fixed' || (from === 'absolute' && s.position === 'static')) && !holds) continue;
      from = s.position; yield n;
    }
  }
  #scrolls(n: Node): Scrolls {
    const s = this.#style(n), root = n === this.#doc.documentElement, from = root ? this.#doc.scrollingElement : n, b = root ? this.#style(this.#doc.body) : null, r = root ? { left: 0, top: 0 } : { left: n.getBoundingClientRect().left + n.clientLeft, top: n.getBoundingClientRect().top + n.clientTop };
    const can = (how: string, body: string) => (root ? !/hidden|clip/.test(how + body) : /auto|scroll/.test(how)), w = Math.max(0, from.scrollWidth - n.clientWidth), h = Math.max(0, from.scrollHeight - n.clientHeight), x = can(s.overflowX, b?.overflowX), y = can(s.overflowY, b?.overflowY), back = s.direction === 'rtl' || from.scrollLeft < 0, up = s.flexDirection === 'column-reverse' || from.scrollTop < 0;
    return { x: { start: r.left, size: n.clientWidth, by: from.scrollLeft, least: !x ? from.scrollLeft : back ? -w : 0, most: !x ? from.scrollLeft : back ? 0 : w }, y: { start: r.top, size: n.clientHeight, by: from.scrollTop, least: !y ? from.scrollTop : up ? -h : 0, most: !y ? from.scrollTop : up ? 0 : h } };
  }
  /** Whether this point of an element is in sight now (`here`), or a person can scroll to it (`later`), in the page or in a part of it. Worked out, so that nothing moves. `null`: neither. */
  #reach(e: Node, x: number, y: number): 'here' | 'later' | null {
    const root = this.#doc.documentElement, at = { x, y };
    let later = false, held = false;
    for (const n of this.#around(e)) {
      held = n === root;
      const s = this.#style(n);
      if (!held && s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const scrolls = this.#scrolls(n);
      for (const axis of ['x', 'y'] as const) {
        const { start, size, by, least, most } = scrolls[axis], p = at[axis];
        if (p >= start && p < start + size) continue;
        if (least === most || p - start + by < least || p - start + by >= most + size) return null;
        at[axis] = start + size / 2; later = true;
      }
    }
    return held || this.#inWindow(at.x, at.y) ? (later ? 'later' : 'here') : null;
  }

  /** What stands before an element at a point, the first one in front; `null` where the element itself isn't. */
  #before(e: Node, x: number, y: number): Node[] | null { const all = this.#doc.elementsFromPoint(x, y).filter((n: Node) => n !== this.control), i = all.findIndex((n: Node) => within(n, e)); return i < 0 ? null : all.slice(0, i); }
  /** Whether an element moves when this one around it is scrolled. What is sticky there counts as staying. */
  #moves(n: Node, by: Node): boolean {
    let sticky = this.#style(n).position === 'sticky';
    for (const a of this.#around(n)) {
      if (a === by) return !sticky;
      const s = this.#style(a);
      if (a !== this.#doc.body && (s.overflowX !== 'visible' || s.overflowY !== 'visible')) sticky = false; // it sticks in there, and moves with that
      sticky ||= s.position === 'sticky';
    }
    return false;
  }
  /**
   * Where an element lies only under parts that stay in place, such as a fixed header, and a person can scroll all of it
   * out from under them: those parts. What lies over it in any other way is no such part.
   */
  #under(e: Node, box: Node, x: number, y: number): Under | null {
    const covers = this.#before(e, x, y);
    if (!covers?.length || covers.some((n) => within(e, n))) return null; // what is drawn around the element and over it is a cover of its own
    for (const by of this.#around(e)) {
      if (!this.#moves(e, by) || covers.some((n) => this.#moves(n, by))) continue;
      const scrolls = this.#scrolls(by);
      if ((['y', 'x'] as const).some((axis) => [1, -1].some((to) => this.#comesOut(e, box, by, scrolls, axis, to)))) return { by, covers: covers.map((n) => [n, n.getBoundingClientRect()]) };
    }
    return null;
  }
  /** Goes along the way that an element can be scrolled, from one cover's edge to the next, until all of it is free. */
  #comesOut(e: Node, box: Node, by: Node, scrolls: Scrolls, axis: 'x' | 'y', to: number): boolean {
    const half = { x: box.width / 2, y: box.height / 2 }, at = { x: box.left + half.x, y: box.top + half.y }, { start, size, by: now, least, most } = scrolls[axis], was = at[axis];
    const end = to > 0 ? Math.min(was + now - least, start + size - half[axis]) : Math.max(was - (most - now), start + half[axis]);
    for (let i = 0; i < 40; i++) {
      let edge: number | null = null, free = true;
      for (const i of [0, 1 - half.x, half.x - 1]) for (const j of [0, 1 - half.y, half.y - 1]) {
        const list: Node[] = this.#doc.elementsFromPoint(at.x + i, at.y + j).filter((n: Node) => n !== this.control), behind = list.findIndex((n) => within(e, n));
        if (behind < 0) { free = false; continue; }
        for (const n of list.slice(0, behind)) if (!within(n, e) && !this.#moves(n, by)) {
          free = false;
          const r = n.getBoundingClientRect(), side = axis === 'y' ? (to > 0 ? r.bottom : r.top) : to > 0 ? r.right : r.left;
          if (edge === null || (side - edge) * to > 0) edge = side;
        }
      }
      if (free) return true;
      const next = edge === null ? NaN : edge + to * half[axis], step = (next - at[axis]) * to > 0.5 ? next : at[axis] + to * 8; // 8: what covers is drawn outside of its own box
      if ((step - end) * to > 1) return false;
      at[axis] = step;
    }
    return false;
  }
  /** Whether a part stays in place without the sheets too, and there. */
  #stays(n: Node, by: Node, box: Node): boolean {
    const r = n.getBoundingClientRect();
    return !this.#moves(n, by) && r.left < box.right && box.left < r.right && r.top < box.bottom && box.top < r.bottom && this.#doc.elementsFromPoint(r.left + r.width / 2, r.top + r.height / 2).includes(n);
  }

  /** What is seen of each marked element in use, for the control, which may not stand on one. */
  seen(): { left: number; top: number; right: number; bottom: number }[] {
    return this.#inUse().flatMap((e) => {
      const b = this.box(e);
      if (!b) return [];
      const seen = { left: b.left, top: b.top, right: b.right, bottom: b.bottom };
      for (const n of this.#around(e)) { const s = this.#style(n); if (n === this.#doc.documentElement || n === this.#doc.body || (s.overflowX === 'visible' && s.overflowY === 'visible')) continue; const r = n.getBoundingClientRect(); seen.left = Math.max(seen.left, r.left); seen.top = Math.max(seen.top, r.top); seen.right = Math.min(seen.right, r.right); seen.bottom = Math.min(seen.bottom, r.bottom); }
      return seen.left < seen.right && seen.top < seen.bottom ? [seen] : [];
    });
  }

  /**
   * More than R8 asks for. Only what plainly hides counts: a glow, cut corners, a blend, a dark icon or a picture as a mask
   * can be harmless, and no page can tell. Then the sheet stays, and the way out is there. Where an animation without an end
   * changes how faint something is, that isn't plain either, since this may be the one moment.
   */
  #more(e: Node, box: Node): string | null {
    const look = (n: Node, part?: string) => this.#style(n, part);
    let opacity = 1;
    for (const n of outwards(e)) {
      const s = look(n), pulses = this.#endless.get(n)?.some((a) => a.effect.getKeyframes().some((k: object) => 'opacity' in k || 'filter' in k));
      if (!pulses) opacity *= Number(s.opacity);
      if (!pulses) for (const [, how, by] of s.filter.matchAll(/(opacity|blur)\(([\d.e-]+)/g)) if (how === 'opacity') opacity *= Number(by); else if (Number(by) >= Math.min(box.width, box.height) / 2) return 'blurred to nothing';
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
const SHAPE: [string, string][] = [['all', 'initial'], ['position', 'fixed'], ['display', 'block'], ['box-sizing', 'border-box'], ['width', 'max-content'], ['max-width', '30vw'], ['height', 'max-content'], ['min-height', '44px'], ['background', 'ButtonFace'], ['color', 'ButtonText'], ['border', '1px solid ButtonText'], ['font', 'medium sans-serif'], ['view-transition-name', 'ice-theme-off']];
/** A root such as `[popover]` takes the control in too: then a sheet could draw over it with these. */
const INSIDE = ':host::backdrop,:host::before,:host::after{display:none!important}button{all:unset;display:block;box-sizing:border-box;width:100%;min-height:42px;padding:8px 12px;text-align:center;cursor:pointer}button:focus-visible{outline:3px solid;outline-offset:-5px}';
/** Where it may stand, the first free one first. */
const PLACES = [['bottom', 'right'], ['bottom', 'left'], ['top', 'right'], ['top', 'left'], ['bottom', 'left', 'right'], ['top', 'left', 'right'], ['right', 'top', 'bottom'], ['left', 'top', 'bottom']];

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

  show(): boolean {
    if (this.#end) return this.fits();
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
    try { this.#raise(); if (this.fits()) return true; } catch (e) { this.hide(); throw e; }
    this.hide(); return false;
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
  #free(): boolean { const a = this.element.getBoundingClientRect(); return !this.#look.seen().some((b) => a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom); }
  /** It may not stand on a reserved command (R8), so it goes to the first place without one: the corners, then the middles of the edges. */
  fits(): boolean {
    if (!this.#end || (this.#place >= 0 && this.#free())) return true;
    const was = this.#place;
    for (const i of PLACES.keys()) { this.#at(i); if (this.#free()) return true; }
    this.#at(Math.max(was, 0)); return false;
  }
  #at(i: number): void {
    this.#place = i;
    const at = PLACES[i], set = (name: string, value: string) => this.element.style.setProperty(name, value, 'important');
    for (const side of ['top', 'right', 'bottom', 'left']) { set(side, at.includes(side) ? `env(safe-area-inset-${side}, 0px)` : 'auto'); set(`margin-${side}`, at.length > 2 && side !== at[0] ? 'auto' : '0'); }
  }
}

/** R8 in a browser. `watch` starts to note which dialog is in front, and has to run before the first look. */
export function browserReserved(doc: Node): ReservedPage & { watch(): () => void; off(label: string, press: () => void): Off; faults(): { command: string; what: string }[] } {
  const win = doc.defaultView, fronts = new Fronts(doc), look = new Look(win, fronts), controls = new Set<Off>();
  const off = (label: string, press: () => void) => { const c = new Off(win, fronts, look, label, press); controls.add(c); return c; };
  return {
    watch: () => fronts.follow(),
    faults: () => look.faults(),
    marked: () => doc.querySelector(MARKED) !== null,
    look(sheets, moving) { for (const c of controls) { c.onTop(); c.fits(); } return look.broken(sheets, moving); },
    off, control: off,
    later(ms, f) { const t = win.setTimeout(f, ms); return () => win.clearTimeout(t); },
    now: () => win.performance.now(),
    follow(changed) {
      const ends: (() => void)[] = [], own = (n: Node) => [...controls].some((c) => c.element === n), change = (e: Node) => { if (!own(e?.target)) { look.forget(); changed('change'); } };
      const on = (target: Node, type: string, f: (e: Node) => void = change) => { target.addEventListener(type, f, true); ends.push(() => target.removeEventListener(type, f, true)); };
      on(win, 'resize'); on(doc, 'toggle'); on(doc, 'change'); on(doc, 'fullscreenchange');
      on(doc, 'scroll', (e) => { if (e.target !== doc) look.scrolled.add(e.target); changed('scroll'); });
      for (const q of INPUT) on(win.matchMedia(q), 'change');
      const sizes = new win.ResizeObserver(() => changed('change')), seen = new win.IntersectionObserver(() => changed('change'), { threshold: [0, 0.5, 1] });
      const marks = () => { for (const e of doc.querySelectorAll(MARKED)) { sizes.observe(e); seen.observe(e); } };
      const changes = new win.MutationObserver((list: Node[]) => {
        for (const c of controls) c.settle();
        if (list.every((r) => own(r.target) || (r.type === 'childList' && [...r.addedNodes, ...r.removedNodes].every(own)))) return;
        marks(); look.forget(); changed('change');
      });
      changes.observe(doc, { subtree: true, childList: true, attributes: true }); marks();
      return () => { for (const end of ends) end(); changes.disconnect(); sizes.disconnect(); seen.disconnect(); look.scrolled.clear(); };
    },
  };
}
