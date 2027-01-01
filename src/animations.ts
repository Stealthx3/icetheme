// SPDX-License-Identifier: MIT
// Receiver rules R6 and R7 for a pack's own animations: which a receiver never plays, which wait for a person's yes, and
// what plays when the app asks for one. The reference for receivers; the conformance suite's `animations` cases ask the same.
import { policy, type Trust } from './data.ts';
import { animationFlashes } from './flashes.ts';
import { saysYes, type Consent } from './sanitize.ts';

export interface SortedAnimations {
  /** How often each flashes in its worst second; 12 stands for 12 or more. */
  flashes: Map<string, number>;
  /** Never played, whatever the trust or the answer. */
  refused: { id: string; rule: 'flash'; message: string }[];
  /** Played only after a yes to `motion`. */
  waiting: string[];
}

/** Counts and sorts the animations of a compiled pack that has passed R2. */
export function sortAnimations(doc: any, trust: Trust): SortedAnimations {
  const max = policy.motion.maxFlashesPerSecond, flashes = new Map(Object.entries<any>(doc.animations ?? {}).map(([id, a]) => [id, Math.min(12, animationFlashes(a))]));
  const ids = [...flashes.keys()], fast = (id: string) => flashes.get(id)! > max;
  return {
    flashes, waiting: policy.consent.motion.packAnimations.includes(trust) ? ids.filter((id) => !fast(id)) : [],
    refused: ids.filter(fast).map((id) => ({ id, rule: 'flash', message: `it can flash ${flashes.get(id)! >= 12 ? '12 or more' : flashes.get(id)} times a second, more than ${max}; nobody can allow that` })),
  };
}

/**
 * Whether an animation may play for this person: the one that would really play, so an alternative is asked about itself.
 * Reduced motion plays only alternatives, which is for the caller to choose (`standInFor()`, or `playedFor()` below).
 */
export const mayPlay = ({ refused, waiting }: SortedAnimations, id: string, hash: string, consent?: Consent | null): boolean => !refused.some((r) => r.id === id) && (!waiting.includes(id) || saysYes('motion', hash, consent));

/** The animation that plays when the app asks for this one, or null. */
export function playedFor(doc: any, sorted: SortedAnimations, id: string, consent?: Consent | null, reducedMotion = false): string | null {
  const plays = reducedMotion ? doc.animations[id].reduced : id;
  return plays !== 'none' && mayPlay(sorted, plays, doc.hash, consent) ? plays : null;
}
