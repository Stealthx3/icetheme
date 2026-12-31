// SPDX-License-Identifier: MIT
// Two limits on what a pack's file may ask of the person and the renderer (policy `motion.maxFlashesPerSecond`,
// `svg.maxDrawn`): how often the values that one spot of an SVG or a style sheet takes can turn, and how many elements
// an SVG draws once every reference is followed.
// Neither looks at the picture. Both count the most the file could do, and refuse what can't be counted.
import { cssText, cssTokens, type Token } from './css-read.ts';
import type { XmlElement } from './xml.ts';

/** The block of a style rule. */
interface Rule { /** Its selector with the spaces; empty where there is none. */ prelude: Token[]; /** The rule that says which elements it means: itself, or for a nested `&:hover` the one around it. */ base: Rule; nested: boolean }
/** One `name: value` of a style sheet or a `style` attribute. */
interface Declaration { /** As written, in small letters. */ raw: string; /** Without a vendor's prefix. */ name: string; value: Token[]; /** What it stands under; an element for a `style` attribute. */ under: Rule | XmlElement; /** The name of the keyframes it stands in. */ framed: string | null }
/** An angle that a keyframe sets: its numbers in degrees, and whether a variable may add to them. */
interface Angles { list: number[]; open: boolean }
interface Frames { /** By offset (0..1), what stands there, the same text always as the same number. */ texts: Map<number, string>; /** By property as written, the angles at each offset. */ angles: Map<string, [offset: number, Angles][]> }
interface Sheet { declarations: Declaration[]; keyframes: Map<string, Frames[]>; texts: Map<string, number> }
const newSheet = (): Sheet => ({ declarations: [], keyframes: new Map(), texts: new Map() });
const newRule = (prelude: Token[], nested = false, base?: Rule): Rule => { const rule = { prelude, nested } as Rule; rule.base = base ?? rule; return rule; };
class Unknown extends Error {}

/** Which value of an attribute counts: the one XML gives (1) or the one HTML gives (2). */
export type Reading = 1 | 2;
/** The readings of a drawing, one where they agree. */
export const readings = (all: XmlElement[]): Reading[] => (all.some((el) => el.attributes.some(([, xml, html]) => xml !== html)) ? [1, 2] : [1]);

/** Adds a list to another; `push(...list)` would overflow the stack with a long one. */
const addTo = <T>(to: T[], list: Iterable<T>) => { for (const x of list) to.push(x); };
const largest = (list: number[]) => list.reduce((a, b) => Math.max(a, b), 0);
const is = (t: Token | undefined, c: string) => t?.type === 'delim' && t.value === c;
const solid = (ts: Token[]) => ts.filter((t) => t.type !== 'space' && t.type !== 'comment-mark');
const opens = (t: Token) => t.type === 'function' || is(t, '(') || is(t, '[');
const closes = (t: Token) => is(t, ')') || is(t, ']');

/** Reads style sheets loosely: whatever could be a declaration to some browser is one here. */
function readSheet(text: string, sheet: Sheet, element?: XmlElement): void {
  const tokens = cssTokens(cssText(text)), { declarations, keyframes, texts } = sheet;
  const blocks: { rule: Rule; frames: Frames | null; name: string | null; at: number[] | null; text: string[] }[] = [], bare = newRule([]);
  let from = 0, depth = 0; // brackets open in this piece
  const declare = (to: number) => {
    const piece = tokens.slice(from, to), block = blocks.at(-1);
    if (block?.at) addTo(block.text, [...solid(piece).map((t) => `${t.type} ${t.value}`), ';']);
    for (let k = 0, last = piece.length; k < last; k++) {
      if (piece[k].type !== 'ident') continue;
      let c = k + 1;
      while (piece[c]?.type === 'space') c++;
      if (!is(piece[c], ':')) continue;
      const raw = piece[k].value.toLowerCase(), name = raw.replace(/^-[a-z]+-/, ''), value = solid(piece.slice(c + 1));
      declarations.push({ raw, name, value, under: element ?? block?.rule ?? bare, framed: block?.at ? block.name : null });
      if (block?.at && block.frames) {
        const angles = anglesOf(name, value), all = block.frames.angles, list = all.get(raw) ?? [];
        if (angles.list.length || angles.open || TURNS.test(name)) { all.set(raw, list); for (const o of block.at) list.push([o, angles]); }
      }
      break;
    }
  };
  const close = () => {
    const block = blocks.pop(), text = block?.text.join('\n') ?? '';
    if (!block?.at || !block.frames) return;
    if (!texts.has(text)) texts.set(text, texts.size);
    const frames = block.frames.texts;
    for (const o of block.at) frames.set(o, `${frames.get(o) ?? ''}${texts.get(text)} `);
  };
  tokens.forEach((t, k) => {
    if (opens(t)) depth++; else if (closes(t)) depth = Math.max(0, depth - 1);
    else if (is(t, '{')) {
      const written = tokens.slice(from, k), prelude = solid(written), outer = blocks.at(-1), rule = outer?.rule ?? bare;
      if (outer?.frames && outer.at) throw new Unknown('a block inside a keyframe');
      if (outer?.frames) blocks.push({ rule: bare, frames: outer.frames, name: outer.name, at: offsets(prelude), text: [] });
      else if (prelude[0]?.type === 'at' && /^(?:-\w+-)?keyframes$/i.test(prelude[0].value)) {
        if (prelude.length !== 2 || !/^(?:ident|string)$/.test(prelude[1].type)) throw new Unknown('an @keyframes without a plain name');
        const frames: Frames = { texts: new Map(), angles: new Map() }, name = prelude[1].value;
        if (!keyframes.has(name)) keyframes.set(name, []);
        keyframes.get(name)!.push(frames);
        blocks.push({ rule: bare, frames, name, at: null, text: [] });
      } else blocks.push({ rule: prelude[0]?.type === 'at' ? rule : newRule(written.filter((x) => x.type !== 'comment-mark'), rule !== bare, rule !== bare && aroundIt(prelude) ? rule.base : undefined), frames: null, name: null, at: null, text: [] });
      from = k + 1; depth = 0;
    } else if (is(t, '}')) { declare(k); close(); from = k + 1; depth = 0; } else if (is(t, ';') && !depth) { declare(k); from = k + 1; }
  });
  declare(tokens.length);
  while (blocks.length) close(); // CSS closes what the file leaves open
}

