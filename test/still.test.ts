// SPDX-License-Identifier: MIT
// A picture that may not move (receiver rule R7): the drawing without its animations, and which picture stands in a slot.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { looksEmpty, picturesFor, stillDrawing, type Choice } from '../src/still.ts';
import { movesByItself, svgProblems } from '../src/check/svg.ts';
import { ROOT } from '../src/spec.ts';

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">${inner}</svg>`;
const spin = '<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="9s" repeatCount="indefinite"/>';

/** The cases that the conformance suite is made from too. */
const DATA = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/stills.json'), 'utf8')) as { cuts: { why: string; from: string; to: string | null }[]; refused: { why: string; from: string }[]; orders: { id: string; slots: Record<string, string>; moving: string[]; declined?: string[]; uncut?: string[]; lists: Record<string, Record<'may' | 'not', string[]>> }[] };

test('what makes a drawing move is cut out, nothing else changes, and what is left has to pass the rules again', () => {
  // the first is not in the suite: nothing says what becomes of a comment inside the cut
  const note = { why: 'a comment in between', from: '<style>@keyframes a{50%{opa<!-- a note -->city:.5}}g&gt;rect{fill:red}</style><rect width="4" height="4"/>', to: '<style><!-- a note -->g&gt;rect{fill:red}</style><rect width="4" height="4"/>' };
  assert.ok(DATA.cuts.length >= 14 && DATA.cuts.some((c) => c.to === null));
  for (const { why, from, to } of [note, ...DATA.cuts]) {
    assert.deepEqual([svgProblems(svg(from)), movesByItself(svg(from))], [[], true], why);
    const still = stillDrawing(svg(from));
    assert.equal(still, to === null ? null : svg(to), why);
    if (still !== null) assert.deepEqual([svgProblems(still), movesByItself(still)], [[], false], why);
  }
  for (const { why, from } of DATA.refused) assert.notEqual(svgProblems(svg(from)).length, 0, why);
  assert.equal(stillDrawing('\ufeff' + svg(`\r\n${spin}`)), svg('\n'), 'the places are those of the text as it is read');
  assert.equal(stillDrawing(svg('<path d="M0 0"/>')), svg('<path d="M0 0"/>'), 'a still one stays as it is');
});

test('every moving picture of the packs here can be drawn still, and is not empty then', () => {
  let n = 0;
  for (const d of fs.readdirSync(path.join(ROOT, 'packs'))) {
    const file = path.join(ROOT, 'packs', d, 'assets/background-signin.svg');
    if (!fs.existsSync(file) || !movesByItself(fs.readFileSync(file, 'utf8'))) continue;
    const still = stillDrawing(fs.readFileSync(file, 'utf8'));
    assert.ok(still !== null && !looksEmpty(still), d); n++;
  }
  assert.ok(n >= 8);
});

test('a drawing of which nothing is seen is found where that is plain', () => {
  for (const s of ['', '<g opacity="0"><rect width="4" height="4"/></g>', '<rect width="0" height="4"/>', '<circle r="0"/>', '<defs><path d="M0 0h1v1z"/></defs>', '<style>.a{opacity:0}</style><path class="b a" d="M0 0h1v1z"/>', '<path style="opacity:0%" d="M0 0h1v1z"/>', '<path visibility="hidden" d="M0 0h1v1z"/>']) assert.equal(looksEmpty(svg(s)), true, s);
  for (const s of ['<path d="M0 0h1v1z"/>', '<rect opacity="0.05" width="4" height="4"/>', '<rect width="10%" height="4"/>', '<g opacity="0"><rect width="4" height="4"/></g><circle r="1"/>', '<style>.a{opacity:0}</style><path d="M0 0h1v1z"/>']) assert.equal(looksEmpty(svg(s)), false, s);
});

test('the picture for a slot: its own still one, then the drawing without its animations, then what the slot falls back to', () => {
  const doc = (slots: Record<string, unknown>) => ({ slots: Object.fromEntries(Object.entries(slots).map(([k, v]) => [k, Array.isArray(v) ? v.map((path) => ({ path })) : { path: v }])) });
  const say = (c: Choice[]) => c.map((x) => `${x.cut ? 'still ' : ''}${x.path}`);
  const moves = new Set(['moves', 'app', 'moves2']), none = () => false;
  for (const { id, slots, moving, declined = [], lists } of DATA.orders) for (const [slot, of] of Object.entries(lists)) for (const may of [true, false]) assert.deepEqual(say(picturesFor(doc(slots), slot, new Set(moving), (p) => declined.includes(p), may)), of[may ? 'may' : 'not'], `${id}, ${slot}, ${may}`);
  const all = doc({ 'background.signin': 'moves', 'background.signin.still': 'quiet', 'background.app': 'app' });
  assert.deepEqual(say(picturesFor(all, 'background.signin', new Set(), none, true)), ['moves', 'app'], 'one that stands still anyway needs no other');
  assert.deepEqual(say(picturesFor(doc({ 'brand.logo': 'logo' }), 'brand.mark', moves, none, false)), ['logo']);
  const list = doc({ 'cover.missing': ['a', 'moves', 'c'] });
  assert.deepEqual([0, 1, 2, 3].map((n) => say(picturesFor(list, 'cover.unmatched', moves, none, false, n)).join()), ['a', 'still moves', 'c', 'a']);
  assert.deepEqual([picturesFor({}, 'brand.logo', moves, none, true), picturesFor(doc({}), 'constructor', moves, none, true)], [[], []]);
});
