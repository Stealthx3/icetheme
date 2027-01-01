// SPDX-License-Identifier: MIT
// How often one of a pack's own animations flashes, after WCAG 2.3.1 (docs/spec/reference/motion.md, Flashes). It is
// data, so the light of each moment is known, as far as the keyframes say it. The checker and the receivers count alike.
import { toSrgb } from './color.ts';
import { swings, type Point } from './check/css-motion.ts';
import { inOneSecond } from './check/svg-limits.ts';
import { policy } from './data.ts';

type Vec3 = [number, number, number];
/** A colour as it is mixed: its three parts times its alpha, and that. */
type Mixed = [number, number, number, number];
const between = (a: number, b: number, t: number) => a + (b - a) * t, held = (v: number) => Math.min(1, Math.max(0, v));

/** How far an easing (`cubic-bezier`) has got at a share of the time; it may leave 0 to 1 on the way. */
function eased([x1, y1, x2, y2]: number[], x: number): number {
  const at = (a: number, b: number, t: number) => ((1 + 3 * a - 3 * b) * t + 3 * b - 6 * a) * t * t + 3 * a * t;
  if (x <= 0 || x >= 1) return held(x);
  let low = 0, high = 1;
  for (let i = 0; i < 18; i++) { const t = (low + high) / 2; if (at(x1, x2, t) < x) low = t; else high = t; }
  return at(y1, y2, (low + high) / 2);
}

/** A property's value at each moment; what comes before its first stop and after its last is `own`. */
function course<T>(stops: { at: number; is: T; easing: number[] }[], own: (next: T) => T, mix: (a: T, b: T, t: number) => T, moments: number[], first: number[]): T[] {
  const row = [...(stops[0].at > 0 ? [{ at: 0, is: own(stops[0].is), easing: first }] : []), ...stops, ...(stops.at(-1)!.at < 1 ? [{ at: 1, is: own(stops.at(-1)!.is), easing: first }] : [])];
  let i = 0;
  return moments.map((m, k) => {
    // two stops at one moment are a jump: that moment stands twice, before and after it
    while (i < row.length - 2 && (row[i + 1].at < m || (row[i + 1].at === m && moments[k - 1] === m))) i++;
    const a = row[i], b = row[i + 1];
    return m >= b.at ? b.is : mix(a.is, b.is, eased(a.easing, (m - a.at) / (b.at - a.at)));
  });
}

/** So many flashes needn't be told from more. */
const MANY = 12;
const COLOURS = ['color', 'backgroundColor', 'borderColor', 'outlineColor'];
const mixed = (c: any): Mixed => { const a = c.alpha ?? 1; return [...(toSrgb(c).map((v) => v * a) as Vec3), a]; };
const NEUTRAL = [0.1978, 0.4683]; // the white of sRGB, which black is taken for, as it has no place of its own in the diagram
const linear = (v: number) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);

/** Where linear sRGB stands in the CIE 1976 diagram, and whether it is a saturated red, both as WCAG's Understanding 2.3.1 works them out. */
function redness([r, g, b]: Vec3): { u: number; v: number; red: boolean } {
  const sum = r + g + b;
  const x = 0.4124564 * r + 0.3575761 * g + 0.1804375 * b, y = 0.2126729 * r + 0.7151522 * g + 0.072175 * b, z = 0.0193339 * r + 0.119192 * g + 0.9503041 * b, all = x + 15 * y + 3 * z;
  return sum < 1e-6 ? { u: NEUTRAL[0], v: NEUTRAL[1], red: false } : { u: (4 * x) / all, v: (9 * y) / all, red: r / sum >= policy.motion.flash.saturatedRed };
}
type Place = ReturnType<typeof redness>;
const RED = redness([1, 0, 0]), apart = (a: Place, b: Place) => Math.sqrt((a.u - b.u) ** 2 + (a.v - b.v) ** 2);

/** When a row of colours has gone to a saturated red or come from one. Of each stretch the state nearest to pure red is compared with the one farthest from it. */
function redSwings(row: [at: number, is: Place][]): number[] {
  const away = new Map<Place, number>(); for (const [, p] of row) if (!away.has(p)) away.set(p, apart(p, RED));
  const far = (p: Place) => away.get(p)!, out: number[] = [];
  let way = 0, near = row[0][1], off = near;
  const first = far(near);
  for (const [at, p] of row) {
    const from = way > 0 ? near : way < 0 ? off : null, { redStep } = policy.motion.flash;
    if (far(p) < far(near)) near = p;
    if (far(p) > far(off)) off = p;
    const a = from ?? (far(p) > first ? near : off);
    if (!(a.red || p.red) || apart(a, p) <= redStep || (way > 0 ? far(p) < far(a) : way < 0 && far(p) > far(a))) continue;
    out.push(at); way = far(p) < far(a) ? 1 : -1; near = off = p;
  }
  return out;
}

