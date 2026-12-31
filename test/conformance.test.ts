// SPDX-License-Identifier: MIT
// The conformance suite's core (G10, G17): the committed suite is what the generator makes from the current
// compiler, and the reference harness passes every case.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../src/spec.ts';
import { strictJson } from '../src/json.ts';

const files = (dir: string): string[] => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name))).sort();

test('spec/conformance is what scripts/make-conformance.mjs makes from the current compiler', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-conf-'));
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/make-conformance.mjs'), '--out', tmp], { encoding: 'utf8' });
  assert.equal(r.status, 0, r.stderr);
  const committed = path.join(ROOT, 'spec/conformance');
  assert.deepEqual(files(tmp), files(committed));
  for (const f of files(tmp)) assert.ok(fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(committed, f))), `${f} differs: run node scripts/make-conformance.mjs`);
});

test('the reference harness passes the whole core suite', () => {
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/conformance.mjs'), '--json'], { encoding: 'utf8' });
  const out = JSON.parse(r.stdout);
  assert.equal(r.status, 0, out.results.filter((x: any) => !x.ok).map((x: any) => `${x.id}: ${x.detail}`).join('\n'));
  assert.ok(out.total >= 80);
});

test('strict JSON refuses duplicate names (escaped or not), lone surrogates and deep nesting; accepts ordinary JSON', () => {
  assert.ok(strictJson('{"a":1,"b":{"a":2},"c":[{"a":3}]}').ok);
  assert.ok(strictJson('{"s":"a \\"quoted\\" {brace}","t":"x"}').ok);
  for (const bad of ['{"a":1,"a":2}', '{"a":1,"\\u0061":2}', '{"x":{"k":1,"k":1}}', '["\\ud800"]', '[' .repeat(40) + ']'.repeat(40)]) assert.equal(strictJson(bad).ok, false, bad);
});
