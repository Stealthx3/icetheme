// SPDX-License-Identifier: MIT
// The CSS sanitizer's checks (policy `css`, strict for untrusted packs, extended above). `css-read.ts` reads the
// style sheet as a browser does; here is what its addresses may be.
import { policy } from '../data.ts';
import { bytesIn, cssText, walkCss, type CssRules } from './css-read.ts';
import { mixesMotion, motionIn, plainlyTooFast, type MotionReason } from './css-motion.ts';
import { movesByItself, svgProblems } from './svg.ts';

export interface CssProblem { rule: 'sanitize-css' | 'reserved'; message: string; line?: number }
/** What a sheet is (R7): `problems` refuse it for good; `motion` is what it needs that answer for. */
export interface SortedCss { problems: CssProblem[]; motion: { reason: MotionReason; message: string; line?: number }[]; /** It holds animations and other rules too, which wait with them. */ mixed: boolean }

/**
 * @param file the CSS file's pack path, so relative `url()`s can be checked
 * @param has whether a pack path exists
 * @param fontFiles the pack paths `@font-face` may load (the manifest's `fonts[].src`)
 * @param moves whether an SVG of the pack is animated, by its path (`movesIn`, one for all sheets of a pack)
 * @param long a token of the pack with a time over `maxTransition` (`longToken`), if it has one: then any variable may hold it
 */
export function sortCss(src: string, file: string, mode: 'strict' | 'extended', has: (p: string) => boolean, fontFiles: string[], moves: (p: string) => boolean, long: string | null = null): SortedCss {
  const out: CssProblem[] = [], motion: SortedCss['motion'] = [], sorted: SortedCss = { problems: out, motion, mixed: false };
  const max = (mode === 'extended' ? policy.css.extended.maxBytes : undefined) ?? policy.css.strict.maxBytes;
  if (bytesIn(src) > max) { out.push({ rule: 'sanitize-css', message: `larger than ${max} bytes; not read further` }); return sorted; }
  const s = cssText(src.replace(/^\ufeff/, '')), lines = [...s.matchAll(/\n/g)].map((l) => l.index!), fonts = new Set(fontFiles);
  const line = (at?: number) => (at === undefined ? undefined : firstFrom(lines, at) + 1);
  const add = (message: string, at?: number, rule: CssProblem['rule'] = 'sanitize-css') => { out.push({ rule, message, line: line(at) }); };
  const ask = (reason: MotionReason, message: string, at?: number) => { motion.push({ reason, message, line: line(at) }); };
  if (/<\/style/i.test(s)) add('`</style`, which ends the sheet where one is written into HTML; in a data: SVG write `%3C/style`');
  walkCss(s, {
    ...cssRules(mode), add, whole: true,
    // only the pack's own files, by a plain relative path that a browser can't read in another way (`#` and a name may follow), or a data: SVG that passes the SVG sanitizer
    address(value, at, inFontFace) {
      const v = value.replace(/^[ \t\n]+|[ \t\n]+$/g, '');
      if (/^data:/i.test(v)) { const { problems, moving } = dataSvg(v); for (const p of problems) add(`data: SVG: ${p}`, at); if (moving) ask('moving-picture', 'a data: SVG that moves', at); return; }
      const [, name] = /^([\w.-]+(?:\/[\w.-]+)*)(?:#[\w.-]+)?$/.exec(v) ?? [], rel = packPath(file, name ?? '');
      if (!name || rel === null || !has(rel)) add(`url(${v.slice(0, 80)}) is not one of the pack's files`, at);
      else if (!/\.(?:svg|png|webp|jpe?g|woff2|ttf|otf)$/i.test(rel)) add(`url(${v.slice(0, 80)}) is neither a picture nor a font by its name, so nobody checked what it shows`, at);
      else if (/\.svg$/i.test(rel) && moves(rel)) ask('moving-picture', `url(${v.slice(0, 80)}), an SVG that moves`, at);
      else if (inFontFace && !fonts.has(rel)) add(`@font-face src ${v.slice(0, 80)} is not one of the manifest's fonts`, at);
    },
  });
  if (out.length) return { ...sorted, motion: [] };
  motionIn(s, ask, long); // the brackets are in order
  const fast = motion.length ? plainlyTooFast(s) : null;
  if (fast) add(`the animation ${fast.name.slice(0, 80)} flashes ${fast.flashes} times a second, more than ${policy.motion.maxFlashesPerSecond}; nobody can allow that`);
  return { ...sorted, motion: out.length ? [] : motion, mixed: !out.length && motion.some((m) => m.reason === 'animation') && mixesMotion(s) };
}

/** The pack path that a relative address in a file means; null when it leaves the pack. */
export function packPath(file: string, address: string): string | null {
  const out = file.split('/').slice(0, -1);
  for (const part of address.split('/')) if (part === '..') { if (!out.length) return null; out.pop(); } else if (part && part !== '.') out.push(part);
  return out.join('/');
}

/** What refuses a sheet for good. */
export const cssProblems = (...sheet: Parameters<typeof sortCss>): CssProblem[] => sortCss(...sheet).problems;

/** The policy's rules for a style sheet; in a pack's own one, motion is sorted after them (`css-motion.ts`). One inside an SVG keeps the strict ones, but a selector may be as long as drawing programs write it. */
export function cssRules(mode: 'strict' | 'extended' | 'svg'): Omit<CssRules, 'add' | 'address'> {
  const { strict, extended, motion } = policy.css, { svg } = policy, drawing = mode === 'svg';
  return { atRules: new Set([...strict.allowedAtRules, ...(mode === 'extended' ? extended.allowedAtRules : []), ...(drawing ? svg.allowedAtRules : motion.atRules)]), functions: new Set(drawing ? svg.forbiddenEasings : []), properties: new Set([...strict.forbiddenProperties, ...(drawing ? svg.forbiddenProperties : [])]), plainFunctions: new Set(strict.plainFunctions), maxSelector: drawing ? Infinity : strict.selectors.maxLength, maxRules: strict.selectors.maxRules };
}

/** A `data:` address read as a browser reads it: tabs and line ends dropped, CR too, cut at `#`, then percent signs decoded, then base64. */
function dataSvg(address: string): { problems: string[]; moving: boolean } {
  const no = (why: string) => ({ problems: [why], moving: false }), read = (src: string) => { const problems = svgProblems(src); return { problems, moving: !problems.length && movesByItself(src) }; };
  const m = /^data:image\/svg\+xml(?:;charset="?utf-?8"?|;utf-?8)?(;base64)?,([^#]*)/i.exec(address.replace(/[\t\n\r]/g, ''));
  if (!m) return no('only `data:image/svg+xml` in UTF-8 is allowed');
  if (/%(?![\da-f]{2})/i.test(m[2])) return no('a `%` that starts no escape; write `%25`');
  try {
    const body = decodeURIComponent(m[2]);
    if (!m[1]) return read(body);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body)) return no('cannot be decoded');
    return read(new TextDecoder('utf-8', { fatal: true }).decode(Uint8Array.from(atob(body), (c) => c.charCodeAt(0))));
  } catch { return no('cannot be decoded'); }
}

/** The index of the first of these ascending numbers that is at least `x`. */
function firstFrom(sorted: number[], x: number): number {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < x) lo = mid + 1; else hi = mid; }
  return lo;
}
