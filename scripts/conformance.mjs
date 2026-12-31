#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Runs the conformance suite's core against a receiver's harness (docs/spec/reference/conformance.md):
// every canonical-JSON vector, every load case in spec/conformance/load/ and the compiled fixtures in
// spec/samples/compiled/. The harness is any command that speaks the harness protocol on stdin and stdout.
// Usage: node scripts/conformance.mjs [--harness "<command>"] [--json]   (default: the reference harness)
import { spawn } from 'node:child_process';
import readline from 'node:readline';
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const args = process.argv.slice(2);
const flag = (n) => { const i = args.indexOf(n); return i >= 0 ? args[i + 1] : undefined; };
const command = flag('--harness') ?? `"${process.execPath}" "${path.join(ROOT, 'scripts/harness-reference.mjs')}"`;
const child = spawn(command, { shell: true, stdio: ['pipe', 'pipe', 'inherit'] });
const lines = readline.createInterface({ input: child.stdout })[Symbol.asyncIterator]();
let next = 0;
async function ask(req) {
  const id = ++next;
  child.stdin.write(`${JSON.stringify({ id, ...req })}\n`);
  const r = await Promise.race([lines.next(), new Promise((_, rej) => setTimeout(() => rej(new Error('harness timed out')), 30000))]);
  if (r.done) throw new Error('harness closed its output');
  const res = JSON.parse(r.value);
  if (res.id !== id) throw new Error(`harness answered request ${res.id} to request ${id}`);
  return res;
}
const results = [];
const record = (kind, id, ok, detail) => results.push({ kind, id, ok, ...(ok ? {} : { detail }) });

const hello = await ask({ op: 'hello' });
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
for (const v of JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/conformance/jcs-vectors.json'), 'utf8')).vectors) {
  const r = await ask({ op: 'canonicalize', json: v.json });
  if (v.refuse) record('jcs', v.id, 'refused' in r, `expected a refusal, got ${JSON.stringify(r.canonical ?? r.error)}`);
  else record('jcs', v.id, r.canonical === v.canonical && sha(r.canonical) === v.sha256, `expected ${v.canonical.slice(0, 80)}, got ${String(r.canonical ?? r.refused ?? r.error).slice(0, 80)}`);
}
const loadDirs = [
  ...fs.readdirSync(path.join(ROOT, 'spec/conformance/load')).map((d) => path.join(ROOT, 'spec/conformance/load', d)),
  ...fs.readdirSync(path.join(ROOT, 'spec/samples/compiled')).map((d) => path.join(ROOT, 'spec/samples/compiled', d)),
];
for (const dir of loadDirs.sort()) {
  const expect = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
  const r = await ask({ op: 'load', compiled: path.join(dir, 'compiled.json'), trust: 'untrusted' });
  const id = path.relative(ROOT, dir);
  if (expect.applies) record('load', id, r.outcome === 'applied', `expected it applied; got ${r.outcome} ${JSON.stringify(r.refusals ?? r.error)}`);
  else {
    const got = [...new Set(r.refusals ?? [])].sort().join(',');
    record('load', id, r.outcome === 'refused' && got === [...expect.refuses].sort().join(','), `expected refused by ${expect.refuses.join(', ')}; got ${r.outcome ?? 'error'} ${got || r.error || ''}`);
  }
}
child.stdin.end();
const passed = results.filter((r) => r.ok).length;
if (args.includes('--json')) process.stdout.write(`${JSON.stringify({ harness: hello, passed, total: results.length, results }, null, 1)}\n`);
else {
  for (const r of results.filter((x) => !x.ok)) console.log(`FAIL ${r.kind.padEnd(4)} ${r.id}: ${r.detail}`);
  console.log(`conformance (${hello.receiver ?? 'unknown'} harness): ${passed}/${results.length} pass`);
}
process.exitCode = passed === results.length ? 0 : 1;
