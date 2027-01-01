// SPDX-License-Identifier: MIT
// How often an animation flashes (WCAG 2.3.1), counted from its keyframes. Each name says what a person would see.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { flashesOf } from '../src/flashes.ts';

const one = (a: any) => flashesOf([a]);

const rgb = (r: number, g: number, b: number, alpha?: number) => ({ colorSpace: 'srgb', components: [r, g, b], ...(alpha === undefined ? {} : { alpha }) });
const black = rgb(0, 0, 0), white = rgb(1, 1, 1);
/** The values evenly over the time, 15 times a second unless said otherwise. */
const row = (name: string, values: unknown[], more: object = {}) => ({ duration: 1000 / 15, timingFunction: [0, 0, 1, 1], iterations: 'infinite', keyframes: values.map((v, i) => ({ offset: i / (values.length - 1), [name]: v })), ...more });
const count = (name: string, values: unknown[], more?: object) => one(row(name, values, more));
const slow = { duration: 500 }; // there and back twice a second

test('opacity and brightness flash', () => {
  assert.equal(count('opacity', [0, 1, 0]), 15);
  assert.equal(count('opacity', [1, 0.6, 1]), 15, 'less than half of it');
  assert.equal(count('opacity', [0, 0.49, 0.98, 0.49, 0]), 15, 'in small steps');
  assert.equal(count('opacity', [1, 0]), 15, 'the jump back at each repeat');
  assert.equal(count('opacity', [1, 0], { direction: 'alternate' }), 7, 'there and back take two passes');
  assert.equal(count('brightness', [1, 0.4, 1]), 15);
  assert.equal(count('brightness', [1, 3, 1]), 15, 'something grey gets white');
  assert.equal(one({ ...row('opacity', []), keyframes: [{ offset: 0, opacity: 0, brightness: 1 }, { offset: 0.5, opacity: 1, brightness: 1 }, { offset: 1, opacity: 1, brightness: 0 }] }), 15, 'dark at both ends, and light between them');
});

test('colours flash by their relative luminance', () => {
  for (const name of ['color', 'backgroundColor', 'borderColor', 'outlineColor']) assert.equal(count(name, [black, white, black]), 15, name);
  assert.equal(count('backgroundColor', [white, rgb(0.85, 0.85, 0.85), white]), 15, 'the darker one is below 0.8');
  assert.equal(count('backgroundColor', [white, rgb(0.92, 0.92, 0.92), white]), 0, 'the darker one is not below 0.8');
  assert.equal(count('backgroundColor', [rgb(0.1, 0.1, 0.2), rgb(0.25, 0.25, 0.35), rgb(0.1, 0.1, 0.2)]), 0, 'two dark colours');
  assert.equal(count('backgroundColor', [rgb(1, 1, 1, 0), rgb(1, 1, 1, 0.8), rgb(1, 1, 1, 0)]), 15, 'a light colour that comes and goes');
  assert.equal(count('backgroundColor', [rgb(0, 0, 0, 0), rgb(0, 0, 0, 0.8), rgb(0, 0, 0, 0)]), 15, 'a dark one, on a light ground');
  const middle = { ...row('opacity', []), keyframes: [{ offset: 0, opacity: 1 }, { offset: 0.5, backgroundColor: white }, { offset: 1, opacity: 1 }] };
  assert.equal(one(middle), 15, 'nobody knows the colour it starts from');
  assert.equal(count('backgroundColor', [{ colorSpace: 'oklch', components: [0, 0, 0] }, { colorSpace: 'oklch', components: [1, 0, 0] }, { colorSpace: 'oklch', components: [0, 0, 0] }]), 15, 'another colour space');
});

test('saturated red flashes, also where the luminance stays', () => {
  const red = rgb(1, 0, 0), grey = rgb(0.5, 0.5, 0.5); // 0.2126 and 0.2140
  assert.equal(count('backgroundColor', [red, grey, red]), 15);
  assert.equal(count('backgroundColor', [rgb(0.6, 0, 0), rgb(0, 0.33, 0), rgb(0.6, 0, 0)]), 15, 'dark red and dark green');
  assert.equal(count('backgroundColor', [red, rgb(1, 0.1, 0.1), red]), 0, 'two reds');
  assert.equal(count('backgroundColor', [rgb(0, 0, 1), rgb(0.3, 0.3, 0.3), rgb(0, 0, 1)]), 0, 'blue is no red');
});

test('something that fills the screen and shrinks flashes', () => {
  assert.equal(count('scale', [0, 1, 0]), 15);
  assert.equal(count('scale', [0, 4, 0]), 15);
  assert.equal(count('scale', [1, 0.95, 1]), 0, 'less than a quarter of its area');
  assert.equal(count('scale', [1, 4, 1]), 0, 'it fills the screen all the while');
});

