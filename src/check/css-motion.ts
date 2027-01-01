// SPDX-License-Identifier: MIT
// The motion of a pack's own style sheet (policy `css.motion`, receiver rule R7). Nobody sees in a sheet which element
// stands inside which, so none of its animations is ever called safe: a person is asked first. Only one that flashes too
// fast by what is plainly written there is refused, since nobody can lift that. So this count errs the other way than
// the one for SVGs: it takes each animation alone and leaves out whatever isn't certain.
import { asSrgb, luminance } from '../color.ts';
import { policy } from '../data.ts';
import { cssTokens, type Token } from './css-read.ts';
import { declarationsIn, inOneSecond, writtenTurn } from './svg-limits.ts';

/** Why a sheet needs the `motion` answer. */
export type MotionReason = 'animation' | 'moving-picture' | 'fast-change';
type Ask = (reason: MotionReason, message: string, at?: number) => void;

/** Tells `ask` about everything in a sheet that moves, or could change fast. @param s from `cssText()`; its brackets are in order @param token one of the pack's that holds a long time, if there is one */
export function motionIn(s: string, ask: Ask, token: string | null): void {
  const { atRules, properties, easings, animationEnds: ends, maxTurn, maxTransition } = policy.css.motion, tokens = cssTokens(s);
  for (const t of tokens) {
    if (t.type === 'at' && atRules.includes(`@${t.value.toLowerCase()}`)) ask('animation', `@${t.value.slice(0, 80)}`, t.at);
    if (t.type === 'function' && easings.includes(t.value.toLowerCase())) ask('fast-change', `${t.value.slice(0, 80)}(), which may swing as often as it likes`, t.at);
  }
  let declarations: ReturnType<typeof declarationsIn>;
  // keyframes that can't be read are named above
  try { declarations = declarationsIn(s); } catch { return; }
  for (const { raw, name, value, at } of declarations) {
    const one = value.length === 1 && value[0].type === 'ident' ? value[0].value.toLowerCase() : '', said = raw.slice(0, 80);
    if (/^animation(?:-|$)/.test(name) ? !/^animation(?:-name)?$/.test(name) || !ends.includes(one) : name === 'all' && !ends.includes(one)) ask('animation', /^animation-(?:duration|iteration-count|delay)$/.test(name) ? `${said}; to end an animation for reduced motion, write \`animation: none\`` : said, at);
    if (properties.includes(name)) ask('fast-change', `${said}, which can go round in circles`, at);
    if (writtenTurn(name, value) > maxTurn) ask('fast-change', `${said} turns more than once, which a transition could play in a moment`, at);
    const long = longTime(name, value, token !== null), over = `holds a time over ${maxTransition / 1000}s`, says = {
      long: over, token: `takes a variable, and the pack's token ${token} ${over}`,
      unread: `holds maths that may give any time; write the time out${name.startsWith('--') ? ', or if it is a length, put the maths where you use it' : ''}`,
    };
    if (long) ask('fast-change', `${said} ${says[long]}, and a transition that long could flash again and again`, at);
  }
}

/**
 * Whether a declaration holds a time longer than a transition may take without an answer, or one that can't be read: in
 * `transition…`, and in a custom property, from which any transition may take its time.
 * @param tokens whether a token of the pack holds such a time, so that any variable may be it
 */
function longTime(name: string, value: Token[], tokens: boolean): 'long' | 'unread' | 'token' | null {
  const custom = /^(?:--.*|initial-value)$/.test(name), { maxTransition, maths } = policy.css.motion;
  if (!custom && !/^transition(?:-|$)/.test(name)) return null;
  let named = false;
  const open: boolean[] = []; // for each open bracket, whether it is or stands inside maths
  for (const t of value) {
    const inside = open.at(-1) ?? false;
    if (t.type === 'function') {
      const f = t.value.toLowerCase().replace(/^-(?:webkit|moz)-/, '');
      // a transition takes no other function; a variable may hold anything, and what this sheet sets in one is read there
      if (!custom && !['var', 'cubic-bezier', 'steps', 'linear'].includes(f)) return 'unread';
      if (custom && (f === 'attr' || (inside && (f === 'var' || f === 'inherit')))) return 'unread';
      if (f === 'var' || f === 'inherit') named = true;
      open.push(inside || maths.includes(f));
    } else if (is(t, '(') || is(t, '[')) open.push(inside);
    else if (is(t, ')') || is(t, ']')) open.pop();
    else if (t.type === 'number') {
      if (t.value.includes('\\')) return 'unread'; // an escape hides the unit
      const ms = msOf(t);
      if (ms !== null && inside) return 'unread';
      if (ms !== null && ms > maxTransition) return 'long';
    }
  }
  return named && tokens ? 'token' : null;
}

