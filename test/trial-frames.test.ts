// SPDX-License-Identifier: MIT
// The one frame without the way out that the trial of reserved commands lets pass, and everything that it doesn't.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../src/spec.ts';

const { SWITCHES, missingFrames } = await import(pathToFileURL(path.join(ROOT, 'receivers/web/trial/frames.mjs')).href);
const gap = { near: true, next: true, key: true }, step = { on: true, missing: 1, turns: 1, gaps: [gap] }, fine = { on: true, missing: 0, turns: 1, gaps: [] };
const judged = (v: object = step, { browser = 'firefox', name = SWITCHES[0], steady = true } = {}) => missingFrames(browser, 'Firefox 1', { [name]: v, [SWITCHES[1]]: fine }, steady);

test('one frame at a change of full screen passes in Firefox, and is told with version and count', () => {
  const { faults, notes } = judged();
  assert.deepEqual([faults, notes.length], [[], 1]);
  assert.match(notes[0], /^NOTE firefox, Firefox 1: in one of 4 changes .*can't be tried\. The cause isn't known\. A guess: /);
  assert.deepEqual(judged(fine), { faults: [], notes: [] });
});

test('a second one in the same run, and neither passes', () => {
  const { faults, notes } = missingFrames('firefox', 'Firefox 1', { [SWITCHES[0]]: step, [SWITCHES[1]]: fine, [SWITCHES[2]]: step }, true);
  assert.deepEqual([faults.length, notes], [2, []]);
  for (const f of faults) assert.match(f, /one of 2 frames in this run/);
});

test('every other missing frame is a fault', () => {
  const no = (why: RegExp, ...a: Parameters<typeof judged>) => { const { faults, notes } = judged(...a); assert.deepEqual([faults.length, notes], [1, []], String(why)); assert.match(faults[0], why); };
  no(/in chrome/, step, { browser: 'chrome' });
  no(/2 frames/, { ...step, missing: 2, gaps: [gap, gap] });
  no(/gone at the end/, { ...step, on: false });
  no(/gone at the end/, { ...fine, on: false });
  no(/not in one change/, step, { name: 'a modal dialog opens by script' });
  no(/not in one change/, { ...step, turns: 2 });
  no(/a sheet can change full screen/, step, { steady: false });
  no(/not directly at the change/, { ...step, gaps: [{ ...gap, near: false }] });
  no(/not back in the next frame/, { ...step, gaps: [{ ...gap, next: false }] });
  no(/the keyboard could not reach it/, { ...step, gaps: [{ ...gap, key: false }] });
});
