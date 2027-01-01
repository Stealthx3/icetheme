// SPDX-License-Identifier: MIT
// Phase 2 exit test (plan §9): the Glacier pack compiles for all three receivers, end to end through the CLI;
// the hostile samples failing with the right rule ids is test/samples.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, validate } from '../src/spec.ts';

const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, 'dist/src/cli.js'), ...args], { encoding: 'utf8' });
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-exit-'));
const glacier = path.join(ROOT, 'packs/glacier');
/** Whether Glacier ships its DejaVu Sans yet (the theme thread's fix for exchange log row 1). */
const shipsDejaVu = (JSON.parse(fs.readFileSync(path.join(glacier, 'theme.json'), 'utf8')).fonts ?? []).some((f: any) => f.family === 'DejaVu Sans');
/** Whether Glacier names its licence texts yet (rule license-files, H1); until then it can only be a draft. */
const glacierManifest = JSON.parse(fs.readFileSync(path.join(glacier, 'theme.json'), 'utf8'));
const licensed = !!glacierManifest.licenseFiles?.length && (glacierManifest.fonts ?? []).every((f: any) => f.licenseFile);
const state = licensed ? 'published' : 'draft';

test(`Glacier is clean as an untrusted pack (${state}), and its animations wait for a yes`, () => {
  const r = cli('check', glacier, '--state', state, '--trust', 'untrusted', '--json');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  // Spec 0.2's `font-files` warns while Glacier names DejaVu Sans without shipping it (exchange log row 1, for
  // the theme thread, which owns packs/); every other finding still fails this test.
  const all = JSON.parse(r.stdout), waits = (f: any) => f.rule === 'consent' && f.severity === 'warning' && f.message.startsWith("the pack's 2 animations need the `animations` answer");
  assert.equal(all.filter(waits).length, 1);
  assert.deepEqual(all.filter((f: any) => !waits(f) && !(f.rule === 'font-files' && f.severity === 'warning' && !shipsDejaVu) && !(f.rule === 'license-files' && f.severity === 'warning' && !licensed)), []);
});

test('Glacier compiles, with overlays for qml and compose, and verifies', () => {
  const r = cli('compile', glacier, '--out', out, '--state', state, '--trust', 'untrusted');
  assert.equal(r.status, 0, r.stdout + r.stderr);
  const c = JSON.parse(fs.readFileSync(path.join(out, 'compiled.json'), 'utf8'));
  assert.deepEqual(validate('compiled-pack.schema.json', c), []);
  assert.deepEqual(Object.keys(c.variants).sort(), ['default', 'preset=high-contrast', 'scheme=light', 'scheme=light,preset=high-contrast']);
  assert.deepEqual(Object.keys(c.overlays).sort(), ['compose', 'qml']);
  assert.deepEqual(c.overlays.compose.default['radius.card'].value, { value: 12, unit: 'dp' }, 'the receiver context reaches the compose overlay');
  assert.equal(c.overlays.qml.default['type.display'].value.fontSize.unit, 'px');
  assert.equal(c.coverage.minTrust, 'untrusted');
  assert.equal(cli('verify', path.join(out, 'compiled.json')).status, 0);
});

for (const rid of ['web', 'qml', 'compose']) {
  test(`Glacier's fit report on the ${rid} receiver is applied, not refused`, () => {
    const file = path.join(out, `fit.${rid}.json`);
    const r = cli('fit', path.join(out, 'compiled.json'), '--receiver', path.join(ROOT, `spec/examples/receiver.${rid}.json`), '--trust', 'untrusted', '--out', file);
    assert.equal(r.status, 0, r.stdout + r.stderr);
    const fit = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.deepEqual(validate('fit-report.schema.json', fit), []);
    assert.notEqual(fit.outcome, 'refused');
    // Every role group applies, except that the compose receiver (systemFonts: false) can't load DejaVu Sans
    // by name while Glacier doesn't ship it, and uses the app's font (rule font-files, exchange log row 1).
    const notApplied = fit.items.filter((i: any) => i.kind === 'role-group' && i.status !== 'applied');
    const fontAdapted = rid === 'compose' && !shipsDejaVu;
    assert.deepEqual(notApplied.map((i: any) => `${i.id}:${i.status}`), fontAdapted ? ['type:adapted'] : [], 'every role group applies');
    if (fontAdapted) assert.match(notApplied[0].how, /system-ui for DejaVu Sans/); // the next generic family in its list
  });
}

test('the same pack compiles to the same hash twice', () => {
  const a = cli('compile', glacier, '--out', path.join(out, 'a'));
  const b = cli('compile', glacier, '--out', path.join(out, 'b'));
  assert.equal(a.status, 0); assert.equal(b.status, 0);
  const h = (d: string) => JSON.parse(fs.readFileSync(path.join(out, d, 'compiled.json'), 'utf8')).hash;
  assert.equal(h('a'), h('b'));
});

test('the CLI exits 1 on a refused pack and 2 on bad usage', () => {
  assert.equal(cli('check', path.join(ROOT, 'spec/samples/hostile/flash')).status, 1);
  assert.equal(cli('compile').status, 2);
  assert.equal(cli('check', glacier, '--state', 'nonsense').status, 2);
});

test('compile writes only inside --out', async () => {
  const { insideOut } = await import('../src/cli.ts');
  const o = path.resolve(out, 'guard');
  assert.equal(insideOut(o, 'assets/a.png'), path.join(o, 'assets', 'a.png'));
  for (const bad of ['../x', 'assets/../../x', '/etc/passwd', '', 'compiled.json', 'a\\b']) assert.equal(insideOut(o, bad), null, bad);
});
