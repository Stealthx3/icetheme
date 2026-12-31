// SPDX-License-Identifier: MIT
// What the outside review of the conformance suite found open in the spec, settled before 0.2 is frozen: variants found
// by their contexts whatever the order, names that must lead somewhere, one pattern for each kind of name, colours
// drawn from their components, and the 0.2 stamp and schema addresses.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sample } from './helpers.ts';
import { compile } from '../src/compile.ts';
import { directorySource } from '../src/source.ts';
import { verifyCompiled, fitReport, variantsWhen } from '../src/fit.ts';
import { variantFor, modifiersOf } from '../src/compiled.ts';
import { blockPlan, documentValues } from '../src/webplan.ts';
import { packHash } from '../src/hash.ts';
import { ROOT, SPEC_VERSION, ajv, policy, validate } from '../src/spec.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const compiled = (rel: string) => compile(directorySource(path.join(ROOT, rel)), { state: 'draft', trust: 'trusted', audio: false }).compiled as any;
const full = compiled('spec/samples/full'), profile = read('spec/examples/app-profile.icerom.json'), web = read('spec/examples/receiver.web.json');
const refused = (fn: (d: any) => void, doc = full) => { const d = structuredClone(doc); fn(d); d.hash = packHash(d); return verifyCompiled(d).map((p) => `${p.rule}: ${p.message}`).join('\n'); };
/** The document as a reader that keeps members in another order would hold it. */
const reordered = (doc: any) => ({ ...structuredClone(doc), modifiers: Object.fromEntries(Object.entries(doc.modifiers).reverse()) });

test('the member order of `modifiers` changes nothing: not the hash, the variant, the blocks or the report', () => {
  const names = Object.keys(full.modifiers), other = reordered(full);
  assert.ok(names.length > 1);
  assert.notDeepEqual(Object.keys(other.modifiers), names);
  assert.equal(packHash(other), full.hash, 'the hash is the same, so it can\'t protect the order');
  assert.deepEqual(verifyCompiled(other), []);
  assert.deepEqual(modifiersOf(other).map(([m]) => m), modifiersOf(full).map(([m]) => m));
  const both = { scheme: 'light', preset: 'high-contrast' };
  assert.equal(variantFor(other, both), 'scheme=light,preset=high-contrast');
  assert.deepEqual(blockPlan(other, profile, web, ['--x']), blockPlan(full, profile, web, ['--x']));
  assert.deepEqual(documentValues(other, profile, both), documentValues(full, profile, both));
  assert.notDeepEqual(documentValues(full, profile, both), documentValues(full, profile), 'light is not drawn as the default');
  assert.deepEqual(variantsWhen(other, profile, web), variantsWhen(full, profile, web));
  assert.deepEqual(fitReport(other, web, { profile, trust: 'trusted' }), fitReport(full, web, { profile, trust: 'trusted' }));
});

test('a variant is found by its set of pairs, and the longest key gives the order that decides ties', () => {
  // the same pack with every key turned round: another order, the same variants
  const turned = structuredClone(full), turn = (k: string) => k.split(',').reverse().join(',');
  turned.variants = Object.fromEntries(Object.entries(full.variants).map(([k, v]) => [turn(k), v]));
  turned.overlays = Object.fromEntries(Object.entries<any>(full.overlays).map(([r, o]) => [r, Object.fromEntries(Object.entries(o).map(([k, v]) => [turn(k), v]))]));
  assert.deepEqual(verifyCompiled({ ...turned, hash: packHash(turned) }), []);
  assert.equal(variantFor(turned, { scheme: 'light', preset: 'high-contrast' }), 'preset=high-contrast,scheme=light');
  assert.deepEqual(modifiersOf(turned).map(([m]) => m), [...modifiersOf(full).map(([m]) => m)].reverse());
  assert.equal(variantFor(full, {}), 'default');
  assert.equal(variantFor(full, { scheme: 'sepia', nothing: 'x' }), 'default', 'a context the pack doesn\'t have is the default');
});

