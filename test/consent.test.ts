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
import { couldPlay, mayStart, playedFor, sortAnimations, startedBy, type Start } from '../src/animations.ts';
import { flashesOf } from '../src/flashes.ts';
import { consentNeeds, declinedFiles, sortFiles, usedFiles } from '../src/sanitize.ts';
import { packHash, sha256 } from '../src/hash.ts';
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
  const all = [...new Set(['style-sheet', 'motion', 'animations'].flatMap((n) => policy.consent[n].reasons))];
  assert.deepEqual(properties.consent.items.properties.reasons.items.enum, all, 'the schema and the policy name the same reasons');
  for (const id of ['web', 'qml']) {
    const report = (trust: Trust, assetsDir?: string) => { const r = fitReport(doc, receiver(id), { trust, assetsDir }) as any; assert.deepEqual(validate('fit-report.schema.json', r), []); return r; };
    const r = report('untrusted', dir), item = (x: any, f: string) => { const { status, rule } = x.items.find((i: any) => i.id === f); return [status, rule]; };
    const own = Object.keys(doc.animations).map((a) => ({ id: a, flashes: a.endsWith('focus-pulse') ? 0 : 1 }));
    assert.deepEqual(r.consent, [{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'motion', files: [MOVES], reasons: ['animation'] }, { for: 'animations', files: [], reasons: ['pack-animation'], animations: own }]);
    assert.deepEqual(r.consent, consentNeeds(sortFiles(doc, read, 'untrusted'), own));
    assert.deepEqual([item(r, PLAIN), item(r, MOVES), r.outcome], [['declined', 'consent'], ['declined', 'consent'], 'needs-review']);
    const trusted = report('trusted', dir);
    assert.deepEqual([trusted.consent, item(trusted, PLAIN), item(trusted, MOVES)], [[{ for: 'motion', files: [MOVES], reasons: ['animation'] }], ['applied', undefined], ['declined', 'consent']]);
    // without the files, only the pack's trust is known, and nothing looks as if it had passed
    for (const trust of ['untrusted', 'trusted', 'built-in'] as const) {
      const blind = report(trust), found = blind.items.find((i: any) => i.id === PLAIN);
      assert.deepEqual([found.status, found.rule, found.why, blind.outcome], ['declined', 'sanitize-css', "not checked: the pack's files weren't there", 'needs-review']);
    }
    assert.deepEqual([report('untrusted').consent, report('trusted').consent], [[{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'animations', files: [], reasons: ['pack-animation'], animations: own }], undefined]);
  }
  // Compose reads no style sheet, so only the animations wait
  const compose = fitReport(doc, receiver('compose'), { trust: 'untrusted', assetsDir: dir }) as any, sheet = compose.items.find((i: any) => i.id === PLAIN);
  assert.deepEqual([compose.consent.map((c: any) => [c.for, c.files, c.animations.length]), sheet.status, sheet.rule], [[['animations', [], Object.keys(doc.animations).length]], 'declined', undefined]);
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
  assert.match(plain[1][2], /^the pack's \d animations need the `animations` answer: until an administrator trusts this pack/);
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
    assert.deepEqual(r.consent?.at(-1).animations, trust === 'untrusted' ? Object.keys(doc.animations).filter((a) => a !== first).map((id) => ({ id, flashes: id.endsWith('focus-pulse') ? 0 : 1 })) : undefined, 'what is refused is never asked about');
  }
});

