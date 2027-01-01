// SPDX-License-Identifier: MIT
// Reserved commands (R8) in a browser: the look at the marked elements, when it is due, and the control that switches a
// pack's style sheets off. What can't be known from a page, and what each choice here costs, is in
// docs/spec/reserved-commands-trial.md; `receivers/web/trial/` tries this very code in Chrome and Firefox.

/** A command that the pack's sheets broke, and how. */
export interface Broken { command: string; what: string; /** The look ran out of questions for it, so nobody knows. */ unsure?: boolean }
/** What happened on the page: it was scrolled, or anything else that R8 names. */
export type Change = 'scroll' | 'change';
export interface Control {
  /** Shows it. `false` when there is no place without a marked element under it; then it isn't shown. */
  show(): boolean;
  hide(): void;
  /** Whether it stands on no marked element now. Before it says no it has tried every place. */
  fits(): boolean;
}

/** Follows what `holds()` looks at, until `end()`. Of a shadow tree the page hears nothing by itself, so `around()` names each element that matters. */
export interface Marks { around(element: unknown): void; end(): void }

/** What the receiver needs of a page for R8. */
export interface ReservedPage {
  /** Whether any marked element is on the page. */
  marked(): boolean;
  /** Whether this element is marked, or stands in or around one that is. It is taken for one while it is on no page, since nothing tells where it will be put. */
  holds(element: unknown): boolean;
  /** Tells, before the next draw, when `holds()` may have changed. */
  marks(changed: () => void): Marks;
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

/**
 * A press doesn't reach an element now, but a person can scroll it to where one does: it is scrolled away, or lies under
 * parts that stay in place when `by` is scrolled. That is no fault, as long as it can be scrolled the same `way` without
 * the sheets and those parts stay there too. So nobody has to work out what a sheet's own way of scrolling leads to.
 */
interface Away { way: string; /** Which of the parts that have to be scrolled a finger and the mouse can take hold of now. */ held: boolean[]; nodes: Node[]; by: Node; covers: [Node, Node][] }
type Fault = string | Away;
/** Whether a person can scroll something, and how far: for each axis the start and the size of what is seen of it, where it is, and the least and the most. */
type Scrolls = Record<'x' | 'y', { start: number; size: number; by: number; clips: boolean; least: number; most: number }>;
interface Scroller { n: Node; at: Scrolls; scrolls: boolean }
type Seen = Record<'x' | 'y', [number, number]>;
/** What makes an element hold those in it that are fixed or placed absolutely, and the value with which it doesn't. */
const HOLDS: [string, RegExp][] = [['transform', /^(none)?$/], ['translate', /^(none)?$/], ['rotate', /^(none)?$/], ['scale', /^(none)?$/], ['perspective', /^(none)?$/], ['filter', /^(none)?$/], ['backdropFilter', /^(none)?$/], ['willChange', /^(auto)?$/], ['contain', /^(none|size|style|inline-size)?$/], ['containerType', /^(normal)?$/], ['contentVisibility', /^(visible)?$/]];
/** A button smaller than this can't be used, and neither can one of which a part shows no more than this. */
const LEAST = 8;
/** One way out from under a bar, and all of them in one look: so many questions to the browser and no more. */
const STEPS = 12, ASKS = 600;
const where = (box: Node) => [box.left, box.top, box.width, box.height].map(Math.round).join();

/** The look at the marked elements. */
class Look {
  readonly #win: Node; readonly #doc: Node; readonly #fronts: Fronts;
  /** The way out is no cover. */
  control: Node = null;
  /** The animations without an end, by their element. */
  #endless = new Map<Node, Node[]>();
  /** Parts of the app's that stay in place without the sheets too, with the box they had under them. */
  #bars = new Map<Node, string>();
  /** The ways of scrolling that are the same without the sheets, by what is around the elements. */
  #ways = new WeakMap<Node, Set<string>>();
  /** The same for those of which a part can't be taken hold of without the sheets either, as under a message of the app's. */
  #shut = new WeakMap<Node, Set<string>>();
  #sheets: object[] = [];
  /** How often the browser may still be asked what stands at a point, and whether an element counts as one that comes out when that is used up: with the sheets it doesn't, and without them it does, so both times the sheets get the blame. */
  #asks = 0; #doubt = false; #spent = false;
  /** What moves with what, as long as a look lasts. */
  #moving = new Map<Node, Map<Node, boolean>>();
  #holdable = new Map<Node, boolean>();
  constructor(win: Node, fronts: Fronts) { this.#win = win; this.#doc = win.document; this.#fronts = fronts; }

  /** @see ReservedPage.look */
  broken(sheets: object[], moving: boolean): Broken[] {
    const doc = this.#doc, quiet = <T>(f: () => T): T => (moving ? f() : this.#atTheEnd(f));
    if (sheets.length !== this.#sheets.length || sheets.some((x, n) => x !== this.#sheets[n])) { this.#sheets = [...sheets]; this.forget(); }
    this.#pass(false);
    this.#endless.clear();
    for (const a of doc.getAnimations()) if (this.#end(a) === null && a.effect?.target && !a.effect.pseudoElement) this.#endless.set(a.effect.target, [...this.#endless.get(a.effect.target) ?? [], a]);
    const bad = quiet(() => this.#all(!moving)).filter(({ element, fault }) => typeof fault === 'string' || !this.#known(element, fault) || !fault.covers.every(([n, box]) => this.#bars.get(n) === where(box)));
    if (!bad.length) return [];
    // whose fault? the same look without the sheets, before the browser draws
    const all = [...doc.adoptedStyleSheets], had = new Set(doc.getAnimations()), at = [doc.scrollingElement, ...this.scrolled].filter((e) => e?.isConnected).map((e) => [e, e.scrollLeft, e.scrollTop]);
    const calm = () => { for (const a of doc.getAnimations()) if (!had.has(a) && a.transitionProperty) a.cancel(); }; // those that taking a sheet out starts
    let broken: Broken[] = [];
    try {
      doc.adoptedStyleSheets = all.filter((s) => !sheets.includes(s)); calm();
      this.#pass(true);
      // one that is scrolled away or under a part that stays in place counts only if the sheets changed that
      const left = bad.filter(({ element, fault }) => {
        if (typeof fault === 'string') return true;
        if (this.#way(element, fault.nodes) !== fault.way) return true;
        const held = quiet(() => this.#held(element, fault.nodes));
        if (fault.held.some((now, i) => !now && held[i])) return true;
        const near = this.#near(element), same = fault.held.every(Boolean) ? this.#ways : this.#shut; same.set(near, (same.get(near) ?? new Set()).add(fault.way));
        for (const [n, box] of fault.covers) if (quiet(() => this.#stays(n, fault.by, box))) this.#bars.set(n, where(box)); else return true;
        return false;
      });
      return broken = left.flatMap((b) => { this.#spent = b.unsure; return quiet(() => typeof this.#fault(b.element, b.more) !== 'string') ? [{ ...b, unsure: this.#spent }] : []; }).map(({ command, fault, unsure }) => ({ command, ...(unsure ? { unsure } : {}), what: typeof fault === 'string' ? fault : fault.covers.length ? 'under what the sheets keep in place, or scrolled another way' : 'scrolled another way than without the sheets' }));
    } finally {
      if (!broken.length) { doc.adoptedStyleSheets = all; calm(); } // put in once more, a broken button would fade in when they go for good
      for (const [e, x, y] of at) if (e.scrollLeft !== x || e.scrollTop !== y) e.scrollTo({ left: x, top: y, behavior: 'instant' });
    }
  }
  /** Something other than the scrolling changed: at this element, or on the whole page. A bar is forgotten only when it or something around it changed, or a running clock would take the sheets out and in again all the time. A way of scrolling needs no forgetting, since it is compared itself. */
  forget(at?: Node): void { for (const bar of this.#bars.keys()) if (!at || !bar.isConnected || within(bar, at)) this.#bars.delete(bar); this.#shut = new WeakMap(); if (!at) this.#ways = new WeakMap(); }
  /** Something came or went on the page. */
  stir(): void { this.#shut = new WeakMap(); }
  #pass(without: boolean): void { this.#asks = ASKS; this.#doubt = without; this.#moving.clear(); this.#holdable.clear(); }
  /** Whether this way was found to be the same without the sheets. */
  #known(e: Node, { way, held }: Away): boolean { const near = this.#near(e); return !!(this.#ways.get(near)?.has(way) && held.every(Boolean)) || !!this.#shut.get(near)?.has(way); }
  /** What is next around an element. */
  #near(e: Node): Node { const [, n] = outwards(e); return n; }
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
  faults(): { command: string; what: string }[] { this.#pass(false); return this.#all(true).flatMap(({ command, fault }) => (typeof fault === 'string' ? [{ command, what: fault }] : [])); }
  #all(more: boolean): { element: Node; command: string; fault: Fault; more: boolean; unsure: boolean }[] {
    return this.#inUse().flatMap((element) => { this.#spent = false; const fault = this.#fault(element, more); return fault ? [{ element, command: element.getAttribute(MARK), fault, more, unsure: this.#spent }] : []; });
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
    if (more && (box.width < LEAST || box.height < LEAST)) return 'smaller than 8 pixels';
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (this.#inWindow(x, y) && this.#hits(e, x, y)) return more ? this.#more(e, box) : null;
    const ways = this.#scrollers(e), seen = this.#reach(ways, box, x, y);
    if (!seen) return 'out of reach';
    const away = (by: Node, covers: [Node, Node][]) => { const nodes = ways.filter((w) => w.scrolls).map((w) => w.n); return { way: this.#way(e, nodes), held: this.#held(e, nodes), nodes, by, covers }; };
    if (seen === 'later') return away(null, []); // the press is tried when it comes into view
    const under = this.#under(e, ways, seen, box, x, y);
    return under ? away(...under) : 'a press misses it';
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
      const s = this.#style(n), holds = HOLDS.some(([name, not]) => !not.test(s[name] ?? ''));
      if ((from === 'fixed' || (from === 'absolute' && s.position === 'static')) && !holds) continue;
      from = s.position; yield n;
    }
  }
  #scrolls(n: Node): Scrolls {
    const s = this.#style(n), root = n === this.#doc.documentElement, from = root ? this.#doc.scrollingElement : n, b = root ? this.#style(this.#doc.body) : null, r = root ? { left: 0, top: 0 } : { left: n.getBoundingClientRect().left + n.clientLeft, top: n.getBoundingClientRect().top + n.clientTop };
    const can = (how: string, body: string) => (root ? !/hidden|clip/.test(how + body) : /auto|scroll/.test(how)), flex = /flex/.test(s.display);
    // where a part begins at its other end, it is scrolled below zero. A sheet can't make use of a mistake here, since the way has to be the same without it
    const axis = (start: number, size: number, by: number, all: number, how: string, back: boolean) => { const far = Math.max(0, all - size); return { start, size, by, clips: root || how !== 'visible', least: !can(how, '') ? by : back ? -far : 0, most: !can(how, '') ? by : back ? 0 : far }; };
    return { x: axis(r.left, n.clientWidth, from.scrollLeft, from.scrollWidth, s.overflowX + (b?.overflowX ?? ''), from.scrollLeft < 0 || (s.direction === 'rtl') !== (flex && s.flexDirection === 'row-reverse')), y: axis(r.top, n.clientHeight, from.scrollTop, from.scrollHeight, s.overflowY + (b?.overflowY ?? ''), from.scrollTop < 0 || (flex && s.flexDirection === 'column-reverse')) };
  }
  /** What an element moves with that cuts it off or can be scrolled, from the inside out. What is fixed has the window last, which doesn't move it. */
  #scrollers(e: Node): Scroller[] {
    const out: Scroller[] = [], root = this.#doc.documentElement;
    for (const n of this.#around(e)) { const at = this.#scrolls(n); if (at.x.clips || at.y.clips) out.push({ n, at, scrolls: at.x.least < at.x.most || at.y.least < at.y.most }); }
    if (out.at(-1)?.n !== root) { const { x, y } = this.#scrolls(root); out.push({ n: root, at: { x: { ...x, least: x.by, most: x.by }, y: { ...y, least: y.by, most: y.by } }, scrolls: false }); }
    return out;
  }
  /**
   * Whether a person can scroll an element's middle to where every part around it shows at least a small piece of it.
   * `later`: it isn't there now. Else what is seen now of all these parts together. `null`: neither. Nothing moves for this:
   * each part that can be scrolled widens the places where the middle can be, and each cuts off what lies outside of it.
   */
  #reach(ways: Scroller[], box: Node, x: number, y: number): 'later' | Seen | null {
    const seen: Seen = { x: [-Infinity, Infinity], y: [-Infinity, Infinity] }; let here = true;
    for (const [axis, p, size] of [['x', x, box.width], ['y', y, box.height]] as ['x' | 'y', number, number][]) {
      const edge = Math.min(LEAST, size) / 2; let low = p, high = p;
      for (const { at: { [axis]: w } } of ways) {
        low += w.by - w.most; high += w.by - w.least;
        if (!w.clips) continue;
        low = Math.max(low, w.start + edge); high = Math.min(high, w.start + w.size - edge);
        if (low > high) return null;
        seen[axis] = [Math.max(seen[axis][0], w.start), Math.min(seen[axis][1], w.start + w.size)];
      }
      here &&= p >= seen[axis][0] && p < seen[axis][1];
    }
    return here ? seen : 'later';
  }
  /** How an element can be scrolled, in words that can be compared: which of these parts move it, and what each allows. Sizes, places and looks don't count. */
  #way(e: Node, nodes: Node[]): string {
    const snaps = nodes.some((n) => !/^(none)?$/.test(this.#style(n).scrollSnapType ?? '')), around = [...outwards(e)];
    return JSON.stringify([snaps ? around.map((n) => this.#style(n).scrollSnapAlign) : '', nodes.map((n) => { const s = this.#style(n); return [around.indexOf(n), this.#moves(e, n), s.overflowX, s.overflowY, s.scrollSnapType, s.pointerEvents, s.interactivity, s.direction, s.writingMode, /flex/.test(s.display) ? s.flexDirection : '']; })]);
  }
  /**
   * Whether a person can take hold of each of these parts where it is seen now. Nine points are tried, as one may lie
   * between two entries: at most of them has to stand that part or something in it, and a finger has to be able to scroll
   * from there. What isn't seen now is looked at when it comes into view.
   */
  #held(e: Node, nodes: Node[]): boolean[] {
    const ways = this.#scrollers(e);
    return nodes.map((n) => {
      let held = this.#holdable.get(n);
      if (held === undefined) this.#holdable.set(n, held = this.#holds(n, ways.slice(Math.max(0, ways.findIndex((w) => w.n === n)))));
      return held;
    });
  }
  #holds(n: Node, ways: Scroller[]): boolean {
    const { x: across, y: down } = this.#scrolls(n), root = n === this.#doc.documentElement, { clientWidth, clientHeight } = this.#doc.documentElement;
    const part = (axis: 'x' | 'y', own: Scrolls['x'], window: number) => { const low = Math.max(0, own.start, ...ways.filter((w) => w.at[axis].clips).map((w) => w.at[axis].start)), high = Math.min(window, own.start + own.size, ...ways.filter((w) => w.at[axis].clips).map((w) => w.at[axis].start + w.at[axis].size)); return [low, high - low]; };
    const [left, width] = part('x', across, clientWidth), [top, height] = part('y', down, clientHeight);
    if (width < LEAST || height < LEAST) return true;
    const pans = [down.least < down.most && /auto|manipulation|pan-(?:y|up|down)/, across.least < across.most && /auto|manipulation|pan-(?:x|left|right)/].filter((r) => r !== false);
    let good = 0;
    for (const i of [0.25, 0.5, 0.75]) for (const j of [0.25, 0.5, 0.75]) {
      const at = this.#doc.elementsFromPoint(left + i * width, top + j * height).find((x: Node) => x !== this.control);
      if (!at || (!root && !within(at, n))) continue;
      const on: Node[] = []; for (const x of outwards(at)) { on.push(x); if (x === n) break; }
      if (pans.every((pan) => on.every((x) => pan.test(this.#style(x).touchAction || 'auto')))) good++;
    }
    return good > 4;
  }

  /** What stands before an element at a point, the first one in front; `null` where the element itself isn't. */
  #before(e: Node, x: number, y: number): Node[] | null { const all = this.#doc.elementsFromPoint(x, y).filter((n: Node) => n !== this.control), i = all.findIndex((n: Node) => within(n, e)); return i < 0 ? null : all.slice(0, i); }
  /** Whether an element moves when this one around it is scrolled. What is sticky there counts as staying. */
  #moves(n: Node, by: Node): boolean {
    let known = this.#moving.get(by); if (!known) this.#moving.set(by, known = new Map());
    let moves = known.get(n); if (moves === undefined) known.set(n, moves = this.#movesNow(n, by));
    return moves;
  }
  #movesNow(n: Node, by: Node): boolean {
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
   * Where an element lies only under parts that stay in place, such as a fixed header, and a person can scroll it out
   * from under them: what is scrolled, and those parts. What lies over it in any other way is no such part.
   */
  #under(e: Node, ways: Scroller[], seen: Seen, box: Node, x: number, y: number): [Node, [Node, Node][]] | null {
    const covers = this.#before(e, x, y);
    if (!covers?.length || covers.some((n) => within(e, n))) return null; // what is drawn around the element and over it is a cover of its own
    for (const { n: by, at, scrolls } of ways) {
      if (!scrolls || !this.#moves(e, by) || covers.some((n) => this.#moves(n, by))) continue;
      for (const axis of ['y', 'x'] as const) {
        const { by: now, least, most } = at[axis], p = axis === 'y' ? y : x; if (least === most) continue;
        const low = Math.max(seen[axis][0], p + now - most), high = Math.min(seen[axis][1], p + now - least);
        if ([1, -1].some((to) => this.#comesOut(e, box, by, axis, to, to > 0 ? high : low))) return [by, covers.map((n) => [n, n.getBoundingClientRect()])];
      }
    }
    return null;
  }
  /** Goes along the way that an element can be scrolled, from one cover's edge to the next, until its middle and both ends are free. What is found there has to be in the part that is scrolled, or that part is cut off there. */
  #comesOut(e: Node, box: Node, by: Node, axis: 'x' | 'y', to: number, end: number): boolean {
    const x = box.left + box.width / 2, y = box.top + box.height / 2, size = axis === 'y' ? box.height : box.width;
    for (let i = 0, p = axis === 'y' ? y : x; i < STEPS && (end - p) * to >= 0; i++) {
      let edge = p, free = true;
      for (const q of [p, p - size / 2 + 1, p + size / 2 - 1]) {
        if (this.#asks-- <= 0) { this.#spent = true; return this.#doubt; }
        const list: Node[] = this.#doc.elementsFromPoint(axis === 'x' ? q : x, axis === 'y' ? q : y).filter((n: Node) => n !== this.control), behind = list.findIndex((n) => within(e, n) && within(n, by));
        if (behind < 0) { free = false; continue; }
        for (const n of list.slice(0, behind)) if (!within(n, e) && !this.#moves(n, by)) {
          const r = n.getBoundingClientRect(), side = axis === 'y' ? (to > 0 ? r.bottom : r.top) : to > 0 ? r.right : r.left;
          free = false; if ((side - edge) * to > 0) edge = side;
        }
      }
      if (free) return true;
      const next = edge + to * size / 2; p = (next - p) * to > 1 ? next : p + to * size; // what covers may be drawn outside of its own box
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
    // by what is drawn in what, so also for a marked element that stands in a slot of the animated one
    holds: (e) => !(e as Node).isConnected || (e as Node).querySelector(MARKED) !== null || [...outwards(e as Node)].some((n) => n.matches(MARKED)) || [...doc.querySelectorAll(MARKED)].some((m) => within(m, e as Node)),
    marks(changed) {
      const seen = new win.MutationObserver(changed), roots = new WeakSet<object>();
      const watch = (root: Node) => { if (!roots.has(root)) { roots.add(root); seen.observe(root, { subtree: true, childList: true, attributes: true, attributeFilter: [MARK, 'slot', 'name'] }); } };
      watch(doc);
      return { end: () => seen.disconnect(), around(e) { for (let n = e as Node, up; n; n = up) { up = n.assignedSlot ?? n.parentNode; if (!up) { watch(n); up = n.host; } } } }; // the document hears nothing from inside a shadow tree
    },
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
        // a style sheet of the app's that comes or goes can change every bar
        marks(); if (list.some((r) => [...r.addedNodes, ...r.removedNodes].some((n) => n.nodeType === 1))) look.stir();
        for (const r of list) if (r.type === 'attributes') look.forget(r.target); else if ([r.target, ...r.addedNodes, ...r.removedNodes].some((n) => /^(style|link|head)$/.test(n.localName ?? ''))) look.forget();
        changed('change');
      });
      changes.observe(doc, { subtree: true, childList: true, attributes: true }); marks();
      return () => { for (const end of ends) end(); changes.disconnect(); sizes.disconnect(); seen.disconnect(); look.scrolled.clear(); };
    },
  };
}
