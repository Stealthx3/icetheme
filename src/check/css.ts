// SPDX-License-Identifier: MIT
// The CSS sanitizer's checks (policy `css`, strict for untrusted packs, extended above).
// The source is scanned once, left to right, the way a CSS tokenizer does: strings are recognised before
// comments (so `"/*"` is string text, not a comment), escapes are decoded, and every scan is linear.
// Structure (at-rules, selectors) is read from a copy with string contents masked, so nothing inside a
// string can hide or fake a rule; strings themselves are checked where they matter (url targets, selectors).
import path from 'node:path';
import { policy } from '../spec.ts';
import { svgProblems } from './svg.ts';

export interface CssProblem { rule: 'sanitize-css' | 'reserved'; message: string; line?: number }

export interface Scanned {
  /** Comments blanked (newlines kept), escapes decoded. */
  text: string;
  /** The same, with every string's contents (quotes kept) replaced by `x`, same length. */
  masked: string;
}

const HEX = /[0-9a-f]/i;
/** Decode one CSS escape at `i` (the backslash): the decoded text and the index after it. */
function escapeAt(s: string, i: number): [string, number] {
  let j = i + 1;
  if (j >= s.length) return ['\ufffd', j];
  if (s[j] === '\n') return ['', j + 1];                                   // escaped newline: removed
  if (!HEX.test(s[j])) return [s[j], j + 1];
  let h = '';
  while (j < s.length && h.length < 6 && HEX.test(s[j])) h += s[j++];
  if (s[j] === '\r' && s[j + 1] === '\n') j += 2; else if (j < s.length && /[ \t\n\r\f]/.test(s[j])) j++;
  const cp = parseInt(h, 16);
  return [String.fromCodePoint(cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) ? cp : 0xfffd), j];
}

/** One linear pass, as a CSS tokenizer reads: strings first (with their escapes), comments outside strings, escapes decoded. */
export function scanCss(src: string): Scanned {
  const text: string[] = [], masked: string[] = [];
  const s = src;
  for (let i = 0; i < s.length;) {
    const c = s[i];
    if (c === '/' && s[i + 1] === '*') {
      const end = s.indexOf('*/', i + 2), stop = end < 0 ? s.length : end + 2;
      const blank = s.slice(i, stop).replace(/[^\n]/g, ' ');
      text.push(blank); masked.push(blank); i = stop;
    } else if (c === '"' || c === "'") {
      let j = i + 1, body = '';
      while (j < s.length && s[j] !== c && s[j] !== '\n') {
        if (s[j] === '\\') { const [d, k] = escapeAt(s, j); body += d; j = k; } else body += s[j++];
      }
      const closed = j < s.length && s[j] === c;
      text.push(c + body + (closed ? c : '')); masked.push(c + 'x'.repeat(body.length) + (closed ? c : ''));
      i = closed ? j + 1 : j;
    } else if (c === '\\') {
      const [d, k] = escapeAt(s, i); text.push(d); masked.push(d); i = k;
    } else { text.push(c); masked.push(c); i++; }
  }
  return { text: text.join(''), masked: masked.join('') };
}

/** The argument of a function call starting at `open` (the index of `(`), with nested parentheses balanced, in the masked text. */
function argEnd(masked: string, open: number): number {
  let depth = 0;
  for (let i = open; i < masked.length; i++) {
    if (masked[i] === '(') depth++;
    else if (masked[i] === ')' && --depth === 0) return i;
  }
  return masked.length;
}
/** Every quoted string inside [from, to) of the original text, located through the masked copy. */
function stringsIn(sc: Scanned, from: number, to: number): string[] {
  const out: string[] = [];
  for (let i = from; i < to; i++) {
    const q = sc.masked[i];
    if (q !== '"' && q !== "'") continue;
    let j = i + 1;
    while (j < to && sc.masked[j] === 'x') j++;
    out.push(sc.text.slice(i + 1, j));
    i = j;
  }
  return out;
}

const lineOf = (s: string, i: number) => { let n = 1; for (let k = 0; k < i && k < s.length; k++) if (s[k] === '\n') n++; return n; };

