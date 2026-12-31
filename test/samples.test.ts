// SPDX-License-Identifier: MIT
// Conformance: every sample pack fails with exactly the rule ids its expect.json names (errors only).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { rules } from '../src/spec.ts';
import { samples } from './helpers.ts';

const dirs = [
  ...['minimal', 'full', 'behaviour'].map((d) => path.join(samples, d)),
  ...fs.readdirSync(path.join(samples, 'hostile')).sort().map((d) => path.join(samples, 'hostile', d)),
];

for (const dir of dirs) {
  const label = path.relative(samples, dir);
  test(`sample ${label}`, () => {
    const expect = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
    const findings = check(loadModel(directorySource(dir)), { state: expect.state, trust: expect.trust });
    for (const f of findings) assert.ok(rules.some((r) => r.id === f.rule), `unknown rule ${f.rule}`);
    const errors = [...new Set(findings.filter((f) => f.severity === 'error').map((f) => f.rule))].sort();
    for (const rule of expect.warns ?? []) assert.ok(findings.some((f) => f.rule === rule && f.severity === 'warning'), `a warning of ${rule}`);
    assert.deepEqual(errors, [...expect.fails].sort(), findings.map((f) => `${f.severity} ${f.rule}: ${f.message} [${f.path}]`).join('\n'));
  });
}

// Compiled-pack fixtures for receivers: each must be refused with the rule ids its expect.json names.
import { verifyCompiled } from '../src/fit.ts';
const compiledDir = path.join(samples, 'compiled');
for (const name of fs.readdirSync(compiledDir).sort()) {
  test(`compiled fixture ${name}`, () => {
    const dir = path.join(compiledDir, name);
    const expect = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
    const doc = JSON.parse(fs.readFileSync(path.join(dir, 'compiled.json'), 'utf8'));
    assert.deepEqual([...new Set(verifyCompiled(doc, dir).map((p) => p.rule))].sort(), [...expect.refuses].sort());
  });
}
