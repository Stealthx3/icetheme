// SPDX-License-Identifier: MIT
// The review of #7 (spec 0.2 part 2): asset paths and sizes (blocker 2), the schema bar for R2 step 1
// (blocker 3), platform settings only where declared (blocker 4), clean packs (blocker 5) and font-files in
// every variant and type token (blocker 6). The block plan's cases are in webplan.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { fitReport, verifyCompiled, verifyCompiledBytes, selectableContexts } from '../src/fit.ts';
import { ROOT, policy } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const web = read('spec/examples/receiver.web.json');
const profile = read('spec/examples/app-profile.icerom.json');
/** Glacier compiled into a folder, so asset checks can read its files. */
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-r7-'));
const r = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted', audio: false });
for (const [rel, buf] of r.files) { fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true }); fs.writeFileSync(path.join(out, rel), buf); }
const glacier = r.compiled as any;
const rehash = (d: any) => { d.hash = packHash(d); return d; };
const copy = (fn: (d: any) => void) => { const d = structuredClone(glacier); fn(d); return rehash(d); };

test('blocker 2: an asset path must be relative and inside the pack, with no scheme', () => {
  for (const p of ['https://evil.invalid/x.svg', '/etc/passwd', '../outside.svg', 'preview/../../x.svg', '.hidden/x.svg', 'a\\b.svg']) {
    const d = copy((x) => { x.preview.layout.path = p; });
    assert.ok(verifyCompiled(d, out).some((e) => e.rule === 'schema'), p);
  }
});

test('blocker 2: an asset\'s size is checked against its bytes and the limit before it is hashed', () => {
  const wrong = copy((x) => { x.preview.layout.bytes += 1; });
  assert.match(verifyCompiled(wrong, out).map((e) => e.message).join('\n'), /bytes, not the \d+ its entry says/);
  assert.deepEqual(verifyCompiled(glacier, out), []);
});

test('blocker 3: R2 step 1 refuses what the schema refuses, from the bytes: size, strict JSON, typed tokens', () => {
  assert.match(verifyCompiledBytes(Buffer.alloc(policy.receiver.maxCompiledBytes + 1, 32)).problems[0].message, /over the \d+-byte limit/);
  assert.match(verifyCompiledBytes(Buffer.from('{"a":1,"a":2}')).problems[0].message, /appears twice/);
  const colourString = copy((x) => { x.variants.default['color.text'] = { type: 'color', value: '#ffffff' }; });
  assert.ok(verifyCompiled(colourString).some((e) => e.rule === 'schema'));
});

test('blocker 4: a declaration that omits platformSettings reads none; one that lists a setting reads it', () => {
  const { platformSettings: _, ...none } = web;
  const contextOf = (rec: any) => fitReport(glacier, rec, { profile, trust: 'untrusted', assetsDir: out }).items.find((i: any) => i.kind === 'context' && i.id === 'preset');
  assert.equal(contextOf(none).status, 'adapted');
  assert.equal(contextOf(web).status, 'applied');
  assert.deepEqual(selectableContexts(glacier, profile, none).preset, ['default']);
});

test('blocker 5: empty slots the app covers don\'t stop a pack being clean', () => {
  const fit = fitReport(glacier, web, { profile, trust: 'untrusted', assetsDir: out });
  const slots = fit.items.filter((i: any) => i.kind === 'slot');
  assert.ok(slots.length > 0);
  assert.ok(slots.every((i: any) => i.status === 'applied'), JSON.stringify(slots.filter((i: any) => i.status !== 'applied')));
});

test('blocker 6: font-files reads every variant and every type token, and generic names ignore case', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-fonts-'));
  fs.cpSync(path.join(ROOT, 'spec/samples/full'), dir, { recursive: true });
  const base = path.join(dir, 'tokens/base.tokens.json');
  const t = JSON.parse(fs.readFileSync(base, 'utf8'));
  t.font.body.$value = ['System-UI', 'sans-serif']; // generic, written in capitals
  t.type.body.$value.fontFamily = ['Named Directly', 'serif']; // a family named in a type token itself
  fs.writeFileSync(base, JSON.stringify(t));
  const found = check(loadModel(directorySource(dir)), { state: 'draft', trust: 'untrusted', audio: false }).filter((f) => f.rule === 'font-files');
  assert.ok(found.some((f) => /type.body names "Named Directly" first/.test(f.message) && /"serif" is used/.test(f.message)));
  assert.ok(!found.some((f) => /System-UI/.test(f.message)));
});