/** Whether a sheet with animations holds something else as well, which waits for the same answer. */
export function mixesMotion(s: string): boolean {
  try { return declarationsIn(s).some(({ name, framed }) => framed === null && !/^(?:animation(?:-.*)?|will-change)$/.test(name)); } catch { return false; }
}

// ---------------------------------------------------------------- plainly too fast

interface Declared { name: string; value: Token[]; important: boolean }
interface Block { kind: 'rule' | 'at' | 'keyframes' | 'frame'; /** For keyframes, their name; null when it can't be read, or where they mean nothing. */ name: string | null; offsets: number[] | null; declared: Declared[]; frames: Block[]; /** It is a style rule or stands in one. */ styled: boolean }
/** One animation as its rule plainly writes it. */
interface Played { name: string; duration: number; cycles: number; direction: string }
/** A point of an animation: when, and how bright or how much there. */
export type Point = [at: number, value: number];

const is = (t: Token | undefined, c: string) => t?.type === 'delim' && t.value === c;
const word = (t: Token) => (t.type === 'ident' ? t.value.toLowerCase() : '');

/** The blocks of a sheet, each with what stands in it directly. */
function blocksOf(s: string): Block[] {
  const out: Block[] = [], open: Block[] = [];
  let piece: Token[] = [], depth = 0;
  const end = () => {
    const [head, colon, ...value] = piece, block = open.at(-1);
    piece = [];
    if (!block || head?.type !== 'ident' || !is(colon, ':')) return;
    const important = is(value.at(-2), '!') && word(value.at(-1)!) === 'important';
    block.declared.push({ name: head.value.startsWith('--') ? head.value : head.value.toLowerCase(), value: important ? value.slice(0, -2) : value, important });
  };
  for (const t of cssTokens(s)) {
    if (t.type === 'space' || t.type === 'comment-mark') continue;
    if (is(t, '{') && !depth) {
      const around = open.at(-1), [head] = piece, frames = head?.type === 'at' && /^(?:-webkit-)?keyframes$/i.test(head.value);
      const kind = around?.kind === 'keyframes' ? 'frame' : frames ? 'keyframes' : head?.type === 'at' ? 'at' : 'rule';
      const block: Block = { kind, name: null, offsets: null, declared: [], frames: [], styled: kind === 'rule' || !!around?.styled };
      if (block.kind === 'frame') { block.offsets = offsetsOf(piece); around!.frames.push(block); }
      // keyframes inside a style rule mean nothing to a browser
      if (block.kind === 'keyframes' && piece.length === 2 && /^(?:ident|string)$/.test(piece[1].type) && !around?.styled) block.name = piece[1].value;
      out.push(block); open.push(block); piece = [];
    } else if (is(t, '}') && !depth) { end(); open.pop(); } else if (is(t, ';') && !depth) end(); else {
      if (t.type === 'function' || is(t, '(') || is(t, '[')) depth++; else if (is(t, ')') || is(t, ']')) depth = Math.max(0, depth - 1);
      piece.push(t);
    }
  }
  return out;
}

function offsetsOf(prelude: Token[]): number[] | null {
  const list = prelude.filter((t) => !is(t, ',')).map((t) => (word(t) === 'from' ? 0 : word(t) === 'to' ? 1 : t.type === 'number' && /^\+?[\d.]+%$/.test(t.value) ? parseFloat(t.value) / 100 : NaN));
  return list.length && list.every((o) => o >= 0 && o <= 1) ? list : null;
}

