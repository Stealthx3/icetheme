// SPDX-License-Identifier: MIT
// The web receiver's block plan (receiver standard R4, review 2 addition a): the default block first, then
// variants from fewer non-default contexts to more (ties in the pack's modifier order), then pins; every
// variant selector at least as specific as the default block's selector from the same scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { blockPlan, specificity, atLeast } from '../src/webplan.ts';
import { ROOT } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';

const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/app-profile.icerom.json'), 'utf8'));
const compiled = (rel: string) => compile(directorySource(path.join(ROOT, rel)), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
const glacier = compiled('packs/glacier');
const minimal = compiled('spec/samples/minimal');

function assertSpecificity(blocks: ReturnType<typeof blockPlan>) {
  const def = blocks[0];
  for (const b of blocks.slice(1)) b.selectors.forEach((sel, i) => {
    const base = def.selectors.find((_, j) => def.scopes[j] === b.scopes[i])!;
    assert.ok(atLeast(specificity(sel), specificity(base)), `${b.key}: ${sel} ${specificity(sel)} < ${base} ${specificity(base)}`);
  });
}

test('a pack with a scheme: default, then one-context variants in modifier order, then two, then pins', () => {
  const blocks = blockPlan(glacier, profile);
  assert.deepEqual(blocks.map((b) => `${b.kind}:${b.key}`), ['default:default', 'variant:scheme=light', 'variant:preset=high-contrast', 'variant:scheme=light,preset=high-contrast', 'pin:default']);
  assert.deepEqual(blocks[2].media, [['(prefers-contrast: more)', '(forced-colors: active)']]);
  assert.ok(blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--light'), 'the default block covers every listed scheme');
  assert.ok(blocks[1].selectors.includes(':root[data-ice-pack].r-v2.r-v2-light'));
  assert.deepEqual(blocks[4].targets, profile.pins[0].targets);
  assertSpecificity(blocks);
});

test('a pack without a scheme: only the default block, its {scheme} expanded to every listed value', () => {
  const blocks = blockPlan(minimal, profile);
  assert.deepEqual(blocks.map((b) => b.kind), ['default', 'pin']);
  assert.ok(['dark', 'light'].every((s) => blocks[0].selectors.includes(`:root[data-ice-pack] .v-theme--${s}`)));
  assertSpecificity(blocks);
});

test('a scope that follows some modifiers is left out of variants that vary another', () => {
  const withInput = structuredClone(glacier);
  withInput.modifiers.input = { contexts: ['pointer', 'gamepad'], default: 'pointer' };
  withInput.variants['input=gamepad'] = withInput.variants.default;
  withInput.hash = packHash(withInput);
  const pad = blockPlan(withInput, profile).find((b) => b.key === 'input=gamepad')!;
  assert.ok(pad.selectors.every((s) => !s.includes('v-theme')), 'the Vuetify scope follows scheme and preset only');
  assert.ok(pad.selectors.includes(':root[data-ice-pack].r-v2[data-input="pad"]'));
  assertSpecificity(blockPlan(withInput, profile));
});

test('specificity counts ids, classes, attributes, pseudo-classes and types', () => {
  assert.deepEqual(specificity(':root[data-ice-pack].r-v2.r-v2-dark'), [0, 4, 0]);
  assert.deepEqual(specificity(':root[data-ice-pack] .v-theme--dark'), [0, 3, 0]);
  assert.deepEqual(specificity('html #a > p.b'), [1, 1, 2]);
});
