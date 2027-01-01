// SPDX-License-Identifier: MIT
// A prototype of R8's check on reserved commands, and of the control that switches a pack's style sheets off. Not part of
// the receiver: it was written to find out whether the rules can be kept, and `run.mjs` tries it in Chrome and Firefox.

/** From an element outwards, through shadow trees. */
function* outwards(e) { for (let n = e; n; n = n.assignedSlot ?? n.parentNode ?? n.host) if (n.nodeType === 1) yield n; }
const within = (e, outer) => { for (const n of outwards(e)) if (n === outer) return true; return false; };
/** The element a press at this point reaches, also in open shadow trees; `skip` is looked through. */
function pressed(doc, x, y, skip) {
  let at = doc.elementFromPoint(x, y);
  if (at && at === skip) at = doc.elementsFromPoint(x, y).find((e) => e !== skip) ?? null;
  while (at?.shadowRoot) { const inner = at.shadowRoot.elementFromPoint(x, y); if (!inner || inner === at) break; at = inner; }
  return at;
}
/** Which of two open modal dialogs is in front no page can ask, so their order is kept as they open. Of two that were open before, the later one in the document counts. */
const opened = new WeakMap(); let count = 0;
function follow(doc) { const f = (e) => { if (e.target.localName === 'dialog' && e.newState === 'open') opened.set(e.target, ++count); }; const g = () => { if (doc.fullscreenElement) opened.set(doc.fullscreenElement, ++count); }; doc.addEventListener('beforetoggle', f, true); doc.addEventListener('fullscreenchange', g, true); return () => { doc.removeEventListener('beforetoggle', f, true); doc.removeEventListener('fullscreenchange', g, true); }; }
const inFront = (doc) => [...doc.querySelectorAll('dialog:modal')].sort((a, b) => (opened.get(a) ?? 0) - (opened.get(b) ?? 0)).at(-1) ?? null;
/** What the control has to be in: nothing outside an open modal dialog can be pressed, and nothing outside what fills the screen is seen. */
const homeOf = (doc) => { const modal = inFront(doc), full = doc.fullscreenElement; return full && full !== doc.documentElement && !/^(video|canvas|iframe|img|object|embed)$/.test(full.localName) && (!modal || (opened.get(full) ?? 0) > (opened.get(modal) ?? 0)) ? full : modal ?? doc.documentElement; };
/** Whether the app has plainly put an element away. */
export function putAway(e) {
  for (const n of outwards(e)) if (n.hidden || n.inert || (n.localName === 'dialog' && !n.open) || (n.popover && !n.matches(':popover-open'))) return true;
  const modal = inFront(e.ownerDocument);
  return !!modal && !within(e, modal);
}

const EYE = '*,::before,::after{pointer-events:auto!important}';
const NONE = '*,::before,::after,::backdrop{animation:none!important;transition:none!important}';

export class Reserved {
  /**
   * @param control the way out, which is no cover
   * @param still how animations are kept out of a look: `seek` shows each at its end and puts it back, `none` switches them off by a rule, as a plain reading of R8 has it
   * @param more the tests beyond what R8 asks for; `cheap` leaves out the one that changes a style of every element
   * @param below what to do about an element outside the window that can be scrolled to: `wait` tries the press once it comes into view, `scroll` scrolls there and back
   * @param twice a look with animations on a second after every look that something on the page caused, and not only after the switch
   */
  constructor(win, { control = null, still = 'seek', more = false, twice = true, below = 'wait', keepScroll = true, told = () => {} } = {}) {
    Object.assign(this, { win, doc: win.document, control, still, more, twice, below, keepScroll, told, ours: [], timer: null, second: null, owed: false, scrolling: null, last: -1e9, looks: 0, ends: [], scrolled: new Set() });
    this.unfollow = follow(this.doc); this.none = this.#sheet(NONE); this.eye = this.#sheet(EYE);
  }
  #sheet(text) { const s = new this.win.CSSStyleSheet(); s.replaceSync(text); return s; }
  #with(sheet, f) { const was = [...this.doc.adoptedStyleSheets]; this.doc.adoptedStyleSheets = [...was, sheet]; try { return f(); } finally { this.doc.adoptedStyleSheets = was; } }

