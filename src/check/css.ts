// SPDX-License-Identifier: MIT
// The CSS sanitizer's checks (policy `css`, strict for untrusted packs, extended above). `css-read.ts` reads the
// style sheet as a browser does; here is what its addresses may be.
import path from 'node:path';
import { policy } from '../spec.ts';
import { cssText, walkCss, type CssRules } from './css-read.ts';
import { sheetFlashProblem, type PackSheets } from './svg-limits.ts';
import { svgProblems } from './svg.ts';

export interface CssProblem { rule: 'sanitize-css' | 'reserved'; message: string; line?: number }

/**
 * @param file the CSS file's pack path, so relative `url()`s can be checked
 * @param has whether a pack path exists
 * @param fontFiles the pack paths `@font-face` may load (the manifest's `fonts[].src`)
 * @param pack the pack's id and the names its earlier sheets gave to keyframes; a sheet that passes adds its own
 */
export function cssProblems(src: string, file: string, mode: 'strict' | 'extended', has: (p: string) => boolean, fontFiles: string[], pack: PackSheets): CssProblem[] {
  const out: CssProblem[] = [];
  const max = (mode === 'extended' ? policy.css.extended.maxBytes : undefined) ?? policy.css.strict.maxBytes;
  if (Buffer.byteLength(src) > max) return [{ rule: 'sanitize-css', message: `larger than ${max} bytes; not read further` }];
  const s = cssText(src.replace(/^\ufeff/, '')), lines = [...s.matchAll(/\n/g)].map((l) => l.index!), fonts = new Set(fontFiles);
  const add = (message: string, at?: number, rule: CssProblem['rule'] = 'sanitize-css') => out.push({ rule, message, line: at === undefined ? undefined : firstFrom(lines, at) + 1 });
  if (/<\/style/i.test(s)) add('`</style`, which ends the sheet where one is written into HTML; in a data: SVG write `%3C/style`');
  walkCss(s, {
    ...cssRules(mode), add,
    // only the pack's own files, by a plain relative path that a browser can't read in another way (`#` and a name may follow), or a data: SVG that passes the SVG sanitizer
    address(value, at, inFontFace) {
      const v = value.replace(/^[ \t\n]+|[ \t\n]+$/g, '');
      if (/^data:/i.test(v)) { for (const p of dataSvgProblems(v)) add(`data: SVG: ${p}`, at); return; }
      const [, name] = /^([\w.-]+(?:\/[\w.-]+)*)(?:#[\w.-]+)?$/.exec(v) ?? [], rel = path.posix.normalize(path.posix.join(path.posix.dirname(file), name ?? ''));
      if (!name || rel.startsWith('..') || !has(rel)) add(`url(${v.slice(0, 80)}) is not one of the pack's files`, at);
      else if (!/\.(?:svg|png|webp|jpe?g|woff2|ttf|otf)$/i.test(rel)) add(`url(${v.slice(0, 80)}) is neither a picture nor a font by its name, so nobody checked what it shows`, at);
      else if (inFontFace && !fonts.has(rel)) add(`@font-face src ${v.slice(0, 80)} is not one of the manifest's fonts`, at);
    },
  });
  const flash = out.length ? null : sheetFlashProblem(s, policy.motion.maxFlashesPerSecond, pack);
  if (flash) add(flash);
  return out;
}

/** The policy's rules for a style sheet; one inside an SVG keeps the strict ones, but a selector may be as long as drawing programs write it. */
export function cssRules(mode: 'strict' | 'extended' | 'svg'): Omit<CssRules, 'add' | 'address'> {
  const { strict, extended } = policy.css;
  return { atRules: new Set([...strict.allowedAtRules, ...(mode === 'extended' ? extended.allowedAtRules : [])]), properties: new Set(strict.forbiddenProperties), plainFunctions: new Set(strict.plainFunctions), maxSelector: mode === 'svg' ? Infinity : strict.selectors.maxLength, maxRules: strict.selectors.maxRules };
}

/** A `data:` address read as a browser reads it: tabs and line ends dropped, CR too, cut at `#`, then percent signs decoded, then base64. */
function dataSvgProblems(address: string): string[] {
  const m = /^data:image\/svg\+xml(?:;charset="?utf-?8"?|;utf-?8)?(;base64)?,([^#]*)/i.exec(address.replace(/[\t\n\r]/g, ''));
  if (!m) return ['only `data:image/svg+xml` in UTF-8 is allowed'];
  if (/%(?![\da-f]{2})/i.test(m[2])) return ['a `%` that starts no escape; write `%25`'];
  try {
    const body = decodeURIComponent(m[2]);
    if (!m[1]) return svgProblems(body);
    if (!/^[A-Za-z0-9+/]*={0,2}$/.test(body)) return ['cannot be decoded'];
    return svgProblems(new TextDecoder('utf-8', { fatal: true }).decode(Buffer.from(body, 'base64')));
  } catch { return ['cannot be decoded']; }
}

/** The index of the first of these ascending numbers that is at least `x`. */
function firstFrom(sorted: number[], x: number): number {
  let lo = 0, hi = sorted.length;
  while (lo < hi) { const mid = (lo + hi) >> 1; if (sorted[mid] < x) lo = mid + 1; else hi = mid; }
  return lo;
}
