// SPDX-License-Identifier: MIT
// Phase 3 spike checks (npm run spike-test): the spike web receiver against the compiler's own output.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { canonicalize, verify, buildSheet, variantKey } from './ice-receiver.mjs';
import { canonicalize as compilerJcs } from '../../dist/src/jcs.js';

const root = path.resolve(import.meta.dirname, '../..');
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-spike-'));
execFileSync(process.execPath, [path.join(root, 'dist/src/cli.js'), 'compile', path.join(root, 'packs/glacier'), '--out', out], { stdio: 'ignore' });
const glacier = JSON.parse(fs.readFileSync(path.join(out, 'compiled.json'), 'utf8'));
const profile = (a) => JSON.parse(fs.readFileSync(path.join(root, 'spike/profiles', `${a}.json`), 'utf8'));

test('canonical JSON matches the compiler on Glacier and the compiled fixtures', () => {
  const docs = [glacier, ...['hash-mismatch', 'asset-mismatch'].map((f) => JSON.parse(fs.readFileSync(path.join(root, 'spec/samples/compiled', f, 'compiled.json'), 'utf8')))];
  for (const d of docs) assert.equal(canonicalize(d), compilerJcs(d));
  for (const n of [0, -0, 1, 0.1, 1e21, 1e-7, 123456789.125, 5e-324, 2 ** 53]) assert.equal(canonicalize(n), compilerJcs(n));
});

test('R2: Glacier verifies; a changed value or an unknown spec is refused', async () => {
  assert.deepEqual(await verify(glacier), []);
  const changed = structuredClone(glacier);
  changed.variants.default['color.accent'].value.hex = '#ff0000';
  assert.equal((await verify(changed))[0].rule, 'integrity');
  assert.ok((await verify({ ...glacier, spec: '9.0.0' })).some((p) => /not supported/.test(p.message)));
});

test('variant keys follow the compiler', () => {
  assert.equal(variantKey(glacier, {}), 'default');
  assert.equal(variantKey(glacier, { scheme: 'dark' }), 'default');
  assert.equal(variantKey(glacier, { scheme: 'light', preset: 'high-contrast' }), 'scheme=light,preset=high-contrast');
  assert.equal(variantKey(glacier, { scheme: 'sepia' }), 'default');
});

for (const app of ['icerom', 'icefin']) test(`${app}: every role target and derivation lands in the sheet`, () => {
  const p = profile(app);
  const { css, keys, unmapped } = buildSheet(glacier, { profile: p });
  assert.deepEqual(unmapped, []);
  assert.deepEqual(keys, Object.keys(p.contextSelectors));
  const targets = [...Object.values(p.roles).flat(), ...(p.derive ?? []).map((d) => d.target)].map((t) => t.split('|')[0]);
  for (const t of targets) assert.match(css, new RegExp(`^  ${t}: `, 'm'), t);
  assert.doesNotMatch(css, /undefined|NaN/);
});