const byComma = (value: Token[]): Token[][] => {
  const out: Token[][] = [[]];
  let depth = 0;
  for (const t of value) { if (is(t, ',') && !depth) { out.push([]); continue; } if (t.type === 'function') depth++; else if (is(t, ')')) depth--; out.at(-1)!.push(t); }
  return out;
};
const DIRECTIONS = ['normal', 'reverse', 'alternate', 'alternate-reverse'];
const msOf = (t: Token): number | null => { const m = /^[+-]?(?:\d+(?:\.\d*)?|\.\d+)(?:e[+-]?\d+)?(m?s)$/i.exec(t.value); return t.type === 'number' && m ? parseFloat(t.value) * (m[1].length === 2 ? 1 : 1000) : null; };
const countOf = (t: Token): number | null => (word(t) === 'infinite' ? Infinity : t.type === 'number' && /^\+?[\d.]+(?:e[+-]?\d+)?$/i.test(t.value) ? Number(t.value) : null);

/** One part of an `animation` between its commas; null when something in it can't be read here. */
function shorthand(part: Token[]): { name: string; duration: number; cycles: number; direction: string } | null {
  const out = { name: 'none', duration: 0, cycles: 1, direction: 'normal' }, times: number[] = [];
  for (let k = 0; k < part.length; k++) {
    const t = part[k], w = word(t), time = msOf(t), count = countOf(t);
    if (t.type === 'function') { // an easing says how the values get there, not how often they turn
      if (!/^(?:cubic-bezier|steps|linear)$/i.test(t.value)) return null;
      while (k < part.length && !is(part[k], ')')) if (part[++k]?.type === 'function') return null;
    } else if (time !== null) times.push(time); else if (count !== null) out.cycles = count;
    else if (DIRECTIONS.includes(w)) out.direction = w; else if (/^(?:paused|auto)$/.test(w)) return null;
    else if (/^(?:running|none|forwards|backwards|both|ease|linear|ease-in|ease-out|ease-in-out|step-start|step-end)$/.test(w)) continue;
    else if ((t.type === 'ident' || t.type === 'string') && out.name === 'none') out.name = t.value; else return null;
  }
  return times.length > 2 || times[0] < 0 ? null : { ...out, duration: times[0] ?? 0 };
}

/** The animations that a block writes out by itself: a name and a plain time. What any other rule may add isn't seen. */
function played({ declared }: Block): Played[] {
  const all = declared.map((d) => ({ ...d, name: d.name.replace(/^-webkit-/, '') })).filter((d) => d.name.startsWith('animation'));
  let names: string[] | null = [], durations: number[] | null = [0], cycles: number[] | null = [1], directions: string[] | null = ['normal'];
  const read = <T>(value: Token[], one: (t: Token) => T | null): T[] | null => { const list = byComma(value).map((p) => (p.length === 1 ? one(p[0]) : null)); return list.every((x) => x !== null) ? (list as T[]) : null; };
  for (const { name, value } of [...all.filter((d) => !d.important), ...all.filter((d) => d.important)]) {
    if (name === 'animation') {
      const parts = byComma(value).map(shorthand), whole = parts.every((p) => p !== null) ? parts as Played[] : null;
      names = whole && whole.map((p) => p.name); durations = whole && whole.map((p) => p.duration); cycles = whole && whole.map((p) => p.cycles); directions = whole && whole.map((p) => p.direction);
    } else if (name === 'animation-name') names = read(value, (t) => (t.type === 'ident' || t.type === 'string' ? t.value : null));
    else if (name === 'animation-duration') durations = read(value, (t) => { const d = msOf(t); return d !== null && d >= 0 ? d : null; });
    else if (name === 'animation-iteration-count') cycles = read(value, countOf);
    else if (name === 'animation-direction') directions = read(value, (t) => (DIRECTIONS.includes(word(t)) ? word(t) : null));
    else if (!/^animation-(?:delay|fill-mode|timing-function)$/.test(name)) return []; // it may stand still or follow the scrolling
  }
  if (!names || !durations || !cycles || !directions) return [];
  const [d, c, w] = [durations, cycles, directions];
  return names.map((name, i) => ({ name, duration: d[i % d.length], cycles: c[i % c.length], direction: w[i % w.length] }));
}

/** The sixteen colour names of CSS 1 and `transparent`; every other colour stands as `#…` or `rgb()`, or isn't compared. */
const NAMED: Record<string, string> = { black: '000', silver: 'c0c0c0', gray: '808080', white: 'fff', maroon: '800000', red: 'f00', purple: '800080', fuchsia: 'f0f', green: '008000', lime: '0f0', olive: '808000', yellow: 'ff0', navy: '000080', blue: '00f', teal: '008080', aqua: '0ff', transparent: '0000' };

