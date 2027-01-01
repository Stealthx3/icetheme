// SPDX-License-Identifier: MIT
// What a pack's author is told without asking: what users get while nobody has trusted the pack, and that a modifier
// written for one app is nothing the other apps lack (docs/REFINEMENTS.md rows 4 and 6), nor are its slots and sounds.
import test from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { fitReport, untrustedView } from '../src/fit.ts';
import { packHash, sha256 } from '../src/hash.ts';
import { loadModel } from '../src/model.ts';
import { directorySource } from '../src/source.ts';
import { ROOT } from '../src/spec.ts';

const BEHAVIOUR = path.join(ROOT, 'spec/samples/behaviour'), RECEIVER = path.join(ROOT, 'spec/examples/receiver.web.json');
const receiver = JSON.parse(fs.readFileSync(RECEIVER, 'utf8'));
const built = compile(directorySource(BEHAVIOUR), { state: 'submitted', trust: 'trusted', audio: false });
assert.ok(built.ok);
const VIEW = 'until an administrator trusts this pack, users get it as untrusted: off: 1 effect, 2 scripted actions; each person is asked before 2 animations are played';
const changed = (fn: (doc: any) => void) => { const doc = structuredClone(built.compiled) as any; fn(doc); doc.hash = packHash(doc); return doc; };

test('the untrusted view counts what trust holds back, and nothing else', () => {
  assert.equal(untrustedView(built.compiled), VIEW);
  assert.equal(untrustedView(changed((d) => { delete d.effects; delete d.coverage.families.effects; d.actions = [d.actions[0]]; })), 'until an administrator trusts this pack, users get it as untrusted: off: 1 scripted action; each person is asked before 2 animations are played');
  const plain = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(plain.ok);
  assert.equal(untrustedView(plain.compiled), 'until an administrator trusts this pack, users get it as untrusted: each person is asked before 2 animations are played');
  // with the pack's files, its pictures that move are counted too
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-view-')), svg = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h1v1z"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="9s"/></path></svg>');
  for (const [rel, bytes] of [...built.files, ['a.svg', svg] as const]) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), bytes); }
  const moving = changed((d) => { d.slots['background.app'] = { path: 'a.svg', hash: sha256(svg), bytes: svg.length, media: 'image/svg+xml' }; });
  assert.match(untrustedView(moving, dir)!, /each person is asked before 2 animations and a moving picture are played$/);
  assert.equal(untrustedView({ ...plain.compiled, animations: {} }), null, 'a pack that needs no trust says nothing');
});

test('compile and fit say it unasked, fit beside its JSON', () => {
  const out = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-view-'));
  const cli = (...args: string[]) => spawnSync(process.execPath, [path.join(ROOT, 'dist/src/cli.js'), ...args], { encoding: 'utf8' });
  try {
    const c = cli('compile', BEHAVIOUR, '--trust', 'trusted', '--no-audio', '--out', out);
    assert.equal(c.status, 0, c.stderr);
    assert.ok(c.stdout.trimEnd().endsWith(VIEW), c.stdout);
    assert.ok(!cli('compile', BEHAVIOUR, '--trust', 'built-in', '--no-audio', '--out', out).stdout.includes('untrusted:'), 'a built-in pack is never untrusted');
    const fit = (trust: string) => cli('fit', path.join(out, 'compiled.json'), '--receiver', RECEIVER, '--trust', trust);
    const trusted = fit('trusted');
    assert.equal(trusted.stderr.trim(), VIEW);
    assert.equal(JSON.parse(trusted.stdout).trust, 'trusted');
    assert.equal(fit('untrusted').stderr, '', 'the report itself shows it');
  } finally { fs.rmSync(out, { recursive: true, force: true }); }
});

const profile = (app: string, change: object = {}) => ({ format: 'icetheme-app-profile', spec: '0.2.0', app, version: '0.0.0-test', receiver: 'web', roles: {}, slots: [], soundEvents: [], screens: [], regions: [], capabilities: receiver.capabilities, contexts: {}, ...change });
const items = (doc: any, p: object) => (fitReport(doc, receiver, { trust: 'trusted', profile: p }) as any).items.filter((i: any) => i.kind === 'context').map((i: any) => [i.kind, i.id, i.status]);

test('a modifier for one app is reported there and left out elsewhere', () => {
  assert.deepEqual(items(built.compiled, profile('icerom')), [['context', 'scheme', 'adapted'], ['context', 'app.icerom.shelf', 'adapted']], 'its own app has no way to pick it: said');
  assert.deepEqual(items(built.compiled, profile('icefin')), [['context', 'scheme', 'adapted']]);
});

test('slots and sounds for one app are left out elsewhere too: Plaza\'s music for IceFin Player', () => {
  const plaza = compile(directorySource(path.join(ROOT, 'packs/icefin-plaza')), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(plaza.ok);
  const own = Object.keys(plaza.compiled!.slots).filter((k) => k.startsWith('app.icefin.'));
  assert.ok(own.length, 'Plaza has such slots');
  const { music: _, ...noMusic } = receiver.capabilities;
  const slots = (app: string, change = {}) => (fitReport(plaza.compiled, receiver, { trust: 'untrusted', profile: profile(app, change) }) as any).items.filter((i: any) => (['slot', 'sound'].includes(i.kind) && i.id.startsWith('app.icefin.')) || i.id === 'music').map((i: any) => i.id);
  for (const k of own) assert.ok(slots('icefin').includes(k), k);
  assert.deepEqual(slots('icerom'), []);
  const general = Object.keys(plaza.compiled!.slots).some((k) => k.startsWith('music.'));
  if (!general) assert.deepEqual(slots('icerom', { capabilities: noMusic }), [], 'nor is the family they belong to missed');
});

test('a modifier for an app that does not exist is refused', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-app-'));
  try {
    fs.cpSync(BEHAVIOUR, dir, { recursive: true });
    const f = path.join(dir, 'pack.resolver.json');
    fs.writeFileSync(f, fs.readFileSync(f, 'utf8').replaceAll('app.icerom.shelf', 'app.nosuch.shelf'));
    const found = check(loadModel(directorySource(dir)), { state: 'draft', trust: 'trusted', audio: false });
    assert.deepEqual(found.map((x) => [x.rule, x.severity]), [['schema', 'error']]);
    assert.match(found[0].message, /modifier app\.nosuch\.shelf: nosuch is not one of the apps in spec\/apps\.json \(icerom, /);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
});
