// SPDX-License-Identifier: MIT
// scripts/freeze.mjs: what is frozen stays as it is, even when a change also rewrites the record; a correction raises a version.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT, SPEC_VERSION, apps, compiledSchemaFor, validate, vocabulary } from '../src/spec.ts';
import { sha256 } from '../src/hash.ts';

const SCRIPT = path.join(ROOT, 'scripts/freeze.mjs'), RUNNER = path.join(ROOT, 'scripts/conformance.mjs');
const run = (...args: string[]) => { const r = spawnSync(process.execPath, [SCRIPT, ...args], { encoding: 'utf8' }); return { status: r.status, said: r.stdout + r.stderr }; };
const RECORD = 'spec/frozen.json', SUITE = 'spec/conformance/suite.json', POLICY = 'policy/icetheme-policy.json', STANDARD = 'spec/receiver-standard.md', ROLES = 'spec/roles.json';

// the versions are the files' own, so a correction or the next minor doesn't break these tests
const read = (f: string) => JSON.parse(fs.readFileSync(path.join(ROOT, f), 'utf8'));
const settled = (v: string) => v.replace(/-.*/, ''), up = (v: string, at: number) => v.split('.').map((n, i) => (i < at ? n : i === at ? Number(n) + 1 : 0)).join('.');
const V = settled(read(ROLES).spec), PATCH = up(V, 2), NEXT = up(V, 1), MINOR = V.split('.').slice(0, 2).join('.'), OLDER = '0.0.9';
const P = settled(read(POLICY).policy), P_PATCH = up(P, 2);
const re = (s: string) => s.replace(/[.\\/()]/g, '\\$&');

