// SPDX-License-Identifier: MIT
// The review of handover H1 (icetheme#15), one test per finding, each failing without its fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { verifyCompiled } from '../src/fit.ts';
import { ROOT } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';
import { sample } from './helpers.ts';
import { validateProfile } from '../src/profile.ts';
import { pinCases, planOf } from './pin-cases.ts';
import { element, drawn } from './css-match.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const errorsOf = (s: ReturnType<typeof sample>) => s.check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n');
const refused = (doc: any, fn: (d: any) => void) => { const d = structuredClone(doc); fn(d); d.hash = packHash(d); return verifyCompiled(d).map((p) => `${p.rule}: ${p.message}`).join('\n'); };
const px = (value: number) => ({ value, unit: 'px' });
const length = (value: number, relative?: any) => ({ $type: 'dimension', $value: px(value), ...(relative ? { $extensions: { 'org.icesuite.relative': relative } } : {}) });

/** Glacier, whose tokens differ by receiver, with one token added to a receiver's file, and another default receiver. */
function byReceiver(file: 'web' | 'compose', name: string, token: any, dflt = 'web') {
  const at = `tokens/receiver.${file}.tokens.json`, r = fs.readdirSync(path.join(ROOT, 'packs/glacier')).find((f) => f.endsWith('.resolver.json'))!;
  const resolver = read(`packs/glacier/${r}`), tokens = read(`packs/glacier/${at}`);
  resolver.modifiers.receiver.default = dflt;
  const [group, ...rest] = name.split('.');
  tokens[group] = { ...tokens[group], [rest.join('.')]: token };
  return sample(() => {}, { [r]: JSON.stringify(resolver), [at]: JSON.stringify(tokens) }, undefined, 'packs/glacier');
}

test('1: a relative length only in a receiver\'s overlay, or an effect parameter that names a token, makes the pack 0.2', () => {
  // the web and qml share Glacier's web tokens, so compose as the default leaves the length in the overlay alone
  const { compiled } = byReceiver('web', 'radius.medium', length(8, { value: 50, unit: '%' }), 'compose').compile();
  assert.ok(Object.values<any>(compiled.variants).every((v) => !v['radius.medium'].relative), 'not in the variants');
  assert.ok(compiled.overlays.web.default['radius.medium'].relative);
  assert.equal(compiled.spec, '0.2.0-draft');
  const effect = (parameters: any) => sample(() => {}, {}, (t) => { t.fx = { glow: { $type: 'number', $value: 1, $extensions: { 'org.icesuite.effect': { use: 'glass', fallback: 'none', parameters } } } }; }).compile().compiled.spec;
  assert.equal(effect({ blur: 24, on: true }), '0.1.0-draft');
  assert.equal(effect({ edge: '{color.accent}' }), '0.2.0-draft');
});

test('2: a pin wins on a scope\'s element however the two selectors interleave, on the root, and over an earlier pin', () => {
  assert.ok(pinCases.length >= 17);
  for (const c of pinCases) assert.equal(drawn(planOf(c), c.page.map(element))?.key, c.draws, c.name);
  // one selector, not a list, and one that means the same alone and inside :is()
  const example = read('spec/examples/app-profile.icerom.json');
  const problems = (selector: string) => validateProfile({ ...example, pins: [{ ...example.pins[0], selector }] }).map((p) => p.message).join('\n');
  assert.equal(problems('main > .r-v2-auth'), '');
  assert.match(problems('.a, .b'), /must match pattern/);
  for (const bad of ['> .a', '.a >', '.a > + .b']) assert.match(problems(bad), /nothing on one side/, bad);
});

test('3: the user\'s choice wins inside a pin, and the pin keeps everything else', () => {
  for (const c of pinCases) {
    const plan = planOf(c, ['--accent']), on = (t: string) => drawn(plan.filter((b) => !b.targets || b.targets.includes(t)), c.page.map(element));
    assert.equal(on('--accent')?.kind, 'user', c.name);
    assert.equal(on('--other')?.key, c.draws, c.name);
  }
});

test('4: a percentage only where CSS takes one, and no negative radius or focus width', () => {
  const role = (group: string, name: string, token: any) => sample(() => {}, {}, (t) => { (t[group] ??= {})[name] = token; });
  const focus = (token: any) => sample(() => {}, {}, (t) => { t.size = { ...t.size, focus: { ...t.size?.focus, width: token } }; });
  const half = { value: 50, unit: '%' };
  assert.equal(errorsOf(role('radius', 'medium', length(8, half))), '');
  assert.equal(errorsOf(focus(length(2, { value: 0.1, unit: 'em' }))), '');
  assert.match(errorsOf(focus(length(2, half))), /size\.focus\.width: a relative length in % works only on radius/);
  assert.match(errorsOf(role('gap', 'wide', length(2, half))), /gap\.wide: a relative length in %/);
  // through a reference too
  assert.match(errorsOf(sample(() => {}, {}, (t) => { (t.radius ??= {}).medium = length(8, half); t.size = { focus: { width: { $type: 'dimension', $value: '{radius.medium}' } } }; })), /size\.focus\.width: a relative length in %/);
  for (const bad of [length(-1), length(2, { value: -1, unit: 'em' })]) {
    assert.match(errorsOf(focus(bad)), /can't be negative/);
    assert.match(errorsOf(role('radius', 'medium', bad)), /can't be negative/);
  }
  const doc = sample(() => {}).compile().compiled;
  const set = (p: string, t: any) => refused(doc, (d) => { d.variants.default[p] = { type: 'dimension', ...t }; });
  assert.equal(set('radius.medium', { value: px(8), relative: half }), '');
  assert.equal(set('app.icerom.x', { value: px(-8), relative: half }), '');
  assert.equal(set('size.focus.width', { value: px(2), relative: { value: 1, unit: 'em' } }), '');
  for (const [p, t] of [['size.focus.width', { value: px(2), relative: half }], ['gap.wide', { value: px(2), relative: half }], ['size.focus.width', { value: px(-2) }], ['radius.x', { value: px(1), relative: { value: -1, unit: '%' } }]] as const) assert.match(set(p, t), /^schema/, p);
});

test('15: a relative length only in a compose or qml context is a warning, since nobody draws it', () => {
  const found = (s: ReturnType<typeof sample>) => s.check().filter((f) => f.rule === 'relative-length');
  const only = found(byReceiver('compose', 'radius.medium', length(8, { value: 1, unit: 'em' })));
  assert.ok(only.length && only.every((f) => f.severity === 'warning' && /radius\.medium: .* only in the compose context/.test(f.message)), JSON.stringify(only));
  assert.deepEqual(found(byReceiver('web', 'radius.medium', length(8, { value: 1, unit: 'em' }))), []);
});
