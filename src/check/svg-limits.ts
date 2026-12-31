// SPDX-License-Identifier: MIT
// Two limits on what a pack's file may ask of the person and the renderer (policy `motion.maxFlashesPerSecond`,
// `svg.maxDrawn`): how often one animation of an SVG or a style sheet can flash at most, and how many elements an SVG
// draws once every reference is followed.
// Neither looks at the picture. Both count the worst a browser could make of the file, and refuse what can't be counted.
import { cssText, cssTokens, type Token } from './css-read.ts';
import type { XmlElement } from './xml.ts';

/** One `name: value` of a style sheet or a `style` attribute. */
interface Declaration { name: string; value: Token[]; /** The selector it stands under; null in a `style` attribute. */ selector: Token[] | null; /** Whether it stands in a keyframe. */ framed: boolean }
interface Sheet { declarations: Declaration[]; /** By name, each `@keyframes` as offset (0..1) and what stands there, the same text always as the same number. */ keyframes: Map<string, Map<number, string>[]>; texts: Map<string, number> }
const newSheet = (): Sheet => ({ declarations: [], keyframes: new Map(), texts: new Map() });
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

/** Reads style sheets loosely: whatever could be a declaration to some browser is one here. */
function readSheet(text: string, sheet: Sheet, attribute = false): void {
  const tokens = cssTokens(cssText(text)), { declarations, keyframes, texts } = sheet;
  const blocks: { selector: Token[]; frames: Map<number, string> | null; at: number[] | null; text: string[] }[] = [];
  let from = 0, depth = 0; // brackets open in this piece
  const declare = (to: number) => {
    const piece = tokens.slice(from, to), block = blocks.at(-1);
    if (block?.at) addTo(block.text, [...solid(piece).map((t) => `${t.type} ${t.value}`), ';']);
    for (let k = 0, last = piece.length; k < last; k++) {
      if (piece[k].type !== 'ident') continue;
      let c = k + 1;
      while (piece[c]?.type === 'space') c++;
      if (is(piece[c], ':')) { declarations.push({ name: piece[k].value.toLowerCase().replace(/^-[a-z]+-/, ''), value: solid(piece.slice(c + 1)), selector: attribute ? null : block?.selector ?? [], framed: Boolean(block?.at) }); break; }
    }
  };
  const close = () => {
    const block = blocks.pop(), text = block?.text.join('\n') ?? '';
    if (!block?.at || !block.frames) return;
    if (!texts.has(text)) texts.set(text, texts.size);
    for (const o of block.at) block.frames.set(o, `${block.frames.get(o) ?? ''}${texts.get(text)} `);
  };
  tokens.forEach((t, k) => {
    if (opens(t)) depth++; else if (is(t, ')') || is(t, ']')) depth = Math.max(0, depth - 1);
    else if (is(t, '{')) {
      const prelude = solid(tokens.slice(from, k)), outer = blocks.at(-1);
      if (outer?.frames && outer.at) throw new Unknown('a block inside a keyframe');
      if (outer?.frames) blocks.push({ selector: [], frames: outer.frames, at: offsets(prelude), text: [] });
      else if (prelude[0]?.type === 'at' && /^(?:-\w+-)?keyframes$/i.test(prelude[0].value)) {
        if (prelude.length !== 2 || !/^(?:ident|string)$/.test(prelude[1].type)) throw new Unknown('an @keyframes without a plain name');
        const frames = new Map<number, string>(), name = prelude[1].value;
        if (!keyframes.has(name)) keyframes.set(name, []);
        keyframes.get(name)!.push(frames);
        blocks.push({ selector: [], frames, at: null, text: [] });
      } else blocks.push({ selector: prelude[0]?.type === 'at' ? outer?.selector ?? [] : prelude, frames: null, at: null, text: [] });
      from = k + 1; depth = 0;
    } else if (is(t, '}')) { declare(k); close(); from = k + 1; depth = 0; } else if (is(t, ';') && !depth) { declare(k); from = k + 1; }
  });
  declare(tokens.length);
  while (blocks.length) close(); // CSS closes what the file leaves open
}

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
  for (const el of all) for (const a of el.attributes) if (a[0] === 'style') readSheet(a[way], sheet, true);
  return sheet;
}