/** A repository whose only commit has this spec, the policy and suite 1.0.0 frozen. */
const REPO = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-freeze-'));
test.after(() => fs.rmSync(REPO, { recursive: true, force: true }));
const git = (...args: string[]) => { const r = spawnSync('git', ['-C', REPO, '-c', 'user.name=test', '-c', 'user.email=test', '-c', 'commit.gpgsign=false', '-c', 'core.hooksPath=/dev/null', ...args], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout.trim(); };
const commit = (message: string) => { git('add', '-A'); git('commit', '-q', '-m', message); return git('rev-parse', 'HEAD'); };
const at = (f: string) => path.join(REPO, f);
const edit = (f: string, change: (d: any) => void) => { const d = JSON.parse(fs.readFileSync(at(f), 'utf8')); change(d); fs.writeFileSync(at(f), JSON.stringify(d)); };
const hash = (f: string) => sha256(fs.readFileSync(at(f))).slice(7);
/** The version the standard's third line names. */
const name = (v: string) => fs.writeFileSync(at(STANDARD), fs.readFileSync(at(STANDARD), 'utf8').replace(/^_Spec [^,]*,/m, `_Spec ${v},`));
const record = (what: string) => run('--root', REPO, '--record', what);
for (const d of ['policy', 'spec', 'scripts']) fs.cpSync(path.join(ROOT, d), at(d), { recursive: true });
fs.rmSync(at('spec/frozen'), { recursive: true, force: true }); // copies of older minors, once there are any
edit(RECORD, (d) => { d.spec = {}; d.policy = {}; });
edit(ROLES, (d) => { d.spec = V; });
edit(POLICY, (d) => { d.policy = P; });
name(`${V}-draft`);
const early = [record(`spec=${V}`)];
name(V);
edit(SUITE, (d) => { d.version = '1.0.0-draft'; });
early.push(record(`spec=${V}`));
edit(SUITE, (d) => { d.version = '1.0.0'; delete d.withdrawn; });
for (const what of [`spec=${V}`, `policy=${P}`]) { const r = record(what); assert.equal(r.status, 0, r.said); }
git('init', '-q');
const FIRST = commit('frozen');

/** What `then` gives after a change, which is undone again with everything it committed. */
function undone<T>(change: () => void, then: () => T): T {
  try { change(); return then(); } finally { git('reset', '-q', '--hard', FIRST); git('clean', '-qfd'); }
}
/** What the check says after a change. */
const after = (change: () => void, ...args: string[]) => undone(change, () => run('--root', REPO, ...(args.length ? args : ['--base', 'HEAD'])));

test('this repository\'s frozen files are as they were recorded', () => {
  const r = run();
  assert.equal(r.status, 0, r.said);
});

test('nothing is recorded while the standard or the suite is a draft', () => {
  assert.deepEqual(early.map((r) => r.status), [2, 2]);
  assert.match(early[0]!.said, new RegExp(`says it is spec ${re(V)}-draft, not ${re(V)}`));
  assert.match(early[1]!.said, /suite is still 1\.0\.0-draft/);
});

test('a frozen file can\'t change, go or be joined by another, and the message says what to do', () => {
  assert.equal(after(() => {}).status, 0);
  for (const f of ['spec/schema/names.schema.json', 'spec/schema/frozen/tokens.0.1.schema.json', STANDARD, 'spec/vocabulary.json']) {
    const r = after(() => fs.appendFileSync(at(f), '\n'), '--root', REPO);
    assert.equal(r.status, 1, f);
    assert.match(r.said, new RegExp(`${re(f)} changed after spec ${re(V)} was frozen: a correction needs a new version`));
  }
  assert.match(after(() => fs.rmSync(at('spec/schema/actions.schema.json'))).said, /actions\.schema\.json is gone/);
  for (const f of ['spec/schema/more.schema.json', 'spec/schema/deeper/more.json', 'spec/more.json', 'spec/registry/more.md']) {
    assert.match(after(() => { fs.mkdirSync(path.dirname(at(f)), { recursive: true }); fs.writeFileSync(at(f), '{}'); }).said, new RegExp(`${re(f)} is new.*next minor`), f);
  }
  assert.match(after(() => fs.appendFileSync(at(POLICY), '\n')).said, new RegExp(`policy.*still calls itself ${re(P)}`));
});

test('an app joins the list without a new version, and the checker reads that list', () => {
  assert.equal(after(() => edit('spec/apps.json', (d) => { d.apps.push('icebox'); })).status, 0);
  assert.equal(vocabulary.apps, undefined);
  assert.ok(apps.includes('icerom'));
});

test('rewriting the record or the suite\'s list with the change doesn\'t help: the commit before is compared', () => {
  const names = 'spec/schema/names.schema.json';
  const both = () => { fs.appendFileSync(at(names), '\n'); edit(RECORD, (d) => { d.spec[V].files[names] = hash(names); }); };
  assert.equal(after(both, '--root', REPO).status, 0, 'the files alone agree');
  assert.match(after(both).said, new RegExp(`record of spec ${re(V)} changed or is gone`));
  assert.match(after(() => edit(RECORD, (d) => { d.spec = {}; d.policy = {}; })).said, new RegExp(`spec ${re(V)} changed or is gone[^]*policy ${re(P)} changed or is gone`));
  const said = (change: (d: any) => void) => after(() => edit(SUITE, change));
  const a = 'conformance/load/ok-minimal/compiled.json', id = 'conformance/load/ok-minimal';
  assert.match(after(() => { fs.appendFileSync(at(`spec/${a}`), '\n'); edit(SUITE, (d) => { d.files[a] = hash(`spec/${a}`); d.version = '1.1.0'; }); }).said, /ok-minimal\/compiled\.json changed; withdraw the case/);
  assert.match(after(() => fs.appendFileSync(at(`spec/${a}`), '\n')).said, /ok-minimal\/compiled\.json isn't the file/);
  assert.match(said((d) => { delete d.files[a]; d.version = '2.0.0'; }).said, /ok-minimal\/compiled\.json is gone/);
  const join = (d: any) => { const f = 'conformance/load/x/expect.json'; fs.mkdirSync(path.dirname(at(`spec/${f}`))); fs.writeFileSync(at(`spec/${f}`), '{}'); d.files[f] = hash(`spec/${f}`); };
  assert.match(said(join).said, /version is still 1\.0\.0/);
  assert.equal(said((d) => { join(d); d.version = '1.1.0'; }).status, 0);
  assert.match(said((d) => { d.withdrawn = { [id]: 'wrong' }; }).said, /version is still 1\.0\.0/);
  for (const [k, v] of [['protocol', 2], ['spec', '0.9']] as const) assert.match(said((d) => { d[k] = v; }).said, /version is still 1\.0\.0/, k);
  assert.equal(said((d) => { d.withdrawn = { [id]: 'wrong', 'jcs/rfc-example': 'wrong' }; d.version = '1.1.0'; }).status, 0);
  for (const v of ['0.9.0', '1.0.0-draft']) assert.match(said((d) => { d.version = v; }).said, /version went back from 1\.0\.0/, v);
});

test('a withdrawn name that no case or vector has is refused', () => {
  for (const id of ['conformance/load/ok-minimum', 'jcs/rfc-exampel', 'ok-minimal']) assert.match(after(() => edit(SUITE, (d) => { d.withdrawn = { [id]: 'wrong' }; d.version = '1.1.0'; })).said, new RegExp(`${re(id)} is withdrawn, but there is no such case`), id);
});

test('the protocol and the runner are held under the suite\'s version', () => {
  for (const f of ['spec/harness-protocol.md', 'scripts/conformance.mjs', 'scripts/lines.mjs']) {
    const change = () => fs.appendFileSync(at(f), '\n'), listed = (d: any) => { d.rules[f] = hash(f); };
    assert.match(after(change).said, new RegExp(`${re(f)} decides who passes`), f);
    assert.match(after(() => { change(); edit(SUITE, listed); }).said, /rules for passing changed, but the version is still 1\.0\.0/, f);
    assert.equal(after(() => { change(); edit(SUITE, (d) => { listed(d); d.version = '1.0.1'; }); }).status, 0, f);
    assert.match(after(() => edit(SUITE, (d) => { delete d.rules[f]; d.version = '1.0.1'; })).said, new RegExp(`${re(f)} decides who passes`), `${f} left out of the list`);
  }
});

test('a correction is a new version: a patch of the spec, a patch of the policy, or the next minor', () => {
  let said = '';
  const patched = () => { name(PATCH); const r = record(`spec=${PATCH}`); assert.equal(r.status, 0, r.said); said = r.said; };
  const r = after(patched);
  assert.equal(r.status, 0, r.said);
  // no check can judge a patch, so a person sees what it touches, when it is recorded and in CI
  for (const s of [said, r.said]) assert.match(s, new RegExp(`spec ${re(PATCH)} against ${re(V)}: 1 files[^]*changed ${re(STANDARD)}`));
  assert.match(undone(() => fs.appendFileSync(at('spec/vocabulary.json'), '\n'), () => record(`spec=${PATCH}`)).said, new RegExp(`says it is spec ${re(V)}, not ${re(PATCH)}`), 'a reader sees the version in the standard');
  const again = record(`spec=${V}`);
  assert.deepEqual([again.status, again.said.includes(`does not come after ${V}`)], [2, true]);
  const limit = () => edit(POLICY, (d) => { d.policy = P_PATCH; });
  assert.match(after(limit).said, new RegExp(`policy ${re(P_PATCH)} is not recorded`));
  assert.equal(after(() => { limit(); assert.equal(record(`policy=${P_PATCH}`).status, 0); }).status, 0);
  assert.match(after(() => { limit(); ok(record(`policy=${P_PATCH}`)); commit('patched'); edit(POLICY, (d) => { d.policy = P; }); }).said, new RegExp(`policy went back from ${re(P_PATCH)} to ${re(P)}`), 'an older version, recorded or not');
  assert.match(after(() => edit(ROLES, (d) => { d.spec = OLDER; })).said, new RegExp(`spec went back from ${re(V)} to ${re(OLDER)}`));
});

// ---------- the next minor, and the one before it beside its draft ----------
const COPY = `spec/frozen/${MINOR}`, NEXT_MINOR = NEXT.split('.').slice(0, 2).join('.');
const ok = (r: { status: number | null; said: string }) => assert.equal(r.status, 0, r.said);
const keep = () => ok(run('--root', REPO, '--keep', MINOR));
/** Work on the next minor: other schemas, and by and by another standard and another policy. */
const next = () => { edit(ROLES, (d) => { d.spec = `${NEXT}-draft`; }); fs.appendFileSync(at('spec/schema/theme.schema.json'), '\n'); name(`${NEXT}-draft`); edit(POLICY, (d) => { d.policy = `${NEXT}-draft`; }); };
/** A patch of the older minor, made in its copy. */
const patch = (v = PATCH) => { fs.writeFileSync(at(`${COPY}/${STANDARD}`), fs.readFileSync(at(`${COPY}/${STANDARD}`), 'utf8').replace(/^_Spec [^,]*,/m, `_Spec ${v},`)); return record(`spec=${v}`); };
const patchPolicy = (v = P_PATCH) => { edit(`${COPY}/${POLICY}`, (d) => { d.policy = v; }); return record(`policy=${v}`); };
/** The next minor frozen, with a suite of its own. */
const finish = () => { edit(ROLES, (d) => { d.spec = NEXT; }); name(NEXT); edit(POLICY, (d) => { d.policy = NEXT; }); for (const what of [`spec=${NEXT}`, `policy=${NEXT}`]) ok(record(what)); };

test('the next minor starts with an exact copy of all of this one, its policy included', () => {
  assert.match(after(next).said, new RegExp(`spec ${re(NEXT)}-draft has started without a copy of ${re(V)} in ${re(COPY)}/: node scripts/freeze\\.mjs --keep ${re(MINOR)}, before anything changes`));
  ok(after(() => { keep(); next(); }));
  ok(after(keep));
  const wrong = (change: () => void) => after(() => { keep(); next(); change(); }).said;
  assert.match(wrong(() => fs.rmSync(at(`${COPY}/spec/schema/names.schema.json`))), /names\.schema\.json is missing/);
  for (const f of [STANDARD, 'spec/schema/tokens.schema.json', 'spec/schema/frozen/tokens.0.1.schema.json', POLICY]) assert.match(wrong(() => fs.appendFileSync(at(`${COPY}/${f}`), '\n')), new RegExp(`${re(f)} isn't .*byte for byte`), f);
  assert.match(wrong(() => fs.writeFileSync(at(`${COPY}/spec/schema/more.schema.json`), '{}')), /more\.schema\.json is not one of/);
  assert.match(wrong(() => fs.appendFileSync(at('spec/schema/frozen/compiled-pack.0.1.schema.json'), '\n')), /0\.1\.schema\.json changed/, "0.1's copy is held all the same");
  // a copy of files that are no longer the frozen ones would be worth nothing
  const late = undone(next, () => run('--root', REPO, '--keep', MINOR));
  assert.deepEqual([late.status, late.said.includes(`isn't spec ${V}'s any more`)], [2, true], late.said);
  assert.equal(fs.existsSync(at(COPY)), false);
});

test('while the next minor is a draft, this one can still be patched, in its copy', () => {
  const start = () => { keep(); next(); edit(SUITE, (d) => { d.version = '2.0.0-draft'; }); };
  let said = '';
  const r = after(() => { start(); commit('0.3 starts'); const p = patch(); ok(p); said = p.said; ok(patchPolicy()); });
  ok(r);
  for (const s of [said, r.said]) assert.match(s, new RegExp(`spec ${re(PATCH)} against ${re(V)}: 1 files[^]*changed ${re(STANDARD)}`));
  assert.match(after(() => { start(); fs.appendFileSync(at(`${COPY}/${STANDARD}`), '\n'); edit(`${COPY}/${POLICY}`, (d) => { d.policy = P_PATCH; }); }).said, /receiver-standard\.md isn't spec[^]*policy\.json isn't policy/, 'not without recording it');
  // where the draft still has this minor's policy, a patch reaches it too
  assert.match(after(() => { start(); edit(POLICY, (d) => { d.policy = P; }); ok(patchPolicy()); }).said, new RegExp(`policy went back from ${re(P_PATCH)} to ${re(P)}`));
  ok(after(() => { start(); ok(patchPolicy()); fs.copyFileSync(at(`${COPY}/${POLICY}`), at(POLICY)); }));
  // a draft that already froze its policy doesn't close it either
  ok(after(() => { start(); edit(POLICY, (d) => { d.policy = NEXT; }); ok(record(`policy=${NEXT}`)); ok(patchPolicy()); }));
});

test('recording the next minor closes this one', () => {
  const closed = new RegExp(`${re(MINOR)} is closed since spec ${re(NEXT)}`);
  ok(after(() => { keep(); next(); ok(patch()); finish(); }));
  undone(() => { keep(); next(); finish(); }, () => { for (const r of [patch(), patchPolicy()]) { assert.equal(r.status, 2); assert.match(r.said, closed); } });
  // nor by hand
  for (const [what, v, f] of [['spec', PATCH, STANDARD], ['policy', P_PATCH, POLICY]] as const) assert.match(after(() => {
    keep(); next(); finish(); commit(NEXT_MINOR);
    if (what === 'spec') patch(v); else patchPolicy(v);
    edit(RECORD, (d) => { d[what][v] = what === 'spec' ? { ...d.spec[V], files: { ...d.spec[V].files, [f]: hash(`${COPY}/${f}`) } } : { date: '', sha256: hash(`${COPY}/${f}`) }; });
  }).said, closed, what);
  ok(after(() => { keep(); next(); finish(); commit(NEXT_MINOR); }));
});

/** A schema and its record changed together, in one or two commits. */
const names = 'spec/schema/names.schema.json';
const rewrite = () => { fs.appendFileSync(at(names), '\n'); edit(RECORD, (d) => { d.spec[V].files[names] = hash(names); }); };

test('a commit on main that broke the rule doesn\'t become the rule', () => {
  // the run that failed is over, and the next change is compared with a main that is already wrong
  const r = after(() => { rewrite(); commit('bad'); fs.writeFileSync(at('note.txt'), ''); commit('next'); }, '--base', 'HEAD^1');
  assert.match(r.said, new RegExp(`record of spec ${re(V)} changed or is gone`));
  // putting it back is enough
  assert.equal(after(() => { rewrite(); commit('bad'); git('checkout', '-q', FIRST, '--', '.'); commit('back'); }, '--base', 'HEAD^1').status, 0);
  // and a change that was never on main counts for nothing
  assert.equal(after(() => { git('checkout', '-q', '-b', 'side'); rewrite(); commit('tried'); git('checkout', '-q', FIRST, '--', '.'); commit('dropped'); git('checkout', '-q', '--detach', FIRST); git('merge', '-q', '--no-ff', '-m', 'merged', 'side'); git('branch', '-q', '-D', 'side'); }, '--base', 'HEAD').status, 0);
});

test('CI\'s step holds a push of several commits, and a change that weakens the check itself', () => {
  const step = /- name: Frozen spec, policy and suite\n[^]*?run: \|\n((?: {10}.*\n)+)/.exec(fs.readFileSync(path.join(ROOT, '.github/workflows/test.yml'), 'utf8'))![1]!;
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-freeze-ci-'));
  const ci = (change: () => void, base: string) => undone(change, () => { const r = spawnSync('bash', ['-e', '-c', step], { cwd: REPO, encoding: 'utf8', env: { ...process.env, BASE: base, RUNNER_TEMP: temp } }); return { status: r.status, said: r.stdout + r.stderr }; });
  const fine = ci(() => { fs.writeFileSync(at('note.txt'), ''); commit('one'); }, FIRST);
  assert.equal(fine.status, 0, fine.said);
  assert.match(ci(() => { rewrite(); commit('one'); fs.writeFileSync(at('note.txt'), ''); commit('two'); }, FIRST).said, /changed or is gone/);
  assert.match(ci(() => { rewrite(); fs.writeFileSync(at('scripts/freeze.mjs'), ''); commit('one'); }, FIRST).said, /changed or is gone/);
  assert.notEqual(ci(() => {}, '0'.repeat(40)).status, 0, 'a base that is not there stops it');
  fs.rmSync(temp, { recursive: true });
  // that copy runs outside the repository, so it can't bring a file of its own
  assert.doesNotMatch(fs.readFileSync(SCRIPT, 'utf8'), /^import .* from '(?!node:)/m);
});

test('a history that is cut short stops the check', () => {
  const copy = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-freeze-shallow-'));
  const r = undone(() => { fs.writeFileSync(at('note.txt'), ''); commit('two'); }, () => { spawnSync('git', ['clone', '-q', '--depth', '1', `file://${REPO}`, copy]); return run('--root', copy, '--base', 'HEAD'); });
  assert.deepEqual([r.status, /cut short/.test(r.said)], [2, true], r.said);
  fs.rmSync(copy, { recursive: true, force: true });
});

test('an argument that is wrong stops the check, so it never passes by accident', () => {
  for (const args of [['--base'], ['--base', 'no-such-ref'], ['--bse', 'HEAD'], ['--record', `spec=${PATCH}-draft`], ['--record', 'suite=1.0.0'], ['--record', `spec=${NEXT}`], ['--record', `policy=${NEXT}`], ['--keep', '0.0'], ['--keep', V]]) assert.equal(run('--root', REPO, ...args).status, 2, args.join(' '));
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
  suite.withdrawn = { ...suite.withdrawn, 'conformance/load/ok-minimal': 'its hash was wrong', 'jcs/rfc-example': 'a typing mistake' };
  fs.writeFileSync(file, JSON.stringify(suite));
  const ask = (runner: string) => JSON.parse(spawnSync(process.execPath, [runner, '--json', '--harness', `"${process.execPath}" "${path.join(ROOT, 'scripts/harness-reference.mjs')}"`], { encoding: 'utf8', maxBuffer: 1 << 26 }).stdout);
  const all = ask(RUNNER), less = ask(path.join(copy, 'scripts/conformance.mjs'));
  assert.equal(less.total, all.total - 2);
  assert.equal(less.passed, less.total);
  assert.deepEqual(less.skipped.map((s: any) => s.reason).filter((r: string) => !all.skipped.some((s: any) => s.reason === r)).sort(), ['withdrawn: a typing mistake', 'withdrawn: its hash was wrong']);
  fs.rmSync(copy, { recursive: true, force: true });
});
