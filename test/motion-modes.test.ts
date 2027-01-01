// SPDX-License-Identifier: MIT
// What writing spec/samples/behaviour showed the checker and the fit report should say (docs/themes/behaviour-example.md):
// motion is the same in every mode, an action names what the app lacks, and a message starts with what helps.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { fitReport } from '../src/fit.ts';
import { packHash } from '../src/hash.ts';
import { loadModel } from '../src/model.ts';
import { directorySource } from '../src/source.ts';
import { ROOT, type State } from '../src/spec.ts';

const BEHAVIOUR = path.join(ROOT, 'spec/samples/behaviour'), MOTION = 'tokens/motion.tokens.json', LIGHT = 'tokens/light.tokens.json';
type Edit = (file: string, fn: (json: any) => void) => void;
/** The errors of a copy of the example with some of its files changed. */
function errors(change: (edit: Edit) => void, state: State = 'draft') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-motion-'));
  try {
    fs.cpSync(BEHAVIOUR, dir, { recursive: true });
    change((file, fn) => { const f = path.join(dir, file), json = JSON.parse(fs.readFileSync(f, 'utf8')); fn(json); fs.writeFileSync(f, JSON.stringify(json)); });
    return check(loadModel(directorySource(dir)), { state, trust: 'trusted', audio: false }).filter((f) => f.severity === 'error');
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}
const anim = (json: any, id: string) => json.motion.animation[id].$extensions['org.icesuite.animation'];
const effect = (json: any, id: string) => json.motion.effect[id].$extensions['org.icesuite.effect'];
const only = (found: ReturnType<typeof errors>, rule: string, message: RegExp, at?: string) => {
  assert.deepEqual(found.map((f) => f.rule), [rule], found.map((f) => f.message).join('\n'));
  assert.match(found[0].message, message);
  if (at) assert.ok(found[0].path!.endsWith(at), found[0].path);
};

test('the example, whose effect colours follow the mode through parameters, is accepted', () => {
  assert.deepEqual(errors(() => {}, 'submitted'), []);
});

test('an animation flashes by the colours it names, and a slower one may', () => {
  const pulse = (ms: number) => errors((edit) => edit(MOTION, (j) => {
    const a = 'card-rise', colour = (v: number) => ({ colorSpace: 'srgb', components: [v, v, v] });
    j.motion.animation[a].$value.duration = { value: ms, unit: 'ms' };
    Object.assign(anim(j, a), { iterations: Math.min(30, 4000 / ms), keyframes: [0, 1, 0].map((v, i) => ({ offset: i / 2, backgroundColor: colour(v) })) });
  }));
  only(pulse(100), 'flash', /^10 flashes in one second, more than 3$/);
  only(pulse(10), 'flash', /^12 or more flashes in one second, more than 3$/);
  assert.deepEqual(pulse(500), []);
});

test('an animation is refused when a colour or time it names changes with the mode, and the message names the token', () => {
  const glow = (e: Edit) => e(MOTION, (j) => { for (const k of anim(j, 'fade-in').keyframes) k.borderColor = '{color.accent}'; });
  only(errors(glow), 'motion-modes', /its keyframes are different in .*light.* because \{color\.accent\} changes there/, '#motion.animation.fade-in');
  // the same token is fine where every mode gives it one value
  assert.deepEqual(errors((e) => { glow(e); let dark: any; e('tokens/dark.tokens.json', (j) => { dark = j.color.accent; }); e(LIGHT, (j) => { j.color.accent = dark; }); }).filter((f) => f.rule === 'motion-modes'), []);
  const slow = errors((e) => { e(MOTION, (j) => { j.motion.animation['fade-in'].$value.duration = '{motion.duration.short}'; });
    e(LIGHT, (j) => { j.motion = { duration: { short: { $type: 'duration', $value: { value: 900, unit: 'ms' } } } }; }); });
  only(slow, 'motion-modes', /its duration is different/, '#motion.animation.fade-in');
});

