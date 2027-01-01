// SPDX-License-Identifier: MIT
// What the trial of CSS backgrounds makes of the screen that it looked at. The browsers themselves run in CI only.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../src/spec.ts';

const at = (name: string) => import(pathToFileURL(path.join(ROOT, 'receivers/web/background', name)).href);
const { BLIND, TORN, judge, nameOf, screenOf, summed } = await at('judge.mjs'), { CONTROLS, PICTURES, PLACES, WAYS, cases } = await at('page.mjs');
const run = (at: number, mark: string, ...colours: string[]) => ({ at, mark, colours }), before = run(0, 'before', 'moving');
const judged = (rows: object[][], looks = 1, want = 'still') => judge({ rows, looks, end: 300 }, want);

test('a picture that changes with its mark is right, and each other one is named with its time', () => {
  const right = [before, run(100, 'after', 'still')];
  assert.deepEqual(judged([right, right]), { wrong: {}, never: false, blind: false });
  assert.deepEqual(judged([right, [before, run(100, 'after', 'ground'), run(116, 'after', 'still')]]).wrong, { nothing: 16 });
  assert.deepEqual(judged([[before, run(100, 'after', 'moving'), run(117, 'after', 'still')]]).wrong, { 'the old one': 17 });
  assert.deepEqual(judged([[before, run(100, 'after', 'ground', 'still'), run(116, 'after', 'still')]]).wrong, { nothing: 16 }, 'a part that is missing counts');
  assert.deepEqual(judged([[before, run(100, 'after', 'own'), run(133, 'after', 'still')]]).wrong, { 'something else': 33 });
  assert.deepEqual(judged([[before, run(100, 'after', 'black'), run(109, 'after', 'moving'), run(120, 'after', 'still')]]).wrong, { nothing: 9, 'the old one': 11 });
  assert.deepEqual(judged([[run(0, 'ground', 'ground'), run(100, 'after', 'still')]]).wrong, {}, 'what stands there before the mark comes is no fault');
});

test('two halves of one frame are no fault, and what never comes or could be missed is told', () => {
  assert.deepEqual(judged([[before, run(100, 'after', 'moving'), run(100 + TORN - 1, 'after', 'still')]]).wrong, {});
  assert.deepEqual(judged([[before, run(100, 'after', 'moving'), run(100 + TORN, 'after', 'still')]]).wrong, { 'the old one': TORN });
  assert.equal(judged([[before]]).never, true); assert.deepEqual(judged([[before, run(100, 'after', 'moving')]]), { wrong: { 'the old one': 200 }, never: true, blind: false });
  assert.equal(judged([[before, run(100, 'after', 'still')]], BLIND + 1).blind, true);
  const clean = { wrong: {}, never: false, blind: false };
  assert.deepEqual(summed([clean, { ...clean, blind: true }, { ...clean, never: true }, { ...clean, wrong: { nothing: 16.4 } }, { ...clean, blind: true, wrong: { nothing: 33 } }]), { tries: 5, right: 1, blind: 1, wrong: { 'not in the end': { times: 1, longest: 0 }, nothing: { times: 2, longest: 33 } } });
});

test("the trial's colours stay apart, also where a filter makes them darker", () => {
  const of = { moving: [[255, 0, 0], [0, 0, 255]], still: [[0, 170, 0], [31, 160, 31], [0, 150, 0]], own: [[255, 255, 255]], ground: [[255, 0, 255]], before: [[0, 255, 255]], after: [[255, 255, 0]] };
  for (const [name, list] of Object.entries(of)) for (const c of list) for (const f of [1, 0.6, 0.3]) assert.equal(nameOf(...c.map((v) => Math.round(v * f)) as [number, number, number]), name);
  assert.equal(nameOf(0, 0, 0), 'black');
});

test("the screen's file is read in both byte orders, and another kind is refused", () => {
  const head = (big: boolean, bits = 32) => { const b = Buffer.alloc(100), v: Record<number, number> = { 0: 160, 1: 7, 4: 1600, 5: 1000, 7: 0, 11: bits, 12: 6400, 19: 256 }; for (const [i, n] of Object.entries(v)) b[big ? 'writeUInt32BE' : 'writeUInt32LE'](n, Number(i) * 4); return b; };
  for (const big of [true, false]) { const s = screenOf(head(big)); assert.deepEqual([s.width, s.height, s.at(0, 0), s.at(2, 3)], [1600, 1000, 160 + 3072, 160 + 3072 + 3 * 6400 + 8]); }
  assert.throws(() => screenOf(head(true, 16)), /16 bits/); assert.throws(() => screenOf(Buffer.alloc(100)), /not an XWD/);
});

test('every way, picture and place is tried, and the trial begins with what is wrong on purpose', () => {
  const all = cases(); const controls = Object.keys(CONTROLS); assert.deepEqual(all.slice(0, controls.length).map((c: any) => c.control), controls);
  for (const [member, names] of [['way', Object.keys(WAYS)], ['picture', Object.keys(PICTURES)], ['place', PLACES]] as const) for (const n of names) assert.ok(all.some((c: any) => !c.control && c[member] === n), n);
});