const TURNS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h1v1z"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="9s" repeatCount="indefinite"/></path></svg>';
test("a stranger's picture that moves waits like the animations, and the report says that it stands still", () => {
  const { doc, dir, read } = unpacked(undefined), at = 'assets/turns.svg';
  doc.extensions = {}; doc.animations = {}; doc.effects = {}; doc.actions = []; doc.slots['background.app'] = { path: at, hash: sha256(Buffer.from(TURNS)), bytes: Buffer.byteLength(TURNS), media: 'image/svg+xml' };
  fs.writeFileSync(path.join(dir, at), TURNS); doc.hash = packHash(doc);
  const report = (trust: Trust) => { const r = fitReport(doc, receiver('web'), { trust, assetsDir: dir }) as any; assert.deepEqual(validate('fit-report.schema.json', r), []); return [r.consent, r.items.find((i: any) => i.kind === 'slot' && i.id === 'background.app')]; };
  const [waits, item] = report('untrusted'), [none, free] = report('trusted');
  assert.deepEqual([waits, item.status, item.how, item.rule], [[{ for: 'animations', files: [at], reasons: ['moving-picture'] }], 'adapted', 'standing still, or as if it were missing', 'consent']);
  assert.deepEqual([none, free.status], [undefined, 'applied']);
  const used = (trust: Trust, ...now: [any?, boolean?, boolean?, boolean?]) => usedFiles(sortFiles(doc, read, trust), doc.hash, ...now).includes(at), yes = { pack: doc.hash, animations: true };
  assert.deepEqual([used('untrusted'), used('untrusted', { pack: doc.hash, 'style-sheet': true, motion: true }), used('untrusted', yes), used('trusted')], [false, false, true, true]);
  assert.deepEqual([used('untrusted', yes, true), used('trusted', null, true), used('untrusted', yes, false, true), used('trusted', null, false, true)], [false, false, false, false], 'reduced motion and the note win');
  assert.deepEqual([used('untrusted', yes, false, false, true), used('built-in', null, false, false, true)], [false, false], 'and so does low-power mode');
});