// ---------------------------------------------------------------- flashes

/** One animation: the stretches of a cycle in which something changes, and whether it jumps at the start, at each repeat and at the end. */
interface Course { swings: [start: number, end: number][]; first: boolean; again: boolean; last: boolean }

/** The most times that lie within any one second. */
function inOneSecond(times: number[]): number {
  times.sort((a, b) => a - b);
  let most = 0;
  for (let i = 0, j = 0; i < times.length; i++) { while (times[i] - times[j] >= 1000 - 1e-6) j++; most = Math.max(most, i - j + 1); }
  return most;
}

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
 * turned round), a delay (which parts two that ran together), and whatever CSS adds next.
 */
const HARMLESS_ALONE = /^animation-(?:play-state|fill-mode|composition|timeline)$/;
/** What a keyframe may say about the pack's own animation. */
const IN_A_KEYFRAME = /^animation-(?:timing-function|composition)$/;

/**
 * The most swings in one second that the style sheets' animations can give one element.
 * @param alone whether the file is all there is; a pack's style sheet meets the app's own animations too
 */
function cssSwings({ declarations, keyframes }: Sheet, alone: boolean): number {
  const uses: { name: string; duration: number | null; cycles: number }[][] = [];
  const loose = { durations: [] as number[], cycles: [] as number[] }; // from longhands, which may join any animation
  let overshoots = false;
  const lasts = (times: number[]) => times.filter((t) => t >= 0).slice(0, 1); // a negative time can only be the delay, wherever it stands
  for (const { name, value, framed } of declarations) {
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
        if (/^cubic-bezier$/i.test(t.value)) { const n = args.filter((x) => x.type === 'number').map((x) => Number(x.value)); if (args.some((x) => x.type === 'function') || n.length !== 4 || n.some(Number.isNaN)) throw new Unknown('a cubic-bezier() without four numbers'); if ([n[1], n[3]].some((y) => y < 0 || y > 1)) overshoots = true; } else if (!/^steps$/i.test(t.value) || args.some((x) => x.type === 'function')) throw new Unknown(`${t.value.slice(0, 40)}() in ${name}`);
        k += args.length + 1;
      } else if (is(t, ',')) items.push({ names: [], times: [], cycles: 1 });
      else if (t.type === 'number') {
        const time = ms(t), n = Number(t.value);
        if (time !== null) item.times.push(time); else if (Number.isFinite(n)) item.cycles = n; else throw new Unknown(`${t.value.slice(0, 40)} in ${name}`);
      } else if (t.type === 'ident' || t.type === 'string') { if (/^infinite$/i.test(t.value)) item.cycles = Infinity; if (keyframes.has(t.value)) item.names.push(t.value); else if (!alone && name === 'animation' && (t.type === 'string' || !WORDS.test(t.value))) throw new Unknown(`the keyframes ${t.value.slice(0, 40)} are not in this sheet`); }
    }
    if (!alone && name === 'animation' && items.some((i) => !i.names.length && (i.times.length || i.cycles !== 1))) throw new Unknown('a time or a count without the name of keyframes');
    if (name === 'animation') { for (const i of items) if (!i.names.length) { addTo(loose.durations, lasts(i.times)); loose.cycles.push(i.cycles); } uses.push(items.flatMap((i) => i.names.map((n) => ({ name: n, duration: lasts(i.times)[0] ?? null, cycles: i.cycles })))); }
    if (name === 'animation-duration') addTo(loose.durations, items.flatMap((i) => i.times));
    if (name === 'animation-iteration-count') addTo(loose.cycles, items.map((i) => i.cycles));
    if (name === 'animation-name') uses.push(items.flatMap((i) => i.names.map((n) => ({ name: n, duration: null, cycles: 1 }))));
  }
  // an `animation-name` may meet the times of any `animation` too
  const named = uses.flat(), every = [...loose.durations, ...named.flatMap((u) => (u.duration === null ? [] : [u.duration]))].filter((d) => d > 0);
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
    const course = courseOf(frames);
    return (['normal', 'reverse', 'alternate'] as const).map((way) => inOneSecond(times(course, duration, cycles, way)));
  })) * (overshoots ? 3 : 1)); // an overshooting curve turns twice on its way
  return largest(uses.map((u) => u.reduce((sum, { name }) => sum + most.get(name)!, 0))); // a name that stands there twice counts twice, since each may show in turn
}