test('an easing that swings beyond its ends counts where it goes', () => {
  const kept = { timingFunction: [0.3, 4, 0.7, -3] };
  assert.equal(count('opacity', [0.5, 0.52], { direction: 'alternate' }), 0);
  assert.equal(count('opacity', [0.3, 0.7], { ...kept, direction: 'alternate' }) >= 14, true, 'up, down and up again in each pass');
  assert.equal(count('opacity', [0.5, 1], { duration: 800, direction: 'alternate', timingFunction: [0.34, 1.56, 0.64, 1] }), 1, 'a springy pulse counts as the pulse it is');
});

test('what a second holds counts, not the average', () => {
  const kf = [{ offset: 0, opacity: 1 }, ...Array.from({ length: 12 }, (_, i) => ({ offset: (i + 1) * 0.02, opacity: i % 2 })), { offset: 1, opacity: 1 }];
  assert.equal(one({ duration: 4000, timingFunction: [0, 0, 1, 1], keyframes: kf }), 6);
  assert.equal(one({ duration: 4000, timingFunction: [0, 0, 1, 1], keyframes: [...kf].reverse() }), 6, 'the order in which the stops are written');
  assert.equal(count('opacity', [0, 1], { duration: 1000, iterations: 1 }), 0);
  assert.equal(count('opacity', [0, 1], { duration: 0, iterations: 1 }), Infinity, 'no time at all');
  assert.equal(count('translateX', [{ value: 0, unit: 'px' }, { value: 9, unit: 'px' }], { duration: 0 }), 0);
});

test('calm animations count as what they are', () => {
  assert.equal(count('opacity', [1, 0.4, 1], slow), 2);
  assert.equal(count('opacity', [1, 0.92, 1]), 0);
  assert.equal(count('backgroundColor', [black, white, black], { duration: 333.4 }), 3, 'three are allowed');
  assert.equal(count('backgroundColor', [black, white, black], { duration: 250 }), 4);
  assert.equal(one({ ...row('opacity', [], slow), keyframes: [{ offset: 0, opacity: 1, backgroundColor: black }, { offset: 0.5, opacity: 0.5, backgroundColor: white }, { offset: 1, opacity: 1, backgroundColor: black }] }), 2, 'two properties that go together');
});

test('the worst animation a pack may hold is counted in time', () => {
  const colour = (i: number) => rgb(i % 2, (i % 3) / 2, (i % 5) / 4, (i % 7) / 6), all = { duration: 1, timingFunction: [0.3, 9, 0.7, -9], iterations: 'infinite', direction: 'alternate' };
  const keyframes = Array.from({ length: 32 }, (_, i) => ({ offset: i / 31, easing: [0.1, 9, 0.9, -9], opacity: i % 2, brightness: i % 3, scale: i % 4, color: colour(i), backgroundColor: colour(i + 1), borderColor: colour(i + 2), outlineColor: colour(i + 3) }));
  const start = performance.now(); for (let i = 0; i < 64; i++) assert.ok(one({ ...all, keyframes }) > 3);
  assert.ok(performance.now() - start < 2000, `${Math.round(performance.now() - start)} ms for 64`);
});

test('the jumps into an animation and out of it count, from and to an element at rest', () => {
  const once = { duration: 200, iterations: 1 }, pulse = [0, 1, 0];
  assert.deepEqual([1, 2, 3, 4].map((iterations) => count('opacity', pulse, { duration: 200, iterations })), [2, 3, 4, 5], 'each pass is two changes, and the jumps are two more');
  assert.deepEqual([count('opacity', [1, 0, 1], { ...once, iterations: 3 }), count('opacity', [0, 1], once), count('opacity', [1, 0], once)], [3, 1, 1], 'what begins and ends at rest has no jump');
  assert.deepEqual([count('scale', [0.3, 0.3], once), count('brightness', [0.3, 0.3], once), count('brightness', [0.3, 0.3], { duration: 1000, iterations: 1 }), count('opacity', [0.95, 0.95], once)], [1, 1, 0, 0]);
  assert.equal(count('brightness', [0.3, 0.3], { duration: 20, iterations: 100 }), 0, 'two seconds lie between its two jumps, however short a pass is');
  const late = { duration: 200, iterations: 3, delay: 900 };
  assert.deepEqual(['none', 'forwards', 'backwards', 'both'].map((fill) => count('opacity', pulse, { ...late, fill })), [4, 4, 3, 3], 'the first picture stands there from the start');
  assert.equal(flashesOf([row('opacity', pulse, late), row('opacity', pulse, { ...once, delay: 0 })]), 4, 'the first has ended long before the others');
  // seven quick changes, and the eighth three seconds in: only the first pass has the jump in beside the seven
  const burst = { ...row('opacity', [], { duration: 5000, iterations: 'infinite' }), keyframes: [...Array.from({ length: 8 }, (_, i) => ({ offset: i / 50, opacity: i % 2 })), { offset: 0.6, opacity: 0 }, { offset: 1, opacity: 0 }] };
  assert.equal(one(burst), 4); assert.equal(one({ ...burst, keyframes: burst.keyframes.map((k: any) => ({ ...k, opacity: 1 - k.opacity })) }), 3, 'from rest there is no jump');
});