test("the report says when a slot's own still picture is used, also where the app lists only the slot that moves", () => {
  const { doc, dir } = unpacked(undefined), STAYS = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h1v1z"/></svg>', file = (at: string, text: string) => { fs.writeFileSync(path.join(dir, at), text); return { path: at, hash: sha256(Buffer.from(text)), bytes: Buffer.byteLength(text), media: 'image/svg+xml' }; };
  doc.extensions = {}; doc.animations = {}; doc.effects = {}; doc.actions = [];
  const profile = (...slots: string[]) => ({ ...JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/app-profile.icerom.json'), 'utf8')), slots });
  const items = (text: string, trust: Trust, ...slots: string[]) => {
    doc.slots = { 'background.signin': file('assets/a.svg', text), 'background.signin.still': file('assets/b.svg', STAYS) }; doc.hash = packHash(doc);
    const r = fitReport(doc, receiver('web'), { profile: profile(...slots), trust, assetsDir: dir }) as any; assert.deepEqual(validate('fit-report.schema.json', r), []);
    return ['background.signin', 'background.signin.still'].map((id) => { const i = r.items.find((x: any) => x.kind === 'slot' && x.id === id); return `${i.status}: ${i.how ?? i.why ?? ''}`; });
  };
  const both = ['background.signin', 'background.signin.still'], used = 'applied: in background.signin, while the picture there may not move';
  assert.deepEqual(items(TURNS, 'untrusted', 'background.signin'), ["adapted: the pack's background.signin.still", used]);
  assert.deepEqual(items(TURNS, 'trusted', 'background.signin'), ['applied: ', used], 'reduced motion may still ask for it');
  assert.deepEqual(items(TURNS, 'untrusted', ...both), ["adapted: the pack's background.signin.still", 'applied: ']);
  assert.deepEqual(items(STAYS, 'untrusted', 'background.signin')[1], 'declined: icerom has no background.signin.still slot', 'a picture that stands still needs no other');
  assert.match(items(TURNS, 'untrusted', 'brand.logo')[1], /^declined: /);
});

test('the checker tells an author whose moving picture is empty without its animations', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-consent-')); fs.cpSync(path.join(samples, 'full'), dir, { recursive: true });
  const at = path.join(dir, 'theme.json'), m = JSON.parse(fs.readFileSync(at, 'utf8')), logo = m.slots['brand.logo'];
  const said = (text: string, trust: Trust = 'trusted') => { fs.writeFileSync(path.join(dir, logo), text); return compile(directorySource(dir), { state: 'published', trust, audio: false }).findings.filter((f) => f.rule === 'still-picture').map((f) => [f.severity, f.path ?? '', f.message]); };
  const comes = TURNS.replace('<path ', '<path opacity="0" ').replace(/<animateTransform[^>]*>/, '<animate attributeName="opacity" from="0" to="1" dur="2s" fill="freeze"/>');
  assert.deepEqual([said(TURNS), said(comes.replace(/<animate [^>]*>/, ''))], [[], []], 'complete without them, or not moving at all');
  assert.deepEqual(said(comes), [['warning', logo, "without its animations nothing of this picture seems to be there, and that is how everyone sees it who hasn't said yes, or has reduced motion on"]]);
  assert.match(said(TURNS.replace('<path ', '<style>@keyframes a{}.b{fill:u@keyframes x{}rl(x)}</style><path '))[0][2], /^this picture can't be drawn without its animations/);
  fs.writeFileSync(path.join(dir, 'assets/signin.svg'), comes); fs.writeFileSync(path.join(dir, 'assets/still.svg'), TURNS.replace(/<animateTransform[^>]*>/, ''));
  m.slots = { 'brand.logo': logo, 'background.signin': 'assets/signin.svg', 'background.signin.still': 'assets/still.svg' }; fs.writeFileSync(at, JSON.stringify(m));
  assert.deepEqual(said(TURNS), [], 'its slot has a still one');
});

test('whatever could play is asked about: alternatives on a hook the app lacks, of what is too fast, and at the end of an effect', () => {
  const { doc } = unpacked(undefined), fade = { duration: 300, delay: 0, timingFunction: [0, 0, 1, 1], cost: 'light', reduced: 'none', keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }] };
  const profile = { ...JSON.parse(fs.readFileSync(path.join(ROOT, 'profiles/icerom.json'), 'utf8')), animationHooks: ['focus.enter'] }, A = (n: string) => `motion.animation.${n}`;
  profile.capabilities = { ...profile.capabilities, animations: 1, effects: 1 };
  const asks = (animations: object, effects = {}) => { const d = { ...doc, extensions: {}, slots: {}, actions: [], animations, effects }; d.hash = packHash(d); return ((fitReport(d, { ...receiver('web'), effects: ['depth'] }, { trust: 'untrusted', profile }) as any).consent ?? []).flatMap((c: any) => c.animations.map((a: any) => a.id)); };
  assert.deepEqual(asks({ [A('a')]: { ...fade, trigger: 'focus.enter', reduced: A('b') }, [A('b')]: { ...fade, trigger: 'card.appear' }, [A('c')]: { ...fade, trigger: 'card.appear' } }), [A('a'), A('b')], 'nothing plays the third');
  const strobe = { ...fade, duration: 100, iterations: 'infinite', trigger: 'focus.enter', reduced: A('b') };
  assert.deepEqual(asks({ [A('a')]: strobe, [A('b')]: { ...fade, trigger: 'card.appear' } }), [A('b')]);
  const end = { [A('a')]: { ...fade, trigger: 'card.appear', reduced: A('b') }, [A('b')]: { ...fade, trigger: 'card.appear' } };
  assert.deepEqual([asks(end), asks(end, { 'motion.effect.x': { use: 'depth', intensity: 1, parameters: {}, fallback: A('a'), cost: 'light' } })], [[], [A('a'), A('b')]]);
});

