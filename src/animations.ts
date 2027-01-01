// SPDX-License-Identifier: MIT
// Receiver rules R6 to R8 for a pack's own animations: which a receiver never plays, which wait for a person's yes, and
// what plays when the app asks for one. The reference for receivers; the conformance suite's `animations` cases ask the same.
import { policy, type Trust } from './data.ts';
import { flashesOf } from './flashes.ts';
import { staysFar } from './staying.ts';
import { lostParameters, standInFor } from './compiled.ts';
import { saysYes, type Consent } from './sanitize.ts';

export interface SortedAnimations {
  /** How often each flashes in its worst second; 12 stands for 12 or more. Empty when the pack has too many to count. */
  flashes: Map<string, number>;
  /** Never played, whatever the trust or the answer. */
  refused: { id: string; rule: 'flash' | 'motion-limits'; message: string }[];
  /** Played only after a yes to `animations`. */
  waiting: string[];
}
/** What decides which animation plays: the person's answer, reduced motion, low-power mode, and R8's note for this pack. */
export interface Now { consent?: Consent | null; reduced?: boolean; low?: boolean; note?: boolean }

const MAX = policy.motion.maxFlashesPerSecond, shown = (n: number) => Math.min(12, n);
/** In words, for a message. */
export const perSecond = (n: number) => `${n >= 12 ? '12 or more' : n} times a second, more than ${MAX}`;

/** Why none of a pack's animations plays, or null. A number and no time limit, which would be another one on every computer. */
export const tooMany = (n: number): string | null => (n > policy.motion.maxAnimations ? `the pack has ${n} animations, more than ${policy.motion.maxAnimations}, so none of them plays` : null);
/** How often each animation of a compiled pack flashes in its worst second. Of a pack with too many none is counted. */
export const countAnimations = (doc: any): Map<string, number> => new Map(tooMany(Object.keys(doc.animations ?? {}).length) ? [] : Object.entries<any>(doc.animations ?? {}).map(([id, a]) => [id, shown(flashesOf([a]))]));
/** Counts and sorts the animations of a compiled pack that has passed R2. @param flashes from an earlier count: it is the same at every level of trust */
export function sortAnimations(doc: any, trust: Trust, flashes = countAnimations(doc)): SortedAnimations {
  const all = doc.animations ?? {}, ids = Object.keys(all), many = tooMany(ids.length);
  if (many) return { flashes: new Map(), waiting: [], refused: ids.map((id) => ({ id, rule: 'motion-limits', message: many })) };
  const refused = ids.flatMap((id): SortedAnimations['refused'] => {
    if (flashes.get(id)! > MAX) return [{ id, rule: 'flash', message: `it can flash ${perSecond(flashes.get(id)!)}; nobody can allow that` }];
    const far = staysFar(all[id]);
    return far ? [{ id, rule: 'motion-limits', message: `${far}; nobody can allow that` }] : [];
  }), no = new Set(refused.map((r) => r.id));
  return { flashes, refused, waiting: policy.consent.animations.trust.includes(trust) ? ids.filter((id) => !no.has(id)) : [] };
}

/** The animation that stands for this one under reduced motion and in low-power mode, or null. */
const inPlace = (doc: any, id: string, { reduced, low }: Now): string | null => { const a = doc.animations[id], plays = reduced || (low && a.cost === 'heavy') ? a.reduced : id; return plays === 'none' ? null : plays; };
/** Whether this animation itself may play for this person: nobody stands in for one that is refused or waits. */
export const mayPlay = ({ refused, waiting }: SortedAnimations, id: string, hash: string, { consent, note }: Now = {}): boolean => !note && !refused.some((r) => r.id === id) && (!waiting.includes(id) || saysYes('animations', hash, consent));

/**
 * The animation that plays when the app asks for this one by its id, or null. One that names a hook plays only where its
 * hook does: a person wasn't asked about one whose hook flashes too often.
 */
