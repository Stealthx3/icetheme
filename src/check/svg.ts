// SPDX-License-Identifier: MIT
// The SVG sanitizer's checks (policy `svg`): a deny-list over the source, read the strict way.
// Comments are not stripped (in HTML-parsed SVG a `<!--` inside an attribute is not a comment), character
// references and CSS escapes are decoded, and control characters are dropped before URL schemes are matched,
// as browsers do. Every pattern is linear. Receivers sanitise again before drawing (receiver rule R7).
import { policy } from '../spec.ts';

const cp = (n: number) => String.fromCodePoint(n > 0 && n <= 0x10ffff && (n < 0xd800 || n > 0xdfff) ? n : 0xfffd);
const decodeEntities = (s: string) => s
  .replace(/&#x0*([0-9a-f]{1,8});?/gi, (_, h) => cp(parseInt(h, 16)))
  .replace(/&#0*(\d{1,10});?/g, (_, d) => cp(Number(d)))
  .replace(/&(colon|tab|newline|lpar|rpar|sol|period|quot|apos);/gi, (_, n) => ({ colon: ':', tab: '\t', newline: '\n', lpar: '(', rpar: ')', sol: '/', period: '.', quot: '"', apos: "'" } as Record<string, string>)[n.toLowerCase()]);
const decodeCssEscapes = (s: string) => s
  .replace(/\\([0-9a-f]{1,6})[ \t\r\n\f]?/gi, (_, h) => cp(parseInt(h, 16)))
  .replace(/\\([^\n0-9a-f])/gi, '$1');

/**
 * The start of every url()'s target, whether it is closed or not: CSS closes an open one at the end of the value, so
 * `fill="url(https://…"` is an address too. Enough of it to see whether it points inside the file, and to say what it is.
 */
function urlTargets(s: string): string[] {
  return [...s.matchAll(/url\(\s*/gi)].map((u) => {
    const from = u.index! + u[0].length, q = s[from], quoted = q === '"' || q === "'";
    const rest = s.slice(quoted ? from + 1 : from, from + 82), end = quoted ? rest.indexOf(q) : rest.search(/["'\s)]/);
    return (end < 0 ? rest : rest.slice(0, end)).trim().slice(0, 80);
  });
}

/** An SVG's proportions, from its root's `viewBox`, else its `width` and `height`; null when it gives neither. */
export function svgSize(src: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]{0,20000}/i.exec(src)?.[0];
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(root ?? '');
  const box = attr('viewBox'), v = (box?.[1] ?? box?.[2] ?? '').trim().split(/[\s,]+/).map(Number);
  const [width, height] = v.length === 4 ? [v[2], v[3]] : ['width', 'height'].map((n) => { const m = attr(n), t = (m?.[1] ?? m?.[2] ?? '').trim(); return /^[\d.]+(px)?$/.test(t) ? parseFloat(t) : NaN; });
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A PNG's pixel size, from its header; null when it isn't a PNG. */
export function pngSize(buf: Uint8Array): { width: number; height: number } | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

export function svgProblems(src: string): string[] {
  if (Buffer.byteLength(src) > policy.svg.maxBytes) return [`larger than ${policy.svg.maxBytes} bytes; not read further`];
  const out: string[] = [];
  const s = decodeCssEscapes(decodeEntities(src));
  const flat = s.replace(/[\u0000- \u007f- ​-‍﻿]/g, ''); // what browsers drop inside URLs
  const forbidden = (policy.svg.forbiddenElements as string[]).join('|');
  for (const m of s.matchAll(new RegExp(`<\\s*(?:[a-z][\\w.-]{0,40}:)?(${forbidden})\\b`, 'gi'))) out.push(`<${m[1]}> not allowed`);
  if (/[\s/"']on[a-z]{1,40}\s*=/i.test(s)) out.push('event attribute (on…)');
  for (const h of s.matchAll(/(?:xlink:)?href\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s>]+))/gi)) {
    const v = (h[1] ?? h[2] ?? h[3] ?? '').trim();
    if (!v.startsWith('#')) out.push(`external reference ${v.slice(0, 80)}`);
  }
  if (/attributeName\s*=\s*(?:["']\s*)?(?:xlink:)?href\b/i.test(s)) out.push('animation that sets href');
  for (const v of urlTargets(s)) if (!v.startsWith('#')) out.push(`url(${v})`);
  if (/@import/i.test(s)) out.push('@import in a stylesheet');
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(s)) out.push('DTD, entity or XML stylesheet');
  if (/javascript:|vbscript:|data:text\/html/i.test(flat)) out.push('script URL');
  return [...new Set(out)];
}
