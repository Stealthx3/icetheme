// SPDX-License-Identifier: MIT
// Spec 0.2 app profiles: validation (G8), target objects (G6), contexts and pins (G4, G5), role coverage and
// partial regions in fit reports (G7, G1), fixed-pair contrast (G15), and profile-check against a catalog (G3).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { fitReport, fixedPairFindings } from '../src/fit.ts';
import { validateProfile, profileCheck, readCatalog, targetsOf } from '../src/profile.ts';
import { validate, ROOT } from '../src/spec.ts';
import { main } from '../src/cli.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const example = () => read('spec/examples/app-profile.icerom.json');
const web = read('spec/examples/receiver.web.json');
const compose = read('spec/examples/receiver.compose.json');
const glacier = (() => {
  const r = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(r.ok);
  return r.compiled as any;
})();
const minimalProfile = (over: Record<string, unknown> = {}) => ({
  format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0.0.0-test', receiver: 'compose',
  roles: { 'color.background': ['cs.background'], 'color.text': ['cs.onSurface'] }, capabilities: { color: 1 }, ...over,
});
const items = (fit: any, kind: string) => fit.items.filter((i: any) => i.kind === kind);

test('the 0.2 example profile validates and every target is in its catalog', () => {
  const p = example();
  assert.deepEqual(validateProfile(p), []);
  assert.deepEqual(profileCheck(p, readCatalog(fs.readFileSync(path.join(ROOT, 'test/fixtures/catalog.icerom.txt'), 'utf8'))), []);
});

test('G6: targets may be objects with a part and a colour format; both are checked against the role type', () => {
  const ts = targetsOf(example());
  assert.ok(ts.some((t) => t.name === '--r-font-size-md' && t.part === 'fontSize'));
  assert.ok(ts.some((t) => t.name === '--v-theme-primary' && t.format === 'rgb-channels-comma'));
  const bad = minimalProfile({ roles: { 'color.text': [{ name: 'x', part: 'fontSize' }], 'type.body': [{ name: 'y', format: 'rgb-channels' }], 'radius.card': [{ name: 'z', part: 'nope' }] } });
  const msgs = validateProfile(bad).map((p) => p.message).join('\n');
  assert.match(msgs, /nope|must be equal to one of the allowed values/); // the schema refuses an unknown part first
  const typed = minimalProfile({ roles: { 'color.text': [{ name: 'x', part: 'fontSize' }], 'type.body': [{ name: 'y', format: 'rgb-channels' }] } });
  const m2 = validateProfile(typed).map((p) => p.message).join('\n');
  assert.match(m2, /x: a color has no part fontSize/);
  assert.match(m2, /y: format rgb-channels needs a colour/);
});

test('G8: profiles with unknown fields, roles, modifiers or ids are refused, and `fit` exits 2 on one', () => {
  assert.ok(validateProfile({ ...minimalProfile(), contextSelectors: {} }).some((p) => /additional properties/.test(p.message)));
  const msgs = validateProfile(minimalProfile({
    roles: { 'color.nope': ['x'] }, slots: ['wallpaper.bad'], contexts: { weather: { source: 'app' } },
    fixedPairs: [{ role: 'radius.card', against: '#ffffff', where: 'x' }], pins: [{ screen: 'login', contexts: { scheme: 'dark' }, why: 'x' }],
  })).map((p) => p.message).join('\n');
  for (const want of [/unknown role color.nope/, /unknown slot wallpaper.bad/, /unknown modifier weather/, /radius.card is not a colour role/, /screen login, which is not in screens/]) assert.match(msgs, want);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-profile-'));
  fs.writeFileSync(path.join(dir, 'compiled.json'), JSON.stringify(glacier));
  fs.writeFileSync(path.join(dir, 'bad.json'), JSON.stringify({ ...minimalProfile(), contextSelectors: {} }));
  const err = console.error; console.error = () => {};
  try { assert.equal(main(['fit', path.join(dir, 'compiled.json'), '--receiver', path.join(ROOT, 'spec/examples/receiver.compose.json'), '--profile', path.join(dir, 'bad.json')]), 2); }
  finally { console.error = err; }
});

test('G4: web contexts need conditions; `values`, `web` and selector pins are web only', () => {
  const msgs = validateProfile(minimalProfile({
    contexts: { scheme: { source: 'app', values: { dark: {} } } }, web: { scopes: [':root'] }, pins: [{ selector: '.x', contexts: { scheme: 'dark' }, why: 'x' }],
  })).map((p) => p.message).join('\n');
  for (const want of [/values are web only/, /dark needs a condition or a media query/, /`web` is for web profiles only/, /pin selector is web only/]) assert.match(msgs, want);
  const webMsgs = validateProfile({ ...example(), web: { scopes: [':root', '.v-{weather}'] } }).map((p) => p.message).join('\n');
  assert.match(webMsgs, /neither & nor a \{modifier\} placeholder/);
  assert.match(webMsgs, /unknown modifier \{weather\}/);
});

test('G7: role groups the profile draws only partly are adapted; groups it draws not at all are declined', () => {
  const fit = fitReport(glacier, compose, { profile: minimalProfile(), trust: 'untrusted' });
  const g = Object.fromEntries(items(fit, 'role-group').map((i: any) => [i.id, i]));
  assert.equal(g.surfaces.status, 'adapted');
  assert.match(g.surfaces.how, /only color.background drawn/);
  assert.match(g.surfaces.why, /no target for color.surface,/);
  assert.equal(g.status.status, 'declined');
  assert.deepEqual(validate('fit-report.schema.json', fit), []);
});