/** The keyframes that differ from the one before; a missing first or last one is the element as it stands. */
function courseOf(frames: Map<number, string>): Course {
  const at = [...new Set([0, 1, ...frames.keys()])].sort((a, b) => a - b), text = (o: number) => frames.get(o) ?? '';
  const swings = at.slice(1).flatMap((o, i): [number, number][] => (text(at[i]) === text(o) ? [] : [[at[i], o]]));
  return { swings, first: text(0) !== '', again: text(0) !== text(1), last: text(1) !== '' };
}

/** An SMIL clock value in ms, or null when it isn't a plain one. */
function clock(value: string): number | null {
  const v = value.trim(), full = /^(?:(\d+):)?([0-5]\d):([0-5]\d(?:\.\d+)?)$/.exec(v), short = /^([+-]?)(\d+\.?\d*|\.\d+)(h|min|s|ms)?$/.exec(v);
  if (full) return ((Number(full[1] ?? 0) * 60 + Number(full[2])) * 60 + Number(full[3])) * 1000;
  return short ? (short[1] === '-' ? -1 : 1) * Number(short[2]) * { h: 3600000, min: 60000, s: 1000, ms: 1 }[short[3] ?? 's']! : null;
}

/** The most swings in one second that `<animate>`, `<animateTransform>` and `<set>` can give one element. */
function smilSwings(all: XmlElement[], way: Reading): number {
  const targets = new Map<unknown, { exact: number[]; rest: number }>(), byId = idsOf(all, way);
  for (const el of all) {
    if (!/^(?:animate|animateTransform|set)$/.test(el.name)) continue;
    const a: Record<string, string | undefined> = Object.fromEntries(el.attributes.map((x) => [x[0], x[way]])), begin = clock(a.begin ?? '0');
    if (a.begin?.trim() === 'indefinite') continue; // only a script starts it
    if (begin === null) throw new Unknown(`<${el.name}> that begins at ${a.begin!.slice(0, 40)}`); // a list, or another animation's end, starts it again and again
    const still = a.dur === undefined || /^(?:indefinite|media)$/.test(a.dur.trim()), dur = still ? Infinity : clock(a.dur!);
    if (dur === null || dur <= 0) throw new Unknown(`<${el.name}> with dur ${a.dur!.slice(0, 40)}`);
    const count = a.repeatCount?.trim() ?? '1', cycles = count === 'indefinite' || a.repeatDur !== undefined ? Infinity : Number(count);
    if (!(cycles > 0)) throw new Unknown(`<${el.name}> with repeatCount ${count.slice(0, 40)}`);
    const run = Math.max(...courses(el, a).map((c) => inOneSecond(still ? [0] : times(c, dur, cycles))));
    const href = (a.href ?? a['xlink:href'])?.trim(), key = href === undefined ? el.parent : targetsOf(href, byId)[0] ?? href;
    const target = targets.get(key) ?? { exact: [], rest: 0 };
    targets.set(key, target);
    // the clock says when one that ends plays, so short ones after each other don't add up; one that repeats meets the others some time
    if (cycles === Infinity || a.end !== undefined || a.min !== undefined || a.max !== undefined) target.rest += run;
    else addTo(target.exact, still ? [begin] : times(courses(el, a)[0], dur, cycles).map((t) => begin + t));
  }
  return [...targets.values()].reduce((most, { exact, rest }) => Math.max(most, inOneSecond(exact) + rest), 0);
}

