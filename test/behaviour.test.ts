// SPDX-License-Identifier: MIT
// spec/samples/behaviour through the compiler and the fit report: effects with fallbacks, scripted actions and an
// app's own modifier, written the way a pack author writes them. No theme uses these yet. The expected results are
// worked out by hand from the receiver standard (R3, R5 and R6), not taken from the compiler.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { compile } from '../src/compile.ts';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { fitReport, untrustedView, verifyCompiled } from '../src/fit.ts';
import { packHash } from '../src/hash.ts';
import { standInFor, variantFor } from '../src/compiled.ts';
import { ROOT, type Trust } from '../src/spec.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const source = () => directorySource(path.join(ROOT, 'spec/samples/behaviour'));
const built = compile(source(), { state: 'submitted', trust: 'trusted', audio: false });
assert.ok(built.ok, built.findings.map((f) => f.message).join('\n'));
const pack = built.compiled as any;
const RECEIVERS = ['web', 'qml', 'compose'] as const, declared = (id: string) => read(`spec/examples/receiver.${id}.json`);
const E = 'motion.effect.', RISE = 'motion.animation.card-rise', FADE = 'motion.animation.fade-in';

/** An app that uses everything the receiver can do and has the places the pack names, unless a test takes one away. */
const app = (id: string, change: Record<string, unknown> = {}) => ({
  format: 'icetheme-app-profile', spec: '0.2.0', app: 'icerom', version: '0.0.0-test', receiver: id, roles: {}, slots: ['music.menu'], soundEvents: ['open'],
  screens: ['home', 'game'], regions: ['home.shelf'], animationHooks: [], effects: [], capabilities: declared(id).capabilities,
  contexts: { 'app.icerom.shelf': { source: 'app', ...(id === 'web' ? { values: { covers: { condition: '.covers' }, list: { condition: '.list' } } } : {}) } }, ...change,
});
const report = (id: string, trust: Trust, profile?: any) => fitReport(pack, declared(id), { trust, profile }) as any;
/** One line for each of the report's items of these kinds. */
const lines = (r: any, ...kinds: string[]) => Object.fromEntries(r.items.filter((i: any) => kinds.includes(i.kind)).map((i: any) => [i.id, [i.status, i.how, i.rule && `rule ${i.rule}`].filter(Boolean).join(', ')]));

test('the example is a clean trusted pack, and marked as an example', () => {
  assert.deepEqual(verifyCompiled(pack), []);
  assert.equal(pack.spec, '0.2.0', 'effect parameters that name tokens need 0.2');
  assert.equal(pack.coverage.minTrust, 'trusted');
  assert.deepEqual(read('spec/samples/behaviour/theme.json').tags, ['example']);
  // a receiver leaves out what a pack isn't trusted for, so the checker says so and doesn't refuse the pack
  for (const state of ['draft', 'submitted', 'published'] as const) {
    const built = compile(source(), { state, trust: 'untrusted', audio: false });
    assert.ok(built.ok, state);
    const trust = built.findings.filter((f) => f.rule === 'trust');
    assert.deepEqual(built.findings.filter((f) => f.severity === 'error'), [], state);
    assert.deepEqual(trust.map((f) => /^capability (\S+) needs a (\S+) pack.*(gives way to its fallback|is left out)/.exec(f.message)?.slice(1)), [['effects', 'trusted', 'gives way to its fallback'], ['scripted-actions', 'trusted', 'is left out']], state);
    assert.equal((built.compiled as any).hash, pack.hash, 'the same pack, whoever compiles it');
  }
  // what an app ships itself uses only what it is allowed
  const shipped = check(loadModel(source()), { state: 'built-in', trust: 'untrusted', audio: false });
  assert.deepEqual([...new Set(shipped.filter((f) => f.severity === 'error').map((f) => f.rule))], ['trust']);
});

test('effects, trusted: each receiver draws what it can and follows the fallbacks for the rest', () => {
  const want = {
    web: { depth: `adapted, fallback ${E}panel`, panel: 'applied', sheen: 'applied', scanlines: 'declined' }, // glass and shimmer
    qml: { depth: 'applied', panel: 'applied', sheen: `adapted, fallback ${RISE}`, scanlines: 'declined' }, // glass and parallax
    compose: { depth: `adapted, fallback ${E}sheen`, panel: `adapted, fallback ${E}sheen`, sheen: 'applied', scanlines: 'declined' }, // shimmer
  };
  for (const id of RECEIVERS) for (const profile of [undefined, app(id)]) {
    assert.deepEqual(lines(report(id, 'trusted', profile), 'effect'), Object.fromEntries(Object.entries(want[id]).map(([k, v]) => [E + k, v])), id);
  }
});

test('effects, untrusted: every chain ends at the animation, which waits for a yes', () => {
  for (const id of RECEIVERS) for (const profile of [undefined, app(id)]) {
    const r = report(id, 'untrusted', profile), gives = 'declined, rule consent';
    assert.deepEqual(lines(r, 'effect'), { [`${E}depth`]: gives, [`${E}panel`]: gives, [`${E}sheen`]: gives, [`${E}scanlines`]: 'declined, rule trust' }, id);
    assert.deepEqual(lines(r, 'animation'), { [RISE]: gives, [FADE]: gives }, id);
    assert.deepEqual(r.consent, [{ for: 'animations', files: [], reasons: ['pack-animation'], animations: [RISE, FADE].map((a) => ({ id: a, flashes: 0 })) }], id);
  }
});