/** Selectors that read what a user types: `[value…]`, `[ns|value…]`, `[*|value…]`, `[type=password]`. */
const FORM_VALUE = /\[\s*(?:(?:\*|[\w-]*)\|)?\s*(?:value\b|type\s*[~|^$*]?=\s*["']?\s*password)/i;
const RESERVED = /data-ice-(?:command|reserved)/i;

/**
 * @param file the CSS file's pack path, so relative `url()`s can be checked
 * @param has whether a pack path exists
 * @param fontFiles the pack paths `@font-face` may load (the manifest's `fonts[].src`)
 */
export function cssProblems(src: string, file: string, mode: 'strict' | 'extended', has: (p: string) => boolean, fontFiles: string[]): CssProblem[] {
  const out: CssProblem[] = [];
  const strict = policy.css.strict, ext = mode === 'extended' ? policy.css.extended : {};
  const max = ext.maxBytes ?? strict.maxBytes;
  if (Buffer.byteLength(src) > max) return [{ rule: 'sanitize-css', message: `larger than ${max} bytes; not read further` }];
  const sc = scanCss(src);
  const add = (message: string, at?: number, rule: CssProblem['rule'] = 'sanitize-css') => out.push({ rule, message, line: at === undefined ? undefined : lineOf(sc.text, at) });
  const m = sc.masked;

  // at-rules (outside strings)
  const allowedAt = new Set<string>([...strict.allowedAtRules, ...(ext.allowedAtRules ?? [])]);
  for (const a of m.matchAll(/@([a-z-]+)/gi)) { const r = `@${a[1].toLowerCase()}`; if (!allowedAt.has(r)) add(`${r} not allowed`, a.index); }
  for (const f of m.matchAll(/expression\s*\(|javascript\s*:|vbscript\s*:|-moz-binding|\bbehavior\s*:/gi)) add(`${f[0].replace(/\s/g, '')} not allowed`, f.index);
  for (const prop of strict.forbiddenProperties as string[]) for (const p of m.matchAll(new RegExp(`(?:^|[;{\\s])${prop.replace(/-/g, '\\-')}\\s*:`, 'gi'))) add(`property ${prop} not allowed`, p.index);

  // selectors: every prelude before `{` that is not an at-rule's, read from the masked copy, checked on the text
  let rulesCount = 0, start = 0;
  for (let i = 0; i < m.length; i++) {
    const c = m[i];
    if (c === '{') {
      const prelude = m.slice(start, i).trim();
      if (prelude && !prelude.startsWith('@') && !/^(from|to|\d+(\.\d+)?%)(\s*,\s*(from|to|\d+(\.\d+)?%))*$/i.test(prelude)) {
        rulesCount++;
        const sel = sc.text.slice(start, i);
        if (prelude.length > strict.selectors.maxLength) add(`selector longer than ${strict.selectors.maxLength} characters`, start);
        if (FORM_VALUE.test(sel)) add('selector reads form values', start);
        if (RESERVED.test(sel)) add('selector targets a reserved command', start, 'reserved');
      }
      start = i + 1;
    } else if (c === '}' || c === ';') start = i + 1;
  }
  if (rulesCount > strict.selectors.maxRules) add(`${rulesCount} rules, more than ${strict.selectors.maxRules}`);

  // url() and image-set(): only the pack's own files, or a data: SVG that passes the SVG sanitizer
  const checkTarget = (value: string, at: number, fonts = false) => {
    const v = value.trim();
    if (/^data:image\/svg\+xml/i.test(v)) {
      const comma = v.indexOf(',');
      let body: string;
      try { body = /;base64,/i.test(v) ? Buffer.from(v.slice(comma + 1), 'base64').toString('utf8') : decodeURIComponent(v.slice(comma + 1)); }
      catch { add('data: SVG that cannot be decoded', at); return; }
      for (const p of svgProblems(body)) add(`data: SVG: ${p}`, at);
      return;
    }
    const rel = path.posix.normalize(path.posix.join(path.posix.dirname(file), v));
    if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(v) || v.startsWith('/') || rel.startsWith('..') || !has(rel)) add(`url(${v.slice(0, 80)}) is not one of the pack's files`, at);
    else if (fonts && !fontFiles.includes(rel)) add(`@font-face src ${v.slice(0, 80)} is not one of the manifest's fonts`, at);
  };
  const fontFaces: [number, number][] = [];
  for (const f of m.matchAll(/@font-face\s*\{/gi)) { const close = m.indexOf('}', f.index); fontFaces.push([f.index!, close < 0 ? m.length : close]); }
  const inFontFace = (i: number) => fontFaces.some(([a, b]) => i > a && i < b);
  for (const f of fontFaces) if (/local\s*\(/i.test(m.slice(f[0], f[1]))) add('@font-face src: local() not allowed', f[0]);
  for (const u of m.matchAll(/\b(url|image-set|-webkit-image-set|image|src)\s*\(/gi)) {
    const open = u.index! + u[0].length - 1, close = argEnd(m, open);
    const fn = u[1].toLowerCase();
    if (fn === 'url') {
      const strs = stringsIn(sc, open + 1, close);
      checkTarget(strs.length ? strs[0] : sc.text.slice(open + 1, close), u.index!, inFontFace(u.index!));
    } else for (const s of stringsIn(sc, open + 1, close)) checkTarget(s, u.index!, inFontFace(u.index!)); // url() inside is caught on its own
  }
  return out;
}