test('what one hook starts is counted together', () => {
  const twice = { duration: 400, delay: 0, timingFunction: [0, 0, 1, 1], iterations: 2, cost: 'light', reduced: 'none', trigger: 'focus.enter', keyframes: [{ offset: 0, opacity: 0 }, { offset: 0.5, opacity: 1 }, { offset: 1, opacity: 0 }] };
  const doc = { hash: 'x', animations: { a: twice, b: twice } }, sorted = sortAnimations(doc, 'trusted');
  assert.deepEqual([playedFor(doc, sorted, 'a'), startedBy(doc, sorted, 'focus.enter'), startedBy(doc, sorted, 'card.appear')], [null, { flashes: 6, plays: [] }, { flashes: 0, plays: [] }], 'nor does one of them by its id, as nobody was asked about it');
  const far = { hash: 'x', animations: { a: twice, b: { ...twice, delay: 1000 } } }; assert.deepEqual(startedBy(far, sortAnimations(far, 'trusted'), 'focus.enter').plays, ['a', 'b']);
});

test('a key that is held starts an animation again only as often as the jumps in and out of it allow', () => {
  const a = { duration: 300, timingFunction: [0, 0, 1, 1], iterations: 1 }, opacity = (...v: number[]) => ({ ...a, keyframes: v.map((o, i) => ({ offset: i / (v.length - 1), opacity: o })) });
  /** What an element that is fully there at rest does: when its light turns after each start, as a person would write it down. */
  const held = (one: object, turns: number[]) => {
    const starts: Start[] = [], flashes = flashesOf([one], true), seen: number[] = [];
    for (let t = 0; t < 5000; t += 10) if ((starts.at(-1)?.end ?? 0) <= t && mayStart(starts, t, flashes)) { starts.push({ at: t, end: t + 300, flashes }); seen.push(...turns.map((x) => t + x)); }
    assert.ok(starts.length > 2); for (const t of seen) assert.ok(seen.filter((x) => x >= t && x < t + 1000).length < 8, `more than three flashes in the second from ${t}`);
    return starts.length;
  };
  // from nothing to full and back: gone at once, there, gone, and there again at the end
  assert.equal(flashesOf([opacity(0, 1, 0)], true), 2);
  held(opacity(0, 1, 0), [0, 150, 300, 300]); held(opacity(0, 1), [0, 300]); held(opacity(1, 0, 1), [150, 300]);
  const of = (one: object) => flashesOf([{ ...a, ...one }], true), scale = (...v: number[]) => ({ keyframes: v.map((o, i) => ({ offset: i / (v.length - 1), scale: o })) }), white = { colorSpace: 'srgb', components: [1, 1, 1] };
  assert.deepEqual([of(scale(0, 1, 0)), of(scale(0, 1)), of({ keyframes: [0, 1].map((offset) => ({ offset, brightness: 0.3 })) })], [2, 1, 1]);
  assert.equal(of({ keyframes: [0, 1].map((offset) => ({ offset, backgroundColor: white })) }), 1, "nobody knows the element's own colour");
  const slide = { ...a, keyframes: [{ offset: 0, translateX: { value: 9, unit: 'px' } }, { offset: 1, translateX: { value: 0, unit: 'px' } }] };
  assert.equal(held(slide, []), 17, 'what only moves starts as often as it likes'); assert.equal(flashesOf([opacity(0, 1), opacity(0, 1, 0), slide], true), 3, 'one hook starts them all');
  assert.deepEqual([mayStart([], 0, 4), mayStart([{ at: 0, flashes: 2 }], 9999, 2), mayStart([{ at: 0, end: 500, flashes: 3 }], 1499, 1), mayStart([{ at: 0, end: 500, flashes: 3 }], 1500, 3), mayStart([{ at: 0, flashes: 3 }], 9, 0)], [true, false, false, true, true], 'one that still runs counts, and one counts until a second after its end');
});