test('reduced motion and low power: no effect moves on, and a heavy one gives way', () => {
  const draws = (id: string) => (e: any) => declared(id).effects.includes(e.use);
  for (const id of RECEIVERS) for (const k of ['depth', 'panel', 'sheen']) {
    // the fallback moves, so its own reduced alternative plays
    assert.deepEqual(standInFor(pack, E + k, id, draws(id), { reduced: true }), { animation: FADE }, `${id} ${k}, reduced`);
    // the two heavy effects are passed over; the light one plays where it can be drawn, else the heavy animation's alternative
    assert.deepEqual(standInFor(pack, E + k, id, draws(id), { low: true }), id === 'qml' ? { animation: FADE } : { effect: `${E}sheen` }, `${id} ${k}, low`);
  }
  for (const id of RECEIVERS) assert.equal(standInFor(pack, `${E}scanlines`, id, draws(id), { reduced: true }), null);
});

test('a parameter that names a token keeps the name, and the token follows the mode', () => {
  assert.deepEqual(pack.effects[`${E}panel`].parameters, { blur: 24, tint: 'color.surface', edge: 'color.accent' });
  const accent = (key: string) => pack.variants[key]['color.accent'].value.components;
  assert.notDeepEqual(accent('scheme=light'), accent('default'));
});

test('scripted actions: run for a trusted pack, declined for an untrusted one, and for an app without the place', () => {
  assert.deepEqual(pack.actions[0].steps.map((s: any) => Object.keys(s)[0]), ['play-sound', 'play-music', 'play-animation']);
  for (const id of RECEIVERS) {
    assert.deepEqual(lines(report(id, 'trusted', app(id)), 'action'), { welcome: 'applied', 'quiet-game': 'applied' }, id);
    const untrusted = report(id, 'untrusted', app(id));
    assert.deepEqual(lines(untrusted, 'action'), { welcome: 'declined, rule trust', 'quiet-game': 'declined, rule trust' }, id);
    assert.deepEqual(lines(untrusted, 'slot', 'sound'), { 'music.menu': 'applied', open: 'applied' }, 'its sound and music files need no trust');
    assert.deepEqual(lines(report(id, 'trusted', app(id, { regions: [] })), 'action'), { welcome: 'adapted, without play-animation motion.animation.card-rise on home.shelf', 'quiet-game': 'applied' }, 'the shelf is missing');
  }
});

test('the app\'s own modifier: a variant for each combination, picked by the app', () => {
  assert.deepEqual(Object.keys(pack.variants).sort(), ['app.icerom.shelf=list', 'default', 'scheme=light', 'scheme=light,app.icerom.shelf=list']);
  const key = variantFor(pack, { 'app.icerom.shelf': 'list', scheme: 'light' })!;
  assert.deepEqual([pack.variants.default, pack.variants[key]].map((v) => v['radius.card'].value.value), [12, 4]);
  for (const id of RECEIVERS) assert.equal(lines(report(id, 'trusted', app(id)), 'context')['app.icerom.shelf'], 'applied', id);
});

test('the fit report marks effects and scripted actions as provisional, and nothing else', () => {
  for (const trust of ['trusted', 'untrusted'] as const) {
    const items = report('web', trust, app('web')).items as any[];
    assert.ok(items.some((i) => i.kind === 'effect') && items.some((i) => i.kind === 'action') && items.some((i) => i.kind === 'animation'));
    for (const i of items) assert.equal(i.provisional, ['effect', 'action'].includes(i.kind) ? true : undefined, `${i.kind} ${i.id}`);
  }
});

test('a provisional family is drawn only in the version the pack uses; any other family also by a newer receiver', () => {
  const made = (families: Record<string, number>) => { const d = structuredClone(pack); Object.assign(d.coverage.families, families); d.hash = packHash(d); return d; };
  const by = (doc: any, capabilities: Record<string, number>) => { const web = declared('web'); return fitReport(doc, { ...web, capabilities: { ...web.capabilities, ...capabilities } }, { trust: 'trusted', profile: app('web') }) as any; };
  const same = lines(by(pack, {}), 'effect', 'action'), gives = `adapted, fallback ${RISE}`;
  const fallback = { [`${E}depth`]: gives, [`${E}panel`]: gives, [`${E}sheen`]: gives, [`${E}scanlines`]: 'declined', welcome: 'declined', 'quiet-game': 'declined' };
  const v = (n: number) => ({ effects: n, 'scripted-actions': n });
  assert.deepEqual(lines(by(made(v(2)), v(2)), 'effect', 'action'), same, 'the same version, whatever the registry has');
  assert.deepEqual(lines(by(pack, v(2)), 'effect', 'action'), fallback, 'an old pack on a new receiver');
  assert.deepEqual(lines(by(made(v(2)), {}), 'effect', 'action'), fallback, 'a new pack on an old receiver');
  assert.match(by(pack, v(2)).items.find((i: any) => i.id === 'welcome').why, /the pack uses version 1 of scripted-actions and the web receiver follows version 2/);
  assert.equal(lines(by(pack, { animations: 2 }), 'animation')[RISE], 'applied', 'a settled family only grows');
  assert.equal(lines(by(made({ animations: 2 }), {}), 'animation')[RISE], 'declined');
  assert.equal(untrustedView(made(v(2))), untrustedView(pack), 'trust is all that holds an untrusted pack back');
});
