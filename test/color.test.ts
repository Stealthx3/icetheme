// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { asSrgb, contrast, derive, srgbColor, type Color } from '../src/color.ts';

const hex = (c: Color) => asSrgb(c).hex;
test('colour spaces convert to sRGB', () => {
  assert.equal(hex({ colorSpace: 'oklch', components: [0.62796, 0.25768, 29.234] }), '#ff0000');
  assert.equal(hex({ colorSpace: 'oklab', components: [1, 0, 0] }), '#ffffff');
  assert.equal(hex({ colorSpace: 'hsl', components: [120, 100, 25] }), '#008000');
  assert.equal(hex({ colorSpace: 'hwb', components: [0, 0, 0] }), '#ff0000');
  assert.equal(hex({ colorSpace: 'display-p3', components: [1, 1, 1] }), '#ffffff');
  assert.equal(hex({ colorSpace: 'lab', components: [100, 0, 0] }), '#ffffff');
  assert.equal(hex({ colorSpace: 'srgb-linear', components: [0.2159, 0.2159, 0.2159] }), '#808080');
  assert.equal(hex({ colorSpace: 'rec2020', components: [0, 0, 0] }), '#000000');
  // worked out apart from this code, with the sample code of CSS Color 4's draft of 17 December 2026
  assert.equal(hex({ colorSpace: 'rec2020', components: [0.9, 0.5, 0.1] }), '#ff6000', 'gamma 2.40, no longer the camera curve');
  assert.equal(hex({ colorSpace: 'rec2020', components: [0.5, 0.5, 0.5] }), '#787878');
  assert.equal(hex({ colorSpace: 'a98-rgb', components: [0.1, 0.8, 0.4] }), '#00cd5e');
  assert.equal(hex({ colorSpace: 'prophoto-rgb', components: [0.2, 0.6, 0.3] }), '#00b84c');
  assert.equal(hex({ colorSpace: 'xyz-d65', components: [0.9505, 1, 1.089] }), '#ffffff');
});

test('WCAG contrast', () => {
  const white = srgbColor([1, 1, 1]), black = srgbColor([0, 0, 0]);
  assert.equal(contrast(white, black).toFixed(2), '21.00');
  assert.equal(contrast(black, black).toFixed(2), '1.00');
  assert.ok(Math.abs(contrast({ ...white, alpha: 0.5 }, black) - 5.28) < 0.05, 'alpha is composited before measuring');
});

test('role derivations', () => {
  const blue = srgbColor([0, 0, 1]), white = srgbColor([1, 1, 1]), black = srgbColor([0, 0, 0]);
  assert.equal(derive.alpha(white, 0.5).alpha, 0.5);
  assert.equal(derive.over(blue, white, 0.5).hex, '#8080ff');
  assert.equal(derive.mix(blue, white, 0).hex, '#0000ff');
  assert.equal(derive.mix(blue, white, 1).hex, '#ffffff');
  assert.equal(derive.contrastPick(blue, [white, black]).hex, '#ffffff');
});