/**
 * When the changes of each part of an animation end, in ms from its first pass, with the jump into it and out of it, from
 * and to an element at rest. Of a long one the middle is left out, where every second is like the one before.
 */
function* changesOf(a: any, reach: number): Generator<number[]> {
  const { minStep, maxDarker, area, between: steps } = policy.motion.flash, ease = a.timingFunction ?? [0, 0, 1, 1];
  const stops: any[] = [...a.keyframes].sort((x, y) => x.offset - y.offset), offsets = [0, 1].flatMap((end) => (stops.some((k) => k.offset === end) ? [] : [end])).concat(stops.map((k) => k.offset)).sort((x, y) => x - y);
  // each stop, and some moments between two; where two stops stand at one moment, it stands twice
  const moments = offsets.flatMap((o, i) => (i === offsets.length - 1 || offsets[i + 1] === o ? [o] : Array.from({ length: steps + 1 }, (_, n) => between(o, offsets[i + 1], n / (steps + 1)))));
  const of = <T>(read: (k: any) => T | undefined, own: (next: T) => T, mix: (a: T, b: T, t: number) => T): T[] | null => {
    const row = stops.flatMap((k) => { const is = read(k); return is === undefined ? [] : [{ at: k.offset as number, is, easing: (k.easing ?? ease) as number[] }]; });
    return row.length ? course(row, own, mix, moments, ease) : null;
  };
  const plain = (name: string) => of<number>((k) => k[name], () => 1, between);
  // `blur`, `brightness` and `saturate` are one property to a browser: one that stands beside another without its own value is at rest
  const opacity = plain('opacity')?.map(held), bright = of<number>((k) => k.brightness ?? (k.blur !== undefined || k.saturate !== undefined ? 1 : undefined), () => 1, between)?.map((v) => Math.max(0, v)), scale = plain('scale');
  const rows: { light: number[]; step: number; dark: number; colours?: Vec3[] }[] = [];
  // the last entry of each row is the element at rest
  if (scale) rows.push({ light: [...scale, 1].map((s) => Math.min(1, s * s)), step: area, dark: Infinity });
  const seen = (colour: (i: number) => Mixed, ground: number, reds: boolean) => {
    const drawn = ([r, g, b, alpha]: Mixed, o: number, by: number): Vec3 => { const back = ground * (1 - held(alpha) * o); return [r, g, b].map((v) => held(Math.min(held(alpha), Math.max(0, v) * by) * o + back)).map(linear) as Vec3; };
    const colours = [...moments.map((_, i) => drawn(colour(i), opacity?.[i] ?? 1, bright?.[i] ?? 1)), drawn(reds ? [0, 0, 0, 0] : colour(0), 1, 1)];
    rows.push({ light: colours.map(([r, g, b]) => 0.2126 * r + 0.7152 * g + 0.0722 * b), step: minStep, dark: maxDarker, ...(reds ? { colours } : {}) });
  };
  if (opacity || bright) {
    const most = Math.max(1, ...(bright ?? [])); // what is as bright as this leaves room for gets white
    for (const [v, ground] of [[1, 0], [1, 1], [0, 1], ...(most > 1 ? [[1 / most, 0]] : [])]) seen(() => [v, v, v, 1], ground, false);
  }
  for (const name of COLOURS) {
    const row = of<Mixed>((k) => (k[name] ? mixed(k[name]) : undefined), () => [0, 0, 0, 0], (x, y, t) => x.map((v, i) => between(v, y[i], t)) as Mixed); // nobody knows its own colour, so the ground shows
    if (row) for (const ground of [0, 1]) seen((i) => row[i], ground, true);
  }
  const cycles = a.iterations === 'infinite' ? Infinity : a.iterations ?? 1, most = a.duration > 0 ? Math.min(cycles, Math.ceil(reach / a.duration) + 2, 24) : 2;
  const n = cycles < Infinity && /^alternate/.test(a.direction) && (cycles - most) % 2 ? most - 1 : most; // it ends at the same end
  const order = Array.from({ length: n }, (_, k) => { const back = a.direction === 'reverse' || (a.direction === 'alternate' && k % 2 === 1) || (a.direction === 'alternate-reverse' && k % 2 === 0); return moments.map((_, i) => { const at = back ? moments.length - 1 - i : i; return [(k + (back ? 1 - moments[at] : moments[at])) * (a.duration > 0 ? a.duration : 1), at] as const; }); }).flat();
  if (a.duration > 0) { // what takes no time has no jump that anyone sees
    const rest = moments.length, from = /^(?:backwards|both)$/.test(a.fill) ? -Math.max(0, a.delay ?? 0) : 0; // its first picture may stand there during the delay
    order.unshift([from, rest], [from, order[0][1]]);
    if (cycles < Infinity) order.push([(most === 24 ? cycles : n) * a.duration, rest]); // so many quick passes without a change in them end when they end
  }
  for (const { light, step, dark, colours } of rows) {
    const low = Math.min(...light), high = Math.max(...light), turns = light.map((v, i) => i === 0 || i >= moments.length - 1 || (v - light[i - 1]) * (light[i + 1] - v) <= 0);
    const general = high - low < step - 1e-9 || low >= dark ? [] : swings(order.filter(([, i]) => turns[i]).map(([t, i]) => [t, light[i]]), step, dark);
    const places = colours?.some(([r, g, b]) => r > 0 && r >= policy.motion.flash.saturatedRed * (r + g + b)) ? colours.map(redness) : null, red = places ? redSwings(order.map(([t, i]) => [t, places[i]])) : [];
    for (const times of [general, red]) if (times.length) yield times;
  }
}

