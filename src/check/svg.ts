// SPDX-License-Identifier: MIT
// The SVG sanitizer's checks (policy `svg`): a deny-list over the normalised source.
// Receivers sanitise again before drawing (receiver rule R7); this check refuses packs early.
import { policy } from '../spec.ts';

/** Decode character references so `&#x6a;avascript:` and friends are seen for what they are. */
const decodeEntities = (s: string) => s
  .replace(/&#x([0-9a-f]+);?/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);?/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&(colon|tab|newline);/gi, (_, n) => ({ colon: ':', tab: '\t', newline: '\n' } as Record<string, string>)[n.toLowerCase()]);

export function svgProblems(src: string): string[] {
  const out: string[] = [];
  const s = decodeEntities(src.replace(/<!--[\s\S]*?-->/g, ''));
  const forbidden = (policy.svg.forbiddenElements as string[]).join('|');
  for (const m of s.matchAll(new RegExp(`<\\s*(?:[a-z][\\w.-]*:)?(${forbidden})\\b`, 'gi'))) out.push(`<${m[1]}> not allowed`);
  if (/\son[a-z]+\s*=/i.test(s)) out.push('event attribute (on…)');
  for (const h of s.matchAll(/(?:xlink:)?href\s*=\s*(["'])([\s\S]*?)\1/gi)) if (!h[2].trim().startsWith('#')) out.push(`external reference ${h[2].trim().slice(0, 80)}`);
  for (const u of s.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|([^"'\s)]*))\s*\)/gi)) { const v = (u[1] ?? u[2] ?? u[3] ?? '').trim(); if (!v.startsWith('#')) out.push(`url(${v.slice(0, 80)})`); }
  if (/@import/i.test(s)) out.push('@import in a stylesheet');
  if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(s)) out.push('DTD, entity or XML stylesheet');
  if (/javascript:|data:text\/html/i.test(s)) out.push('script URL');
  return [...new Set(out)];
}
