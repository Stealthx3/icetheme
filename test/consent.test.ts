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
import { sortCss } from '../src/check/css.ts';
import { consentNeeds, declinedFiles, sortFiles, usedFiles } from '../src/sanitize.ts';
import { packHash } from '../src/hash.ts';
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
  assert.deepEqual(Object.keys(properties.consent.items.properties), ['for', 'files', 'animations', 'reasons']);
  const all = [...new Set(['style-sheet', 'motion'].flatMap((n) => policy.consent[n].reasons))];
  assert.deepEqual(properties.consent.items.properties.reasons.items.enum, all, 'the schema and the policy name the same reasons');
  for (const id of ['web', 'qml']) {
    const report = (trust: Trust, assetsDir?: string) => { const r = fitReport(doc, receiver(id), { trust, assetsDir }) as any; assert.deepEqual(validate('fit-report.schema.json', r), []); return r; };
    const r = report('untrusted', dir), item = (x: any, f: string) => { const { status, rule } = x.items.find((i: any) => i.id === f); return [status, rule]; };
    const own = Object.keys(doc.animations).map((a) => ({ id: a, flashes: 0 }));
    assert.deepEqual(r.consent, [{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'motion', files: [MOVES], reasons: ['animation', 'pack-animation'], animations: own }]);
    assert.deepEqual(r.consent, consentNeeds(sortFiles(doc, read, 'untrusted'), own));
    assert.deepEqual([item(r, PLAIN), item(r, MOVES), r.outcome], [['declined', 'consent'], ['declined', 'consent'], 'needs-review']);
    const trusted = report('trusted', dir);
    assert.deepEqual([trusted.consent, item(trusted, PLAIN), item(trusted, MOVES)], [[{ for: 'motion', files: [MOVES], reasons: ['animation'] }], ['applied', undefined], ['declined', 'consent']]);
    // without the files, only the pack's trust is known, and nothing looks as if it had passed
    for (const trust of ['untrusted', 'trusted', 'built-in'] as const) {
      const blind = report(trust), found = blind.items.find((i: any) => i.id === PLAIN);
      assert.deepEqual([found.status, found.rule, found.why, blind.outcome], ['declined', 'sanitize-css', "not checked: the pack's files weren't there", 'needs-review']);
    }
    assert.deepEqual([report('untrusted').consent, report('trusted').consent], [[{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'motion', files: [], reasons: ['pack-animation'], animations: own }], undefined]);
  }
  // Compose reads no style sheet, so only the animations wait
  const compose = fitReport(doc, receiver('compose'), { trust: 'untrusted', assetsDir: dir }) as any, sheet = compose.items.find((i: any) => i.id === PLAIN);
  assert.deepEqual([compose.consent.map((c: any) => [c.for, c.files, c.animations.length]), sheet.status, sheet.rule], [[['motion', [], Object.keys(doc.animations).length]], 'declined', undefined]);
  assert.equal(Object.keys(doc.animations).length, 3);
  assert.match(untrustedView(doc)!, /each person is asked before 2 style sheets are used; each person is asked before 3 animations are played$/);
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
  assert.deepEqual(plain.map(([s, p]) => [s, p]), [['warning', PLAIN], ['warning', 'tokens/motion.tokens.json']]);
  assert.match(plain[1][2], /^the pack's \d animations need the `motion` answer: until an administrator trusts this pack/);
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

const sorted = (css: string) => sortCss(css, PLAIN, 'strict', () => true, [], () => false);
const asksFor = (css: string) => { const r = sorted(css); assert.deepEqual(r.problems, [], css.slice(0, 80)); return [...new Set(r.motion.map((m) => m.reason))]; };

test('a transition longer than a second could flash again and again, so it waits; one of up to a second needs nothing', () => {
  const fine = ['.a{transition:opacity 1s ease .2s}', '.a{transition:opacity 1000ms steps(4)}', '.a{transition:color var(--ice-motion-fast) var(--e)}', '.a{transition:none}', ':root{--t:.3s}', ':root{--pad:calc(1rem + 2px)}', ':root{--c:rgb(var(--r) 0 0 / 50%)}', '.a{padding:calc(var(--pad) * 2)}'];
  const waits = ['.a{transition:opacity 1001ms}', '.a{TRANSITION-DURATION:9S}', '.a{-webkit-transition:opacity 2s}', '.a{transition:opacity var(--x,9s)}', '.a{transition:opacity calc(1s / 9)}', '.a{transition:opacity 1\\73}', ':root{--t:9s}', ':root{--t:calc(1s * 9)}', ':root{--t:-webkit-calc(1s * 9)}', ':root{--t:calc((var(--a)) * 9)}', ':root{--t:attr(data-x s)}'];
  for (const css of fine) assert.deepEqual(asksFor(css), [], css);
  for (const css of waits) assert.deepEqual(asksFor(css), ['fast-change'], css);
  assert.match(sorted(waits[0]).motion[0].message, /^transition holds a time over 1s/);
  assert.match(sorted(waits[4]).motion[0].message, /write the time out/);
});

test('a time over a second in the pack\'s own tokens makes each sheet wait whose transition or custom property takes a variable', () => {
  const { doc, read } = unpacked('.a{transition:opacity var(--ice-motion-duration-long)}'), waits = (d: any) => [...sortFiles(d, read, 'trusted').needs.keys()];
  const at = (change: (d: any) => void) => { const d = structuredClone(doc); for (const map of maps(d)) for (const [k, t] of Object.entries<any>(map)) if (['duration', 'transition'].includes(t.type)) delete map[k]; change(d); return waits(d); };
  const maps = (d: any): any[] => [d.variants, ...Object.values<any>(d.overlays)].flatMap((v) => Object.values(v));
  const time = (value: number, unit = 'ms') => ({ type: 'duration', value: { value, unit } });
  const slide = (duration: number, delay: number) => ({ type: 'transition', value: { duration: { value: duration, unit: 'ms' }, delay: { value: delay, unit: 'ms' }, timingFunction: [0, 0, 1, 1] } });
  const last = (o: any): any => Object.values(o).at(-1);
  for (const t of [time(1000), time(1, 's'), slide(1000, 1000)]) assert.deepEqual(at((d) => { d.variants.default['motion.x'] = t; }), [], JSON.stringify(t));
  for (const t of [time(1001), time(30, 's'), slide(1001, 0), slide(0, 1001)]) {
    assert.deepEqual(at((d) => { d.variants.default['motion.x'] = t; }), [MOVES], JSON.stringify(t));
    assert.deepEqual(at((d) => { last(d.variants)['app.icerom.x'] = t; }), [MOVES], 'in the last variant');
    assert.deepEqual(at((d) => { last(last(d.overlays))['motion.x'] = t; }), [MOVES], 'in an overlay');
  }
  // the checker tells the author which token it is; the full sample has one of 1.6 s
  const said = built('.a{transition:opacity var(--ice-motion-duration-long)}', 'published', 'trusted').findings.filter((f) => f.rule === 'consent');
  assert.deepEqual(said.map((f) => f.path), [`${MOVES}:1`]);
  assert.match(said[0].message, /takes a variable, and the pack's token [\w.-]+ holds a time over 1s/);
});

test('only colours that WCAG counts are plainly too fast', () => {
  const blink = (a: string, b: string) => `@keyframes a{0%{color:${a}}to{color:${b}}}.a{animation:a .1s infinite}`;
  for (const [a, b] of [['#fff', '#f2f2f2'], ['#fff', '#e8e8e8'], ['#f00', '#008000'], ['#c00', '#00f']]) assert.deepEqual(asksFor(blink(a, b)), ['animation'], `${a} ${b}`);
  for (const [a, b] of [['#fff', '#e5e5e5'], ['#fff', '#000'], ['#808080', '#000']]) assert.match(sorted(blink(a, b)).problems[0]?.message ?? '', /flashes 10 times a second/, `${a} ${b}`);
});

test('no sheet keeps the count of flashes busy', () => {
  const PROPS = policy.css.motion.plainlyTooFast.properties.filter((p: string) => !['visibility', 'filter', 'opacity'].includes(p));
  const many = `@keyframes a{${Array.from({ length: 199 }, (_, i) => `${i / 1.98}%{${PROPS.map((p: string) => `${p}:${i % 2 ? '#fff' : '#000'}`).join(';')}}`).join('')}}`;
  const sheets = {
    'one name, many keyframes': '@keyframes a{to{opacity:.95}}'.repeat(4000) + '.a{animation:a 1ms infinite}'.repeat(2000),
    'empty keyframes of one name': '@keyframes a{}'.repeat(18000) + '.a{animation:a 1ms infinite}',
    'large keyframes, many animations': many + Array.from({ length: 2000 }, (_, i) => `.a{animation:a ${i % 40 + 50}s infinite}`).join(''),
    'a long colour, many animations': `@keyframes a{50%{color:#fff}}.a{color:rgb(${'0 '.repeat(40000)});animation:${'a 1s,'.repeat(1999)}a 1s}`,
  };
  // the large one has full contrast, 99 flashes in 50 seconds or more, so each animation is counted to the end
  // each takes well under a second; what this guards against took from 3 to 46
  for (const [what, css] of Object.entries(sheets)) { const from = Date.now(); assert.deepEqual(asksFor(css), ['animation'], what); assert.ok(Date.now() - from < 3000, `${what}: ${Date.now() - from} ms`); }
});

test('an animation that flashes too fast is declined at every trust level, with what was counted, and takes nothing else with it', () => {
  const { doc } = unpacked(undefined), [first, second] = Object.keys(doc.animations), strobe = { offset: 0.5, opacity: 0 };
  doc.extensions = {};
  Object.assign(doc.animations[first], { duration: 100, iterations: 'infinite', keyframes: [{ offset: 0, opacity: 1 }, strobe, { offset: 1, opacity: 1 }] });
  doc.hash = packHash(doc);
  for (const trust of ['untrusted', 'trusted', 'built-in'] as const) {
    const r = fitReport(doc, receiver('web'), { trust }) as any, item = (id: string) => r.items.find((i: any) => i.kind === 'animation' && i.id === id);
    assert.deepEqual([validate('fit-report.schema.json', r), r.outcome], [[], 'needs-review']);
    assert.deepEqual([item(first).status, item(first).rule], ['declined', 'flash']);
    assert.match(item(first).why, /^it can flash 10 times a second, more than 3; nobody can allow that$/);
    assert.deepEqual([item(second).status, item(second).rule], trust === 'untrusted' ? ['declined', 'consent'] : ['applied', undefined]);
    assert.deepEqual(r.consent?.at(-1).animations, trust === 'untrusted' ? Object.keys(doc.animations).filter((a) => a !== first).map((id) => ({ id, flashes: 0 })) : undefined, 'what is refused is never asked about');
  }
});
