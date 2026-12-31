// SPDX-License-Identifier: MIT
// The review of handover H1 (icetheme#15), one test per finding, each failing without its fix.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { verifyCompiled, limitProblems, fitReport, fitGotWorse } from '../src/fit.ts';
import { MEDIA } from '../src/compile.ts';
import { ROOT, policy, validate, vocabulary } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';
import { sample } from './helpers.ts';
import { validateProfile } from '../src/profile.ts';
import { documentValues } from '../src/webplan.ts';
import { worstContrast } from '../src/check/index.ts';
import { isAudio } from '../src/audio.ts';
import { main } from '../src/cli.ts';
import { fieldOf, pinCases, planOf, written } from './pin-cases.ts';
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
  const last = name.split('.').pop()!, group = name.split('.').slice(0, -1).reduce((t, k) => (t[k] ??= {}), tokens);
  group[last] = token;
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
  for (const ok of ['main', '*', '#a.b', 'main.a > .b + #c ~ [d]', '.a  .b', '.a>.b', '[data-x="1 .y"].z', '[a=b]', '[a~="b"]', '.--x', '.-x', ':root:focus-within .a', ':first-child']) assert.equal(problems(ok), '', ok);
  for (const bad of ['> .a', '.a >', '.a > + .b', '.1x', '..a', '[=]', '.a #', '.a.', '.-1x', '#1', '[a', '[a=]', '[a="b]', '[1a]', '.a[', '.a:', '.a::before', '.a:before', '.a:first-line', 'a*', '.ab*', ' .a', '.a ', '1', '-', '']) assert.match(problems(bad), /must match pattern/, bad);
  const start = Date.now();
  for (const part of ['a-', '.a', '[a="', ' ', ' >', ':a-']) problems(part.repeat(20000) + '!');
  assert.ok(Date.now() - start < 2000, 'a long bad selector is refused quickly');
});

test('3: the user\'s choice wins inside a pin, and the pin keeps everything else', () => {
  for (const c of pinCases) {
    const plan = planOf(c, ['--accent']), on = (t: string) => drawn(plan.filter((b) => !b.targets || b.targets.includes(t)), c.page.map(element));
    assert.equal(on('--accent')?.kind, 'user', c.name);
    assert.equal(on('--other')?.key, c.draws, c.name);
  }
});