test('R2 refuses a pack without a variant for every combination, and one whose keys disagree', () => {
  assert.equal(refused(() => {}), '');
  assert.match(refused((d) => { delete d.variants['scheme=light,preset=high-contrast']; }), /^schema: .*variants for the \d+ combinations/);
  assert.match(refused((d) => { d.variants['scheme=sepia'] = d.variants['scheme=light']; delete d.variants['scheme=light']; delete d.overlays; d.overlays = {}; }), /no variant for .*scheme=light/);
  assert.match(refused((d) => { d.variants['preset=high-contrast,scheme=light'] = d.variants.default; }), /variants for the/);
  assert.match(refused((d) => { d.modifiers = { a: { contexts: ['x', 'y'], default: 'x' }, b: { contexts: ['x', 'y', 'z'], default: 'x' } }; d.overlays = {}; d.variants = Object.fromEntries(['default', 'a=y', 'b=y', 'b=z', 'a=y,b=y', 'b=z,a=y'].map((k) => [k, d.variants.default])); }), /in another order than the longest key/);
  assert.match(refused((d) => { d.modifiers.scheme.default = 'sepia'; }), /modifier scheme: its default sepia is not one of its contexts/);
  assert.match(refused((d) => { d.overlays.web = { 'scheme=sepia': {} }; }), /overlays\.web: scheme=sepia is not a variant/);
  // a small file that promises billions of combinations is refused without walking them
  const many = Object.fromEntries(Array.from({ length: 40 }, (_, i) => [`m${i}`, { contexts: ['x', 'y'], default: 'x' }]));
  const start = performance.now();
  assert.match(refused((d) => { d.modifiers = many; }), /combinations/);
  assert.ok(performance.now() - start < 2000);
});

