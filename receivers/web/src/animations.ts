// SPDX-License-Identifier: MIT
// A pack's own animations (R4 to R7) on the web: each as the Web Animations API takes it, and what one leaves behind.
// They are data, so nothing of a pack is run, and none gets a name that a style sheet could take.
import { policy } from '../../../src/data.ts';
import { flashesOf } from '../../../src/flashes.ts';
import { toSrgb } from '../../../src/color.ts';
import { lasts, lastPicture } from '../../../src/staying.ts';
import { cssColor, cssLength, curve, number } from './values.ts';

export type Frame = Record<string, string | number>;
export interface Timing { duration: number; delay: number; iterations: number; direction: string; fill: string }
/** One animation that plays on an element. */
export interface Moving { cancel(): void; /** Called once when it is over, with whether it got to its end: the page may cancel it too. */ over(f: (finished: boolean) => void): void; /** Whether its element has left the page. */ gone(): boolean }

/** What the app asks for: what the pack has for one of its hooks (`animationHooks` in the profile), or one animation or effect by its id. */
export type Asked = { hook: string } | { id: string };

/**
 * How often an element flashes when the last picture of an animation, which was held there (`fill`), is taken away: 0 where
 * that picture is like the element at rest.
 */
export function heldFlashes(a: any): number {
  const last = Object.assign({}, ...lastPicture(a));
  return flashesOf([{ duration: 1, timingFunction: [0, 0, 1, 1], keyframes: [0, 1].map((offset) => ({ ...last, offset })) }], true);
}

/**
 * The timing on this element; null where it may not play there. On a marked element, in one or around one, an animation is
 * over within the policy's second, its delay included, and is never held after its end, so that no pack takes Back away (R8).
 */
export function timingOf(a: any, marked: boolean): Timing | null {
  const t: Timing = { duration: a.duration, delay: a.delay, iterations: a.iterations === 'infinite' ? Infinity : a.iterations ?? 1, direction: a.direction ?? 'normal', fill: a.fill ?? 'none' };
  if (!marked) return t;
  if (lasts(a) > policy.motion.maxCoveringSeconds * 1000) return null;
  return { ...t, fill: t.fill === 'both' || t.fill === 'backwards' ? 'backwards' : 'none' };
}

const COLOURS = ['color', 'backgroundColor', 'borderColor', 'outlineColor'];
/**
 * Its keyframes as CSS, in order; null where CSS has no such length. Each move is a property of its own, so the app's
 * `transform` stays. As in CSS, a stop without an easing takes the animation's, and a property that a stop leaves out goes on
 * between its neighbours; a part of `translate` or `filter` that is missing beside another is at rest. What turns or grows
 * does so about its centre (R4), wherever the app or a style sheet has put `transform-origin`.
 */
export function framesOf(a: any): Frame[] | null {
  const shift = (d: any) => (d ? cssLength(d) : '0px');
  const centred = a.keyframes.some((k: any) => k.rotate !== undefined || k.scale !== undefined);
  const out = [...a.keyframes].sort((x: any, y: any) => x.offset - y.offset).map((k: any) => {
    const frame: Record<string, string | number | null> = { offset: k.offset, easing: curve(k.easing ?? a.timingFunction) }, x = shift(k.translateX), y = shift(k.translateY), blur = shift(k.blur);
    if (centred) frame.transformOrigin = '50% 50%';
    if (k.opacity !== undefined) frame.opacity = k.opacity;
    if (k.translateX || k.translateY) frame.translate = x === null || y === null ? null : `${x} ${y}`;
    if (k.rotate !== undefined) frame.rotate = `${number(k.rotate)}deg`;
    if (k.scale !== undefined) frame.scale = number(k.scale);
    if (k.blur || k.brightness !== undefined || k.saturate !== undefined) frame.filter = blur === null || blur.startsWith('-') ? null : `blur(${blur}) brightness(${number(k.brightness ?? 1)}) saturate(${number(k.saturate ?? 1)})`;
    for (const c of COLOURS) if (k[c]) frame[c] = cssColor({ colorSpace: 'srgb', components: toSrgb(k[c]), ...(k[c].alpha === undefined ? {} : { alpha: k[c].alpha }) }); // a browser mixes two such colours as they were counted, and others another way
    return frame;
  });
  return out.some((f) => Object.values(f).includes(null)) ? null : (out as Frame[]);
}