test('the checker warns of moving pictures, and refuses what flashes too often together', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-consent-')); fs.cpSync(path.join(samples, 'full'), dir, { recursive: true });
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'theme.json'), 'utf8')), logo = m.slots['brand.logo'];
  fs.writeFileSync(path.join(dir, logo), TURNS);
  const said = (trust: Trust) => compile(directorySource(dir), { state: 'published', trust, audio: false }).findings.filter((f) => f.path === logo && f.rule === 'consent').map((f) => [f.severity, f.message]);
  assert.match(said('untrusted')[0][1], /^this picture moves, so it needs the `animations` answer/); assert.equal(said('untrusted')[0][0], 'warning'); assert.deepEqual(said('trusted'), []);
  const file = fs.readdirSync(path.join(dir, 'tokens'), { recursive: true }).map((f) => path.join(dir, 'tokens', String(f))).find((f) => f.endsWith('.json') && fs.readFileSync(f, 'utf8').includes('org.icesuite.animation'))!, tokens = JSON.parse(fs.readFileSync(file, 'utf8')), all: any[] = [];
  const walk = (o: any) => { if (o && typeof o === 'object') { if (o['org.icesuite.animation']) all.push(o['org.icesuite.animation']); Object.values(o).forEach(walk); } }; walk(tokens);
  for (const a of all.slice(0, 2)) Object.assign(a, { trigger: 'focus.enter', iterations: 'infinite', keyframes: [{ offset: 0, opacity: 0 }, { offset: 0.5, opacity: 1 }, { offset: 1, opacity: 0 }] });
  const slow = (x: any) => { if (x && typeof x === 'object') { if (x.$value?.duration) x.$value.duration = { value: 450, unit: 'ms' }; Object.values(x).forEach(slow); } }; slow(tokens);
  fs.writeFileSync(file, JSON.stringify(tokens));
  const flash = compile(directorySource(dir), { state: 'published', trust: 'trusted', audio: false }).findings.filter((f) => f.rule === 'flash');
  assert.deepEqual(flash.map((f) => [f.path, f.severity]), [['focus.enter', 'error']]); assert.match(flash[0].message, /^the 3 animations for focus\.enter flash 5 times a second, more than 3, when they play together; in one animation, changes at the same moments count once$/);
});

test('the checker counts the alternatives of one hook together too', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-consent-')), file = path.join(dir, 'tokens/motion.tokens.json'); fs.cpSync(path.join(samples, 'full'), dir, { recursive: true });
  const tokens = JSON.parse(fs.readFileSync(file, 'utf8')), all = tokens.motion.animation, own = (k: string) => all[k].$extensions['org.icesuite.animation'];
  const time = (ms: number) => ({ duration: { value: ms, unit: 'ms' }, delay: { value: 0, unit: 'ms' }, timingFunction: [0, 0, 1, 1] });
  // two that only move, each with an alternative that flashes twice
  for (const n of ['a', 'b']) {
    all[`slide-${n}`] = structuredClone(all['card-rise']); own(`slide-${n}`).reduced = `{motion.animation.blink-${n}}`; own(`slide-${n}`).keyframes.forEach((k: any) => { delete k.opacity; });
    all[`blink-${n}`] = { ...structuredClone(all['fade-in']), $value: time(400) }; Object.assign(own(`blink-${n}`), { iterations: 2, keyframes: [0, 0.5, 1].map((offset) => ({ offset, opacity: offset === 0.5 ? 1 : 0 })) });
    own(`slide-${n}`).trigger = 'focus.enter';
  }
  const said = () => { fs.writeFileSync(file, JSON.stringify(tokens)); return compile(directorySource(dir), { state: 'published', trust: 'trusted', audio: false }).findings.filter((f) => f.rule === 'flash').map((f) => [f.path, f.message]); };
  assert.deepEqual(said(), [['focus.enter', 'the 2 reduced alternatives for focus.enter flash 6 times a second, more than 3, when they play together; in one animation, changes at the same moments count once']]);
  own('slide-b').reduced = own('slide-a').reduced; assert.deepEqual(said(), [], 'one alternative for both plays once');
});

