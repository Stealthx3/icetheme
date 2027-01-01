// SPDX-License-Identifier: MIT
// What a receiver uses only after a person's yes (R7, policy `consent`): the sorting of a compiled pack's files, the fit
// report, what the checker tells the author, and that a missing yes is no step back (R9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile, compiledBytes } from '../src/compile.ts';
import { fitGotWorse, fitReport, untrustedView } from '../src/fit.ts';
import { consentNeeds, declinedFiles, sortFiles, usedFiles } from '../src/sanitize.ts';
import { ROOT, policy, validate, type State, type Trust } from '../src/spec.ts';
import { samples } from './helpers.ts';

const receiver = (id: string) => JSON.parse(fs.readFileSync(path.join(ROOT, `spec/examples/receiver.${id}.json`), 'utf8'));
const PLAIN = 'extensions/web/pack.css', MOVES = 'extensions/web/motion.css';

/** The full sample, which has one plain sheet, with a second one. */
function built(css?: string, state: State = 'published', trust: Trust = 'untrusted') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-consent-'));
  fs.cpSync(path.join(samples, 'full'), dir, { recursive: true });
  if (css !== undefined) {
    const file = path.join(dir, 'theme.json'), m = JSON.parse(fs.readFileSync(file, 'utf8'));
    m.extensions.web.push(MOVES);
    fs.writeFileSync(file, JSON.stringify(m)); fs.writeFileSync(path.join(dir, MOVES), css);
  }
  return compile(directorySource(dir), { state, trust, audio: false });
}
/** Written out as a receiver finds it. */
function unpacked(css?: string) {
  const r = built(css, 'draft'), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-consent-'));
  assert.ok(r.ok, JSON.stringify(r.findings));
  for (const [rel, buf] of r.files) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), buf); }
  fs.writeFileSync(path.join(dir, 'compiled.json'), compiledBytes(r.compiled));
  return { doc: r.compiled as any, dir, read: (p: string) => fs.readFileSync(path.join(dir, p)) };
}
const SPIN = '@keyframes pack-full__turn{to{transform:rotate(360deg)}}.ice-card{animation:pack-full__turn 4s infinite}';

test('a sheet of an untrusted pack waits for a yes, and what moves waits at every trust level', () => {
  const { doc, read } = unpacked(SPIN);
  const needs = (trust: Trust) => Object.fromEntries([...sortFiles(doc, read, trust).needs].map(([f, n]) => [f, Object.fromEntries([...n].map(([k, why]) => [k, [...why]]))]));
  assert.deepEqual(needs('untrusted'), { [PLAIN]: { 'style-sheet': ['untrusted'] }, [MOVES]: { 'style-sheet': ['untrusted'], motion: ['animation'] } });
  for (const trust of ['trusted', 'built-in'] as const) assert.deepEqual(needs(trust), { [MOVES]: { motion: ['animation'] } });
  assert.deepEqual(declinedFiles(doc, read, 'untrusted'), [], 'waiting is not declined: another person may have said yes');
});

test('only a yes for this pack counts, each for itself, and reduced motion wins', () => {
  const { doc, read } = unpacked(SPIN), sorted = sortFiles(doc, read, 'untrusted');
  const sheets = (...a: any[]) => usedFiles(sorted, doc.hash, ...(a as [any, any])).filter((f) => f.endsWith('.css'));
  const yes = { pack: doc.hash, 'style-sheet': true, motion: true };
  assert.deepEqual(sheets(yes), [PLAIN, MOVES]);
  assert.deepEqual(sheets(yes, true), [PLAIN]);
  assert.deepEqual(sheets({ pack: doc.hash, 'style-sheet': true }), [PLAIN]);
  for (const no of [undefined, null, {}, { pack: doc.hash }, { pack: doc.hash, motion: true }, { ...yes, pack: `sha256:${'0'.repeat(64)}` }, { ...yes, pack: undefined }, { pack: doc.hash, 'style-sheet': 'yes', motion: 1 }]) assert.deepEqual(sheets(no), [], JSON.stringify(no));
  assert.ok(usedFiles(sorted, doc.hash).includes('assets/brand/logo.svg'), 'the rest of the pack is used');
});