/** Whether a nested selector is `&` with pseudo-classes only, so that it means elements of the rule around it. */
const aroundIt = (prelude: Token[]) => is(prelude[0], '&') && prelude.slice(1).every((t, i, rest) => is(t, ':') || (t.type === 'ident' && is(rest[i - 1], ':')));

function offsets(prelude: Token[]): number[] {
  return prelude.filter((t) => !is(t, ',')).map((t) => {
    const o = t.type === 'ident' && /^from$/i.test(t.value) ? 0 : t.type === 'ident' && /^to$/i.test(t.value) ? 100 : t.type === 'number' && t.value.endsWith('%') ? Number(t.value.slice(0, -1)) : NaN;
    if (!(o >= 0 && o <= 100)) throw new Unknown('a keyframe that is no percentage');
    return o / 100;
  });
}

function sheetOf(all: XmlElement[], way: Reading): Sheet {
  const sheet = newSheet();
  for (const el of all) if (el.name === 'style') readSheet(el.text, sheet);
  for (const el of all) for (const a of el.attributes) if (a[0] === 'style') readSheet(a[way], sheet, el);
  return sheet;
}

/**
 * The elements a selector could mean, by one name for each part between its commas: that part's last compound's first id
 * (`#a`), else its first class (`.a`), else its tag (`a`), else `*` for any element. A pseudo-class, an attribute test
 * and what stands in brackets are taken to hold.
 */
function namesIn(prelude: Token[]): Set<string> {
  const names = new Set<string>();
  let id: string | undefined, first: string | undefined, tag: string | undefined, depth = 0, next = false;
  const fresh = () => { id = first = tag = undefined; next = false; };
  prelude.forEach((t, k) => {
    if (opens(t) || closes(t)) { if (opens(t) && !depth && next) fresh(); depth = Math.max(0, depth + (opens(t) ? 1 : -1)); return; }
    if (depth) return;
    if (is(t, ',')) { names.add(id ?? first ?? tag ?? '*'); fresh(); return; }
    if (t.type === 'space' || (t.type === 'delim' && /^[>+~]$/.test(t.value))) { next = true; return; }
    if (next) fresh();
    if (t.type === 'hash') id ??= `#${t.value}`; else if (is(t, '|')) tag = undefined;
    else if (t.type === 'ident' && !is(prelude[k - 1], ':')) { if (is(prelude[k - 1], '.')) first ??= `.${t.value}`; else tag = t.value.toLowerCase(); }
  });
  return names.add(id ?? first ?? tag ?? '*');
}

// ---------------------------------------------------------------- flashes

