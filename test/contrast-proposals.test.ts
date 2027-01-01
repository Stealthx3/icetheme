// SPDX-License-Identifier: MIT
// docs/themes/contrast-proposals.md: today's colours are the packs' own, every proposal reaches its contrast, and the
// page and pictures say what the data says.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { toSrgb, type Color } from '../src/color.ts';

const load = (file: string): Promise<any> => import(path.join(ROOT, 'scripts/proposals', file));
const model = (id: string) => loadModel(directorySource(path.join(ROOT, 'packs', id)));
const findings = (id: string) => check(model(id), { state: 'submitted', trust: 'untrusted', audio: false }).filter((f) => f.rule === 'contrast' && f.severity === 'error').map((f) => f.message);
const colorAt = (id: string, key: string, role: string) => {
  const t = model(id).variants.find((v) => v.key === key)!.resolution.get(role)!, c = t.value as Color;
  return '#' + toSrgb(c).slice(0, 3).map((x) => Math.round(x * 255).toString(16).padStart(2, '0')).join('') + ((c.alpha ?? 1) < 1 ? `@${c.alpha}` : '');
};

test('every contrast error of IceBreaker\'s and IceFin\'s packs has a proposal, made from the pack\'s own colours', async () => {
  const { packs } = await load('pairs.mjs'), { contrast } = await load('nearest.mjs');
  for (const p of packs) {
    const finds = p.rows.flatMap((r: any) => (r.finds ?? []).map((f: string[]) => ({ r, f })));
    assert.deepEqual(finds.map(({ f }: any) => `${f[0]} on ${f[1]}${f[2] === 'default' ? '' : ` (variant ${f[2]})`}`).sort(), findings(p.id).map((m) => m.replace(/ is [\d.]+:1, needs [\d.]+:1/, '')).sort(), p.id);
    for (const { r, f: [fg, bg, key] } of finds) {
      assert.equal(r.before.fg, colorAt(p.id, key, fg), `${p.id} ${r.pair}`);
      assert.ok(r.before.on.includes(colorAt(p.id, key, bg)), `${p.id} ${r.pair}: ${bg}`);
      if (r.floor) assert.ok(contrast(r.floor, colorAt(p.id, key, bg)) >= r.need, `${p.id} ${r.pair}: ${r.floor}`);
    }
  }
});

test('every pair is too weak today and reaches its contrast with the proposal', async () => {
  const { packs } = await load('pairs.mjs'), { lowest } = await load('build.mjs');
  for (const p of packs) for (const r of p.rows) {
    assert.ok(lowest(r.before) < r.need, `${p.id} ${r.pair}: fine today`);
    assert.ok(lowest(r.after) >= r.need, `${p.id} ${r.pair}: ${lowest(r.after)}`);
  }
});

test('IceRom: the proposed status colours can be read on every ground of their themes, and no theme was changed', async () => {
  const { icerom } = await load('pairs.mjs'), { grounds } = await load('build.mjs'), { contrast } = await load('nearest.mjs');
  for (const t of icerom.themes) {
    const g = grounds(t), set = t === 'handheld' ? 'handheld' : 'stock';
    for (const [n, c] of Object.entries<string>(icerom.today)) {
      assert.equal(colorAt(`icerom-${t}`, 'scheme=light', `color.status.${n}`), c, `${t} ${n}`);
      for (const on of Object.values<string[]>(g).flat()) assert.ok(contrast(icerom[set][n], on) >= 4.5, `${t} ${n} on ${on}`);
      for (const on of g.card) assert.ok(contrast(icerom.floor[set][n], on) >= 4.5, `${t} ${n}: the lowest value, on a card`);
    }
  }
});

test('the page and the pictures are what build.mjs writes', async () => {
  const { files } = await load('build.mjs');
  for (const [f, text] of Object.entries<string>(files())) assert.equal(fs.readFileSync(path.join(ROOT, f), 'utf8'), text, `${f}: run node scripts/proposals/build.mjs`);
});
