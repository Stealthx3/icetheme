// SPDX-License-Identifier: MIT
// The web receiver's block plan (receiver standard R4; reviews of #3 and #7): the base block first (the pack's
// default with every fixed context applied), then variants from fewer differing contexts to more (ties in the
// pack's modifier order), then the user's overrides, then pins, which fix only the modifiers they name; every
// selector at least as specific as the base block's selector from the same scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { blockPlan, specificity, atLeast } from '../src/webplan.ts';
import { ROOT } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = read('spec/examples/app-profile.icerom.json');
const web = read('spec/examples/receiver.web.json');
const compiled = (rel: string) => compile(directorySource(path.join(ROOT, rel)), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
const glacier = compiled('packs/glacier');
const minimal = compiled('spec/samples/minimal');
const changed = (doc: any, fn: (d: any) => void) => { const d = structuredClone(doc); fn(d); d.hash = packHash(d); return d; };
const kinds = (blocks: ReturnType<typeof blockPlan>) => blocks.map((b) => `${b.kind}:${b.key}`);

function assertSpecificity(blocks: ReturnType<typeof blockPlan>) {
  const base = blocks[0];
  for (const b of blocks.slice(1)) b.selectors.forEach((sel, i) => {
    const root = base.selectors.find((_, j) => base.scopes[j] === b.scopes[i])!;
    assert.ok(atLeast(specificity(sel), specificity(root)), `${b.kind} ${b.key}: ${sel} ${specificity(sel)} < ${root} ${specificity(root)}`);
  });
}

test('a pack with a scheme: base, then one-context variants in modifier order, then two, then pins', () => {
  const blocks = blockPlan(glacier, profile, web);
  assert.deepEqual(kinds(blocks), ['base:default', 'variant:scheme=light', 'variant:preset=high-contrast', 'variant:scheme=light,preset=high-contrast', 'pin:default', 'pin:preset=high-contrast']);
  assert.deepEqual(blocks[2].media, [['(prefers-contrast: more)', '(forced-colors: active)']]);
  assert.ok(blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--light'), 'the base block covers every listed scheme');
  assert.ok(blocks[1].selectors.includes(':root[data-ice-pack].r-v2.r-v2-light'));
  // the pin fixes the scheme only: under high contrast the sign-in screen gets the high-contrast dark values
  assert.deepEqual(blocks[5].media, [['(prefers-contrast: more)', '(forced-colors: active)']]);
  assert.ok(blocks[4].selectors.every((s) => s.endsWith(' .r-v2-auth')));
  assertSpecificity(blocks);
});

test('a pack without a scheme: only the base block, its {scheme} expanded to every listed value', () => {
  const blocks = blockPlan(minimal, profile, web);
  assert.deepEqual(blocks.map((b) => b.kind), ['base', 'pin']);
  assert.ok(['dark', 'light'].every((s) => blocks[0].selectors.includes(`:root[data-ice-pack] .v-theme--${s}`)));
  assertSpecificity(blocks);
});

test('review of #7: a fixed context becomes the base; the app\'s other scheme is never written', () => {
  const fixedLight = { ...profile, contexts: { ...profile.contexts, scheme: { source: 'fixed', value: 'light' } } };
  const blocks = blockPlan(glacier, fixedLight, web);
  assert.equal(blocks[0].key, 'scheme=light', 'Glacier is drawn light, as the report says');
  assert.ok(!blocks.some((b) => b.kind === 'variant' && !b.key.includes('scheme=light')));
  assert.ok(blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--light') && !blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--dark'));
  assertSpecificity(blocks);
});

test('review of #7: reduced motion is written (R6), through the condition the receiver sets itself', () => {
  const moving = changed(glacier, (d) => { d.modifiers.motion = { contexts: ['full', 'reduced'], default: 'full' }; d.variants['motion=reduced'] = d.variants.default; });
  const blocks = blockPlan(moving, profile, web);
  const reduced = blocks.find((b) => b.key === 'motion=reduced')!;
  assert.ok(reduced, 'motion=reduced has a block');
  assert.ok(reduced.selectors.includes(':root[data-ice-pack].r-v2[data-ice-motion="reduced"]'));
  assert.ok(!reduced.selectors.some((s) => s.includes('v-theme')), 'the Vuetify scope follows scheme and preset only');
  assertSpecificity(blocks);
});

test('review of #7: a preset chosen on a pack preferences page is written, through the receiver\'s condition', () => {
  const pages = { ...profile, contexts: { scheme: profile.contexts.scheme, preset: { source: 'preference' } }, capabilities: { ...profile.capabilities, 'preference-pages': 1 } };
  const hc = blockPlan(glacier, pages, web).find((b) => b.key === 'preset=high-contrast')!;
  assert.ok(hc.selectors.includes(':root[data-ice-pack].r-v2[data-ice-preset="high-contrast"]'));
  assert.deepEqual(hc.media, []);
});

test('review of #7: the user\'s overrides come after every variant and before the pins', () => {
  const blocks = blockPlan(glacier, profile, web, ['--r-color-brand-primary']);
  const k = blocks.map((b) => b.kind);
  assert.ok(k.indexOf('user') > k.lastIndexOf('variant') && k.indexOf('user') < k.indexOf('pin'));
  assert.deepEqual(blocks[k.indexOf('user')].targets, ['--r-color-brand-primary']);
});

test('a receiver that reads no platform setting writes no platform-selected variant', () => {
  assert.ok(!blockPlan(glacier, profile, { ...web, platformSettings: {} }).some((b) => b.key.includes('preset=high-contrast') && b.kind === 'variant'));
});

test('specificity counts ids, classes, attributes, pseudo-classes and types', () => {
  assert.deepEqual(specificity(':root[data-ice-pack].r-v2.r-v2-dark'), [0, 4, 0]);
  assert.deepEqual(specificity(':root[data-ice-pack] .v-theme--dark'), [0, 3, 0]);
  assert.deepEqual(specificity('html #a > p.b'), [1, 1, 2]);
});
