// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { archiveSource } from '../src/archive.ts';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { samples, zip } from './helpers.ts';

const packEntries = (dir: string) => directorySource(dir).files.map((f) => ({ name: f.rel, data: fs.readFileSync(path.join(dir, f.rel)), deflate: true }));
const errorsOf = (buf: Buffer) => [...new Set(check(loadModel(archiveSource(buf, 'test.icetheme')), { state: 'submitted', trust: 'untrusted' }).filter((f) => f.severity === 'error').map((f) => f.rule))].sort();

test('a zipped pack compiles to the same hash as its folder', () => {
  const dir = path.join(samples, 'minimal');
  const a = compile(directorySource(dir), { state: 'submitted', trust: 'untrusted' });
  const b = compile(archiveSource(zip(packEntries(dir)), 'minimal.icetheme'), { state: 'submitted', trust: 'untrusted' });
  assert.ok(a.ok && b.ok);
  assert.equal(a.compiled!.hash, b.compiled!.hash);
});

test('symlinks, traversal and hidden entries are refused', () => {
  const base = packEntries(path.join(samples, 'minimal'));
  assert.deepEqual(errorsOf(zip([...base, { name: 'tokens/x.tokens.json', data: Buffer.from('/etc/passwd'), symlink: true }])), ['archive']);
  assert.deepEqual(errorsOf(zip([...base, { name: '../evil.json', data: Buffer.from('{}') }])), ['archive']);
  assert.deepEqual(errorsOf(zip([...base, { name: 'assets/.secret.txt', data: Buffer.from('x') }])), ['archive']);
});

test('a zip bomb is refused by its compression ratio, without inflating it', () => {
  const base = packEntries(path.join(samples, 'minimal'));
  const errs = check(loadModel(archiveSource(zip([...base, { name: 'assets/big.txt', data: Buffer.alloc(4_000_000), deflate: true }]), 'bomb')), { state: 'draft', trust: 'untrusted' });
  assert.ok(errs.some((f) => f.rule === 'archive' && /compression ratio/.test(f.message)));
});

test('damaged and non-zip input is an archive error, not a crash', () => {
  assert.deepEqual(errorsOf(Buffer.from('not a zip at all, just text')), ['archive', 'schema']);
});
