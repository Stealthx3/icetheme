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
import { fitGotWorse, verifyCompiled, fitReport, variantsWhen } from '../src/fit.ts';
import { variantFor, modifiersOf, referenceProblems, standInFor } from '../src/compiled.ts';
import { strictJson } from '../src/json.ts';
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
  assert.ok(performance.now() - start < 20000);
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
    for (const m of fs.readFileSync(path.join(ROOT, 'spec/schema', f), 'utf8').matchAll(/app\\\\\.\[[^"]*/g)) assert.match(m[0], /^app\\\\\.\[a-z0-9\]\(\[a-z0-9-\]\*\[a-z0-9\]\)\?\\\\\./, `${f}: ${m[0]}`);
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
  assert.match(s.check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n'), /layout\.byApp: icebox2 is not one of the apps in spec\/apps\.json/);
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

const px = (value: number) => ({ value, unit: 'px' });
const animation = (reduced: string, moving = false) => ({ duration: 100, delay: 0, timingFunction: [0, 0, 1, 1], keyframes: [{ offset: 0, ...(moving ? { translateX: px(9) } : { opacity: 0 }) }, { offset: 1 }], cost: 'light', reduced });
const effect = (use: string, fallback: string, more = {}) => ({ use, intensity: 1, fallback, ...more });

test('a small hostile pack is refused in little time: its caps come before anything that follows references', () => {
  const many = (n: number, f: (i: number) => any) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i}`, f(i)]));
  const stamped = compiled('packs/glacier');
  const hostile: Record<string, (d: any) => void> = {
    modifiers: (d) => { d.modifiers = many(50000, () => ({ contexts: ['a'], default: 'a' })); d.variants = { default: d.variants.default }; d.overlays = {}; },
    contexts: (d) => { d.modifiers = { a: { contexts: Array.from({ length: 300000 }, (_, i) => `c${i}`), default: 'c0' } }; },
    animations: (d) => { d.animations = many(20000, (i) => animation(`x${i + 1}`)); },
    effects: (d) => { d.effects = many(60000, (i) => effect('glass', `x${i + 1}`)); },
    'roles given': (d) => { d.coverage.given.web = Array.from({ length: 300000 }, (_, i) => `r${i}`); },
    variants: (d) => { d.variants = Object.fromEntries(Array.from({ length: 1000 }, (_, i) => [`a=c${i}`, {}])); },
  };
  for (const [what, fn] of Object.entries(hostile)) {
    const d = structuredClone(stamped); fn(d);
    d.hash = packHash(d);
    assert.ok(Buffer.byteLength(JSON.stringify(d)) < policy.receiver.maxCompiledBytes * 1.5, what);
    const start = performance.now(), problems = verifyCompiled(d);
    assert.ok(problems.length && problems.every((p) => p.rule === 'schema'), `${what}: ${JSON.stringify(problems).slice(0, 200)}`);
    assert.ok(performance.now() - start < 20000, `${what} took ${Math.round(performance.now() - start)} ms`);
  }
});

test('a pack at its caps is checked in little time, and the walk itself doesn\'t grow with the square of a chain', () => {
  const chain = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i}`, effect('glass', i + 1 < n ? `x${i + 1}` : 'none')]));
  const at = (ctx: Record<string, any>) => ({ modifiers: {}, variants: { default: {} }, overlays: {}, ...ctx });
  const start = performance.now();
  assert.deepEqual(referenceProblems(at({ effects: chain(60000) })), []);
  assert.deepEqual(referenceProblems(at({ modifiers: Object.fromEntries(Array.from({ length: 2000 }, (_, i) => [`m${i}`, { contexts: ['a'], default: 'a' }])) })), []);
  assert.ok(performance.now() - start < 20000);
  assert.equal(refused((d) => { d.effects = chain(1024); d.animations = Object.fromEntries(Array.from({ length: 1024 }, (_, i) => [`a${i}`, animation('none')])); d.actions = []; }), '');
  assert.match(refused((d) => { d.effects = chain(1025); }), /effects must NOT have more than 1024/);
  assert.match(refused((d) => { d.animations = Object.fromEntries(Array.from({ length: 1025 }, (_, i) => [`a${i}`, animation('none')])); }), /animations must NOT have more than 1024/);
  // each circle is found once, however many effects lead into it
  const circle = referenceProblems(at({ effects: { a: effect('glass', 'b'), b: effect('glass', 'c'), c: effect('glass', 'b'), d: effect('glass', 'd'), e: effect('glass', 'a') } }));
  assert.equal(circle.length, 2);
  assert.match(circle.join('\n'), /effect b: .*circle\neffect d: .*circle/);
});

test('an effect\'s fallbacks are followed to the first the receiver can draw, and under reduced motion past every effect', () => {
  const doc = { variants: { default: { 'color.text': {} } }, overlays: {}, animations: { rise: animation('fade', true), fade: animation('none'), still: animation('none', true) },
    effects: { a: effect('glass', 'b'), b: effect('crt', 'c'), c: effect('shimmer', 'rise'), d: effect('glass', 'none'), e: effect('glass', 'still'), f: effect('glass', 'g'), g: effect('crt', 'rise', { parameters: { tint: 'color.gone' } }), h: effect('glass', 'rise', { parameters: { tint: 'color.gone' } }), i: effect('glass', 'rise', { parameters: { tint: 'constructor' } }) } };
  const plays = (id: string, can: string[], reduced = false) => standInFor(doc, id, 'web', (e) => can.includes(e.use), { reduced });
  assert.deepEqual(plays('a', ['glass', 'crt']), { effect: 'a' });
  assert.deepEqual(plays('a', ['shimmer']), { effect: 'c' });
  assert.deepEqual(plays('a', []), { animation: 'rise' }, 'an animation that moves is played as it is');
  assert.equal(plays('d', []), null);
  assert.deepEqual(plays('a', ['glass', 'crt', 'shimmer'], true), { animation: 'fade' }, 'no effect plays under reduced motion, and of the animation its alternative does');
  assert.equal(plays('e', ['glass'], true), null, 'an alternative of `none` plays nothing');
  assert.equal(plays('f', ['crt']), null, 'an effect that lacks a token plays nothing, reached through a fallback too');
  // R4 ends the walk under reduced motion too, though the fallback has an alternative
  assert.equal(plays('h', ['glass'], true), null);
  assert.equal(plays('h', []), null);
  assert.equal(plays('i', ['glass']), null, 'no variant has a token called `constructor`');
  // the pack above is one R2 accepts, and the fit report names what is drawn
  const d = structuredClone(full); Object.assign(d, { animations: doc.animations, effects: { a: doc.effects.a, b: doc.effects.b, c: doc.effects.c, d: doc.effects.d }, actions: [] }); d.hash = packHash(d);
  assert.deepEqual(verifyCompiled(d), []);
  const item = (id: string, effects: string[]) => fitReport(d, { ...web, effects, capabilities: { ...web.capabilities, effects: 1 } }, { trust: 'trusted' }).items.find((i: any) => i.kind === 'effect' && i.id === id);
  assert.equal(item('a', ['shimmer'])!.how, 'fallback c');
  assert.equal(item('a', [])!.how, 'fallback rise');
  assert.equal(item('d', [])!.status, 'declined');
});

test('in low-power mode heavy effects are passed over, and a heavy animation gives way to its alternative', () => {
  const heavy = { cost: 'heavy' }, doc = { variants: { default: {} }, animations: { rise: { ...animation('fade', true), ...heavy }, fade: animation('none'), blur: { ...animation('none'), ...heavy } },
    effects: { a: effect('glass', 'b', heavy), b: effect('glass', 'fade'), c: effect('glass', 'rise', heavy), d: effect('glass', 'fade', heavy), e: effect('glass', 'blur', heavy), f: effect('glass', 'rise', { ...heavy, parameters: { tint: 'color.gone' } }) } };
  const plays = (id: string, options = {}) => standInFor(doc, id, 'web', () => true, options);
  assert.deepEqual(plays('a'), { effect: 'a' });
  assert.deepEqual(plays('a', { low: true }), { effect: 'b' }, 'an effect without `cost` is light');
  assert.deepEqual(plays('c', { low: true }), { animation: 'fade' }, 'the heavy animation plays its alternative');
  assert.deepEqual(plays('d', { low: true }), { animation: 'fade' }, 'a light one is played as it is');
  assert.equal(plays('e', { low: true }), null);
  assert.equal(plays('f', { low: true }), null, 'a missing token ends the walk here too');
  assert.deepEqual(plays('b', { low: true, reduced: true }), null, 'reduced motion still rules every effect out, and `fade` has no alternative');
});

test('an effect the receiver may not draw gives way to its fallback, and the report keeps the rule', () => {
  const d = structuredClone(full);
  Object.assign(d, { animations: { rise: animation('fade', true), fade: animation('none') }, effects: { a: effect('glass', 'b'), b: effect('glass', 'rise'), c: effect('glass', 'none'), d: effect('glass', 'rise', { parameters: { tint: 'color.gone' } }) }, actions: [] }); d.hash = packHash(d);
  assert.deepEqual(verifyCompiled(d), []);
  const report = (trust: 'trusted' | 'untrusted', capabilities: any) => fitReport(d, { ...web, effects: ['glass'], capabilities }, { trust });
  const items = (r: any) => r.items.filter((i: any) => i.kind === 'effect').map((i: any) => [i.id, i.status, i.how, i.rule]);
  const all = { ...web.capabilities, effects: 1, animations: 1 }, without = (f: string) => { const { [f]: _, ...rest } = all as any; return rest; };
  const untrusted = report('untrusted', all);
  assert.deepEqual(validate('fit-report.schema.json', untrusted), []);
  assert.deepEqual(items(untrusted), [['a', 'declined', undefined, 'consent'], ['b', 'declined', undefined, 'consent'], ['c', 'declined', undefined, 'trust'], ['d', 'declined', undefined, 'trust']], 'the fallback waits for a yes (R7)');
  assert.match(untrusted.items.find((i: any) => i.id === 'a').why, /its fallback rise is left out for everyone who hasn't said yes to `animations`$/);
  assert.deepEqual(fitGotWorse(report('trusted', without('effects')), untrusted)?.filter((x: string) => /effect [ab]:/.test(x)), [], 'waiting is never worse');
  assert.deepEqual(items(report('trusted', without('effects'))), [['a', 'adapted', 'fallback rise', undefined], ['b', 'adapted', 'fallback rise', undefined], ['c', 'declined', undefined, undefined], ['d', 'declined', undefined, undefined]]);
  assert.deepEqual(items(report('trusted', all)).map((i: any) => i[1]), ['applied', 'applied', 'applied', 'declined']);
  const { effects: _e, animations: _a, ...neither } = all as any;
  assert.deepEqual(items(report('trusted', neither)).map((i: any) => i[1]), ['declined', 'declined', 'declined', 'declined'], 'an animation it can\'t play is nothing');
});

test('nothing in a pack is called `none`, and the report on the longest chain is quick', () => {
  for (const kind of ['animations', 'effects']) assert.match(refused((d) => { d.animations = {}; d.effects = {}; d.actions = []; d[kind] = { none: kind === 'effects' ? effect('glass', 'none') : animation('none') }; }), /^schema/, kind);
  const d = structuredClone(full), n = 1024;
  const parameters = Object.fromEntries(Array.from({ length: 16 }, (_, i) => [`p${i}`, 'color.text']));
  d.modifiers = { m: { contexts: Array.from({ length: 64 }, (_, i) => `c${i}`), default: 'c0' } }; d.overlays = {}; d.animations = {}; d.actions = []; d.preferences = [];
  d.variants = Object.fromEntries(d.modifiers.m.contexts.map((c: string, i: number) => [i ? `m=${c}` : 'default', { 'color.text': d.variants.default['color.text'] }]));
  d.effects = Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i}`, effect('crt', i + 1 < n ? `x${i + 1}` : 'none', { parameters })]));
  d.hash = packHash(d);
  assert.deepEqual(verifyCompiled(d), []);
  const from = Date.now(), r = fitReport(d, { ...web, effects: [], capabilities: { ...web.capabilities, effects: 1 } }, { trust: 'trusted' });
  assert.equal(r.items.filter((i: any) => i.kind === 'effect' && i.status === 'declined').length, n);
  assert.ok(Date.now() - from < 20000, `${Date.now() - from} ms`);
});

test('any other name the pack lacks is ignored and reported, not refused', () => {
  const d = structuredClone(full);
  d.preferences = [{ id: 'x', label: 'X', controls: { modifier: 'time' } }, { id: 'y', label: 'Y', controls: { option: 'card.shape' } }];
  delete d.options['card.shape'];
  d.actions = [{ id: 'hello', on: { trigger: 'screen.open' }, steps: [{ 'play-sound': { event: 'app.icerom.sound.none' } }, { 'play-music': { slot: 'music.menu' } }] }];
  assert.ok(!d.slots?.['music.menu']);
  d.hash = packHash(d);
  assert.deepEqual(verifyCompiled(d), []);
  const items = fitReport(d, web, { profile, trust: 'trusted' }).items.filter((i: any) => i.kind === 'preference');
  assert.deepEqual(items.map((i: any) => [i.id, i.status]), [['x', 'declined'], ['y', 'declined']]);
  assert.match(items[0].why!, /controls modifier time, which the pack does not have/);
  assert.deepEqual(fitReport(d, { ...web, capabilities: { ...web.capabilities, 'scripted-actions': 1 } }, { trust: 'trusted' }).items.filter((i: any) => i.kind === 'action').map((i: any) => i.status), ['applied'], 'the app\'s own sound and music play');
});

test('a pack is stamped 0.1 only when 0.1\'s own schema takes it', () => {
  const file = 'pack.resolver.json', resolver = read(`spec/samples/full/${file}`);
  const stampOf = (name: string) => {
    const r = structuredClone(resolver);
    r.modifiers[name] = { contexts: { a: [{ $ref: 'tokens/dark.tokens.json' }], b: [{ $ref: 'tokens/light.tokens.json' }] }, default: 'a' };
    r.resolutionOrder.push({ $ref: `#/modifiers/${name}` });
    return sample(() => {}, { [file]: JSON.stringify(r) }).compile().compiled;
  };
  assert.equal(stampOf('app.icerom.view').spec, '0.1.0-draft');
  const two = stampOf('app.icerom.view2');
  assert.equal(two.spec, '0.2.0');
  assert.ok(two.coverage.given, 'and has all that 0.2 asks for');
  for (const c of [stampOf('app.icerom.view'), full]) assert.deepEqual(verifyCompiled(c, undefined, ['0.1']), []);
});