test('an effect is refused when its strength or parameters are set again for a mode', () => {
  const again = (change: (t: any) => void) => (e: Edit) => { let token: any; e(MOTION, (j) => { token = structuredClone(j.motion.effect.panel); });
    token.$type = 'number'; change(token); e(LIGHT, (j) => { j.motion = { effect: { panel: token } }; }); };
  only(errors(again((t) => { t.$value = 0.1; })), 'motion-modes', /the effect isn't the same in every mode: its intensity is different/, '#motion.effect.panel');
  only(errors(again((t) => { t.$extensions['org.icesuite.effect'].parameters.blur = 3; })), 'motion-modes', /its parameters are different/);
  assert.deepEqual(errors(again(() => {})), [], 'repeating it unchanged changes nothing');
});

test('motion that only some modes have is refused by that rule alone', () => {
  // only the number: the token loses its effect, though depth still falls back to it
  only(errors((e) => e(LIGHT, (j) => { j.motion = { effect: { panel: { $type: 'number', $value: 0.1 } } }; })), 'motion-modes', /it is no effect in .*light.*set again without its `\$extensions`/);
  const lightOnly = (kind: 'effect' | 'animation', from: string, type: string) => (e: Edit) => { let token: any; e(MOTION, (j) => { token = { ...j.motion[kind][from], $type: type }; }); e(LIGHT, (j) => { j.motion = { [kind]: { extra: token } }; }); };
  only(errors(lightOnly('effect', 'scanlines', 'number')), 'motion-modes', /it doesn't exist in the default mode/, `${LIGHT}#motion.effect.extra`);
  only(errors(lightOnly('animation', 'fade-in', 'transition')), 'motion-modes', /it doesn't exist in the default mode/); // was "Infinity flashes"
});

test('a receiver\'s own context counts as a mode', () => {
  const found = errors((e) => {
    e('pack.resolver.json', (j) => { j.modifiers.receiver = { contexts: { web: [{ $ref: LIGHT }], qml: [{ $ref: 'tokens/dark.tokens.json' }], compose: [{ $ref: 'tokens/dark.tokens.json' }] }, default: 'qml' }; j.resolutionOrder.push({ $ref: '#/modifiers/receiver' }); });
    e(MOTION, (j) => { for (const k of anim(j, 'fade-in').keyframes) k.borderColor = '{color.accent}'; });
  }).filter((f) => f.rule === 'motion-modes');
  assert.equal(found.length, 1);
});

// ---------- the fit report
const built = compile(directorySource(BEHAVIOUR), { state: 'submitted', trust: 'trusted', audio: false });
assert.ok(built.ok);
const pack = built.compiled as any, receiver = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/receiver.web.json'), 'utf8'));
const action = (profile: Record<string, unknown>, steps?: any[], on?: any) => {
  const doc = structuredClone(pack);
  if (steps) doc.actions[0].steps = steps;
  if (on) doc.actions[0].on = on;
  if (steps || on) return resealed(doc, profile);
  return pick(doc, profile);
};
const resealed = (doc: any, profile: Record<string, unknown>) => { doc.hash = packHash(doc); return pick(doc, profile); };
const app = { format: 'icetheme-app-profile', spec: '0.2.0', app: 'icerom', version: '0.0.0-test', receiver: 'web', roles: {}, slots: ['music.menu'], soundEvents: ['open'], screens: ['home', 'game'], regions: ['home.shelf'], states: ['calm'], animationHooks: [], effects: [], capabilities: receiver.capabilities };
const pick = (doc: any, change: Record<string, unknown>) => {
  const r = fitReport(doc, receiver, { trust: 'trusted', profile: { ...app, ...change } }) as any, found = r.items.find((i: any) => i.kind === 'action' && i.id === 'welcome');
  assert.ok(found, JSON.stringify(r).slice(0, 400));
  const { status, how, why, missing } = found; return { status, how, why, missing };
};

test('an action says which of its steps the app can\'t do', () => {
  assert.equal(action({}).status, 'applied');
  assert.deepEqual(action({ soundEvents: [] }), { status: 'adapted', how: 'without play-sound open', why: 'icerom has no open sound', missing: ['play-sound open'] });
  assert.deepEqual(action({ slots: [], regions: [] }).missing, ['play-music music.menu', 'play-animation motion.animation.card-rise on home.shelf']);
  const { animations, ...rest } = receiver.capabilities;
  assert.match(action({ capabilities: rest }).why, /no animations/);
  assert.deepEqual(action({ slots: [], regions: [], soundEvents: [] }).status, 'declined');
});

test('an action on a screen, region or state the app lacks never starts', () => {
  assert.deepEqual(action({ screens: ['game'] }), { status: 'declined', how: undefined, why: 'icerom has no home screen, so the action never starts', missing: undefined });
  assert.match(action({}, undefined, { trigger: 'state.change', state: 'party' }).why, /no party state/);
  assert.match(action({}, undefined, { trigger: 'focus.change', region: 'sidebar' }).why, /no sidebar region/);
});

test('every kind of step is looked up, and a wait alone is not something that works', () => {
  const wait = { wait: { duration: { value: 100, unit: 'ms' } } };
  assert.equal(action({}, [{ 'set-state': { name: 'party', value: 'on' } }, wait]).status, 'declined');
  assert.equal(action({}, [{ 'set-state': { name: 'calm', value: 'on' } }, wait]).status, 'applied');
  assert.equal(action({ slots: [] }, [{ 'hold-music': {} }]).status, 'declined');
  assert.equal(action({}, [{ 'move-focus': { target: 'first' } }, { show: { region: 'nowhere' } }]).how, 'without show nowhere');
});

// ---------- messages
test('a schema message starts at the mistake', () => {
  const first = (change: (j: any) => void) => errors((e) => e(MOTION, change))[0].message;
  assert.match(first((j) => { effect(j, 'panel').parameters.blur = { value: 24, unit: 'px' }; }), /parameters\/blur /);
  assert.match(first((j) => { anim(j, 'card-rise').keyframes[0].width = 3; }), /keyframes\/0 must NOT have additional properties \(width\)/);
  assert.match(first((j) => { effect(j, 'panel').cost = 'big'; }), /cost must be .*\(light, heavy\)/);
  const braces = errors((e) => e(MOTION, (j) => { effect(j, 'panel').fallback = 'motion.effect.sheen'; })).slice(0, 2).map((f) => f.message).join('\n');
  assert.match(braces, /fallback must be a reference in braces, such as \{color\.accent\}/);
});

test('a missing cost says what to write, and only once the pack is submitted', () => {
  const none = (e: Edit) => e(MOTION, (j) => { delete effect(j, 'sheen').cost; });
  assert.deepEqual(errors(none), []);
  only(errors(none, 'submitted'), 'motion-cost', /has no `cost`.*`light` or `heavy`/, '#motion.effect.sheen');
});

test('music that could not be measured is not called loud', () => {
  const PATH = process.env.PATH;
  process.env.PATH = '';
  try {
    const found = check(loadModel(directorySource(BEHAVIOUR)), { state: 'submitted', trust: 'trusted' });
    assert.deepEqual(found.map((f) => f.rule), ['loudness']);
    assert.match(found[0].message, /couldn't be measured without ffmpeg/);
    assert.match(found[0].fix, /Install ffmpeg/);
  } finally { process.env.PATH = PATH; }
});