test('G7: with readsPrefix every role counts as drawn on the web; without a profile nothing changes', () => {
  const p = { ...example(), roles: { 'color.background': [] }, readsPrefix: true };
  const fit = fitReport(glacier, web, { profile: p, trust: 'untrusted' });
  assert.ok(items(fit, 'role-group').every((i: any) => i.status === 'applied'));
  const bare = fitReport(glacier, web, { trust: 'untrusted' });
  assert.ok(items(bare, 'role-group').every((i: any) => i.status === 'applied'));
  assert.equal(items(bare, 'context').length, 0);
});

test('G4, G5: each pack modifier gets a context item: the app\'s switch, the platform, fixed, or never picked', () => {
  const ctx = (contexts: any) => Object.fromEntries(items(fitReport(glacier, compose, { profile: minimalProfile({ contexts }), trust: 'untrusted' }), 'context').map((i: any) => [i.id, i]));
  let c = ctx({ scheme: { source: 'app' }, preset: { source: 'platform', platform: 'contrast' } });
  assert.equal(c.scheme.status, 'applied');
  assert.equal(c.preset.status, 'applied');
  c = ctx({ scheme: { source: 'fixed', value: 'dark' } });
  assert.equal(c.scheme.status, 'adapted');
  assert.equal(c.scheme.how, 'always dark');
  assert.equal(c.preset.status, 'adapted'); // no way to pick it: stays at the default
  assert.match(c.preset.why, /no way to pick preset/);
  const w = Object.fromEntries(items(fitReport(glacier, web, { profile: { ...example(), contexts: { scheme: { source: 'app', values: { dark: { condition: '.d' } } } } }, trust: 'untrusted' }), 'context').map((i: any) => [i.id, i]));
  assert.equal(w.scheme.status, 'adapted');
  assert.match(w.scheme.why, /never selects light/);
});

test('G1: partial regions are adapted with how "partial"', () => {
  const fit = fitReport(glacier, compose, { profile: minimalProfile({ partial: [{ where: 'plaza', why: 'its screens keep their own palette until converted' }] }), trust: 'untrusted' });
  const r = items(fit, 'region');
  assert.equal(r.length, 1);
  assert.deepEqual([r[0].id, r[0].status, r[0].how], ['plaza', 'adapted', 'partial']);
  assert.equal(fit.outcome, 'needs-review');
});

test('G15: fixed pairs are checked per variant; a warning while written, an error once submitted', () => {
  const p = example(); // the accent under hard-coded white button text, min 3:1
  const draft = fixedPairFindings(glacier, 'web', p, 'draft');
  assert.ok(draft.length >= 1 && draft.every((f) => f.rule === 'contrast-app' && f.severity === 'warning'));
  assert.ok(draft.some((f) => /variant default; it needs 3:1/.test(f.message)));
  assert.ok(!draft.some((f) => /variant scheme=light;/.test(f.message)), 'the light accent passes against white');
  assert.ok(fixedPairFindings(glacier, 'web', p, 'submitted').every((f) => f.severity === 'error'));
  const only = fixedPairFindings(glacier, 'web', { ...p, fixedPairs: [{ ...p.fixedPairs[0], when: { scheme: 'light', preset: 'default' } }] });
  // (with the preset pinned: Glacier's high-contrast preset is one dark look in both schemes)
  assert.deepEqual(only, []);
  const fit = fitReport(glacier, web, { profile: p, trust: 'untrusted', state: 'built-in' });
  assert.equal(fit.outcome, 'needs-review');
  assert.ok(fit.findings.length && fit.findings.every((f: any) => f.severity === 'error'));
  assert.deepEqual(validate('fit-report.schema.json', fit), []);
});

test('G3: profile-check names every target the catalog lacks; catalogs may be JSON or plain text', () => {
  const p = example();
  const missing = profileCheck(p, readCatalog('# nothing but\n--r-color-bg\n'));
  assert.ok(missing.some((m) => m.rule === 'target' && /--r-color-surface \(from color.surface\)/.test(m.message)));
  assert.ok(!missing.some((m) => /--r-color-bg \(/.test(m.message)));
  assert.deepEqual([...readCatalog('["a", {"name": "b"}]')], ['a', 'b']);
  assert.deepEqual([...readCatalog('{"tokens": [{"name": "c"}], "targets": ["d"]}')].sort(), ['c', 'd']);
  const out = console.log; const lines: string[] = []; console.log = (s: string) => lines.push(s);
  try {
    assert.equal(main(['profile-check', path.join(ROOT, 'spec/examples/app-profile.icerom.json'), '--catalog', path.join(ROOT, 'test/fixtures/catalog.icerom.txt')]), 0);
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'ice-cat-')), 'cat.txt');
    fs.writeFileSync(tmp, '--r-color-bg\n');
    assert.equal(main(['profile-check', path.join(ROOT, 'spec/examples/app-profile.icerom.json'), '--catalog', tmp]), 1);
  } finally { console.log = out; }
  assert.ok(lines.some((l) => /every target is in the catalog/.test(l)));
});
