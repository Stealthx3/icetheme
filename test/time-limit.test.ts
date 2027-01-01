// SPDX-License-Identifier: MIT
// The time limit of the browser trials: a run that hangs ends with an error and says what it still holds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { ROOT } from '../src/spec.ts';

function run(body: string, ms = 1500) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-limit-')), file = path.join(dir, 'run.mjs');
  fs.writeFileSync(file, `import { spawn } from 'node:child_process';\nimport { withTimeLimit } from ${JSON.stringify(pathToFileURL(path.join(ROOT, 'scripts/time-limit.mjs')).href)};\nawait withTimeLimit(import.meta.url, ${ms});\n${body}\n`);
  try { return spawnSync(process.execPath, [file, 'one'], { encoding: 'utf8', timeout: 30000 }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
}

test('a run that ends in time keeps its words, its arguments and its exit code', () => {
  for (const code of [0, 3]) {
    const r = run(`console.log('ran once with', process.argv[2]); process.exit(${code});`, 20000);
    assert.deepEqual([r.status, r.stdout, r.stderr], [code, 'ran once with one\n', '']);
  }
});

test('a run that is through but never ends keeps its verdict, and says so', () => {
  // as Node 24 does at times: `process.exit()` waits for a thread of V8 that waits for the main one
  const never = (code: number) => `process.on('exit', () => Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0)); console.log('ran'); process.exit(${code});`;
  for (const code of [0, 3]) {
    const r = run(never(code), 20000);
    assert.deepEqual([r.status, r.stdout], [code, 'ran\n']);
    assert.match(r.stderr, /^it was through, with exit code \d, but Node didn't end/);
  }
  const broken = run(never(0).replace("console.log('ran');", "throw new Error('broken');"), 20000);
  assert.equal(broken.status, 1, 'an error that nobody caught is no verdict of 0');
});

test('a run that hangs ends with an error, and says what is still open', { skip: process.platform !== 'linux' && 'reads /proc' }, () => {
  const waits = run("const c = spawn('sleep', ['60']); console.log(c.pid); setInterval(() => {}, 1000);");
  assert.equal(waits.status, 1);
  assert.match(waits.stderr, /^FAIL it took longer than 1\.5 seconds/);
  assert.match(waits.stderr, /processes it started: sleep\n/);
  assert.match(waits.stderr, /still open in Node: .*Timeout/);
  const state = (() => { try { return fs.readFileSync(`/proc/${waits.stdout.trim()}/stat`, 'utf8').split(') ')[1][0]; } catch { return 'gone'; } })();
  assert.match(state, /^(gone|Z)$/, 'what it started goes too');
  // stuck outside of its own loop, as in a `process.exit()` that never comes back
  const stuck = run('for (;;);');
  assert.equal(stuck.status, 1);
  assert.match(stuck.stderr, /threads: .*in /);
  assert.doesNotMatch(stuck.stderr, /still open in Node/);
});