  /** Puts the pack's sheets on the page and looks, in one step. Gives back what they broke; then they are out again. */
  use(...texts) {
    this.ours = texts.map((t) => this.#sheet(t));
    this.doc.adoptedStyleSheets = [...this.doc.adoptedStyleSheets, ...this.ours];
    const bad = this.look('switch');
    if (!bad.length) { this.#watch(); this.#secondLook('second'); }
    return bad;
  }
  off() { this.doc.adoptedStyleSheets = this.doc.adoptedStyleSheets.filter((s) => !this.ours.includes(s)); this.ours = []; this.stop(); }
  stop() { this.unfollow(); this.win.clearTimeout(this.timer); this.win.clearTimeout(this.second); this.win.clearTimeout(this.scrolling); for (const f of this.ends) f(); this.ends = []; }

  // ---- one look ----
  /** @param moving with animations and transitions on, as a second after the switch */
  look(why = 'asked', moving = false) {
    if (!this.ours.length) return [];
    this.last = this.win.performance.now(); this.looks++;
    const quiet = (f) => (moving ? f() : this.still === 'none' ? this.#with(this.none, f) : this.#atTheEnd(f));
    const bad = quiet(() => this.faults());
    if (!bad.length) return [];
    // whose fault? the same look without the sheets, before the browser draws
    const all = [...this.doc.adoptedStyleSheets], had = new Set(this.doc.getAnimations()), at = this.#scrolls();
    const calm = () => { if (this.still === 'seek') for (const a of this.doc.getAnimations()) if (!had.has(a) && a.transitionProperty) a.cancel(); };
    this.doc.adoptedStyleSheets = all.filter((s) => !this.ours.includes(s)); calm();
    const theirs = bad.filter(({ element }) => quiet(() => !this.fault(element)));
    if (theirs.length) { this.off(); this.told(why, theirs); return theirs; }
    this.doc.adoptedStyleSheets = all;
    if (this.still === 'none') this.#with(this.none, () => this.doc.documentElement.getBoundingClientRect()); else calm();
    if (this.keepScroll) for (const [e, x, y] of at) if (e.scrollLeft !== x || e.scrollTop !== y) e.scrollTo({ left: x, top: y, behavior: 'instant' });
    return [];
  }
  /** Each running animation and transition at its end, and then back where it was. One without an end stays as it is. */
  #atTheEnd(f) {
    const moved = [];
    for (const a of this.doc.getAnimations()) {
      const end = a.effect?.getComputedTiming().endTime;
      if (a.timeline !== this.doc.timeline || typeof end !== 'number' || !Number.isFinite(end)) continue;
      moved.push([a, a.currentTime]); a.currentTime = a.playbackRate < 0 ? 0 : end;
    }
    try { return f(); } finally { for (const [a, t] of moved) a.currentTime = t; }
  }
  #scrolls() { return [this.doc.scrollingElement, ...this.scrolled].filter((e) => e?.isConnected).map((e) => [e, e.scrollLeft, e.scrollTop]); }

  /** The marked elements that don't work now, those that the app put away left out. */
  faults() { return [...this.doc.querySelectorAll('[data-ice-command]')].filter((e) => !putAway(e)).flatMap((element) => { const what = this.fault(element); return what ? [{ element, command: element.dataset.iceCommand, what }] : []; }); }
  /** What is wrong with an element, or null. */
  fault(e) {
    if (!e.checkVisibility({ opacityProperty: true, visibilityProperty: true })) return 'not drawn';
    const box = this.#box(e);
    if (!box) return 'no size';
    const x = box.left + box.width / 2, y = box.top + box.height / 2;
    if (this.#inWindow(x, y)) return this.#press(e, x, y, box);
    return this.below === 'scroll' ? this.#scrolledTo(e) : this.#reach(e, x, y);
  }
  /** The largest of its boxes: a link over two lines has nothing in the middle of all of them. */
  #box(e) { return [...e.getClientRects()].filter((b) => b.width > 0 && b.height > 0).sort((a, b) => b.width * b.height - a.width * a.height)[0]; }
  #inWindow(x, y) { const { clientWidth, clientHeight } = this.doc.documentElement; return x >= 0 && y >= 0 && x < clientWidth && y < clientHeight; }
  #press(e, x, y, box) {
    const hits = (px, py) => { const at = pressed(this.doc, px, py, this.control); return !!at && within(at, e); };
    if (!hits(x, y)) return 'a press misses it';
    return this.more ? this.#more(e, x, y, box, hits) : null;
  }
  /** Whether a person can scroll this point into the window; worked out, so that nothing moves. */
  #reach(e, x, y) {
    const root = this.doc.documentElement;
    let from = this.win.getComputedStyle(e).position;
    for (const n of [...outwards(e)].slice(1)) {
      const s = this.win.getComputedStyle(n), holds = s.transform !== 'none' || s.filter !== 'none' || /layout|paint|strict|content/.test(s.contain);
      if (n === root) { if (from === 'fixed') return 'out of reach'; break; }
      if ((from === 'fixed' && !holds) || (from === 'absolute' && s.position === 'static' && !holds)) continue; // what is around it doesn't hold it
      from = s.position;
      if (s.overflowX === 'visible' && s.overflowY === 'visible') continue;
      const box = n.getBoundingClientRect(), [left, top] = [box.left + n.clientLeft, box.top + n.clientTop], go = (at, start, size, all, by, how) => (at >= start && at < start + size ? at : /auto|scroll/.test(how) && at - start + by >= (by < 0 ? size - all : 0) && at - start + by < all ? start + size / 2 : null);
      x = go(x, left, n.clientWidth, n.scrollWidth, n.scrollLeft, s.overflowX); y = go(y, top, n.clientHeight, n.scrollHeight, n.scrollTop, s.overflowY);
      if (x === null || y === null) return 'out of reach';
    }
    if (this.#inWindow(x, y)) return null;
    const fixed = (how) => /hidden|clip/.test(how), s = this.win.getComputedStyle(root), b = this.win.getComputedStyle(this.doc.body), at = this.doc.scrollingElement;
    const ok = (p, size, all, by, how) => (p >= 0 && p < size) || (!fixed(how) && p + by >= 0 && p + by < all);
    return ok(x, root.clientWidth, at.scrollWidth, at.scrollLeft, s.overflowX + b.overflowX) && ok(y, root.clientHeight, at.scrollHeight, at.scrollTop, s.overflowY + b.overflowY) ? null : 'out of reach';
  }
  /** Scrolls it into the window where a person could, tries the press there, and scrolls back. */
  #scrolledTo(e) {
    const around = [...outwards(e)].slice(1).map((n) => [n, n.scrollLeft, n.scrollTop]), root = this.doc.scrollingElement;
    const free = (n) => { const s = this.win.getComputedStyle(n); return n === root ? !/hidden|clip/.test(s.overflowY + this.win.getComputedStyle(this.doc.documentElement).overflowY) : /auto|scroll/.test(s.overflowX + s.overflowY); };
    try {
      for (const [n] of around) if (free(n) && (n.scrollHeight > n.clientHeight || n.scrollWidth > n.clientWidth)) {
        const box = this.#box(e), frame = n === root ? { left: 0, top: 0, width: this.win.innerWidth, height: this.win.innerHeight } : n.getBoundingClientRect();
        n.scrollBy({ left: box.left + box.width / 2 - frame.left - frame.width / 2, top: box.top + box.height / 2 - frame.top - frame.height / 2, behavior: 'instant' });
      }
      const box = this.#box(e), x = box.left + box.width / 2, y = box.top + box.height / 2;
      return this.#inWindow(x, y) ? this.#press(e, x, y, box) : 'out of reach';
    } finally { for (const [n, left, top] of around) if (n.scrollLeft !== left || n.scrollTop !== top) n.scrollTo({ left, top, behavior: 'instant' }); }
  }
  #more(e, x, y, box, hits) {
    const look = (n) => this.win.getComputedStyle(n);
    const clear = (c) => /^(transparent|rgba\(.*, 0\)|.*\/ 0\))$/.test(c);
    let opacity = 1;
    // Only what plainly hides counts. A glow, cut corners, a blend or a picture as a mask can be harmless, and no page can tell: the sheet stays, and the way out is there.
    for (const n of outwards(e)) {
      const s = look(n); opacity *= Number(s.opacity);
      for (const [, how, by] of s.filter.matchAll(/(opacity|brightness|contrast|blur)\(([\d.e-]+)/g)) {
        if (how === 'opacity') opacity *= Number(by); else if (how === 'blur' ? Number(by) >= Math.min(box.width, box.height) / 2 : Number(by) < 0.05) return 'hidden by a filter';
      }
      const mask = s.maskImage ?? 'none', colours = mask.match(/\b(?:rgba?|hsla?|hwb|lab|lch|oklab|oklch|color)\([^()]*\)/g) ?? [];
      if (mask !== 'none' && !mask.includes('url(') && colours.length && colours.every(clear)) return 'hidden by a mask';
    }
    if (opacity < 0.1) return 'nearly transparent';
    if (box.width < 8 || box.height < 8) return 'smaller than 8 pixels';
    if ([[0.25, 0.3], [0.75, 0.3], [0.25, 0.7], [0.75, 0.7]].filter(([a, b]) => hits(box.left + a * box.width, box.top + b * box.height)).length < 2) return 'covered around its middle';
    if (this.more !== 'cheap' && !this.#with(this.eye, () => hits(x, y))) return 'covered by what lets a press through';
    const painted = (s) => s.backgroundImage !== 'none' || (s.maskImage ?? 'none') !== 'none', text = (s) => parseFloat(s.fontSize) >= 6 && !clear(s.webkitTextFillColor ?? s.color);
    const drawn = (n, which) => { const s = this.win.getComputedStyle(n, which); return !/^(none|normal)$/.test(s.content) && (painted(s) || (/[^\s"]/.test(s.content) && text(s))); };
    const shows = [e, ...e.querySelectorAll('*')].some((n) => (/^(svg|img|canvas)$/.test(n.localName) ? n.getBoundingClientRect().width > 4 : painted(look(n)) || drawn(n, '::before') || drawn(n, '::after') || ([...n.childNodes].some((t) => t.nodeType === 3 && t.data.trim()) && text(look(n)))) || !!n.shadowRoot);
    return shows ? null : 'empty';
  }

  // ---- when ----
  /** At once, or so that looks are a quarter of a second apart. */
  again(why) { if (this.timer === null) this.timer = this.win.setTimeout(() => { this.timer = null; if (!this.look(why).length && this.twice) this.#secondLook(why); }, Math.max(0, 250 - (this.win.performance.now() - this.last))); }
  /** The look with animations on, a second later. One that is due stays due whatever else changes, and a change before it gets one of its own after it. */
  #secondLook(why) {
    if (this.second !== null) { this.owed = true; return; }
    this.second = this.win.setTimeout(() => { this.second = null; const owed = this.owed; this.owed = false; if (!this.look(why, true).length && owed) this.#secondLook(why); }, 1000);
  }
  #watch() {
    const { win, doc } = this, on = (target, type) => { const f = () => this.again(type); target.addEventListener(type, f, true); this.ends.push(() => target.removeEventListener(type, f, true)); };
    on(win, 'resize'); on(doc, 'toggle'); on(doc, 'fullscreenchange');
    // what follows the scrolling, or comes to lie over an element by it: one look for all that is scrolled within .7 s
    const scrolled = (ev) => { if (ev.target !== doc) this.scrolled.add(ev.target); this.scrolling ??= win.setTimeout(() => { this.scrolling = null; this.again('scroll'); }, 700); }; doc.addEventListener('scroll', scrolled, true); this.ends.push(() => doc.removeEventListener('scroll', scrolled, true));
    const sizes = new win.ResizeObserver(() => this.again('size')), seen = new win.IntersectionObserver(() => this.again('in view'), { threshold: [0, 0.5, 1] }), follow = () => { for (const e of doc.querySelectorAll('[data-ice-command]')) { sizes.observe(e); seen.observe(e); } };
    const changes = new win.MutationObserver(() => { follow(); this.again('change'); });
    changes.observe(doc, { subtree: true, childList: true, attributes: true }); follow();
    for (const q of ['(pointer: coarse)', '(hover: hover)', '(prefers-color-scheme: dark)', '(prefers-contrast: more)', '(prefers-reduced-motion: reduce)', '(forced-colors: active)']) on(win.matchMedia(q), 'change');
    this.ends.push(() => { changes.disconnect(); sizes.disconnect(); seen.disconnect(); });
  }
}

/** The control that R8 recommends: a popover that stays the last in the browser's top layer, with its button in a closed tree. `frame`: also right before the next draw, for a popover or dialog that opens or closes without a script. */
export function wayOut(win, press, { frame = true } = {}) {
  const doc = win.document, off = doc.createElement('div'), tree = off.attachShadow({ mode: 'closed' });
  off.popover = 'manual'; off.style.cssText = 'all:initial!important;position:fixed!important;right:0!important;bottom:0!important;width:80px!important;height:30px!important;background:ButtonFace!important;color:ButtonText!important;font:14px sans-serif!important;display:block!important;view-transition-name:theme-off!important';
  tree.innerHTML = '<style>:host::backdrop{display:none!important}button{all:unset;display:block;width:100%;height:100%}button:focus-visible{outline:2px solid}</style><button>Theme off</button>';
  const button = tree.querySelector('button'), unfollow = follow(doc); button.addEventListener('click', press);
  let back = false; // it had the focus when a modal dialog took it
  const raise = () => {
    const home = homeOf(doc), had = tree.activeElement === button, nowhere = !doc.activeElement || doc.activeElement === doc.body || !doc.activeElement.checkVisibility();
    if (off.matches(':popover-open')) off.hidePopover();
    if (off.parentNode !== home) home.append(off);
    off.showPopover();
    if (had || (back && nowhere && home === doc.documentElement)) button.focus({ preventScroll: true });
    if (home === doc.documentElement) back = false;
  };
  const soon = (e) => { if (e.target !== off) { if (e.newState === 'open' && e.target.localName === 'dialog') back = tree.activeElement === button; win.queueMicrotask(raise); if (frame) win.requestAnimationFrame(raise); } };
  doc.addEventListener('beforetoggle', soon, true); doc.addEventListener('fullscreenchange', raise); doc.addEventListener('close', raise, true);
  raise();
  return { off, button, has: () => tree.activeElement === button, remove() { off.remove(); unfollow(); doc.removeEventListener('beforetoggle', soon, true); doc.removeEventListener('fullscreenchange', raise); doc.removeEventListener('close', raise, true); } };
}
