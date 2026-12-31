// SPDX-License-Identifier: MIT
// The screen comparison's judgement and its plan. The capture itself runs in a real browser: npm run screens-test.
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (f: string): Promise<any> => import(pathToFileURL(path.join(ROOT, 'scripts/screens', f)).href);
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const { readPng, writePng, diffPixels, sheet } = await load('png.mjs');
const { judge, valueDiffs } = await load('compare.mjs');
const plan = readJson('scripts/screens/plan.json');

const picture = (rgb: number[], change: [number, number, number[]][] = []) => {
  const p = { width: 20, height: 10, data: Buffer.alloc(800, 255) };
  for (let i = 0; i < 200; i++) p.data.set(rgb, i * 4);
  for (const [x, y, c] of change) p.data.set(c, (y * 20 + x) * 4);
  return p;
};

test('a PNG reads back as it was written, and Chromium\'s own kind reads too', () => {
  const p = picture([10, 20, 30], [[3, 4, [200, 0, 90]]]);
  assert.deepEqual(readPng(writePng(p)), p);
  const icon = readPng(fs.readFileSync(path.join(ROOT, 'packs/icerom-handheld/assets/brand-icon-touch.png'))); // written by another program, with row filters
  assert.deepEqual([icon.width, icon.height, icon.data.length], [180, 180, 180 * 180 * 4]);
  assert.throws(() => readPng(Buffer.from('GIF89a..')), /not a PNG/);
});

test('rounding passes, a visible step does not, and the report says where', () => {
  const app = picture([10, 20, 30]), control = picture([90, 20, 30]);
  const of = (pack: any, again = app, ctl = control) => judge({ app, control: ctl, pack, again }, plan.rule);
  assert.equal(of(picture([12, 18, 30])).verdict, 'same', 'two steps of 255: a colour rounded, then blended');
  const off = of(picture([10, 20, 30], [[3, 4, [13, 20, 30]], [5, 6, [10, 20, 90]]]));
  assert.deepEqual([off.verdict, off.diff.count, off.diff.box, off.diff.largest], ['different', 2, [3, 4, 3, 3], 60], 'one pixel is enough');
  assert.equal(of(app, picture([10, 20, 30], [[0, 0, [99, 0, 0]]])).verdict, 'unsteady', 'the app has to match itself first');
  assert.equal(of(app, app, app).verdict, 'blind', 'a screen the control doesn\'t change proves nothing');
  assert.equal(diffPixels(app, { width: 10, height: 10, data: Buffer.alloc(400) }, 2).count, Infinity);
  const s = sheet(app, picture([10, 20, 30], [[3, 4, [99, 20, 30]]]), 2);
  assert.deepEqual([s.width, s.height, [...s.data.subarray((4 * 92 + 72 + 3) * 4, (4 * 92 + 72 + 3) * 4 + 3)]], [92, 10, [220, 0, 0]]);
});

test('values count as equal however they are written', () => {
  const targets = readJson(plan.apps.icerom.fixture).targets, diff = (name: string, a: string, b: string) => valueDiffs({ html: { [name]: a } }, { html: { [name]: b } }, targets).length;
  assert.equal(diff('--r-color-bg', '#0d1117', 'rgb(13 17 23)'), 0);
  assert.equal(diff('--v-theme-surface', '13,17,23', '13 17 23'), 0);
  assert.equal(diff('--r-focus-ring-width', '3px', '3.0px'), 0);
  assert.equal(diff('--r-color-bg', '#0d1117', '#0e1117'), 1);
  assert.equal(diff('--r-color-bg', '#0d1117', ''), 1, 'a value the pack doesn\'t set');
});

test('the plan names what exists: packs, profiles, fixtures, sizes, and each screen once', () => {
  for (const [name, a] of Object.entries<any>(plan.apps)) {
    assert.equal(readJson(`packs/${a.pack}/theme.json`).id, a.pack);
    assert.equal(readJson(a.profile).app, name);
    const f = readJson(a.fixture); assert.deepEqual([f.app, f.theme.replace('icerom-', '')], [name, a.theme]);
    const ids = a.screens.map((s: any) => s.id); assert.equal(new Set(ids).size, ids.length);
    for (const s of a.screens) for (const z of s.sizes ?? []) assert.ok(a.sizes[z], `${s.id}: ${z}`);
    // pages that show addresses, hardware or logs stay out of the pictures
    assert.ok(a.screens.every((s: any) => !/stats|logs|administration|devices|tokens|dashboard|pane=client|selectserver/.test(s.path)));
  }
});
