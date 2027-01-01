// SPDX-License-Identifier: MIT
// Receiver rule R8 for a pack's own animations: one that carries its element far or lets it grow much is over within a
// second, and its last picture isn't held there, or a card could cover Back. The checker and the receivers measure alike.
import { policy } from './data.ts';

const { maxPixels, maxScale, pixelsPerRem } = policy.motion.staying, MOST = policy.motion.maxCoveringSeconds;
type Read = (k: any) => number | undefined;
const pixels = (d: any): number => (d ? d.value * (d.unit === 'rem' ? pixelsPerRem : 1) : 0);
// `translateX` and `translateY` are one property: a stop with one of them has the other at rest
const shift = (axis: 'translateX' | 'translateY'): Read => (k) => (k.translateX || k.translateY ? pixels(k[axis]) : undefined);
const PARTS: { read: Read; rest: number; far: (v: number) => string | null }[] = [
  ...(['translateX', 'translateY'] as const).map((axis) => ({ read: shift(axis), rest: 0, far: (v: number) => (Math.abs(v) > maxPixels + 1e-9 ? `moves ${round(Math.abs(v))} px from its place, more than ${maxPixels}` : null) })),
  // an easing may swing a size below zero, which mirrors the element: only how large it gets counts
  { read: (k) => k.scale, rest: 1, far: (v) => (Math.abs(v) > maxScale + 1e-9 ? `grows to ${round(Math.abs(v))} times its size, more than ${maxScale}` : null) },
];
const round = (v: number) => Math.ceil(v * 100 - 1e-6) / 100;

/** The stops at which a run ends. Where two stand there, the one that stays comes last. */
export function lastPicture(a: any): any[] {
  const n = a.iterations ?? 1, d = a.direction ?? 'normal', end = d === 'normal' || (d === 'alternate' && n % 2 === 1) || (d === 'alternate-reverse' && n % 2 === 0) ? 1 : 0;
  const there = a.keyframes.filter((k: any) => k.offset === end);
  return end ? there : there.reverse();
}

/** The most and the least that a value gets to. An easing stays between its own ends and those of its two handles, so nothing has to be drawn to know it. */
function* reached(a: any, { read, rest }: { read: Read; rest: number }): Generator<number> {
  const ease = a.timingFunction ?? [0, 0, 1, 1], stops = [...a.keyframes].sort((x: any, y: any) => x.offset - y.offset).flatMap((k: any) => { const is = read(k); return is === undefined ? [] : [{ at: k.offset, is, easing: k.easing ?? ease }]; });
  if (!stops.length) return;
  const row = [...(stops[0].at > 0 ? [{ is: rest, easing: ease }] : []), ...stops, ...(stops.at(-1)!.at < 1 ? [{ is: rest, easing: ease }] : [])];
  for (let i = 0; i < row.length; i++) {
    yield row[i].is;
    if (i + 1 < row.length) for (const y of [row[i].easing[1], row[i].easing[3]]) yield row[i].is + (row[i + 1].is - row[i].is) * y;
  }
}

/** How long it takes from its start to its end, its delay included, in ms. */
export const lasts = (a: any): number => (a.delay ?? 0) + (a.iterations === 'infinite' ? Infinity : a.duration * (a.iterations ?? 1));

/** Why an animation may play nowhere, as it goes too far for too long, or null. */
export function staysFar(a: any): string | null {
  const long = lasts(a) > MOST * 1000;
  for (const part of PARTS) {
    if (long) for (const v of reached(a, part)) { const why = part.far(v); if (why) return `it isn't over within ${MOST} second${MOST === 1 ? '' : 's'} and ${why}`; }
    if (/^(?:forwards|both)$/.test(a.fill)) { const v = lastPicture(a).map(part.read).filter((x) => x !== undefined).at(-1), why = v === undefined ? null : part.far(v); if (why) return `its last picture stays, and ${why}`; }
  }
  return null;
}