/** What an SMIL animation does in a cycle; when its values may also be steps, both ways. */
function courses(el: XmlElement, a: Record<string, string | undefined>): Course[] {
  if (el.name === 'set') return [{ swings: [], first: true, again: false, last: true }];
  const values = a.values === undefined ? [a.from ?? '', a.to ?? `by ${a.by}`] : a.values.replace(/;\s*$/, '').split(';').map((v) => v.trim()), n = values.length;
  if (a.calcMode?.trim() === 'paced' && n > 2) throw new Unknown(`<${el.name}> that is paced`);
  const course = (at: number[]): Course => ({ swings: values.slice(1).flatMap((v, i): [number, number][] => (v === values[i] ? [] : [[at[i], at[i + 1]]])), first: true, again: values[0] !== values[n - 1], last: true });
  if (a.keyTimes === undefined || n < 2) return [course(values.map((_, i) => i / (n - 1 || 1))), course(values.map((_, i) => i / n))];
  const at = a.keyTimes.replace(/;\s*$/, '').split(';').map(Number);
  if (at.length !== n || at.some((t, i) => !(t >= (at[i - 1] ?? 0) && t <= 1))) throw new Unknown(`<${el.name}> whose keyTimes don't match its values`);
  return [course(at)];
}

/** Says when an animation in the drawing can flash more than `max` times a second, or when that can't be worked out. */
export const flashProblem = (all: XmlElement[], max: number) => judge(() => largest(readings(all).flatMap((way) => [cssSwings(sheetOf(all, way), true), smilSwings(all, way)])), max);

/** What the names of `@keyframes` in a pack's own style sheets start with (R7). Not `ice-`, or a sheet could replace what the receiver writes (`cssName()`). */
export const sheetPrefix = (packId: string) => `pack-${packId.replace(/\./g, '_')}__`;

/** Whose style sheet it is, and the names of `@keyframes` in the pack's sheets before it. */
export interface PackSheets { id: string; taken: Set<string> }

/** The same for a pack's style sheet, whose keyframes also carry the pack's own names, each in one sheet only. A sheet that passes adds its names to `taken`. */
export function sheetFlashProblem(css: string, max: number, { id, taken }: PackSheets): string | null {
  const sheet = newSheet(), prefix = sheetPrefix(id);
  const problem = judge(() => { readSheet(css, sheet); return cssSwings(sheet, false); }, max), names = [...sheet.keyframes.keys()];
  const other = names.find((n) => !n.startsWith(prefix)), again = names.find((n) => taken.has(n));
  if (other !== undefined) return `@keyframes ${other.slice(0, 80)}: a name of the pack's own starts with \`${prefix}\`, so that it never replaces one of the app's`;
  if (again !== undefined) return `@keyframes ${again.slice(0, 80)}: another sheet of the pack has that name, and the last one would win`;
  if (!problem) for (const n of names) taken.add(n);
  return problem;
}

function judge(swings: () => number, max: number): string | null {
  try {
    const flashes = Math.floor(swings() / 2); // there and back is one
    return flashes > max ? `an animation that can flash ${flashes >= 12 ? '12 or more' : flashes} times a second, more than ${max}` : null;
  } catch (e) { if (e instanceof Unknown) return `an animation whose speed can't be worked out: ${e.message}`; throw e; }
}

// ---------------------------------------------------------------- how much is drawn

const DRAWS = new Set(['pattern', 'mask', 'clipPath', 'marker']);
/** Properties that stay with the element; any other passes to each one inside it. */
const OWN = /^(?:mask|clip-path)(?:-|$)/;

function idsOf(all: XmlElement[], way: Reading): Map<string, XmlElement> {
  const byId = new Map<string, XmlElement>();
  for (const el of all) for (const a of el.attributes) if (a[0] === 'id' && !byId.has(a[way])) byId.set(a[way], el);
  return byId;
}

