// SPDX-License-Identifier: MIT
// The conformance suite tests receivers with its own cases and never reads this repository's packs. So every pack in
// packs/ and every profile in profiles/ goes through its reference harness here, the way a receiver would load them.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { compile } from '../src/compile.ts';
import { directorySource } from '../src/source.ts';
import { ROOT } from '../src/spec.ts';

/** Asks the harness everything at once: one answer for each request, by id. */
function ask(requests: Record<string, object>): Record<string, any> {
  const input = Object.entries(requests).map(([id, q]) => JSON.stringify({ id, ...q }) + '\n').join('');
  const r = spawnSync(process.execPath, [path.join(ROOT, 'scripts/harness-reference.mjs')], { input, encoding: 'utf8', maxBuffer: 1 << 26, timeout: 120_000 });
  const answers = Object.fromEntries(r.stdout.split('\n').filter(Boolean).map((l) => JSON.parse(l)).map((a) => [a.id, a]));
  assert.deepEqual(Object.keys(answers).sort(), Object.keys(requests).sort(), `an answer to each request\n${r.stderr}`);
  return answers;
}

test('the reference harness accepts every pack and profile here, draws every colour, and refuses a damaged pack', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-packs-'));
  try {
    const requests: Record<string, any> = {}, packs = fs.readdirSync(path.join(ROOT, 'packs')).filter((n) => fs.existsSync(path.join(ROOT, 'packs', n, 'theme.json')));
    const write = (name: string, json: string, files: Map<string, Buffer>) => {
      for (const [rel, bytes] of [...files, ['compiled.json', Buffer.from(json)] as const]) { const f = path.join(tmp, name, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, bytes); }
      requests[`load ${name}`] = { op: 'load', compiled: path.join(tmp, name, 'compiled.json'), trust: 'untrusted' };
    };
    for (const name of packs) {
      // as a draft: some packs keep their app's own low contrast, and the state never changes what is compiled
      const built = compile(directorySource(path.join(ROOT, 'packs', name)), { state: 'draft', trust: 'untrusted', audio: false });
      assert.ok(built.ok, `${name}: ${built.findings.map((f) => f.message).join('\n')}`);
      const doc = built.compiled!, json = JSON.stringify(doc);
      write(name, json, built.files);
      const tokens = Object.keys(doc.variants.default).filter((k) => doc.variants.default[k].type === 'color');
      for (const scheme of ['dark', 'light']) requests[`colors ${name} ${scheme}`] = { op: 'colors', compiled: path.join(tmp, name, 'compiled.json'), contexts: { scheme }, tokens };
      if (name !== packs[0]) continue;
      const accent = doc.variants.default['color.accent'].value; // one colour changed after compiling: still a valid document, no longer this pack
      accent.components = accent.components.map((c: number) => 1 - c);
      write('damaged', JSON.stringify(doc), built.files);
    }
    const profiles = fs.readdirSync(path.join(ROOT, 'profiles')).filter((f) => f.endsWith('.json'));
    for (const f of profiles) requests[`profile ${f}`] = { op: 'profile', profile: path.join(ROOT, 'profiles', f) };
    assert.ok(packs.length >= 14 && profiles.length >= 3, 'the packs and profiles were found');

    const { 'load damaged': damaged, ...answers } = ask(requests);
    assert.deepEqual([damaged.outcome, damaged.refusals], ['refused', ['integrity']]);
    for (const [id, a] of Object.entries(answers)) {
      if (!id.startsWith('colors ')) { assert.equal(a.outcome, 'accepted', `${id}: ${JSON.stringify(a)}`); continue; }
      assert.deepEqual(Object.keys(a.colors ?? {}).sort(), [...requests[id].tokens].sort(), id);
      for (const [token, hex] of Object.entries<string>(a.colors)) assert.match(hex, /^#([0-9a-f]{6}|[0-9a-f]{8})$/, `${id} ${token}`);
    }
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
});
