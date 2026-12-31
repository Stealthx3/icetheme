// SPDX-License-Identifier: MIT
// scripts/freeze.mjs: what is frozen stays as it is, even when a change also rewrites the record; a correction raises a version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SPEC_VERSION, compiledSchemaFor, validate } from '../src/spec.ts';
import { sha256 } from '../src/hash.ts';

const SCRIPT = path.join(ROOT, 'scripts/freeze.mjs'), RUNNER = path.join(ROOT, 'scripts/conformance.mjs');
const run = (...args: string[]) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }); return { status: r.status, said: r.stdout + r.stderr }; };

/** A repository whose only commit has spec 0.2.0, the policy and suite 1.0.0 frozen. */
const REPO = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-freeze-'));
test.after(() => fs.rmSync(REPO, { recursive: true, force: true }));
const git = (...args: string[]) => { const r = spawnSync('git', ['-C', REPO, '-c', 'user.name=test', '-c', 'user.email=test', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); };
const at = (f: string) => path.join(REPO, f);
const edit = (f: string, change: (d: any) => void) => { const d = JSON.parse(fs.readFileSync(at(f), 'utf8')); change(d); fs.writeFileSync(at(f), JSON.stringify(d)); };
const RECORD = 'spec/frozen.json', SUITE = 'spec/conformance/suite.json', POLICY = 'policy/icetheme-policy.json';
fs.cpSync(path.join(ROOT, 'policy'), at('policy'), { recursive: true });
fs.cpSync(path.join(ROOT, 'spec'), at('spec'), { recursive: true });
edit(RECORD, (d) => { d.spec = {}; d.policy = {}; });
edit(SUITE, (d) => { d.version = '1.0.0'; });
for (const what of ['spec=0.2.0', 'policy=0.2.0']) assert.equal(run('--root', REPO, '--record', what).status, 0);
git('init', '-q'); git('add', '-A'); git('commit', '-q', '-m', 'frozen');

/** What the check says after a change, which is undone again. */
function after(change: () => void, ...args: string[]) {
  change();
  try { return run('--root', REPO, ...(args.length ? args : ['--base', 'HEAD'])); } finally { git('checkout', '-q', '--', '.'); git('clean', '-qfd'); }
}

test('this repository\'s frozen files are as they were recorded', () => {
  const r = run();
  assert.equal(r.status, 0, r.said);
});

test('a frozen file can\'t change, go or be joined by another, and the message says what to do', () => {
  assert.equal(after(() => {}).status, 0);
  for (const f of ['spec/schema/names.schema.json', 'spec/schema/frozen/tokens.0.1.schema.json', 'spec/receiver-standard.md', 'spec/vocabulary.json']) {
    const r = after(() => fs.appendFileSync(at(f), '\n'), '--root', REPO);
    assert.equal(r.status, 1, f);
    assert.match(r.said, new RegExp(`${f.replaceAll('.', '\\.')} changed after spec 0\\.2\\.0 was frozen: a correction needs a new version`));
  }
  assert.match(after(() => fs.rmSync(at('spec/roles.json').replace('roles.json', 'schema/actions.schema.json'))).said, /actions\.schema\.json is gone/);
  assert.match(after(() => fs.writeFileSync(at('spec/schema/more.schema.json'), '{}')).said, /more\.schema\.json is new.*next minor/);
  assert.match(after(() => fs.appendFileSync(at(POLICY), '\n')).said, /policy.*still calls itself 0\.2\.0/);
});

test('rewriting the record or the suite\'s list with the change doesn\'t help: the commit before is compared', () => {
  const names = 'spec/schema/names.schema.json';
  const both = () => { fs.appendFileSync(at(names), '\n'); edit(RECORD, (d) => { d.spec['0.2.0'].files[names] = sha256(fs.readFileSync(at(names))).slice(7); }); };
  assert.equal(after(both, '--root', REPO).status, 0, 'the files alone agree');
  assert.match(after(both).said, /record of spec 0\.2\.0 changed or is gone/);
  assert.match(after(() => edit(RECORD, (d) => { d.spec = {}; d.policy = {}; })).said, /spec 0\.2\.0 changed or is gone[^]*policy 0\.2\.0 changed or is gone/);
  const said = (change: (d: any) => void) => after(() => edit(SUITE, change));
  const a = 'conformance/load/ok-minimal/compiled.json', id = 'conformance/load/ok-minimal';
  assert.match(said((d) => { d.files[a] = '0'; d.version = '1.1.0'; }).said, /ok-minimal\/compiled\.json changed; withdraw the case/);
  assert.match(said((d) => { delete d.files[a]; d.version = '2.0.0'; }).said, /ok-minimal\/compiled\.json is gone/);
  assert.match(said((d) => { d.files['conformance/load/x/expect.json'] = '0'; }).said, /version is still 1\.0\.0/);
  assert.equal(said((d) => { d.files['conformance/load/x/expect.json'] = '0'; d.version = '1.1.0'; }).status, 0);
  assert.match(said((d) => { d.withdrawn = { [id]: 'wrong' }; }).said, /version is still 1\.0\.0/);
  assert.equal(said((d) => { d.withdrawn = { [id]: 'wrong' }; d.version = '1.1.0'; }).status, 0);
  for (const v of ['0.9.0', '1.0.0-draft']) assert.match(said((d) => { d.version = v; }).said, /version went back from 1\.0\.0/, v);
});

test('a correction is a new version: a patch of the spec, a patch of the policy, or the next minor with 0.2\'s schema kept', () => {
  const patched = () => { fs.appendFileSync(at('spec/receiver-standard.md'), '\nClearer.\n'); assert.equal(run('--root', REPO, '--record', 'spec=0.2.1').status, 0); };
  assert.equal(after(patched).status, 0);
  const again = run('--root', REPO, '--record', 'spec=0.2.0');
  assert.deepEqual([again.status, /does not come after 0\.2\.0/.test(again.said)], [2, true]);
  const stricter = () => edit(POLICY, (d) => { d.policy = '0.2.1'; });
  assert.match(after(stricter).said, /policy 0\.2\.1 is not recorded/);
  assert.equal(after(() => { stricter(); assert.equal(run('--root', REPO, '--record', 'policy=0.2.1').status, 0); }).status, 0);
  // the next minor: the living schemas are free again, once the old one's copy is there
  const next = () => { edit('spec/roles.json', (d) => { d.spec = '0.3.0-draft'; }); fs.appendFileSync(at('spec/schema/theme.schema.json'), '\n'); };
  assert.match(after(next).said, /spec 0\.3\.0-draft has started without a frozen copy of 0\.2's compiled-pack schema/);
  assert.equal(after(() => { next(); fs.copyFileSync(at('spec/schema/compiled-pack.schema.json'), at('spec/schema/frozen/compiled-pack.0.2.schema.json')); }).status, 0);
  assert.equal(after(() => { next(); fs.appendFileSync(at('spec/schema/frozen/compiled-pack.0.1.schema.json'), '\n'); }).status, 1, '0.1\'s copy is held all the same');
});

test('an argument that is wrong stops the check, so it never passes by accident', () => {
  for (const args of [['--base'], ['--base', 'no-such-ref'], ['--bse', 'HEAD'], ['--record', 'spec=0.2.1-draft'], ['--record', 'suite=1.0.0'], ['--record', 'spec=0.3.0']]) assert.equal(run('--root', REPO, ...args).status, 2, args.join(' '));
});

test('a pack stamped with a patch version loads, since only the minor counts', () => {
  const minimal = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/conformance/load/ok-0.2/compiled.json'), 'utf8'));
  assert.equal(minimal.spec, SPEC_VERSION);
  assert.deepEqual(validate(compiledSchemaFor(['0.1', '0.2']), { ...minimal, spec: '0.2.1' }), []);
});

test('nobody is asked a withdrawn case, and the runner says why', () => {
  // the runner reads the suite beside itself, so it runs from a copy
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-withdrawn-'));
  fs.cpSync(path.join(ROOT, 'spec'), path.join(copy, 'spec'), { recursive: true });
  fs.cpSync(path.join(ROOT, 'scripts'), path.join(copy, 'scripts'), { recursive: true });
  const file = path.join(copy, 'spec/conformance/suite.json'), suite = JSON.parse(fs.readFileSync(file, 'utf8'));
  suite.withdrawn = { 'conformance/load/ok-minimal': 'its hash was wrong', 'jcs/rfc-example': 'a typing mistake' };
  fs.writeFileSync(file, JSON.stringify(suite));
  const ask = (runner: string) => JSON.parse(spawnSync(process.execPath, [runner, '--json', '--harness', `"${process.execPath}" "${path.join(ROOT, 'scripts/harness-reference.mjs')}"`], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
  const all = ask(RUNNER), less = ask(path.join(copy, 'scripts/conformance.mjs'));
  assert.equal(less.total, all.total - 2);
  assert.equal(less.passed, less.total);
  assert.deepEqual(less.skipped.map((s: any) => s.reason).sort(), ['withdrawn: a typing mistake', 'withdrawn: its hash was wrong']);
  fs.rmSync(copy, { recursive: true, force: true });
});