test('without the family `animations` nothing of a pack plays, and the report says so (D1, R5)', () => {
  const { doc } = unpacked(undefined), web = receiver('web'); delete web.capabilities.animations;
  const r = fitReport(doc, web, { trust: 'untrusted' }) as any, own = r.items.filter((i: any) => i.kind === 'animation');
  assert.equal(own.length, 3); for (const i of own) assert.match(i.why, /None plays, and no `reduced` alternative either$/);
  assert.equal(r.consent.some((c: any) => c.for === 'animations'), false);
});

test('what a hook starts is counted once, however many animations name it', () => {
  const one = { trigger: 'card.appear', duration: 200, delay: 0, timingFunction: [0, 0, 1, 1], iterations: 1, cost: 'light', reduced: 'none', keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }] };
  const doc = { animations: Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`motion.animation.a${i}`, one])) }, sorted = sortAnimations(doc as any, 'untrusted');
  const asked: string[] = []; assert.equal(couldPlay(doc, sorted, 'web', undefined, (hook, now) => { asked.push([hook, ...Object.keys(now)].join()); return { flashes: 3, plays: ['motion.animation.a7'] }; }).length, 1); assert.deepEqual(asked, ['card.appear', 'card.appear,low', 'card.appear,reduced'], 'once for each setting of motion');
});

test('a pack with more than 64 animations plays none of them, and none is counted: that could take minutes', () => {
  const worst = { trigger: 'card.appear', duration: 1, delay: 0, timingFunction: [0.3, 4, 0.7, -3], iterations: 'infinite', cost: 'heavy', reduced: 'none', keyframes: Array.from({ length: 32 }, (_, i) => ({ offset: i / 31, opacity: i % 2, brightness: i % 3, scale: 1, color: { colorSpace: 'oklch', components: [i % 2, 0.2, i] }, backgroundColor: { colorSpace: 'oklch', components: [(i % 3) / 2, 0.1, 9 * i] } })) };
  const of = (n: number) => ({ animations: Object.fromEntries(Array.from({ length: n }, (_, i) => [`motion.animation.a${i}`, worst])) }), from = performance.now(), many = sortAnimations(of(1024), 'untrusted');
  assert.ok(performance.now() - from < 200, 'nothing was counted'); assert.deepEqual([many.flashes.size, many.waiting, many.refused.length, many.refused[0]], [0, [], 1024, { id: 'motion.animation.a0', rule: 'motion-limits', message: 'the pack has 1024 animations, more than 64, so none of them plays' }]);
  assert.deepEqual(startedBy(of(65), sortAnimations(of(65), 'trusted'), 'card.appear'), { flashes: 0, plays: [] }); assert.equal(playedFor(of(65), sortAnimations(of(65), 'trusted'), 'motion.animation.a0'), null);
  assert.equal(sortAnimations(of(64), 'trusted').refused[0].rule, 'flash', '64 are counted');
  const b = compile(directorySource(path.join(samples, 'full')), { state: 'draft', trust: 'untrusted', audio: false }), doc = structuredClone(b.compiled!), calm = doc.animations['motion.animation.fade-in'];
  for (let i = 0; i < 62; i++) doc.animations[`motion.animation.more-${i}`] = calm;
  doc.hash = packHash(doc);
  const report = fitReport(doc, receiver('web'), { state: 'draft', trust: 'trusted' }), own = report.items.filter((i: any) => i.kind === 'animation');
  assert.equal(own.length, 65); assert.ok(own.every((i: any) => i.status === 'declined' && i.rule === 'motion-limits' && /^the pack has 65 animations, more than 64/.test(i.why))); assert.equal(report.consent?.some((c: any) => c.animations), undefined);
});