export function playedFor(doc: any, sorted: SortedAnimations, id: string, now: Now = {}): string | null {
  const hook = doc.animations[id].trigger;
  if (hook && startedBy(doc, sorted, hook, now).flashes > MAX) return null;
  const plays = inPlace(doc, id, now);
  return plays !== null && mayPlay(sorted, plays, doc.hash, now) ? plays : null;
}

/** What one of the app's hooks starts together, before anyone is asked, and how often that flashes. Too often, and none of it plays. */
export function together(doc: any, sorted: SortedAnimations, hook: string, now: Now = {}): { plays: string[]; flashes: number } {
  const ids = Object.keys(doc.animations ?? {}).filter((id) => doc.animations[id].trigger === hook).map((id) => inPlace(doc, id, now));
  const all = [...new Set(ids)].filter((id): id is string => id !== null && !sorted.refused.some((r) => r.id === id)), flashes = shown(flashesOf(all.map((id) => doc.animations[id])));
  return { flashes, plays: flashes > MAX ? [] : all };
}
/** The same for this person: what of it may play now. */
export function startedBy(doc: any, sorted: SortedAnimations, hook: string, now: Now = {}): { plays: string[]; flashes: number } {
  const { plays, flashes } = together(doc, sorted, hook, now);
  return { flashes, plays: plays.filter((id) => mayPlay(sorted, id, doc.hash, now)) };
}
/** Every setting of motion in which something else may play: a person is asked once, for all of them. */
const SETTINGS: Now[] = [{}, { low: true }, { reduced: true }];
/**
 * The waiting animations that could play in an app, each with its count: what a person is asked about (R7). That takes in
 * what plays only in low-power mode or under reduced motion, alternatives whose own hook the app lacks, and what stands at
 * the end of an effect's fallbacks.
 * @param hooks the app's own; without them any hook counts
 * @param starts what a hook starts together in one setting of motion, before anyone is asked
 */
export function couldPlay(doc: any, sorted: SortedAnimations, receiver: string, hooks?: string[], starts = (hook: string, now: Now) => together(doc, sorted, hook, now)): { id: string; flashes: number }[] {
  const all = doc.animations ?? {}, could = new Set<string>();
  for (const hook of hooksOf(doc)) if (!hooks || hooks.includes(hook)) for (const now of SETTINGS) for (const id of starts(hook, now).plays) could.add(id);
  for (const [id, a] of Object.entries<any>(all)) if (!a.trigger) { could.add(id); could.add(a.reduced); }
  const lacks = new Map(Object.values<any>(doc.effects ?? {}).map((e) => [e, lostParameters(doc, e, receiver).length > 0])); // once each: a long chain asks again and again
  for (const id of Object.keys(doc.effects ?? {})) { const end = standInFor(doc, id, receiver, () => false, { lost: (e) => lacks.get(e)! }); if (end && 'animation' in end) { could.add(end.animation); could.add(all[end.animation].reduced); } }
  return sorted.waiting.filter((id) => could.has(id)).map((id) => ({ id, flashes: sorted.flashes.get(id)! }));
}
/** One start on an element: when, in ms, when it ended or was stopped (none while it runs), and how often it flashes, if it may be stopped (`flashesOf(…, true)`). */
export interface Start { at: number; end?: number; flashes: number }
/**
 * Whether something may start on an element now without more than three flashes in a second, whatever starts it how often
 * (R7). Each start counts from its beginning until a second after its end. Where no other one counts, the animation has
 * been judged by itself already.
 * @param flashes of the new one, if it may be stopped (`flashesOf(…, true)`)
 */
export function mayStart(before: Start[], now: number, flashes: number): boolean {
  const others = before.filter((s) => s.end === undefined || now - s.end < 1000).reduce((n, s) => n + s.flashes, 0);
  return !others || !flashes || others + flashes <= MAX;
}
/** The hooks that a pack's animations name. */
export const hooksOf = (doc: any): string[] => [...new Set(Object.values<any>(doc.animations ?? {}).map((a) => a.trigger).filter(Boolean))].sort() as string[];