test('row 17: a pin\'s app token is drawn on the same pages, under the user\'s choice', () => {
  for (const c of pinCases) for (const token of ['light', 'dark'] as const) {
    const on = (t: string, user?: string[]) => { const b = drawn(planOf(c, user, token).filter((x) => t in written(x)), c.page.map(element)); return b && written(b)[t]; };
    const name = `${c.name}, token set in ${token} mode`;
    assert.equal(on('--field'), fieldOf(c, token), name);
    assert.equal(on('--other'), c.draws, name);
    assert.equal(on('--field', ['--field']), 'user', name);
    assert.equal(on('--field', ['--accent']), fieldOf(c, token), name);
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

test('5: a compiled pack names only the kinds of file each place takes', () => {
  const doc = sample(() => {}).compile().compiled;
  const a = (p: string, media?: string) => ({ path: p, hash: `sha256:${'0'.repeat(64)}`, bytes: 1, ...(media ? { media } : {}) });
  const put = (fn: (d: any) => void) => refused(doc, fn);
  assert.equal(put(() => {}), '');
  const html = 'assets/x.html', bad: Record<string, (d: any) => void> = {
    'a licence as a page': (d) => { d.licenseFiles = [a('assets/license.txt', 'text/html')]; }, 'a licence that is no .txt': (d) => { d.licenseFiles = [a(html)]; },
    'a font licence that is no .txt': (d) => { d.fonts[0].licenseFile = a(html); }, 'a font': (d) => { d.fonts[0].files.web = a(html); },
    'an icon': (d) => { d.slots['brand.icon'] = a(html); }, 'a list': (d) => { d.slots['cover.missing'] = [a('assets/x.svg'), a(html)]; }, 'an app slot': (d) => { d.slots['app.icerom.isotype'] = a(html); },
    'a sound': (d) => { d.sounds.select = a(html); }, 'a sound that is a picture': (d) => { d.sounds.select = a('assets/x.png'); }, 'an unknown media type': (d) => { d.slots['brand.icon'] = a('assets/x.png', 'text/html'); },
    'a slot id with markup': (d) => { d.slots['x"><script>'] = a('assets/x.png'); }, 'a slot id with a path': (d) => { d.slots['../../x'] = a('assets/x.png'); },
    'a sound id': (d) => { d.sounds['../x'] = a('assets/x.ogg'); }, 'a haptic id': (d) => { d.haptics = { 'x"': 'tick' }; }, 'a haptic cue': (d) => { d.haptics = { select: 'x"' }; }, 'an option id': (d) => { d.options = { 'x"': 1 }; },
    'a preview': (d) => { d.preview.layout = a('preview/layout.html'); }, 'an extension of another kind': (d) => { d.extensions = { web: [a('extensions/web/x.js')] }; },
    // typed before the freeze, and the reserved member gone
    'a preference': (d) => { d.preferences = [{ id: 'x', label: 'X', controls: { script: 'x' } }]; }, 'an action step': (d) => { d.actions = [{ id: 'x', on: { trigger: 'select' }, steps: [{ run: 'x' }] }]; },
    'a layout': (d) => { d.layout = { preset: 'x"y' }; }, checks: (d) => { d.checks = [{ rule: 'schema', severity: 'error', message: 'x' }]; },
    // 13
    'a version': (d) => { d.pack.version = '1.0"><script>'; },
  };
  for (const [what, fn] of Object.entries(bad)) assert.match(put(fn), /^schema/, what);
  // each shared slot takes exactly the vocabulary's formats
  const files = Object.keys(MEDIA);
  for (const s of vocabulary.slots) for (const ext of files) {
    const got = refused(doc, (d) => { d.slots = { [s.id]: s.kind.endsWith('list') ? [a(`assets/x.${ext}`, MEDIA[ext])] : a(`assets/x.${ext}`, MEDIA[ext]) }; });
    assert.equal(got === '', s.formats.includes(ext), `${s.id} .${ext}: ${got}`);
  }
  for (const ext of ['ogg', 'opus', 'mp3', 'wav']) assert.equal(put((d) => { d.sounds.select = a(`assets/x.${ext}`, MEDIA[ext]); }), '', ext);
  assert.deepEqual(new Set(read('spec/schema/compiled-pack.schema.json').$defs.asset.properties.media.enum), new Set(Object.values(MEDIA)));
});

test('the size and number limits hold to the last byte and the last asset', () => {
  const L = policy.receiver, asset = (bytes: number) => ({ path: 'assets/x.png', bytes });
  const said = (doc: any, bytes?: number) => limitProblems(doc, bytes).map((p) => p.message).join('\n');
  const slots = (list: any[]) => ({ slots: { 'cover.missing': list } });
  assert.deepEqual([said({}, L.maxCompiledBytes), said(slots([asset(L.maxAssetBytes)]))], ['', '']);
  assert.match(said({}, L.maxCompiledBytes + 1), /over the \d+-byte limit/);
  assert.match(said(slots([asset(L.maxAssetBytes + 1)])), /assets\/x\.png is/);
  const full = Array.from({ length: L.maxTotalAssetBytes / L.maxAssetBytes }, () => asset(L.maxAssetBytes));
  assert.equal(said(slots(full)), '');
  assert.match(said(slots([...full, asset(1)])), /add up to/);
  const many = (n: number) => slots(Array.from({ length: n }, () => asset(1)));
  assert.equal(said(many(L.maxAssets)), '');
  assert.match(said(many(L.maxAssets + 1)), /1025 assets, over the limit of 1024/);
});

test('6: a colour the app works out can be a target too, and hides nothing the pack chose', () => {
  const compose = read('spec/examples/receiver.compose.json');
  const p = (appComputed: any[]) => ({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', capabilities: { color: 1 }, roles: { 'color.text': ['cs.onSurface'], 'color.text.muted': ['a.dim'], 'color.text.subtle': ['a.mute'], 'color.accent.subtle': ['cs.primaryContainer'] }, appComputed });
  const container = { name: 'cs.primaryContainer', from: ['color.accent'], when: 'user-override', why: 'the user\'s accent, muted' };
  const ink = { name: 'argosy.accentInk', role: 'color.text.on-accent', from: ['color.accent', 'color.surface'], why: 'must read on any accent' };
  assert.deepEqual(validateProfile(p([container, ink])), []);
  assert.match(validateProfile(p([{ ...container, when: 'always' }])).map((x) => x.message).join(), /must be equal to constant/);
  const text = (doc: any) => fitReport(doc, compose, { profile: p([container, ink]), trust: 'untrusted' }).items.find((i: any) => i.id === 'text');
  const white = { $type: 'color', $value: { colorSpace: 'srgb', components: [1, 1, 1] } };
  const ROLE = 'color.text.on-accent', light = read('spec/samples/full/tokens/light.tokens.json');
  light.color.text['on-accent'] = white;
  const inLight = { 'tokens/light.tokens.json': JSON.stringify(light) };
  // a licence text makes the sample 0.2, and a 0.2 pack says what it gives each receiver
  const v2 = (files: any = {}) => sample((m) => { m.licenseFiles = ['assets/license.txt']; }, { 'assets/license.txt': 'words', ...files }).compile().compiled;
  const lost = (doc: any) => { const r = text(doc); return [r.status, r.missing]; };
  const none = v2(), some = v2(inLight);
  assert.deepEqual([none.coverage.roles[ROLE], none.coverage.given.compose.includes(ROLE), lost(none)], ['derived', false, ['applied', undefined]]);
  // set in light mode alone: `roles` keeps its 0.1 meaning, the default look
  assert.deepEqual([some.coverage.roles[ROLE], some.coverage.given.compose.includes(ROLE), lost(some)], ['derived', true, ['adapted', [ROLE]]]);
  assert.match(text(some).why, /the pack's own color\.text\.on-accent isn't drawn/);
  // set for one receiver alone: only that one loses it, whichever is the pack's default
  for (const [file, dflt] of [['compose', 'web'], ['web', 'web'], ['web', 'compose'], ['compose', 'compose']] as const) {
    const { compiled } = byReceiver(file, ROLE, white, dflt).compile();
    assert.equal(compiled.spec, '0.2.0-draft');
    assert.equal(compiled.coverage.roles[ROLE], file === dflt ? 'set' : 'derived', `${file} by default ${dflt}`);
    assert.deepEqual([compiled.coverage.given.compose.includes(ROLE), compiled.coverage.given.web.includes(ROLE)], [file === 'compose', file === 'web']);
    assert.deepEqual(lost(compiled), file === 'compose' ? ['adapted', [ROLE]] : ['applied', undefined], `${file} by default ${dflt}`);
  }
  // a pack stamped 0.1 can't carry the list, or 0.1 receivers would refuse it; the report says what it can't know
  const old = sample(() => {}, inLight).compile().compiled;
  assert.deepEqual([old.spec, old.coverage.given, text(old).status], ['0.1.0-draft', undefined, 'applied']);
  assert.match(text(old).how, /doesn't say whether another look or receiver sets it/);
  assert.deepEqual(validate('frozen/compiled-pack.0.1.schema.json', old), []);
  assert.equal(refused(none, () => {}), '');
  assert.match(refused(none, (d) => { delete d.coverage.given; }), /must have required property 'given'/, 'a 0.2 pack without the list');
  for (const r of ['web', 'qml', 'compose']) assert.match(refused(none, (d) => { delete d.coverage.given[r]; }), new RegExp(`must have required property '${r}'`), r);
  assert.match(refused(old, (d) => { d.coverage.given = structuredClone(none.coverage.given); }), /^schema/, 'a 0.1 pack with the list, for a 0.2 receiver');
  assert.notDeepEqual(validate('frozen/compiled-pack.0.1.schema.json', { ...old, coverage: { ...old.coverage, given: none.coverage.given } }), [], 'and for a 0.1 one');
  // a receiver the pack isn't for has an entry too
  const webOnly = sample((m) => { m.licenseFiles = ['assets/license.txt']; m.targets = { ...m.targets, receivers: ['web'] }; }, { 'assets/license.txt': 'words' }).compile().compiled;
  assert.deepEqual(webOnly.coverage.given.compose, webOnly.coverage.given.web);
  assert.match(refused(none, (d) => { d.coverage.given.gtk = []; }), /^schema/);
  assert.match(refused(none, (d) => { d.coverage.given.web = ['x"><script>']; }), /^schema/);
});

test('7: a stored report counts only for its own receiver and app, and only when it is one', () => {
  const doc = sample(() => {}).compile().compiled, example = read('spec/examples/app-profile.icerom.json'), web = read('spec/examples/receiver.web.json');
  const report = (r = web, p: any = example) => fitReport(doc, r, { profile: p, trust: 'untrusted' });
  assert.deepEqual(fitGotWorse(report(), report()), []);
  const was = report();
  assert.equal(fitGotWorse({ ...was, receiver: { ...was.receiver, id: 'qml' } }, was), null);
  assert.equal(fitGotWorse({ ...was, receiver: { ...was.receiver, app: 'icetome' } }, was), null);
  for (const junk of [null, 'x', { ...was, items: [null] }, { ...was, items: 'x' }, { ...was, findings: [null] }, { ...was, receiver: null }]) assert.equal(fitGotWorse(junk, was), null, JSON.stringify(junk)?.slice(0, 60));
  // a profile that lost a target: the group was adapted already, and one more role is missing
  const roles = structuredClone(example.roles), dropped = Object.keys(roles).find((r) => r.startsWith('color.text.') && roles[r].length)!;
  const adapted = was.items.find((i: any) => i.kind === 'role-group' && i.status === 'adapted');
  assert.ok(adapted.missing.length, 'an adapted group lists what is missing');
  delete roles[dropped];
  const twice = structuredClone(roles); delete twice[Object.keys(twice).find((r) => r.startsWith('color.text.') && twice[r].length)!];
  const [one, two] = [roles, twice].map((r) => report(web, { ...example, roles: r, pins: [], fixedPairs: [], keepAppValues: {} }));
  assert.match(fitGotWorse(one, two)!.join('\n'), /role-group text: now also without color\.text\./);
  assert.deepEqual(fitGotWorse(two, one), []);
});

test('7: a contrast that rose is better, not new; one that fell is worse, however it rounds', () => {
  const doc = sample(() => {}).compile().compiled, example = read('spec/examples/app-profile.icerom.json'), web = read('spec/examples/receiver.web.json');
  const base = fitReport(doc, web, { profile: example, trust: 'untrusted' });
  const at = (ratio: number, more: any = {}) => ({ ...base, outcome: 'needs-review', findings: [{ rule: 'contrast-app', severity: 'warning', message: `is ${ratio.toFixed(2)}:1`, path: 'profile/fixedPairs/0', variant: 'default', ratio, ...more }] });
  assert.deepEqual(fitGotWorse(at(1.40), at(1.47)), []);
  assert.equal(fitGotWorse(at(1.47), at(1.40))!.length, 1);
  assert.equal(fitGotWorse(at(1.401), at(1.399))!.length, 1);
  assert.equal(fitGotWorse(at(1.4), at(1.4, { variant: 'scheme=light' }))!.length, 1);
  assert.equal(fitGotWorse(at(1.4), at(1.4, { path: 'profile/fixedPairs/1' }))!.length, 1);
  const bad = structuredClone(doc); bad.variants.default['color.text'] = { type: 'color', value: { colorSpace: 'srgb', components: [0.5, 0.5, 0.5] } }; bad.hash = packHash(bad);
  const found = fitReport(bad, web, { profile: { ...example, fixedPairs: [{ role: 'color.text', against: '#808080', layer: 'role-on-top', where: 'test', why: 'test' }] }, trust: 'untrusted' }).findings;
  assert.ok(found?.length && found.every((f: any) => typeof f.ratio === 'number' && f.variant), JSON.stringify(found));
});

test('8 and 9: nothing in a profile that reaches the page is free text, and the browser bar follows what is drawn', () => {
  const p = read('spec/examples/app-profile.icerom.json'), said = (more: any) => validateProfile({ ...p, ...more }).map((x) => x.message).join('\n');
  for (const ok of ['--ice-', '--x-1-', '---']) assert.doesNotMatch(said({ targetPrefix: ok, aliases: undefined }), /targetPrefix/, ok);
  for (const bad of ['--', '--ice', 'ice-', '--ice-;}x{-', '--Ice-']) assert.match(said({ targetPrefix: bad, aliases: undefined }), /targetPrefix must match pattern/, bad);
  const bar = p.appTokens.find((a: any) => a.targets?.includes('meta:theme-color'));
  const withFallback = (fallback: any) => ({ appTokens: p.appTokens.map((a: any) => (a === bar ? { ...bar, fallback } : a)) });
  const red = { colorSpace: 'srgb', components: [1, 0, 0] };
  assert.equal(said(withFallback({ value: red })), '');
  for (const bad of ['red;}', 4, { ...red, hex: '"><script>' }, { value: 1, unit: 'px' }]) assert.match(said(withFallback({ value: bad })), /fallback value isn't a color/, JSON.stringify(bad));
  assert.match(said({ derive: [{ target: '--r-x', from: { value: 'x;}body{' } }] }), /no colour, dimension or number/);
  assert.match(said(withFallback({ derive: 'contrast-pick', against: 'color.accent', candidates: ['x;}'] })), /must/);
  const doc = sample(() => {}).compile().compiled;
  for (const v of Object.values<any>(doc.variants)) delete v[bar.path];
  assert.equal(documentValues(doc, { ...p, ...withFallback({ value: { ...red, hex: '#00ff00' } }) })['meta:theme-color'], '#ff0000', 'from the components');
  const fixed = { ...p, ...withFallback({ role: 'color.background' }), contexts: { ...p.contexts, scheme: { source: 'fixed', value: 'light' } } };
  const light = documentValues(doc, { ...p, ...withFallback({ role: 'color.background' }) }, { scheme: 'light' })['meta:theme-color'];
  assert.notEqual(light, documentValues(doc, { ...p, ...withFallback({ role: 'color.background' }) }, { scheme: 'dark' })['meta:theme-color']);
  assert.equal(documentValues(doc, fixed, { scheme: 'dark' })['meta:theme-color'], light, 'an app fixed at light');
});

test('10: a bracketed licence that mixes AND and OR needs its file', () => {
  const found = (license: string) => sample((m) => { m.license = license; }).check().filter((f) => f.rule === 'license-files').length;
  assert.equal(found('(CC0-1.0 OR 0BSD)'), 0);
  assert.equal(found('MIT AND 0BSD OR CC0-1.0'), 0, 'AND binds first without brackets');
  for (const l of ['(MIT OR CC0-1.0) AND MIT', 'MIT AND (CC0-1.0 OR MIT)', 'CC0-1.0 OR (MIT AND 0BSD)']) assert.equal(found(l), 1, l);
});

test('11: icetheme verify looks at the size before it reads', () => {
  const file = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ice-verify-')), 'compiled.json');
  fs.writeFileSync(file, ''); fs.truncateSync(file, policy.receiver.maxCompiledBytes + 1);
  const said: string[] = [], log = console.log, read = fs.readFileSync;
  let opened = false;
  console.log = (x: string) => { said.push(x); };
  (fs as any).readFileSync = (f: any, ...rest: any[]) => { if (f === file) opened = true; return (read as any)(f, ...rest); };
  try { assert.equal(main(['verify', file]), 1); } finally { console.log = log; (fs as any).readFileSync = read; }
  assert.match(said.join('\n'), /over the \d+-byte limit/);
  assert.equal(opened, false);
});

test('12: a sound is what its name says, not a playlist', () => {
  const playlist = '#EXTM3U\nhttp://192.0.2.1/x\n';
  const said = (file: string, data: string | Buffer) => errorsOf(sample((m) => { m.sounds.select = file; }, { [file]: data }));
  assert.match(said('assets/sounds/x.ogg', playlist), /x\.ogg is not the audio its name says/);
  assert.match(errorsOf(sample((m) => { m.slots['music.ambient'] = 'assets/x.mp3'; }, { 'assets/x.mp3': playlist })), /not the audio/);
  // an ID3v2 tag's header: its size is 4 bytes of 7 bits
  const id3 = (size: number, flags = 0) => `ID3\x04\x00${String.fromCharCode(flags, 0, 0, size >> 7, size & 127)}`;
  const mp3 = [[0xff, 0xfb, 0x90, 0], [0xff, 0xf3, 0x40, 0]];
  for (const [ext, bytes] of [['ogg', 'OggS'], ['opus', 'OggS'], ['wav', 'RIFF1234WAVE'], ['mp3', `${id3(0)}\xff\xfb\x90\x00`], ['mp3', `${id3(200)}${'x'.repeat(200)}\xff\xfb\x90\x00`], ['mp3', `${id3(1, 0x10)}x${'f'.repeat(10)}\0\0\0\xff\xfb\x90\x00`], ...mp3.map((b) => ['mp3', String.fromCharCode(...b)])]) assert.ok(isAudio(ext, Buffer.from(bytes, 'latin1')), ext);
  for (const [ext, bytes] of [['ogg', 'RIFF1234WAVE'], ['wav', 'RIFF1234AVI '], ['mp3', playlist], ['mp3', '\xff\xfe#\x00E\x00'], ['mp3', ''], ['m3u', playlist], ['mp3', 'ID3\x04'], ['mp3', id3(0)], ['mp3', `${id3(0)}${playlist}`], ['mp3', `${id3(4)}\0\0\0\0\0${playlist}`], ['mp3', `ID3\x04\0\0\0\0\0\x80\xff\xfb\x90\x00`]]) assert.ok(!isAudio(ext, Buffer.from(bytes, 'latin1')), `${ext} ${bytes}`);
});

test('14: an effect whose parameter names a token the pack lacks is declined', () => {
  const doc = sample(() => {}, {}, (t) => { t.fx = { glow: { $type: 'number', $value: 1, $extensions: { 'org.icesuite.effect': { use: 'glass', fallback: 'none', cost: 'light', parameters: { edge: '{color.accent}' } } } } }; }).compile().compiled;
  const receiver = { ...read('spec/examples/receiver.web.json'), effects: ['glass'] };
  receiver.capabilities.effects = 1;
  const item = (d: any) => fitReport(d, receiver, { trust: 'built-in' }).items.find((i: any) => i.kind === 'effect' && i.id === 'fx.glow');
  assert.equal(item(doc).status, 'applied');
  const lacking = structuredClone(doc); lacking.effects['fx.glow'].parameters.edge = 'color.nope'; lacking.hash = packHash(lacking);
  assert.deepEqual([item(lacking).status, /has no color\.nope/.test(item(lacking).why)], ['declined', true]);
});

test('contrast: text whose luminance a translucent backdrop can reach counts as 1:1', () => {
  const grey = (x: number, alpha = 1) => ({ colorSpace: 'srgb', components: [x, x, x], alpha });
  const on = (bg: any) => (id: string) => (id === 'color.background' ? bg : null);
  // half-transparent black shows anything from black to mid grey
  assert.equal(worstContrast(grey(0.3), 'color.background', on(grey(0, 0.5))), 1);
  assert.ok(worstContrast(grey(1), 'color.background', on(grey(0, 0.5))) > 3);
  assert.ok(worstContrast(grey(0.3), 'color.background', on(grey(0))) > 1.5, 'an opaque one shows only itself');
  // two opaque surfaces have nothing between them
  const cards: Record<string, any> = { 'color.background': grey(0), 'color.surface': grey(1), 'color.surface.raised': grey(0.5, 0.2) };
  assert.ok(worstContrast(grey(0.5), 'color.surface.raised', (id) => cards[id] ?? null) > 1.2);
});
