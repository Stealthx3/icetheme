// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile, RECEIVERS } from '../src/compile.ts';
import { fitReport, verifyCompiled } from '../src/fit.ts';
import { validate, ROOT } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';
import { samples } from './helpers.ts';

const full = () => compile(directorySource(path.join(samples, 'full')), { state: 'submitted', trust: 'trusted' });
const write = (r: ReturnType<typeof full>) => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-test-'));
  for (const [rel, buf] of r.files) { const f = path.join(dir, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); }
  fs.writeFileSync(path.join(dir, 'compiled.json'), JSON.stringify(r.compiled));
  return dir;
};

test('the full sample compiles to a schema-valid, verified compiled pack', () => {
  const r = full();
  assert.ok(r.ok, r.findings.map((f) => f.message).join('\n'));
  assert.deepEqual(validate('compiled-pack.schema.json', r.compiled), []);
  assert.deepEqual(Object.keys(r.compiled!.variants), ['default', 'preset=high-contrast', 'scheme=light', 'scheme=light,preset=high-contrast']);
  assert.equal(r.compiled!.coverage.minTrust, 'trusted');
  const dir = write(r);
  assert.deepEqual(verifyCompiled(r.compiled, dir), []);
});

test('compiling is deterministic', () => {
  assert.equal(full().compiled!.hash, full().compiled!.hash);
});

test('every role is resolved in every variant', () => {
  const c = full().compiled!;
  for (const [k, v] of Object.entries<any>(c.variants)) for (const role of Object.keys(c.coverage.roles)) assert.ok(v[role], `${role} missing in ${k}`);
});

test('compose overlay uses dp and sp; qml uses px; web keeps the pack units', () => {
  const c = full().compiled!;
  assert.equal(c.overlays.compose.default['radius.card'].value.unit, 'dp');
  assert.equal(c.overlays.compose.default['type.display'].value.fontSize.unit, 'sp');
  assert.equal(c.overlays.compose.default['type.display'].value.fontSize.value, 36);
  assert.equal(c.overlays.qml.default['type.display'].value.fontSize.unit, 'px');
  assert.equal(c.variants.default['type.display'].value.fontSize.unit, 'rem');
  assert.equal(c.overlays.web, undefined);
});

test('a changed compiled pack or asset is refused (integrity)', () => {
  const r = full(), dir = write(r);
  const tampered = JSON.parse(JSON.stringify(r.compiled));
  tampered.variants.default['color.text'].value.hex = '#000000';
  assert.deepEqual(verifyCompiled(tampered, dir).map((p) => p.rule), ['integrity']);
  fs.writeFileSync(path.join(dir, 'preview/layout.svg'), '<svg/>');
  assert.ok(verifyCompiled(r.compiled, dir).some((p) => p.rule === 'integrity' && /preview/.test(p.message)));
  const future: any = { ...r.compiled, spec: '0.9.0' }; future.hash = packHash(future);
  assert.ok(verifyCompiled(future).some((p) => /spec 0\.9\.0/.test(p.message)));
});

test('fit reports for all three receivers are schema-valid', () => {
  const r = full(), dir = write(r);
  for (const rid of RECEIVERS) {
    const decl = JSON.parse(fs.readFileSync(path.join(ROOT, `spec/examples/receiver.${rid}.json`), 'utf8'));
    for (const trust of ['untrusted', 'trusted'] as const) {
      const fit = fitReport(r.compiled, decl, { trust, assetsDir: dir });
      assert.deepEqual(validate('fit-report.schema.json', fit), [], `${rid}/${trust}`);
      assert.notEqual(fit.outcome, 'refused');
      if (trust === 'untrusted') assert.ok(fit.items.some((i: any) => i.rule === 'trust'), 'untrusted declines the trusted parts');
    }
  }
});

test('a fit report refuses a tampered pack', () => {
  const r = full(), dir = write(r);
  const decl = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/receiver.web.json'), 'utf8'));
  const fit = fitReport({ ...r.compiled, pack: { ...r.compiled!.pack, version: '9.9.9' } }, decl, { trust: 'trusted', assetsDir: dir });
  assert.equal(fit.outcome, 'refused');
  assert.equal(fit.refusals[0].rule, 'integrity');
  assert.deepEqual(validate('fit-report.schema.json', fit), []);
});