test('the fit report says what waits and why, the same whatever anyone answered, and never holds an answer', () => {
  const { doc, dir, read } = unpacked(SPIN), { properties } = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/schema/fit-report.schema.json'), 'utf8'));
  assert.deepEqual(Object.keys(properties.consent.items.properties), ['for', 'files', 'reasons']);
  const all = [...new Set(['style-sheet', 'motion'].flatMap((n) => policy.consent[n].reasons))];
  assert.deepEqual(properties.consent.items.properties.reasons.items.enum, all, 'the schema and the policy name the same reasons');
  for (const id of ['web', 'qml']) {
    const report = (trust: Trust, assetsDir?: string) => { const r = fitReport(doc, receiver(id), { trust, assetsDir }) as any; assert.deepEqual(validate('fit-report.schema.json', r), []); return r; };
    const r = report('untrusted', dir), item = (x: any, f: string) => { const { status, rule } = x.items.find((i: any) => i.id === f); return [status, rule]; };
    assert.deepEqual(r.consent, [{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'motion', files: [MOVES], reasons: ['animation'] }]);
    assert.deepEqual(r.consent, consentNeeds(sortFiles(doc, read, 'untrusted')));
    assert.deepEqual([item(r, PLAIN), item(r, MOVES), r.outcome], [['declined', 'consent'], ['declined', 'consent'], 'needs-review']);
    const trusted = report('trusted', dir);
    assert.deepEqual([trusted.consent, item(trusted, PLAIN), item(trusted, MOVES)], [[{ for: 'motion', files: [MOVES], reasons: ['animation'] }], ['applied', undefined], ['declined', 'consent']]);
    // without the files, only the pack's trust is known
    assert.deepEqual([report('untrusted').consent, report('trusted').consent], [[{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }], undefined]);
  }
  // Compose reads no style sheet, so there is nothing to ask about
  const compose = fitReport(doc, receiver('compose'), { trust: 'untrusted', assetsDir: dir }) as any, sheet = compose.items.find((i: any) => i.id === PLAIN);
  assert.deepEqual([compose.consent, sheet.status, sheet.rule], [undefined, 'declined', undefined]);
  assert.match(untrustedView(doc)!, /each person is asked before 2 style sheets are used$/);
});

test('wanting a yes is no step back, and a refusal is one', () => {
  const { doc, dir } = unpacked(SPIN), web = receiver('web');
  const at = (trust: Trust) => fitReport(doc, web, { trust, assetsDir: dir }) as any, sheets = (r: string[] | null) => r!.filter((x) => x.includes('.css'));
  const before = at('trusted');
  assert.equal(before.items.find((i: any) => i.id === PLAIN).status, 'applied');
  assert.deepEqual(sheets(fitGotWorse(before, at('untrusted'))), [], 'trust withdrawn: the sheet waits');
  const refused = structuredClone(at('untrusted'));
  Object.assign(refused.items.find((i: any) => i.id === PLAIN), { rule: 'sanitize-css', why: 'a newer check refuses it' });
  for (const was of [before, at('untrusted')]) assert.deepEqual(sheets(fitGotWorse(was, refused)), [`extension ${PLAIN}: applied before, declined now`]);
});

test('the checker tells the author what each sheet needs, and a pack that ships with an app holds none that moves', () => {
  const says = (css: string | undefined, state: State, trust: Trust) => built(css, state, trust).findings.filter((f) => f.rule === 'consent').map((f) => [f.severity, f.path, f.message] as const);
  const plain = says(undefined, 'published', 'untrusted');
  assert.deepEqual(plain.map(([s, p]) => [s, p]), [['warning', PLAIN]]);
  assert.match(plain[0][2], /^needs the `style-sheet` answer/);
  assert.deepEqual(says(undefined, 'published', 'trusted'), []);
  assert.deepEqual(says(undefined, 'built-in', 'built-in'), []);
  const [moves] = says(SPIN, 'published', 'trusted');
  assert.deepEqual(moves.slice(0, 2), ['warning', `${MOVES}:1`]);
  assert.match(moves[2], /^needs the `motion` answer, since nobody can judge how fast it may flash: @keyframes; animation$/);
  assert.match(says(`${SPIN}.b{color:red}`, 'published', 'trusted')[0][2], /put the animations into a sheet of their own, listed last/);
  assert.equal(built(SPIN).ok, true, 'a warning keeps nobody from publishing');
  assert.deepEqual([says(SPIN, 'built-in', 'built-in')[0][0], built(SPIN, 'built-in', 'built-in').ok], ['error', false]);
  const strobe = built('@keyframes a{50%{opacity:0}}.b{animation:a .1s infinite}');
  assert.deepEqual([strobe.ok, strobe.findings.some((f) => f.rule === 'sanitize-css' && /flashes 10 times a second/.test(f.message))], [false, true]);
});