/** What `#name` leads to; a browser takes the name as written, else with its percent signs decoded. */
function targetsOf(address: string, byId: Map<string, XmlElement>): XmlElement[] {
  const raw = address.trim().replace(/^#/, '');
  let plain = raw;
  try { plain = decodeURIComponent(raw); } catch { /* as written */ }
  return [...new Set([raw, plain])].flatMap((id) => byId.get(id) ?? []);
}

/** What a selector goes by: each tag (`a`), class (`.a`) and id (`#a`) in it, or `*` when it may mean any element. */
function namesIn(selector: Token[]): string[] {
  const names = selector.map((t, k) => (t.type === 'hash' ? `#${t.value}` : t.type === 'ident' ? (is(selector[k - 1], '.') ? `.${t.value}` : t.value.toLowerCase()) : t.type === 'delim' && /^[.,>+~]$/.test(t.value) ? '' : '*'));
  return !names.length || names.includes('*') ? ['*'] : [...new Set(names.filter(Boolean))];
}

interface Node { /** 0 for one that only stands for a list. */ self: number; children: Node[]; /** What it draws once. */ once: Node[]; /** What each element inside it draws, by inheritance. */ each: Node[]; cost?: number; busy?: boolean }

/**
 * How many elements the drawing draws at most, each counted again every time `<use>`, a pattern, a mask, a clip or a
 * marker draws it; Infinity when a reference leads back to itself. An inherited fill, stroke or marker counts once
 * for each element that inherits it. One node stands for all that the style sheet gives a class, id or tag, and each node's total is worked out once.
 */
export const drawnElements = (all: XmlElement[]) => largest(readings(all).map((way) => countDrawn(all, way)));

function countDrawn(all: XmlElement[], way: Reading): number {
  const node = (self = 0): Node => ({ self, children: [], once: [], each: [] });
  const byId = idsOf(all, way), nodes = new Map(all.map((el) => [el, node(1)])), styled = new Map<string, { once: Node; each: Node }>();
  const refer = (to: Node, property: string, value: Token[]) => {
    const drawn = value.filter((t) => t.type === 'url' || t.type === 'string').flatMap((t) => targetsOf(t.value, byId)).filter((t) => DRAWS.has(t.name)).map((t) => nodes.get(t)!);
    addTo(to[OWN.test(property) ? 'once' : 'each'], drawn);
  };
  try {
    const sheet = newSheet();
    for (const el of all) if (el.name === 'style') readSheet(el.text, sheet);
    const rules = new Map<Token[], { once: Node; each: Node }>(); // one for all that stands under a selector, so a long selector is read once
    for (const d of sheet.declarations) if (d.value.some((t) => t.type === 'url' || t.type === 'string')) {
      let rule = rules.get(d.selector!);
      if (!rule) {
        rules.set(d.selector!, rule = { once: node(), each: node() });
        for (const name of namesIn(d.selector!)) {
          const to = styled.get(name) ?? { once: node(), each: node() };
          styled.set(name, to); to.once.once.push(rule.once); to.each.once.push(rule.each);
        }
      }
      refer(OWN.test(d.name) ? rule.once : rule.each, 'mask', d.value);
    }
    for (const [el, to] of nodes) {
      if (el.parent) nodes.get(el.parent)!.children.push(to);
      const names = ['*', el.name.toLowerCase()];
      for (const a of el.attributes) {
        const n = a[0], v = a[way];
        if (n === 'class') addTo(names, v.split(/[ \t\n]+/).map((c) => `.${c}`)); else if (n === 'id') names.push(`#${v}`);
        else if (n === 'href' || n === 'xlink:href') { if (el.name === 'use') to.once.push(...targetsOf(v, byId).map((t) => nodes.get(t)!)); } else if (n === 'style') {
          const own = newSheet();
          readSheet(v, own, true);
          for (const d of own.declarations) refer(to, d.name, d.value);
        } else if (v.includes('(')) refer(to, n, cssTokens(cssText(v)));
      }
      if (styled.size) for (const name of new Set(names)) { const s = styled.get(name); if (s?.once.once.length) to.once.push(s.once); if (s?.each.once.length) to.each.push(s.each); }
    }
  } catch (e) { if (e instanceof Unknown) return Infinity; throw e; }

  const root = nodes.get(all[0])!, stack = [root], sum = (list: Node[]) => list.reduce((n, k) => n + k.cost!, 0);
  while (stack.length) {
    const n = stack.at(-1)!;
    if (n.busy) { n.cost = Math.min((n.self + sum(n.children) + sum(n.once)) * (1 + sum(n.each)), 1e15); n.busy = false; }
    if (n.cost !== undefined) { stack.pop(); continue; }
    n.busy = true;
    for (const list of [n.children, n.once, n.each]) for (const k of list) if (k.cost === undefined) { if (k.busy) return Infinity; stack.push(k); }
  }
  return root.cost!;
}