/** A colour's alpha, and its relative luminance times that; null when it isn't written plainly. */
function light(value: Token[]): [number, number] | null {
  const [t] = value, hex = value.length !== 1 ? null : t.type === 'hash' ? t.value : Object.hasOwn(NAMED, word(t)) ? NAMED[word(t)] : null;
  let rgba: number[];
  if (hex !== null) {
    if (!/^(?:[\da-f]{3,4}|[\da-f]{6}|[\da-f]{8})$/i.test(hex)) return null;
    rgba = (hex.length < 6 ? [...hex].map((c) => c + c) : hex.match(/../g)!).map((h) => parseInt(h, 16) / 255);
  } else {
    if (t?.type !== 'function' || !/^rgba?$/i.test(t.value) || !is(value.at(-1), ')')) return null;
    const parts = value.slice(1, -1).filter((x) => !is(x, ',') && !is(x, '/'));
    if (parts.length < 3 || parts.length > 4 || !parts.every((x) => x.type === 'number' && /^[+-]?[\d.]+%?$/.test(x.value))) return null;
    rgba = parts.map((x, i) => Math.min(1, Math.max(0, parseFloat(x.value) / (x.value.endsWith('%') ? 100 : i < 3 ? 255 : 1))));
  }
  const [r, g, b, a = 1] = rgba;
  return [a, a * luminance((asSrgb({ colorSpace: 'srgb', components: [r, g, b] }).components) as [number, number, number])];
}

/** A plain number or percentage, held between 0 and 1. */
const share = (t: Token | undefined) => (t?.type === 'number' && /^[+-]?[\d.]+%?$/.test(t.value) ? Math.min(1, Math.max(0, parseFloat(t.value) / (t.value.endsWith('%') ? 100 : 1))) : null);

/** What a value does to the light, as up to three numbers from 0 to 1 that are counted one by one; null when that can't be read. */
function brightness(name: string, value: Token[]): number[] | null {
  const [t] = value;
  if (name === 'opacity') { const o = value.length === 1 ? share(t) : null; return o === null ? null : [o]; }
  if (name === 'visibility') return value.length === 1 && /^(?:visible|hidden|collapse)$/.test(word(t)) ? [word(t) === 'visible' ? 1 : 0] : null;
  if (name !== 'filter') return light(value);
  if (value.length === 1 && word(t) === 'none') return [1, 1, 0];
  const which = ['brightness', 'opacity', 'invert'].indexOf(t?.type === 'function' ? t.value.toLowerCase() : ''), by = value.length === 3 && is(value[2], ')') ? share(value[1]) : null;
  return which < 0 || by === null ? null : [1, 1, 0].map((n, i) => (i === which ? by : n));
}
/** What a property is where neither a keyframe nor the rule says it; the others depend on what stands around. */
const UNSET: Record<string, number[]> = { opacity: [1], visibility: [1], filter: [1, 1, 0], background: [0, 0], 'background-color': [0, 0] };

/** What some keyframes give one property that changes the light: by offset, in order. */
interface Lit { name: string; stops: [number, number[]][] }

/** The properties of some keyframes that change the light and are written plainly throughout. */
function litBy(frames: Block[]): Lit[] {
  const all = new Map<string, Map<number, number[] | null>>();
  for (const f of frames) for (const { name, value, important } of f.declared) {
    if (important || !policy.css.motion.plainlyTooFast.properties.includes(name)) continue; // `!important` in a keyframe counts for nothing
    const stops = all.get(name) ?? new Map<number, number[] | null>(), v = brightness(name, value);
    all.set(name, stops);
    for (const o of f.offsets!) stops.set(o, v);
  }
  return [...all].filter(([, stops]) => [...stops.values()].every((v) => v !== null)).map(([name, stops]) => ({ name, stops: ([...stops] as [number, number[]][]).sort((x, y) => x[0] - y[0]) }));
}

/** The values of one pass, and below what its darker ones must be to count (WCAG 2.3.1, for the luminance of a colour). */
interface Pass { points: Point[]; dark: number }

