// SPDX-License-Identifier: MIT
// Compares the CSS reader with a second tokenizer (`@csstools/css-tokenizer`, which follows CSS Syntax Level 3) on
// random text made of the pieces that tell parsers apart. Whatever the reader accepts must read the same in the two ways
// that exist: the standard's, and that of today's browsers, which count every character outside ASCII to a name and may
// know no unicode range. CI runs a fixed seed; a longer run: COMPARE=2000000 SEED=7 node --test dist/test/css-compare.test.js
import test from 'node:test';
import assert from 'node:assert/strict';
import { tokenize, TokenType, type CSSToken } from '@csstools/css-tokenizer';
import { cssText, cssTokens } from '../src/check/css-read.ts';

const PIECES = ['url(', 'URL(', 'src(', 'image-set(', 'a', 'x1', 'e2', '-', '--', '_', '1', '.5', '+', 'u+', 'U+a', 'u+1?', '%', '#', '@', 'import', ':', ';', ',', '{', '}', '[', ']', '(', ')', ')', '"', '"', "'", "'", '/*', '*/', '/', '*', '\\', '\\', '\\75', '\\0', '\\d ', ' ', ' ', '\t', '\n', '\r', '\r\n', '\f', '\0', '<!--', '-->', '<', '!', '×', '\u00a0', '\u2003', '\u0080', 'é', '\ufeff', '\u{1f600}', '\ud800', '\u0001', 'https://b', '#a', 'data:,'];
const KINDS: Partial<Record<TokenType, string>> = { [TokenType.Function]: 'function', [TokenType.Ident]: 'ident', [TokenType.String]: 'string', [TokenType.URL]: 'url', [TokenType.AtKeyword]: 'at', [TokenType.OpenParen]: '(', [TokenType.CloseParen]: ')', [TokenType.OpenSquare]: '[', [TokenType.CloseSquare]: ']', [TokenType.OpenCurly]: '{', [TokenType.CloseCurly]: '}', [TokenType.Semicolon]: ';', [TokenType.Colon]: ':', [TokenType.BadString]: 'bad-string', [TokenType.BadURL]: 'bad-url' };
/** As a browser counts names: every character outside ASCII is a letter. */
const asBrowsers = (s: string) => s.replace(/[^\0-\x7f]/g, 'é');

/** The tokens that decide what an address is and where it stands, each with its place and, where it has one, its decoded value. */
const others = (css: string, unicodeRangesAllowed: boolean) => tokenize({ css, unicodeRangesAllowed }, { onParseError: () => {} }).flatMap(([type, , start, end, more]: CSSToken) => (KINDS[type] ? [`${KINDS[type]} ${start}-${end + 1}${more && 'value' in more && KINDS[type]!.length > 1 ? ` ${asBrowsers(String(more.value))}` : ''}`] : []));
const ours = (tokens: ReturnType<typeof cssTokens>) => tokens.flatMap((t) => (/^(?:ident|function|string|url|at)$/.test(t.type) ? [`${t.type} ${t.at}-${t.end} ${asBrowsers(t.value)}`] : t.type === 'delim' && /^[()[\]{};:]$/.test(t.value) ? [`${t.value} ${t.at}-${t.end}`] : []));

/** Where the reader sees a unicode range (`u+a`), others see the name `u`, a plus sign and perhaps a name: no address, no bracket. */
const ranges = (tokens: ReturnType<typeof cssTokens>) => tokens.filter((t) => t.type === 'number' && /^u\+/i.test(t.value));

/** What the two readings make of a text that our reader finds nothing wrong with; null when it refuses the text. */
function differences(source: string): string[] | null {
  const s = cssText(source), tokens = cssTokens(s);
  if (tokens.some((t) => /^(?:bad-|flaw)/.test(t.type))) return null;
  const mine = ours(tokens).join(), spans = ranges(tokens), within = (x: string) => { const at = Number(/^ident (\d+)/.exec(x)?.[1] ?? -1); return spans.some((r) => r.at <= at && at < r.end); };
  return [['the standard', s, false], ['the standard with unicode ranges', s, true], ['a browser', asBrowsers(s), false]].flatMap(([who, css, allowed]) => (others(css as string, allowed as boolean).filter((x) => !within(x)).join() === mine ? [] : [who as string]));
}

test('whatever the CSS reader accepts reads the same to the standard and to browsers', () => {
  let state = Number(process.env.SEED ?? 36), read = 0;
  const random = (n: number) => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) % n; };
  const runs = Number(process.env.COMPARE ?? 60000);
  for (let i = 0; i < runs; i++) {
    const text = Array.from({ length: 1 + random(12) }, () => PIECES[random(PIECES.length)]).join(''), found = differences(text);
    if (found) { read++; assert.deepEqual(found, [], JSON.stringify(text)); }
  }
  assert.ok(read > runs / 10, `only ${read} of ${runs} were read`);
});

test('the comparison sees what the review of icetheme#36 found', () => {
  // read as two addresses by one, and as a name, a comment and an address by the other
  for (const text of ["u+aurl(#b/*)'*/);stroke:url(#a);--y:'", "×url(#b/*)'*/);stroke:url(#a);--y:'"]) {
    assert.equal(differences(text), null, 'the reader refuses it');
    assert.notDeepEqual(others(text, true), others(asBrowsers(text), false));
  }
});