/** The properties that can hold an angle that turns, and a custom one, which may be put into them. */
const TURNS = /^(?:transform|rotate|filter|backdrop-filter|offset|offset-rotate|offset-path|--.*)$/;
const TURNING = /^(?:rotate(?:x|y|z|3d)?|skew[xy]?|hue-rotate|ray)$/i;
/** Functions whose angle is a direction or a hue: it stands in no way between two values. */
const STILL = /^(?:.*-gradient|rgba?|hsla?|hwb|lab|lch|oklab|oklch|color|color-mix|sin|cos|tan)$/i;
const SHAPES = /^(?:path|ray|url|circle|ellipse|inset|polygon|rect|xywh|shape)$/i;
const ANGLE = /^([+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?)(deg|grad|rad|turn)$/i, DEGREES: Record<string, number> = { deg: 1, grad: 0.9, rad: 180 / Math.PI, turn: 360 };

/** The angles in a value, in degrees. @param plain whether a number without a unit is one, as in an SVG's own attributes */
function anglesOf(name: string, value: Token[], plain = false): Angles {
  const list: number[] = [], open: string[] = [], whole = /^(?:rotate|offset-rotate)$/.test(name), hidden = (what: string) => new Unknown(`${what.slice(0, 40)} in ${name.slice(0, 40)}, which hides an angle`);
  let put = false, still = 0; // functions around it whose angles stand still
  value.forEach((t, k) => {
    if (closes(t)) { if (STILL.test(open.pop() ?? '')) still--; return; }
    const inside = open.at(-1);
    if (opens(t)) {
      const f = t.value;
      if (!still && (TURNING.test(inside ?? '') || /^a(?:sin|cos|tan2?)$/i.test(f) || (whole && t.type === 'function') || (name === 'offset' && inside === undefined && !SHAPES.test(f)))) throw hidden(`${f}${t.type === 'function' ? '()' : ''}`);
      if (inside === undefined && t.type === 'function' && /^(?:var|env|attr|inherit|if|--.*)$/i.test(f)) put = true;
      open.push(f);
      if (STILL.test(f)) still++;
    } else if (t.type === 'number' && !still) {
      const m = ANGLE.exec(t.value);
      if (m) { if (inside !== undefined && !TURNING.test(inside)) throw hidden(`${inside}()`); list.push(Number(m[1]) * DEGREES[m[2].toLowerCase()]); } else if (t.value.includes('\\')) throw hidden('an escape');
      else if (plain && TURNING.test(inside ?? '') && value[k - 1] && opens(value[k - 1])) list.push(parseFloat(t.value));
    }
  });
  return { list, open: put };
}
const sumOf = (list: number[]) => list.reduce((n, x) => n + Math.abs(x), 0);
/** How far an angle may go from one value to the next: the difference where both are built alike, else all of both. */
const apart = (a: number[], b: number[]) => (a.length === b.length ? sumOf(a.map((x, i) => x - b[i])) : sumOf(a) + sumOf(b));
/** One swing for each half turn begun; more than this many are too many anyway. */
const halfTurns = (degrees: number) => Math.min(24, Math.ceil(degrees / 180 - 1e-9));

/** One animation: the stretches of a cycle in which something changes, and whether it jumps at the start, at each repeat and at the end. */
interface Course { swings: [start: number, end: number][]; first: boolean; again: boolean; last: boolean }

/** A swing, by the time or the two times at which it may happen. */
type Swing = [number, number];
/** The most swings that can lie within any one second, its own end left out. */
function inOneSecond(swings: Swing[]): number {
  const SECOND = 1000 - 1e-6, edges: Swing[] = []; // the starts of a second that holds the swing: from, to
  for (const [a, b] of swings) { const [s, t] = a < b ? [a, b] : [b, a]; if (t - SECOND <= s) edges.push([s - SECOND, 1], [t, -1]); else edges.push([s - SECOND, 1], [s, -1], [t - SECOND, 1], [t, -1]); }
  edges.sort((x, y) => x[0] - y[0] || y[1] - x[1]);
  let most = 0, now = 0;
  for (const [, step] of edges) { now += step; most = Math.max(most, now); }
  return most;
}
const sure = (times: number[]) => times.map((t): Swing => [t, t]);

/** When the swings of an animation end, in ms from its start; `way` is the CSS direction. */
function times({ swings, first, again, last }: Course, period: number, cycles: number, way: 'normal' | 'reverse' | 'alternate' = 'normal'): number[] {
  const out = first ? [0] : [], n = swings.length >= 24 && period < 1000 ? 1 : Math.min(Math.ceil(cycles), Math.ceil(2000 / period) + 2, 24); // two seconds, or enough of them to be too many
  for (let k = 0; k < n; k++) {
    const back = way === 'reverse' || (way === 'alternate' && k % 2 === 1);
    for (const [a, b] of swings) out.push((k + (back ? 1 - a : b)) * period);
    if (k + 1 < cycles ? again && way !== 'alternate' : last) out.push((k + 1) * period);
  }
  return out;
}

const PLAIN_TIME = /^[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?(m?s)$/i;
const ms = (t: Token) => { const m = PLAIN_TIME.exec(t.value); return m ? parseFloat(t.value) * (m[1].length === 2 ? 1 : 1000) : null; };

/** What `animation` may say beside a time, a count and the name of keyframes. */
const WORDS = /^(?:none|infinite|normal|reverse|alternate|alternate-reverse|forwards|backwards|both|running|paused|linear|ease|ease-in|ease-out|ease-in-out|step-start|step-end|auto|initial|inherit|unset|revert|revert-layer|important)$/i;

/**
 * The parts of an animation that may stand on their own in a pack's style sheet, because none can make a calm animation
 * of the app flash: one stops it, one holds its first and last frame, one says how it mixes with what is below. The
 * others can: a time, a count, a name, a curve that overshoots, a direction (`normal` jumps back where `alternate`
 * turned round), a delay (which parts two that ran together), a timeline (`auto` makes one that follows the scrolling run
 * by the clock), and whatever CSS adds next.
 */
const HARMLESS_ALONE = /^animation-(?:play-state|fill-mode|composition)$/;
/** What a keyframe may say about the pack's own animation. */
const IN_A_KEYFRAME = /^animation-(?:timing-function|composition)$/;

/** What one declaration makes of its elements: the most swings in a second, those of animations that go on and of those that end soon. */
interface Use { under: Rule | XmlElement; names: string[]; lasting: number; brief: number }

/**
 * What the animations of the style sheets can do at most, each declaration for itself, since one of them wins.
 * @param alone whether the file is all there is; a pack's style sheet meets the app's own animations too
 * @param base the largest angle that the drawing's own attributes give a property
 */
function cssUses({ declarations, keyframes }: Sheet, alone: boolean, base = new Map<string, number>()): Use[] {
  const uses: { under: Rule | XmlElement; items: { name: string; duration: number | null; cycles: number }[] }[] = [], out: Use[] = [];
  const loose = { durations: [] as number[], cycles: [] as number[] }; // from longhands, which may join any animation
  let overshoots = false, travel = 1, moves = !alone; // how far a curve goes for a way of 1; whether a transition may play
  const lasts = (times: number[]) => times.filter((t) => t >= 0).slice(0, 1); // a negative time can only be the delay, wherever it stands
  const angles = new Map<Rule | XmlElement, number>();
  for (const { name, value, under, framed } of declarations) {
    if (framed !== null) continue;
    if (name === 'transition' || name === 'transition-duration') moves = true;
    const turn = sumOf(anglesOf(name, value).list), as = name.startsWith('--') ? '--' : name;
    if (turn) { base.set(as, Math.max(base.get(as) ?? 0, turn)); angles.set(under, Math.max(angles.get(under) ?? 0, turn)); }
  }
  for (const { name, value, under, framed: frame } of declarations) {
    const framed = frame !== null;
    if (!/^(?:animation|transition)(?:-|$)/.test(name)) continue;
    if (!alone && name.startsWith('animation-') && !(framed ? IN_A_KEYFRAME : HARMLESS_ALONE).test(name)) throw new Unknown(`${name.slice(0, 80)} on its own, which may meet an animation of the app; write it in \`animation\``);
    if (name === 'animation-timeline' && !value.every((t) => t.type === 'ident' && /^auto$/i.test(t.value))) throw new Unknown('animation-timeline, which follows the scrolling');
    const items: { names: string[]; times: number[]; cycles: number }[] = [{ names: [], times: [], cycles: 1 }];
    for (let k = 0; k < value.length; k++) {
      const t = value[k], item = items.at(-1)!;
      if (t.type === 'function') {
        let end = k + 1;
        while (end < value.length && !is(value[end], ')')) end++;
        const args = value.slice(k + 1, end);
        // every other easing (`linear()`) may swing as often as it likes, and any other function hides a value
        if (/^cubic-bezier$/i.test(t.value)) { const n = args.filter((x) => x.type === 'number').map((x) => Number(x.value)); if (args.some((x) => x.type === 'function') || n.length !== 4 || n.some(Number.isNaN)) throw new Unknown('a cubic-bezier() without four numbers'); if ([n[1], n[3]].some((y) => y < 0 || y > 1)) { overshoots = true; travel = Math.max(travel, Math.abs(n[1]) + Math.abs(n[3] - n[1]) + Math.abs(1 - n[3])); } } else if (!/^steps$/i.test(t.value) || args.some((x) => x.type === 'function')) throw new Unknown(`${t.value.slice(0, 40)}() in ${name}`);
        k += args.length + 1;
      } else if (is(t, ',')) items.push({ names: [], times: [], cycles: 1 });
      else if (t.type === 'number') {
        const time = ms(t), n = Number(t.value);
        if (time !== null) item.times.push(time); else if (Number.isFinite(n)) item.cycles = n; else throw new Unknown(`${t.value.slice(0, 40)} in ${name}`);
      } else if (t.type === 'ident' || t.type === 'string') { if (/^infinite$/i.test(t.value)) item.cycles = Infinity; if (keyframes.has(t.value)) item.names.push(t.value); else if (!alone && name === 'animation' && (t.type === 'string' || !WORDS.test(t.value))) throw new Unknown(`the keyframes ${t.value.slice(0, 40)} are not in this sheet`); }
    }
    if (!alone && name === 'animation' && items.some((i) => !i.names.length && (i.times.length || i.cycles !== 1))) throw new Unknown('a time or a count without the name of keyframes');
    if (name === 'animation') { for (const i of items) if (!i.names.length) { addTo(loose.durations, lasts(i.times)); loose.cycles.push(i.cycles); } uses.push({ under, items: items.flatMap((i) => i.names.map((n) => ({ name: n, duration: lasts(i.times)[0] ?? null, cycles: i.cycles }))) }); }
    if (name === 'animation-duration') addTo(loose.durations, items.flatMap((i) => i.times));
    if (name === 'animation-iteration-count') addTo(loose.cycles, items.map((i) => i.cycles));
    if (name === 'animation-name') uses.push({ under, items: items.flatMap((i) => i.names.map((n) => ({ name: n, duration: null, cycles: 1 }))) });
  }
  // an `animation-name` may meet the times of any `animation` too
  const named = uses.flatMap((u) => u.items), every = [...loose.durations, ...named.flatMap((u) => (u.duration === null ? [] : [u.duration]))].filter((d) => d > 0);
  const shortest = (list: number[]) => list.reduce((a, b) => Math.min(a, b), Infinity);
  const anyTime = shortest(every), looseTime = shortest(loose.durations.filter((d) => d > 0)), anyCycles = largest([1, ...named.map((u) => u.cycles), ...loose.cycles]), looseCycles = largest([1, ...loose.cycles]);
  const worst = new Map<string, { duration: number; cycles: number }>();
  for (const u of named) {
    const w = worst.get(u.name) ?? { duration: Infinity, cycles: 1 };
    w.duration = Math.min(w.duration, u.duration === null ? anyTime : u.duration > 0 ? Math.min(u.duration, looseTime) : looseTime);
    w.cycles = Math.max(w.cycles, u.duration === null ? anyCycles : Math.max(u.cycles, looseCycles));
    worst.set(u.name, w);
  }
  const most = new Map<string, number>();
  for (const [name, { duration, cycles }] of worst) most.set(name, duration === Infinity ? 0 : largest(keyframes.get(name)!.flatMap((frames) => {
    const course = courseOf(frames, base, travel);
    return (['normal', 'reverse', 'alternate'] as const).map((way) => inOneSecond(sure(times(course, duration, cycles, way))));
  })) * (overshoots ? 3 : 1)); // an overshooting curve turns twice on its way
  for (const { under, items } of uses) {
    const use: Use = { under, names: items.map((i) => i.name), lasting: 0, brief: 0 };
    for (const { name } of items) use[lasting(worst.get(name)!.duration, worst.get(name)!.cycles) ? 'lasting' : 'brief'] += most.get(name)!; // a name that stands there twice counts twice, since each may show in turn
    out.push(use);
  }
  // a transition may go from one value to its opposite
  if (moves) for (const [under, turn] of angles) out.push({ under, names: [], lasting: 0, brief: halfTurns(2 * turn) });
  return out;
}

/** An animation that repeats for longer than two seconds meets every other one some time, as one without an end does. */
const lasting = (duration: number, cycles: number) => cycles > 1 && cycles * duration > 2000;

/** The keyframes that differ from the one before; a missing first or last one is the element as it stands. */
function courseOf({ texts, angles }: Frames, base: Map<string, number>, travel: number): Course {
  const at = [...new Set([0, 1, ...texts.keys()])].sort((a, b) => a - b), text = (o: number) => texts.get(o) ?? '';
  const swings = at.slice(1).flatMap((o, i): [number, number][] => (text(at[i]) === text(o) ? [] : [[at[i], o]]));
  // a half turn is one swing, which the change of text is already; each further one is another
  const more = new Map<string, [number, number][]>(), own = base.get('--') ?? 0; // by property; two spellings of one count once
  for (const [raw, set] of angles) {
    const name = raw.replace(/^-[a-z]+-/, ''), stands = Math.max(raw.startsWith('--') ? 0 : base.get(name) ?? 0, own);
    const stops = new Map<number, { list: number[]; extra: number }>();
    for (const [o, { list, open }] of set) { const stop = stops.get(o) ?? { list: [], extra: 0 }; stops.set(o, stop); addTo(stop.list, list); if (open) stop.extra = own; }
    for (const o of [0, 1]) if (!stops.has(o)) stops.set(o, { list: [], extra: stands });
    const order = [...stops].sort((a, b) => a[0] - b[0]), turns: [number, number][] = [];
    for (let i = 1; i < order.length; i++) {
      const [[a, from], [b, to]] = [order[i - 1], order[i]];
      for (let n = halfTurns((apart(from.list, to.list) + from.extra + to.extra) * travel); n > 1; n--) turns.push([a, b]);
    }
    if (turns.length > (more.get(name)?.length ?? 0)) more.set(name, turns);
  }
  for (const turns of more.values()) addTo(swings, turns);
  return { swings, first: text(0) !== '', again: text(0) !== text(1), last: text(1) !== '' };
}

/** An SMIL clock value in ms, or null when it isn't a plain one. */
function clock(value: string): number | null {
  const v = value.trim(), full = /^(?:(\d+):)?([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(v), short = /^([+-]?)(\d+\.?\d*|\.\d+)(h|min|s|ms)?$/.exec(v);
  if (full) return ((Number(full[1] ?? 0) * 60 + Number(full[2])) * 60 + Number(full[3])) * 1000;
  return short ? (short[1] === '-' ? -1 : 1) * Number(short[2]) * { h: 3600000, min: 60000, s: 1000, ms: 1 }[short[3] ?? 's']! : null;
}

/** The most swings in one second that `<animate>`, `<animateTransform>` and `<set>` can give each element. */
function smilSwings(all: XmlElement[], way: Reading, byId: Map<string, XmlElement>): Map<XmlElement, number> {
  const targets = new Map<XmlElement, { exact: Swing[]; rest: number }>();
  for (const el of all) {
    if (!SMIL.test(el.name)) continue;
    const a = attributesOf(el, way), whenever = a.begin?.trim() === 'indefinite', begin = whenever ? 0 : clock(a.begin ?? '0');
    if (begin === null) throw new Unknown(`<${el.name}> that begins at ${a.begin!.slice(0, 40)}`); // a list, or another animation's end, starts it again and again
    const still = a.dur === undefined || /^(?:indefinite|media)$/.test(a.dur.trim()), dur = still ? Infinity : clock(a.dur!);
    if (dur === null || dur <= 0) throw new Unknown(`<${el.name}> with dur ${a.dur!.slice(0, 40)}`);
    const count = a.repeatCount?.trim() ?? '1', cycles = count === 'indefinite' || a.repeatDur !== undefined ? Infinity : Number(count);
    if (!(cycles > 0)) throw new Unknown(`<${el.name}> with repeatCount ${count.slice(0, 40)}`);
    // the two courses have the same swings in the same order
    const [one, two] = courses(el, a).map((c) => (still ? [0] : times(c, dur, cycles))), swings = one.map((t, i): Swing => [begin + t, begin + (two ?? one)[i]]);
    // the clock says when one that ends plays, so short ones after each other don't add up; the others meet some time
    const alone = whenever || lasting(dur, cycles) || a.end !== undefined || a.min !== undefined || a.max !== undefined ? inOneSecond(swings) : null;
    for (const to of animated(el, a, byId)) {
      const target = targets.get(to) ?? { exact: [], rest: 0 };
      targets.set(to, target);
      if (alone !== null) target.rest += alone; else addTo(target.exact, swings);
    }
  }
  return new Map([...targets].map(([el, { exact, rest }]) => [el, inOneSecond(exact) + rest]));
}

const SMIL = /^(?:animate|animateTransform|set)$/;
const attributesOf = (el: XmlElement, way: Reading): Record<string, string | undefined> => Object.fromEntries(el.attributes.map((x) => [x[0], x[way]]));
/** The elements that an animation changes: where its address leads, else the one around it. */
function animated(el: XmlElement, a: Record<string, string | undefined>, byId: Map<string, XmlElement>): XmlElement[] {
  const to = [a.href, a['xlink:href']].flatMap((h) => (h === undefined ? [] : targetsOf(h, byId)));
  return to.length ? [...new Set(to)] : el.parent ? [el.parent] : [];
}

const NUMBERS = /[+-]?(?:\d+\.?\d*|\.\d+)(?:e[+-]?\d+)?/gi;
/** Attributes whose plain numbers are degrees. */
const IN_DEGREES = /^(?:azimuth|elevation|limitingConeAngle|orient|rotate|values)$/;

/** What an SMIL animation does in a cycle; when its values may also be steps, both ways. */
function courses(el: XmlElement, a: Record<string, string | undefined>): Course[] {
  if (el.name === 'set') return [{ swings: [], first: true, again: false, last: true }];
  const values = a.values === undefined ? [a.from ?? '', a.to ?? `by ${a.by}`] : a.values.replace(/;\s*$/, '').split(';').map((v) => v.trim()), n = values.length;
  if (a.calcMode?.trim() === 'paced' && n > 2) throw new Unknown(`<${el.name}> that is paced`);
  const degrees = (v: string) => {
    const numbers = [...v.matchAll(NUMBERS)].map((m) => Number(m[0]));
    if (el.name === 'animateTransform') return /^(?:rotate|skewX|skewY)$/.test(a.type?.trim() ?? '') ? numbers.slice(0, 1) : [];
    return IN_DEGREES.test(a.attributeName ?? '') ? numbers : v.includes('(') ? anglesOf(a.attributeName ?? '', solid(cssTokens(cssText(v))), true).list : [];
  };
  const angles = a.values === undefined && a.to === undefined ? [[], degrees(a.by ?? '')] : values.map(degrees);
  const course = (at: number[]): Course => ({ swings: values.slice(1).flatMap((v, i) => (v === values[i] ? [] : Array.from({ length: Math.max(1, halfTurns(apart(angles[i], angles[i + 1]))) }, (): [number, number] => [at[i], at[i + 1]]))), first: true, again: values[0] !== values[n - 1], last: true });
  if (a.keyTimes === undefined || n < 2) return [course(values.map((_, i) => i / (n - 1 || 1))), course(values.map((_, i) => i / n))];
  const at = a.keyTimes.replace(/;\s*$/, '').split(';').map(Number);
  if (at.length !== n || at.some((t, i) => !(t >= (at[i - 1] ?? 0) && t <= 1))) throw new Unknown(`<${el.name}> whose keyTimes don't match its values`);
  return [course(at)];
}

/** What the names of `@keyframes` in a pack's own style sheets start with (R7). Not `ice-`, or a sheet could replace what the receiver writes (`cssName()`). */
export const sheetPrefix = (packId: string) => `pack-${packId.replace(/\./g, '_')}__`;

/** Whose style sheet it is, the names of `@keyframes` in the pack's sheets before it, and the most swings a second of those sheets: what goes on repeating, and what ends soon. */
export interface PackSheets { id: string; taken: Set<string>; lasting?: number; brief?: number }

/**
 * Says when a pack's style sheet can flash more than `max` times a second, when that can't be worked out, or when its
 * keyframes don't carry the pack's own names, each in one sheet only. A sheet that passes adds its names and swings to `pack`.
 *
 * Nobody sees here which elements stand inside which. So whatever goes on repeating adds up, one rule with the others;
 * of the animations that end soon only those of one element and its pseudo-elements do.
 */
export function sheetFlashProblem(css: string, max: number, pack: PackSheets): string | null {
  const sheet = newSheet(), prefix = sheetPrefix(pack.id);
  let { lasting = 0, brief = 0 } = pack;
  const problem = judge(() => {
    if (cssTokens(css).some((t) => t.type === 'function' && /^linear$/i.test(t.value))) throw new Unknown('linear(), which may swing as often as it likes');
    readSheet(css, sheet);
    const rules = new Map<Rule | string, { lasting: number; brief: number; element: Rule | string }>(), keys = new Map<Rule, [Rule | string, Rule | string]>();
    for (const use of cssUses(sheet, false)) {
      const rule = use.under as Rule;
      // a rule that stands there twice is one, and so is an element with its pseudo-elements; a nested selector says neither
      if (!keys.has(rule)) keys.set(rule, [rule.nested ? rule : textOf(rule.prelude), rule.base.nested ? rule.base : textOf(rule.base.prelude, true)]);
      const [key, element] = keys.get(rule)!, at = rules.get(key) ?? { lasting: 0, brief: 0, element };
      rules.set(key, { lasting: Math.max(at.lasting, use.lasting), brief: Math.max(at.brief, use.brief), element }); // one declaration wins
    }
    const elements = new Map<Rule | string, number>();
    for (const at of rules.values()) { lasting += at.lasting; elements.set(at.element, (elements.get(at.element) ?? 0) + at.brief); }
    const own = lasting - (pack.lasting ?? 0) + largest([...elements.values()]);
    brief = largest([brief, ...elements.values()]);
    return own && lasting + brief; // a sheet that moves nothing isn't to blame for the others
  }, max), names = [...sheet.keyframes.keys()];
  const other = names.find((n) => !n.startsWith(prefix)), again = names.find((n) => pack.taken.has(n));
  if (other !== undefined) return `@keyframes ${other.slice(0, 80)}: a name of the pack's own starts with \`${prefix}\`, so that it never replaces one of the app's`;
  if (again !== undefined) return `@keyframes ${again.slice(0, 80)}: another sheet of the pack has that name, and the last one would win`;
  if (!problem) { for (const n of names) pack.taken.add(n); Object.assign(pack, { lasting, brief }); }
  return problem;
}

/** A selector as text; without its pseudo-elements when it stands for the element they belong to. */
function textOf(prelude: Token[], element = false): string {
  const text = solid(prelude).map((t) => `${t.type} ${t.value}`).join('\n');
  return element ? text.replace(/\ndelim :(?:\ndelim :\nident [^\n]*|\nident (?:before|after|first-line|first-letter)(?=\n|$))/gi, '') : text;
}

function judge(swings: () => number, max: number): string | null {
  try {
    const flashes = Math.floor(swings() / 2); // there and back is one
    return flashes > max ? `an animation that can flash ${flashes >= 12 ? '12 or more' : flashes} times a second, more than ${max}` : null;
  } catch (e) { if (e instanceof Unknown) return `an animation whose speed can't be worked out: ${e.message}`; throw e; }
}

// ---------------------------------------------------------------- what is drawn, and what flashes with it

function idsOf(all: XmlElement[], way: Reading): Map<string, XmlElement> {
  const byId = new Map<string, XmlElement>();
  for (const el of all) for (const a of el.attributes) if (a[0] === 'id' && !byId.has(a[way])) byId.set(a[way], el);
  return byId;
}

/** What `#name` leads to; a browser takes the name as written, else with its percent signs decoded, those it can. Only spaces, tabs and line feeds around it don't count. */
function targetsOf(address: string, byId: Map<string, XmlElement>): XmlElement[] {
  const raw = address.replace(/^[ \t\n]+|[ \t\n]+$/g, '').replace(/^#/, ''), names = [raw];
  if (raw.includes('%')) {
    const bytes = Buffer.concat(raw.split(/(%[\da-f]{2})/i).map((part, i) => (i % 2 ? Buffer.from(part.slice(1), 'hex') : Buffer.from(part))));
    for (const ignoreBOM of [true, false]) names.push(new TextDecoder('utf-8', { ignoreBOM }).decode(bytes));
  }
  return [...new Set(names.flatMap((id) => byId.get(id) ?? []))];
}

/** What a list of references draws: elements and points of their paths. */
type Sum = [elements: number, points: number];
/** What a node's references come to, those of its style rules included. */
interface Refs { once: Sum; mids: Sum; ends: Sum; paints: Sum; swings: number }
interface Node {
  /** 1 for an element, 0 for a style rule. */ self: number;
  /** At most how many points its path has, each of which may draw a marker. */ points: number;
  children: Node[]; styles: Node[];
  /** Drawn once. */ once: Node[];
  /** By every element inside it, since it is inherited: a marker at every point, one at an end, a fill or stroke. */ mids: Node[]; ends: Node[]; paints: Node[];
  /** Gradients and filters, which draw no elements but may flash. */ also: Node[];
  /** The swings of its own animations. */ hot: number; /** Whether what is inside it plays on one spot, as in a filter. */ together: boolean;
  refs?: Refs; total?: Sum; /** The most swings on one line of elements inside each other. */ swings?: number; busy?: boolean;
}
/** Properties that stay with the element; any other passes to each one inside it. */
const OWN = /^(?:mask|clip-path)(?:-|$)/;

/** How many points a path may have: each number and each `z` in `d` could be one, and half the numbers in `points`. */
const pointsIn = (name: string, value: string) => (name === 'd' ? (value.match(NUMBERS)?.length ?? 0) + (value.match(/z/gi)?.length ?? 0) : Math.ceil((value.match(NUMBERS)?.length ?? 0) / 2));

/**
 * The two limits for a drawing. `drawn` is how many elements it draws at most, each counted again every time `<use>`, a
 * pattern, a mask, a clip or a marker draws it; Infinity when a reference leads back to itself. An inherited fill,
 * stroke or marker counts for each element that inherits it. `flash` says when the animations of an element, of those
 * around it and of what it refers to can together flash more than `max` times a second, or when that can't be worked out.
 *
 * One node stands for each style rule and for each class, id or tag, and every node's total is worked out once.
 */
export function drawingLimits(all: XmlElement[], max: number): { drawn: number; flash: string | null } {
  let drawn = 0;
  const flash = judge(() => largest(readings(all).map((way) => { const root = drawing(all, way); if (!root) { drawn = Infinity; return 0; } drawn = Math.max(drawn, root.total![0]); return root.swings!; })), max);
  return { drawn, flash };
}

/** The drawing's root with its totals, or null when a reference leads back to itself. */
function drawing(all: XmlElement[], way: Reading): Node | null {
  const node = (self = 0): Node => ({ self, points: 0, children: [], styles: [], once: [], mids: [], ends: [], paints: [], also: [], hot: 0, together: false });
  const byId = idsOf(all, way), nodes = new Map(all.map((el) => [el, node(1)])), sheet = sheetOf(all, way);
  const refer = (to: Node, property: string, value: Token[]) => {
    for (const t of value) if (t.type === 'url' || t.type === 'string') for (const target of targetsOf(t.value, byId)) {
      const draws = nodes.get(target)!;
      if (target.name === 'marker') (/^marker-(?:start|end)$/.test(property) ? to.ends : to.mids).push(draws);
      else if (/^(?:pattern|mask|clipPath)$/.test(target.name)) (OWN.test(property) ? to.once : to.paints).push(draws); else to.also.push(draws);
    }
    if (property === 'd') for (const t of value) if (t.type === 'string') to.points += pointsIn('d', t.value);
  };
  // ---------- the elements
  const base = new Map<string, number>(); // the angles that attributes give a property
  for (const [el, to] of nodes) {
    if (el.parent) nodes.get(el.parent)!.children.push(to);
    to.together = /^(?:filter|fe[A-Z].*|linearGradient|radialGradient)$/.test(el.name);
    if (el.name === 'line') to.points = 2;
    if (SMIL.test(el.name)) { // what it sets, its target has
      const a = attributesOf(el, way), property = a.attributeName ?? '', set = [a.from, a.to, a.by, a.values?.split(';')].flat().filter((v) => v !== undefined), targets = animated(el, a, byId).map((t) => nodes.get(t)!);
      const read = node();
      for (const v of set) { if (v.includes('(')) refer(read, property, cssTokens(cssText(v))); if (property === 'd' || property === 'points') read.points += pointsIn(property, v); }
      for (const t of targets) t.styles.push(read);
      continue;
    }
    for (const a of el.attributes) {
      const n = a[0], v = a[way];
      if (n === 'href' || n === 'xlink:href') { const list = targetsOf(v, byId).map((t) => nodes.get(t)!); addTo(/^(?:use|pattern)$/.test(el.name) ? to.once : to.also, list); } else if (n === 'd' || n === 'points') to.points += pointsIn(n, v);
      else if (n !== 'style' && v.includes('(')) {
        const value = solid(cssTokens(cssText(v))), name = /transform$/i.test(n) ? 'transform' : n;
        refer(to, n, value);
        if (TURNS.test(name)) base.set(name, Math.max(base.get(name) ?? 0, sumOf(anglesOf(name, value, true).list)));
      }
    }
  }
  // ---------- the style sheets
  const rules = new Map<Rule | XmlElement, Node>(), frames = new Map<string, Node>(), styled = new Map<string, { node: Node; hot: number }>();
  const holder = (under: Rule | XmlElement) => { const key = 'base' in under ? under.base : under, to = rules.get(key) ?? ('base' in key ? node() : nodes.get(key)!); rules.set(key, to); return to; };
  const framesOf = (name: string) => { const to = frames.get(name) ?? node(); frames.set(name, to); return to; };
  for (const d of sheet.declarations) if (d.name === 'd' || d.value.some((t) => t.type === 'url' || t.type === 'string')) refer(d.framed === null ? holder(d.under) : framesOf(d.framed), d.name, d.value);
  const hot = new Map<Node, number>(), linked = new Map<Node, Set<string>>();
  for (const use of cssUses(sheet, true, base)) {
    const to = holder(use.under), names = linked.get(to) ?? new Set();
    linked.set(to, names);
    hot.set(to, Math.max(hot.get(to) ?? 0, use.lasting + use.brief)); // one declaration wins
    for (const n of use.names) if (!names.has(n)) { names.add(n); to.styles.push(framesOf(n)); }
  }
  for (const [under, rule] of rules) if ('base' in under) for (const name of namesIn(under.prelude)) {
    const to = styled.get(name) ?? { node: node(), hot: 0 };
    styled.set(name, to); to.node.styles.push(rule); to.hot = Math.max(to.hot, hot.get(rule) ?? 0);
  }
  const smil = smilSwings(all, way, byId);
  for (const [el, to] of nodes) {
    to.hot = hot.get(to) ?? 0;
    if (styled.size) {
      const names = new Set(['*', el.name.toLowerCase()]);
      for (const a of el.attributes) if (a[0] === 'class') for (const c of a[way].split(/[ \t\n\r]+/)) names.add(`.${c}`); else if (a[0] === 'id') names.add(`#${a[way]}`);
      for (const name of names) { const s = styled.get(name); if (s) { to.styles.push(s.node); to.hot = Math.max(to.hot, s.hot); } }
    }
    to.hot += smil.get(el) ?? 0;
  }
  // ---------- the totals, each node after those it needs
  const root = nodes.get(all[0])!, stack = [root];
  while (stack.length) {
    const n = stack.at(-1)!;
    if (n.busy) { add(n); n.busy = false; }
    if (n.total) { stack.pop(); continue; }
    n.busy = true;
    for (const list of [n.children, n.styles, n.once, n.mids, n.ends, n.paints]) for (const k of list) if (!k.total) { if (k.busy) return null; stack.push(k); }
    for (const k of n.also) if (!k.total && !k.busy) stack.push(k); // gradients may lead back to each other, which draws nothing
  }
  return root;
}

const cap = (n: number) => Math.min(n, 1e15);
/** Works out a node's totals from those of the nodes it leads to. */
function add(n: Node): void {
  const sum = (list: Node[], from: Sum = [0, 0]): Sum => list.reduce((s, k): Sum => [cap(s[0] + k.total![0]), cap(s[1] + k.total![1])], from), swings = (list: Node[]) => list.reduce((s, k) => s + (k.swings ?? 0), 0);
  const refs: Refs = { once: sum(n.once), mids: sum(n.mids), ends: sum(n.ends), paints: sum(n.paints), swings: swings(n.once) + swings(n.mids) + swings(n.ends) + swings(n.paints) + swings(n.also) };
  refs.once[1] += n.points;
  for (const { refs: r } of n.styles) { for (const k of ['once', 'mids', 'ends', 'paints'] as const) refs[k] = [cap(refs[k][0] + r![k][0]), cap(refs[k][1] + r![k][1])]; refs.swings = cap(refs.swings + r!.swings); }
  n.refs = refs;
  const [e, p] = sum(n.children, [n.self + refs.once[0], refs.once[1]]);
  // a marker may take its fill from the element it stands on, so the two multiply
  const e2 = e + p * refs.mids[0] + e * refs.ends[0], p2 = p + p * refs.mids[1] + e * refs.ends[1];
  n.total = [cap(e2 * (1 + refs.paints[0])), cap(p2 + e2 * refs.paints[1])];
  n.swings = cap(n.hot + refs.swings + (n.together ? swings(n.children) : n.children.reduce((m, k) => Math.max(m, k.swings ?? 0), 0)));
}

/** How many elements the drawing draws at most. */
export const drawnElements = (all: XmlElement[]) => drawingLimits(all, Infinity).drawn;