const inWorst = (times: number[]) => inOneSecond(times.map((t) => [t, t]));
/** The most changes in a second of the worst part. */
function changes(a: any): number {
  let most = 0;
  for (const times of changesOf(a, 1000)) { most = Math.max(most, a.duration > 0 ? inWorst(times) : Infinity); if (most >= 2 * MANY) break; } // no other part can make it better, and the worst pack takes the longest here
  return most;
}

/** It repeats for longer than two seconds, so it meets every other animation some time. */
const lasting = (a: any) => a.duration > 0 && (a.iterations === 'infinite' || ((a.iterations ?? 1) > 1 && a.iterations * a.duration > 2000));

/**
 * The flashes in the worst second of animations as `compiled.json` has them, which start together on an element at rest,
 * each after its own delay; often only one. There opacity, brightness and scale are 1, and a colour is fully transparent,
 * as nobody knows it. Exact below 12, `Infinity` where one takes no time. Each part of the element (its content, and each
 * colour that is animated) is counted alone; of each animation the worst part counts, and the changes of several add up.
 * One that lasts adds its own worst second to every other. Not counted: movement, turning, blur, saturation, and what
 * several parts or elements do together.
 * @param stopped they may be stopped at any moment, as when they start again and again (R7). That is a jump back to rest, so no animation has an odd number of changes
 */
export function flashesOf(all: any[], stopped = false): number {
  const even = (n: number) => (stopped ? n + (n % 2) : n);
  let always = 0;
  const events: [at: number, of: number, part: number][] = [];
  for (const [i, a] of all.entries()) {
    if (all.length < 2 || lasting(a) || !(a.duration > 0)) { const n = changes(a); always += n === Infinity ? n : even(n); } else { let part = 0; for (const times of changesOf(a, 2000)) { for (const t of times) events.push([(a.delay ?? 0) + t, i, part]); part++; } }
    if (always >= 2 * MANY) break; // there and back is one
  }
  if (always >= 2 * MANY) return Math.floor(always / 2);
  // a window of one second, its end left out, moves over all changes
  events.sort((x, y) => x[0] - y[0]);
  const now = new Map<number, number[]>(), worst = (i: number) => even(Math.max(0, ...(now.get(i) ?? []).filter((n) => n > 0)));
  let most = 0, sum = 0, from = 0;
  const count = ([, i, part]: typeof events[number], by: number) => { const was = worst(i), of = now.get(i) ?? []; of[part] = (of[part] ?? 0) + by; now.set(i, of); sum += worst(i) - was; };
  for (const e of events) { count(e, 1); while (e[0] - events[from][0] > 1000 - 1e-6) count(events[from++], -1); most = Math.max(most, sum); }
  return Math.floor((always + most) / 2);
}