/** The values that one pass takes, one row for each number of each property. @param base what the animated element has by itself */
function passes(lit: Lit[], base: (name: string) => number[] | null): Pass[] {
  return lit.flatMap(({ name, stops }) => {
    const from = stops[0][0] > 0, to = stops.at(-1)![0] < 1, own = from || to ? base(name) : null;
    if ((from || to) && !own) return [];
    const row: [number, number[]][] = [...(from ? [[0, own!] as [number, number[]]] : []), ...stops, ...(to ? [[1, own!] as [number, number[]]] : [])];
    return row[0][1].map((_, i): Pass => ({ points: row.map(([o, v]) => [o, v[i]]), dark: !/^(?:opacity|visibility|filter)$/.test(name) && i === 1 ? policy.css.motion.plainlyTooFast.maxDarker : Infinity }));
  });
}

/** When a row of values has risen or fallen by at least `step` before it turns: the time at which each such stretch ends, where its darker end is below `dark`. */
export function swings(points: Point[], step: number, dark: number): number[] {
  const out: number[] = [], ends = (at: number) => { if (low[1] < dark) out.push(at); };
  let low = points[0], high = points[0], way = 0; // the lowest and highest since the last turn, and where it is going
  for (const p of points) {
    if (way >= 0 && p[1] > high[1]) high = p;
    if (way <= 0 && p[1] < low[1]) low = p;
    if (way > 0 && high[1] - p[1] >= step - 1e-9) { ends(high[0]); low = p; way = -1; } else if (way < 0 && p[1] - low[1] >= step - 1e-9) { ends(low[0]); high = p; way = 1; } else if (!way && high[1] - low[1] >= step - 1e-9) way = p === high ? 1 : -1;
  }
  if (way) ends((way > 0 ? high : low)[0]);
  return out;
}

/** How often one animation flashes in its worst second, by one property alone. */
function flashes({ points, dark }: Pass, { duration, cycles, direction }: Played): number {
  const { minStep } = policy.css.motion.plainlyTooFast, low = points.reduce((m, p) => Math.min(m, p[1]), Infinity), high = points.reduce((m, p) => Math.max(m, p[1]), 0);
  if (high - low < minStep - 1e-9 || low >= dark) return 0; // no pass has a swing that counts; else each has one, and few passes are enough
  const row: Point[] = [], n = Math.min(Math.floor(cycles), Math.ceil(1000 / duration) + 2, 24); // a second, or enough passes to be too many
  for (let k = 0; k < n; k++) {
    const back = direction === 'reverse' || (direction === 'alternate' && k % 2 === 1) || (direction === 'alternate-reverse' && k % 2 === 0);
    for (const [o, v] of back ? [...points].reverse() : points) row.push([(k + (back ? 1 - o : o)) * duration, v]);
  }
  return row.length ? Math.floor(inOneSecond(swings(row, minStep, dark).map((t) => [t, t])) / 2) : 0; // there and back is one
}

/**
 * The animation of a sheet that flashes more often than the policy allows, by what one rule and the keyframes it names
 * plainly say; null when there is none that is certain.
 */
export function plainlyTooFast(s: string): { name: string; flashes: number } | null {
  const max = policy.motion.maxFlashesPerSecond, { maxKeyframes, maxAnimations } = policy.css.motion.plainlyTooFast, blocks = blocksOf(s);
  const named = new Map<string, Lit[] | null>(); // null where they can't be read, or the name stands twice and nobody knows which counts
  for (const b of blocks) if (b.kind === 'keyframes' && b.name !== null) {
    const plain = !named.has(b.name) && b.frames.every((f) => f.offsets) && b.frames.reduce((n, f) => n + f.offsets!.length, 0) <= maxKeyframes;
    named.set(b.name, plain ? litBy(b.frames) : null);
  }
  let counted = 0;
  if (named.size) for (const rule of blocks) if (rule.kind === 'rule' || rule.kind === 'at') {
    const does = played(rule), written = new Map(does.length ? [false, true].flatMap((i) => rule.declared.filter((d) => d.important === i).map((d) => [d.name, d.value] as const)) : []); // of two, the last
    const known = new Map<string, number[] | null>(); // each value is read once, however many animations ask
    const own = (name: string) => { if (!known.has(name)) { const value = written.get(name); known.set(name, value ? brightness(name, value) : UNSET[name] ?? null); } return known.get(name)!; };
    for (const one of does) {
      const lit = named.get(one.name);
      if (!lit || !(one.duration > 0)) continue;
      if (++counted > maxAnimations) return null;
      const most = Math.max(0, ...passes(lit, own).map((pass) => flashes(pass, one)));
      if (most > max) return { name: one.name, flashes: most };
    }
  }
  return null;
}
