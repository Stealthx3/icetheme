// SPDX-License-Identifier: MIT
// The CSS sanitizer's checks (policy `css`, strict for untrusted packs, extended above).
// The source is normalised first (comments removed, CSS escapes decoded) so `@\69mport` is `@import`.
import path from 'node:path';
import { policy } from '../spec.ts';
import { svgProblems } from './svg.ts';

export interface CssProblem { rule: 'sanitize-css' | 'reserved'; message: string; line?: number }

export function normalizeCss(src: string): string {
  return src
    .replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' ')) // keep line numbers
    .replace(/\\([0-9a-f]{1,6})[ \t\r\f]?/gi, (_, h) => { const cp = parseInt(h, 16); return cp > 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : String.fromCodePoint(0xfffd); })
    .replace(/\\([^\n0-9a-f])/gi, '$1');
}

/** `url("…")`, `url('…')` or `url(…)`; quoted values may contain parentheses. */
export const URL_RE = /url\(\s*(?:"([^"]*)"|'([^']*)'|([^"'\s)]*))\s*\)/gi;
export const urlOf = (m: RegExpMatchArray) => (m[1] ?? m[2] ?? m[3] ?? '').trim();
const lineOf = (s: string, i: number) => s.slice(0, i).split('\n').length;

/**
 * @param file the CSS file's pack path, so relative `url()`s can be checked
 * @param has whether a pack path exists
 * @param fontFiles the pack paths `@font-face` may load (the manifest's `fonts[].src`)
 */
export function cssProblems(src: string, file: string, mode: 'strict' | 'extended', has: (p: string) => boolean, fontFiles: string[]): CssProblem[] {
  const out: CssProblem[] = [];
  const add = (message: string, at?: number, rule: CssProblem['rule'] = 'sanitize-css') => out.push({ rule, message, line: at === undefined ? undefined : lineOf(s, at) });
  const strict = policy.css.strict, ext = mode === 'extended' ? policy.css.extended : {};
  const max = ext.maxBytes ?? strict.maxBytes;
  if (Buffer.byteLength(src) > max) add(`larger than ${max} bytes`);
  const s = normalizeCss(src);

  const allowedAt = new Set<string>([...strict.allowedAtRules, ...(ext.allowedAtRules ?? [])]);
  for (const m of s.matchAll(/@([a-z-]+)/gi)) { const r = `@${m[1].toLowerCase()}`; if (!allowedAt.has(r)) add(`${r} not allowed`, m.index); }
  for (const m of s.matchAll(/expression\s*\(|javascript\s*:|vbscript\s*:/gi)) add(`${m[0].replace(/\s/g, '')} not allowed`, m.index);
  for (const prop of strict.forbiddenProperties as string[]) for (const m of s.matchAll(new RegExp(`(^|[;{\\s])${prop.replace(/[-]/g, '\\-')}\\s*:`, 'gi'))) add(`property ${prop} not allowed`, m.index);

  // selectors: count, length, and the ones that read form values
  let rulesCount = 0;
  for (const m of s.matchAll(/(^|[{};])([^{};@]+)\{/g)) {
    const sel = m[2].trim();
    if (!sel || /^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/i.test(sel)) continue; // keyframe selectors
    rulesCount++;
    if (sel.length > strict.selectors.maxLength) add(`selector longer than ${strict.selectors.maxLength} characters`, m.index);
    if (/\[\s*(value\b|type\s*=\s*["']?password)/i.test(sel)) add('selector reads form values', m.index);
    if (/data-ice-(command|reserved)/i.test(sel)) add('selector targets a reserved command', m.index, 'reserved');
  }
  if (rulesCount > strict.selectors.maxRules) add(`${rulesCount} rules, more than ${strict.selectors.maxRules}`);

  // url() and image-set(): only the pack's own files, or a data: SVG that passes the SVG sanitizer
  const targets: { value: string; at: number }[] = [];
  for (const u of s.matchAll(URL_RE)) targets.push({ value: urlOf(u), at: u.index! });
  for (const u of s.matchAll(/image-set\(([^)]*)\)/gi)) for (const q of u[1].matchAll(/(["'])([^"']*)\1/g)) targets.push({ value: q[2].trim(), at: u.index! });
  for (const t of targets) {
    if (/^data:image\/svg\+xml/i.test(t.value)) {
      const comma = t.value.indexOf(',');
      const body = /;base64,/i.test(t.value) ? Buffer.from(t.value.slice(comma + 1), 'base64').toString('utf8') : decodeURIComponent(t.value.slice(comma + 1));
      for (const p of svgProblems(body)) add(`data: SVG: ${p}`, t.at);
      continue;
    }
    const rel = path.posix.normalize(path.posix.join(path.posix.dirname(file), t.value));
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(t.value) || t.value.startsWith('/') || rel.startsWith('..') || !has(rel)) add(`url(${t.value.slice(0, 80)}) is not one of the pack's files`, t.at);
  }

  // @font-face: sources only from the pack's own font files
  for (const f of s.matchAll(/@font-face\s*\{([^}]*)\}/gi)) {
    if (/local\s*\(/i.test(f[1])) add('@font-face src: local() not allowed', f.index);
    for (const u of f[1].matchAll(URL_RE)) {
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(file), urlOf(u)));
      if (!fontFiles.includes(rel)) add(`@font-face src ${urlOf(u)} is not one of the manifest's fonts`, f.index);
    }
  }
  return out;
}