test('R2 refuses an animation, effect or action that names something the pack doesn\'t have', () => {
  const still = [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], px = (value: number) => ({ value, unit: 'px' });
  const animation = (reduced: string, keyframes: any[] = still) => ({ duration: 100, delay: 0, timingFunction: [0, 0, 1, 1], keyframes, cost: 'light', reduced });
  const effect = (fallback: string) => ({ use: 'glass', intensity: 1, fallback });
  const said = (animations: any, effects: any = {}, actions: any[] = []) => refused((d) => { d.animations = animations; d.effects = effects; d.actions = actions; });
  assert.equal(said({ a: animation('b'), b: animation('none') }, { x: effect('y'), y: effect('b') }), '');
  assert.match(said({ a: animation('gone') }), /^schema: .*animation a: its reduced alternative gone is not one/);
  assert.match(said({ a: animation('toString') }), /toString|must match pattern/);
  for (const [k, v] of Object.entries({ translateX: px(4), translateY: px(-1), scale: 1.1, rotate: 5 })) assert.match(said({ a: animation('b'), b: animation('none', [{ offset: 0, [k]: v }, { offset: 1 }]) }), /reduced alternative b moves/, k);
  assert.equal(said({ a: animation('b'), b: animation('none', [{ offset: 0, translateX: px(0), scale: 1, rotate: 0 }, { offset: 1, opacity: 1 }]) }), '', 'at rest is not moving');
  assert.match(said({}, { x: effect('gone') }), /effect x: its fallback gone is not one/);
  assert.match(said({}, { x: effect('y'), y: effect('x') }), /effect x: its fallbacks go round in a circle/);
  assert.match(said({}, { x: effect('x') }), /circle/);
  const play = (id: string) => [{ id: 'hello', on: { trigger: 'screen.open' }, steps: [{ 'play-animation': { animation: `{${id}}`, target: 'header' } }] }];
  assert.equal(said({ a: animation('none') }, {}, play('a.$root')), '');
  assert.match(said({ a: animation('none') }, {}, play('gone')), /action hello: \{gone\} is not one of the pack's animations/);
});

test('the compiler never writes a pack that R2 refuses: a moving alternative stops even a draft', () => {
  const an = (reduced: string, keyframes: any[]) => ({ $type: 'transition', $value: { duration: { value: 100, unit: 'ms' }, delay: { value: 0, unit: 'ms' }, timingFunction: [0, 0, 1, 1] }, $extensions: { 'org.icesuite.animation': { keyframes, cost: 'light', reduced } } });
  const move = [{ offset: 0, translateX: { value: 9, unit: 'px' } }, { offset: 1, opacity: 1 }];
  const r = sample(() => {}, {}, (t) => { t.anim = { a: an('{anim.b}', move), b: an('none', move) }; }).compileWith({ ...policy.receiver });
  assert.equal(r.ok, false);
  assert.match(r.findings.map((f) => f.message).join('\n'), /the compiled pack would be refused: animation anim\.a: its reduced alternative anim\.b moves/);
});

test('one pattern for each kind of name, with digits, in every schema', () => {
  // no schema but names.schema.json spells out a pattern for an app's own names; the resolver's lists the shared modifiers
  for (const f of fs.readdirSync(path.join(ROOT, 'spec/schema')).filter((x) => x.endsWith('.json') && x !== 'names.schema.json')) {
    for (const m of fs.readFileSync(path.join(ROOT, 'spec/schema', f), 'utf8').matchAll(/app\\\\\.\[[^"]*/g)) assert.match(m[0], /^app\\\\\.\[a-z0-9-\]\+\\\\\./, `${f}: ${m[0]}`);
  }
  const file = full.sounds ? Object.values<any>(full.sounds)[0] : null;
  assert.ok(file);
  assert.equal(refused((d) => {
    d.sounds['app.icebox2.sound.open2'] = file; d.haptics = { 'app.icebox2.sound.open2': 'tick' };
    d.slots['app.icebox2.art.v2'] = d.preview.layout;
    d.options['app.icebox2.view2'] = 'a'; d.layout.byApp = { icebox2: { preset: 'app.icebox2.layout.grid2' } };
    d.variants.default['app.icebox2.color.a1'] = d.variants.default['color.text'];
    const mod = 'app.icebox2.view2';
    d.modifiers[mod] = { contexts: ['a', 'b2'], default: 'a' };
    for (const [k, v] of Object.entries(d.variants)) d.variants[k === 'default' ? `${mod}=b2` : `${k},${mod}=b2`] = v;
  }), '');
  const p = { format: 'icetheme-app-profile', spec: SPEC_VERSION, app: 'icebox2', version: '0', receiver: 'compose', capabilities: { color: 1 }, roles: {}, appTokens: [{ path: 'app.icebox2.color.a1', type: 'color', targets: ['a.b'] }],
    slots: ['app.icebox2.art.v2'], soundEvents: ['app.icebox2.sound.open2'], options: { 'app.icebox2.view2': ['a'] }, layoutPresets: [{ id: 'app.icebox2.layout.grid2' }], contexts: { 'app.icebox2.view2': { source: 'app' } } };
  assert.deepEqual(validate('app-profile.schema.json', p), []);
  const resolver = { version: '2025.10', modifiers: { 'app.icebox2.view2': { contexts: { a: [{ $ref: 'x.tokens.json' }] } } }, resolutionOrder: [{ $ref: '#/modifiers/app.icebox2.view2' }] };
  assert.deepEqual(validate('resolver.schema.json', resolver), []);
  for (const bad of ['app.icerom', 'app..x.sound.y', 'app.icerom.sound.a..b', 'Tick', 'a\n']) assert.match(refused((d) => { d.sounds = { [bad]: file }; }), /^schema/, JSON.stringify(bad));
});

test('an app the vocabulary lacks: the compiler says so, a receiver doesn\'t refuse it', () => {
  const s = sample((m) => { m.layout = { preset: 'grid', byApp: { icebox2: { preset: 'grid' } } }; });
  assert.match(s.check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n'), /layout\.byApp: icebox2 is not one of the vocabulary's apps/);
  assert.equal(refused((d) => { d.layout = { preset: 'grid', byApp: { icebox2: { preset: 'grid' } } }; }), '');
});

test('the components of a colour are drawn, never its hex', () => {
  const d = structuredClone(full), value = { colorSpace: 'srgb', components: [1, 0, 0], hex: '#0000ff' };
  for (const v of Object.values<any>(d.variants)) v['color.background'] = { type: 'color', value };
  d.overlays = {};
  assert.deepEqual(documentValues(d, profile), { 'meta:theme-color': '#ff0000' });
});

test('0.2 has its own stamp and schema addresses; drafts and 0.1 still load', () => {
  assert.equal(SPEC_VERSION, '0.2.0');
  for (const f of fs.readdirSync(path.join(ROOT, 'spec/schema')).filter((x) => x.endsWith('.json'))) assert.equal(read(`spec/schema/${f}`).$id, `https://icetheme.invalid/schema/0.2/${f}`);
  for (const f of fs.readdirSync(path.join(ROOT, 'spec/schema/frozen'))) assert.ok(ajv.getSchema(`https://icetheme.invalid/schema/0.1/frozen/${f}`), f);
  const glacier = compiled('packs/glacier');
  assert.equal(glacier.spec, '0.2.0');
  assert.equal(refused((d) => { d.spec = '0.2.0-draft'; }, glacier), '');
  assert.equal(full.spec, '0.1.0-draft');
  assert.match(refused((d) => { d.spec = '0.2'; }, glacier), /\/spec must match pattern/);
});