test('a receiver of 0.1 alone isn\'t given 0.2\'s rules, and a malformed pack doesn\'t crash the check', () => {
  const d = structuredClone(full);
  d.actions = [{}]; d.hash = packHash(d);
  assert.doesNotThrow(() => verifyCompiled(d, undefined, ['0.1']));
  assert.match(verifyCompiled(d).map((p) => p.rule).join(), /^schema/);
});

test('an app\'s id has the shape of a context\'s name, alone and inside other names', () => {
  const p = (app: string) => validate('app-profile.schema.json', { ...profile, app }).length === 0;
  assert.deepEqual(['icebox2', 'ice-box', 'a', '-', '--', '-a', 'a-', ''].map(p), [true, true, true, false, false, false, false, false]);
  for (const bad of ['app.-.sound.x', 'app.a-.sound.x']) assert.match(refused((d) => { d.haptics = { [bad]: 'tick' }; }), /^schema/, bad);
  assert.ok(validate('app-profile.schema.json', { ...profile, spec: 'soon' }).length);
  const s = sample((m) => { m.targets.apps = ['icebox2']; });
  assert.match(s.check().map((f) => f.message).join('\n'), /targets\.apps: icebox2 is not one of the apps in spec\/apps\.json/);
});

test('33 objects or arrays may be open at once, and a 34th refuses the document', () => {
  const nested = (n: number) => strictJson('['.repeat(n) + '1' + ']'.repeat(n)).ok;
  assert.deepEqual([nested(33), nested(34)], [true, false]);
});

test('a colour outside sRGB is limited channel by channel for QML and Compose, and stays as given for the web', () => {
  const wide = { colorSpace: 'display-p3', components: [0.2, 0.9, 0.3] };
  const { compiled: d } = sample(() => {}, {}, (t) => { t.color.accent.$root.$value = wide; }, 'spec/samples/minimal').compile() as any;
  // converted, red is below 0; a mapping that keeps the hue would move the other two channels as well
  for (const r of ['qml', 'compose']) assert.equal(d.overlays[r].default['color.accent'].value.hex, '#00ea24', r);
  assert.deepEqual(d.variants.default['color.accent'].value, wide);
  assert.equal(d.overlays.web?.default?.['color.accent'], undefined);
});
