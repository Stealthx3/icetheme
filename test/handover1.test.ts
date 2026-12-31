// SPDX-License-Identifier: MIT
// Handover H1 (docs/exchange/LOG.md): what converting IceRom's and IceFin's own themes showed the format lacked,
// each with a test that fails without its change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check, groundsOf } from '../src/check/index.ts';
import { contrast, type Color } from '../src/color.ts';
import { ROOT } from '../src/spec.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const findings = (rel: string, rule: string) => check(loadModel(directorySource(path.join(ROOT, rel))), { state: 'draft', trust: 'untrusted', audio: false }).filter((f) => f.rule === rule).map((f) => f.message);

// ---- row 3: translucent surfaces ----

const rgba = (r: number, g: number, b: number, alpha = 1): Color => ({ colorSpace: 'srgb', components: [r / 255, g / 255, b / 255], alpha });

test('row 3: a translucent surface is measured as it is drawn, over what lies under it', () => {
  const colours: Record<string, Color> = { 'color.background': rgba(7, 7, 15), 'color.surface': rgba(255, 255, 255, 0.07) };
  const col = (id: string) => colours[id] ?? null;
  assert.equal(contrast(rgba(255, 255, 255), groundsOf('color.surface', col)[0]).toFixed(2), '17.59'); // 1.00 when taken as opaque
  // a raised surface may lie on the backdrop or on a card, an unset one on nothing
  colours['color.surface.raised'] = rgba(255, 255, 255, 0.5);
  assert.equal(groundsOf('color.surface.raised', col).length, 2);
  assert.deepEqual(groundsOf('color.accent', col), []);
  // a translucent backdrop has an image or a window behind it, so both extremes count
  colours['color.background'] = rgba(7, 7, 15, 0.5);
  assert.equal(groundsOf('color.background', col).length, 2);
});

test('row 3: IceRom\'s default pack has its four real shortfalls and no false ones', () => {
  assert.deepEqual(findings('packs/icerom-default', 'contrast'), ['success', 'warning', 'error', 'info'].map((s, i) => `color.status.${s} on color.surface is ${['2.81', '2.50', '4.12', '4.41'][i]}:1, needs 4.5:1 (variant scheme=light)`));
});