test('the checker refuses what stays far from its place, and more than 64 animations', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-limits-')); fs.cpSync(path.join(samples, 'hostile/motion-limits'), dir, { recursive: true });
  const file = path.join(dir, 'tokens/base.tokens.json'), tokens = JSON.parse(fs.readFileSync(file, 'utf8')), all = tokens.motion.animation, [first] = Object.keys(all), one = all[first];
  const said = (set: (a: any) => void) => { const t = structuredClone(tokens); set(t.motion.animation); fs.writeFileSync(file, JSON.stringify(t)); return compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false }).findings.filter((f) => f.rule === 'motion-limits').map((f) => [f.severity, f.message]); };
  const ext = (a: any) => a[first].$extensions['org.icesuite.animation'];
  assert.deepEqual(said(() => {}), [['error', 'its last picture stays, and moves 600 px from its place, more than 32']]);
  assert.deepEqual(said((a) => { ext(a).fill = 'none'; }), []); assert.deepEqual(said((a) => { ext(a).iterations = 'infinite'; ext(a).fill = 'none'; }), [['error', "it isn't over within 1 second and moves 600 px from its place, more than 32"]]);
  assert.deepEqual(said((a) => { ext(a).keyframes = [{ offset: 0 }, { offset: 1, scale: 1.5 }]; }), [['error', 'its last picture stays, and grows to 1.5 times its size, more than 1.1']]);
  // an easing swings the size below zero: mirrored, and larger than it may get
  const swings = (y: number) => said((a) => { a[first].$value.duration.value = 2000; a[first].$value.timingFunction = [0.3, y, 0.7, y]; Object.assign(ext(a), { fill: 'none', keyframes: [{ offset: 0, scale: 1 }, { offset: 1, scale: 0 }] }); });
  assert.deepEqual(swings(6), [['error', "it isn't over within 1 second and grows to 5 times its size, more than 1.1"]]); assert.deepEqual(swings(2), [], 'mirrored, and no larger');
  const takes = (duration: number, delay = 0) => said((a) => { ext(a).fill = 'none'; Object.assign(a[first].$value, { duration: { value: duration, unit: 'ms' }, delay: { value: delay, unit: 'ms' } }); }).length;
  assert.deepEqual([takes(1000), takes(1001), takes(900, 100), takes(900, 101)], [0, 1, 0, 1], 'its delay counts');
  const many = (n: number) => said((a) => { ext(a).fill = 'none'; for (let i = 1; i < n; i++) a[`more-${i}`] = { ...structuredClone(one), $extensions: a[first].$extensions }; });
  assert.deepEqual(many(64), []); assert.deepEqual(many(65), [['error', 'the pack has 65 animations, more than 64, so none of them plays']]);
});

test('a person is asked about what plays only in low-power mode or under reduced motion, and about nothing that never plays', () => {
  const pulse = (o = {}) => ({ duration: 400, delay: 0, timingFunction: [0, 0, 1, 1], iterations: 2, cost: 'light', reduced: 'none', keyframes: [0, 1, 0].map((opacity, i) => ({ offset: i / 2, opacity })), ...o });
  const card = { trigger: 'card.appear' }, asks = (animations: object) => { const doc = { animations }, could = couldPlay(doc, sortAnimations(doc, 'untrusted'), 'web', ['card.appear', 'focus.enter']); return could.map((a) => a.id); };
  assert.deepEqual(asks({ heavy: pulse({ ...card, cost: 'heavy' }), light: pulse(card) }), ['light']); assert.deepEqual(asks({ one: pulse(card), two: pulse(card) }), []);
  assert.deepEqual(asks({ one: pulse({ ...card, iterations: 1, reduced: 'three' }), two: pulse({ ...card, iterations: 1, reduced: 'four' }), three: pulse({ trigger: 'focus.enter' }), four: pulse({ trigger: 'focus.enter', duration: 390 }) }), [], 'neither together nor as alternatives');
  assert.deepEqual(asks({ one: pulse({ ...card, reduced: 'three' }), two: pulse({ ...card, reduced: 'three' }), three: pulse({ trigger: 'app.own.hook' }) }), ['three'], 'the alternative alone');
});
