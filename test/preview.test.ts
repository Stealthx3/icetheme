// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { memorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { drawPreview } from '../src/preview.ts';
import { generateTypes } from '../src/typegen.ts';
import { ROOT } from '../src/spec.ts';
import { samples } from './helpers.ts';

const tokens = fs.readFileSync(path.join(samples, 'minimal/tokens/base.tokens.json'));
const pack = (extra: object, svg?: string) => memorySource({
  'theme.json': JSON.stringify({ spec: '0.1.0-draft', id: 'preview-test', name: 'Preview <test> & co', version: '1.0.0', author: { name: 'IceSuite' }, license: 'CC0-1.0', targets: { receivers: ['web'] }, preview: { layout: 'preview/layout.svg' }, ...extra }),
  'tokens/base.tokens.json': tokens,
  ...(svg ? { 'preview/layout.svg': svg } : {}),
});

const layouts = [
  { preset: 'shelf', parameters: { 'rows.visible': 3, hero: true } }, { preset: 'shelf' },
  { preset: 'grid', parameters: { columns: '4', sidebar: true } }, { preset: 'grid', parameters: { sidebar: false } },
  { preset: 'hero', parameters: { 'hero.height': 'third' } }, { preset: 'detail', parameters: { 'art.position': 'background' } }, { preset: 'detail', parameters: { 'art.position': 'right' } },
];
for (const layout of layouts) for (const nav of ['side', 'top', 'bottom', 'hidden']) for (const fx of ['ring', 'glow', 'fill']) {
  test(`preview: ${layout.preset} ${JSON.stringify(layout.parameters ?? {})}, ${nav} navigation, ${fx}`, () => {
    const extra = { layout, options: { 'navigation.position': nav, 'focus.effect': fx } };
    const svg = drawPreview(loadModel(pack(extra)));
    const findings = check(loadModel(pack(extra, svg)), { state: 'submitted', trust: 'untrusted', audio: false });
    assert.deepEqual(findings.filter((f) => f.severity === 'error'), []);
    assert.match(svg, /<title>Preview &lt;test&gt; &amp; co: layout preview<\/title>/);
  });
}

test('preview: a card is never too small to see, whatever number of rows is asked for', () => {
  for (const nav of ['side', 'top', 'bottom', 'hidden']) for (const shape of ['portrait', 'square', 'landscape', 'native'])
    for (const layout of [...[1, 3, 6].flatMap((n) => [true, false].map((hero) => ({ preset: 'shelf', parameters: { 'rows.visible': n, hero } }))), ...['third', 'half'].map((h) => ({ preset: 'hero', parameters: { 'hero.height': h, 'rows.visible': 4 } }))]) {
      const svg = drawPreview(loadModel(pack({ layout, options: { 'navigation.position': nav, 'card.shape': shape } })));
      const cards = [...svg.matchAll(/<rect [^>]*?height="([\d.]+)" rx="[\d.]+"\/>/g)].map((m) => Number(m[1])).filter((h) => h !== 24); // 24: the navigation's icons
      const what = `${nav} ${shape} ${JSON.stringify(layout.parameters)}`;
      assert.match(svg, /with (side|top|bottom|hidden) navigation, [1-9]\d* placeholder cards/, what);
      assert.ok(cards.every((h) => h >= 24), `${what}: ${Math.min(...cards)}`);
    }
});

test('generated Kotlin and C++ types are up to date with the spec', () => {
  for (const [rel, text] of generateTypes()) assert.equal(fs.readFileSync(path.join(ROOT, 'generated', rel), 'utf8'), text, `${rel}: run \`npm run icetheme -- types --out generated\``);
});
