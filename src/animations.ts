// SPDX-License-Identifier: MIT
// Receiver rules R6 to R8 for a pack's own animations: which a receiver never plays, which wait for a person's yes, and
// what plays when the app asks for one. The reference for receivers; the conformance suite's `animations` cases ask the same.
import { policy, type Trust } from './data.ts';
import { animationFlashes, flashesTogether } from './flashes.ts';
import { saysYes, type Consent } from './sanitize.ts';

export interface SortedAnimations {
  /** How often each flashes in its worst second; 12 stands for 12 or more. */
  flashes: Map<string, number>;
  /** Never played, whatever the trust or the answer. */
  refused: { id: string; rule: 'flash'; message: string }[];
  /** Played only after a yes to `animations`. */
  waiting: string[];
}
/** What decides which animation plays: the person's answer, reduced motion, low-power mode, and R8's note for this pack. */
export interface Now { consent?: Consent | null; reduced?: boolean; low?: boolean; note?: boolean }

const MAX = policy.motion.maxFlashesPerSecond, shown = (n: number) => Math.min(12, n);
/** In words, for a message. */
export const perSecond = (n: number) => `${n >= 12 ? '12 or more' : n} times a second, more than ${MAX}`;

/** Counts and sorts the animations of a compiled pack that has passed R2. */
export function sortAnimations(doc: any, trust: Trust): SortedAnimations {
  const flashes = new Map(Object.entries<any>(doc.animations ?? {}).map(([id, a]) => [id, shown(animationFlashes(a))]));
  const ids = [...flashes.keys()], fast = (id: string) => flashes.get(id)! > MAX;
  return {
    flashes, waiting: policy.consent.animations.trust.includes(trust) ? ids.filter((id) => !fast(id)) : [],
    refused: ids.filter(fast).map((id) => ({ id, rule: 'flash', message: `it can flash ${perSecond(flashes.get(id)!)}; nobody can allow that` })),
  };
}

/** The animation that stands for this one under reduced motion and in low-power mode, or null. */
const inPlace = (doc: any, id: string, { reduced, low }: Now): string | null => { const a = doc.animations[id], plays = reduced || (low && a.cost === 'heavy') ? a.reduced : id; return plays === 'none' ? null : plays; };
/** Whether this animation itself may play for this person: nobody stands in for one that is refused or waits. */
export const mayPlay = ({ refused, waiting }: SortedAnimations, id: string, hash: string, { consent, note }: Now = {}): boolean => !note && !refused.some((r) => r.id === id) && (!waiting.includes(id) || saysYes('animations', hash, consent));

/** The animation that plays when the app asks for this one, or null. */
export function playedFor(doc: any, sorted: SortedAnimations, id: string, now: Now = {}): string | null {
  const plays = inPlace(doc, id, now);
  return plays !== null && mayPlay(sorted, plays, doc.hash, now) ? plays : null;
}

/** The animations that one of the app's hooks starts on an element, and how often they flash together. Too often, and none of them plays. */
export function startedBy(doc: any, sorted: SortedAnimations, hook: string, now: Now = {}): { plays: string[]; flashes: number } {
  const ids = Object.keys(doc.animations ?? {}).filter((id) => doc.animations[id].trigger === hook).map((id) => inPlace(doc, id, now));
  const all = [...new Set(ids)].filter((id): id is string => id !== null && !sorted.refused.some((r) => r.id === id)), flashes = shown(flashesTogether(all.map((id) => doc.animations[id])));
  return { flashes, plays: flashes > MAX ? [] : all.filter((id) => mayPlay(sorted, id, doc.hash, now)) };
}
/** One start on an element: when, in ms, when it ended or was stopped (none while it runs), and how often it flashes with its jumps in and out (`startFlashes()`). */
export interface Start { at: number; end?: number; flashes: number }
/**
 * Whether something may start on an element now without more than three flashes in a second, whatever starts it how often
 * (R7). Each start counts from its beginning until a second after its end. Where no other one counts, the animation has
 * been judged by itself already.
 * @param flashes of the new one, with its jumps in and out (`startFlashes()`)
 */
export function mayStart(before: Start[], now: number, flashes: number): boolean {
  const others = before.filter((s) => s.end === undefined || now - s.end < 1000).reduce((n, s) => n + s.flashes, 0);
  return !others || !flashes || others + flashes <= MAX;
}
/** The hooks that a pack's animations name. */
export const hooksOf = (doc: any): string[] => [...new Set(Object.values<any>(doc.animations ?? {}).map((a) => a.trigger).filter(Boolean))].sort() as string[];
