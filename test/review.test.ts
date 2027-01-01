// SPDX-License-Identifier: MIT
// Regression tests for the Phase 2 final review's findings (bypasses, crashes, slow paths, wrong results).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cssProblems } from '../src/check/css.ts';
import { svgProblems } from '../src/check/svg.ts';
import { memorySource } from '../src/source.ts';
import { archiveSource } from '../src/archive.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { flashesOf } from '../src/flashes.ts';
import { compile } from '../src/compile.ts';
import { drawPreview } from '../src/preview.ts';
import { asSrgb } from '../src/color.ts';
import { measurePcm, parseWav } from '../src/audio.ts';
import { growsLinearly, samples, sine, wav, zip } from './helpers.ts';

const one = (a: any) => flashesOf([a]);

const BS = String.fromCodePoint(92);
const css = (src: string) => cssProblems(src, 'extensions/web/pack.css', 'strict', () => false, [], () => false).map((p) => p.rule);
const minimal = path.join(samples, 'minimal');
const base = () => ({
  'theme.json': fs.readFileSync(path.join(minimal, 'theme.json'), 'utf8'),
  'tokens/base.tokens.json': fs.readFileSync(path.join(minimal, 'tokens/base.tokens.json'), 'utf8'),
  'preview/layout.svg': fs.readFileSync(path.join(minimal, 'preview/layout.svg'), 'utf8'),
});
const theme = (extra: object) => JSON.stringify({ ...JSON.parse(base()['theme.json']), ...extra });
const errors = (files: Record<string, string | Buffer>, state: 'draft' | 'published' = 'published', trust: 'untrusted' | 'trusted' = 'untrusted') =>
  [...new Set(check(loadModel(memorySource(files)), { state, trust, audio: true }).filter((f) => f.severity === 'error').map((f) => f.rule))].sort();
const timed = (fn: () => void, ms: number) => { const t = Date.now(); fn(); assert.ok(Date.now() - t < ms, `took ${Date.now() - t} ms`); };

test('1. comment markers inside strings do not hide rules', () => {
  assert.ok(css('a{content:"/*"} input[*|value^="a"]{background:url(https://tracker.invalid/a)} c{content:"*/"}').includes('sanitize-css'));
  assert.ok(css('a{content:"/*"} @import "x.css"; c{content:"*/"}').includes('sanitize-css'));
  assert.ok(css(`a{content:"${BS}"/*"} input[value]{color:red} c{content:"*/"}`).includes('sanitize-css'), 'an escaped quote does not end the string');
  assert.deepEqual(css('a{content:"@import"} b{content:"/* not a comment */"}'), [], 'strings are not structure');
});

test('2. selectors with @ in strings, and namespaced value attributes', () => {
  assert.ok(css('a[title="@"],input[value^="a"]{color:red}').includes('sanitize-css'));
  assert.ok(css('a[title="@"],[data-ice-command="back"]{display:none}').includes('reserved'));
  assert.ok(css('input[*|value^=a]{color:red}').includes('sanitize-css'));
  assert.ok(css('input[|value^=a]{color:red}').includes('sanitize-css'));
});

test('3. image-set arguments after a nested url() are checked', () => {
  assert.ok(css('a{background:image-set(url(ok.png) 1x, "https://evil.invalid/x.png" 2x)}').includes('sanitize-css'));
});

test('4. SVG: SMIL href, control characters in schemes, CSS escapes, HTML-parsed tricks', () => {
  assert.ok(svgProblems('<svg><image><set attributeName="href" to="https://evil.invalid/x.png"/></image></svg>').length);
  assert.ok(svgProblems('<svg><a><set attributeName="href" to="java&#9;script:alert(1)"/></a></svg>').length);
  assert.ok(svgProblems(`<svg><style>rect{fill:u${BS}72l(https://evil.invalid/x)}</style></svg>`).length);
  assert.ok(svgProblems(`<svg><style>@${BS}69mport "x.css";</style></svg>`).length);
  assert.ok(svgProblems('<svg/onload=alert(1)>').length);
  assert.ok(svgProblems('<svg><rect title="<!--"/><use href="https://evil.invalid/x#a"/><rect title="-->"/></svg>').length);
  assert.deepEqual(svgProblems('<svg>&#x110000;</svg>'), ['not XML that every parser reads alike: &#x110000; is no character (line 1)']);
});

test('5. an archive bomb is refused without inflating it', () => {
  const files = Object.entries(base()).map(([name, d]) => ({ name, data: Buffer.from(d), deflate: true }));
  const bomb = zip([...files, { name: 'assets/art.svg', data: Buffer.alloc(64 * 1024 * 1024, 32), deflate: true }]);
  timed(() => {
    const f = check(loadModel(archiveSource(bomb, 'bomb')), { state: 'draft', trust: 'untrusted' });
    assert.ok(f.some((x) => x.rule === 'archive'));
  }, 20000); // wide: the right way takes far less, the wrong one far more
});

test('6. duplicate archive entries are refused', () => {
  const files = Object.entries(base()).map(([name, d]) => ({ name, data: Buffer.from(d) }));
  assert.ok(errors({}).length >= 0);
  const f = check(loadModel(archiveSource(zip([...files, { name: 'theme.json', data: Buffer.from(base()['theme.json']) }]), 'dup')), { state: 'draft', trust: 'untrusted' });
  assert.ok(f.some((x) => x.rule === 'archive' && /twice/.test(x.message)));
});

test('7. a deep web of resolver sets is refused quickly', () => {
  const sets: Record<string, any> = {};
  for (let i = 0; i < 40; i++) sets[`s${i}`] = { sources: i === 39 ? [{ $ref: 'tokens/base.tokens.json' }] : [{ $ref: `#/sets/s${i + 1}` }, { $ref: `#/sets/s${i + 1}` }] };
  timed(() => {
    const e = errors({ ...base(), 'theme.json': theme({ tokens: undefined, resolver: 'pack.resolver.json' }), 'pack.resolver.json': JSON.stringify({ version: '2025.10', sets, resolutionOrder: [{ $ref: '#/sets/s0' }] }) }, 'draft');
    assert.ok(e.includes('refs'));
  }, 20000); // wide: the right way takes far less, the wrong one far more
});

test('8. malformed input gives findings, not exceptions', () => {
  const cases: Record<string, string | Buffer>[] = [
    { ...base(), 'theme.json': theme({ tokens: undefined, resolver: 'pack.resolver.json' }), 'pack.resolver.json': JSON.stringify({ version: '2025.10', resolutionOrder: [{}] }) },
    { ...base(), 'theme.json': theme({ extensions: { web: 'extensions/web/pack.css' } }) },
    { ...base(), 'theme.json': theme({ extensions: { web: ['extensions/web/pack.css'] } }), 'extensions/web/pack.css': 'a{background:url("data:image/svg+xml,%E0%A4%A")}' },
    { ...base(), 'tokens/base.tokens.json': `${'{"a":'.repeat(5000)}1${'}'.repeat(5000)}` },
    { ...base(), 'theme.json': theme({ fonts: [{ family: 'X', src: 'assets/a.ttf' }] }), 'assets/a.ttf': 'not a font' },
    { ...base(), 'theme.json': theme({ name: `bad ${String.fromCharCode(0xd800)}` }) },
  ];
  for (const files of cases) {
    const e = errors(files, 'draft');
    assert.ok(e.length > 0, JSON.stringify(Object.keys(files)));
    const r = compile(memorySource(files), { state: 'draft', trust: 'untrusted' });
    assert.equal(r.ok, false);
  }
  const corrupt = zip([...Object.entries(base()).map(([name, d]) => ({ name, data: Buffer.from(d) }))]);
  corrupt.writeUInt32LE(corrupt.length + 100, corrupt.length - 6); // central directory offset past the end
  assert.ok(check(loadModel(archiveSource(corrupt, 'c')), { state: 'draft', trust: 'untrusted' }).some((f) => f.rule === 'archive'));
});

test('9. pathological inputs stay fast', () => {
  const says = (src: string) => cssProblems(src, 'extensions/web/pack.css', 'strict', () => false, [], () => false).map((p) => p.message);
  const sheets: [string, (n: number) => string][] = [ // nested as deep as the file is long, or a scan that starts again at every step
    ['open blocks', (n) => '@font-face{'.repeat(n)], ['marks before a stray semicolon', (n) => `${'-->'.repeat(3 * n)}a${';'.repeat(6 * n)}`], ['spaces and comments there', (n) => `${'/**/ '.repeat(2 * n)}a${';'.repeat(6 * n)}`], ['open functions', (n) => 'a{b:image-set('.repeat(n)], ['an open string', (n) => `a{content:"${'x'.repeat(10 * n)}`],
    ['functions with strings', (n) => 'image-set("a"'.repeat(n)], ['url() in url()', (n) => 'url('.repeat(n)], ['one long string in many functions', (n) => `${'url('.repeat(n)}"${'y'.repeat(4 * n)}"`],
    ['open brackets', (n) => '['.repeat(4 * n)], ['open tests of a value', (n) => '[value'.repeat(n)], ['tests with spaces', (n) => `[${' '.repeat(5 * n)}/**/${' '.repeat(5 * n)}value`], ['closing brackets of another kind', (n) => `${'('.repeat(2 * n)}${']}'.repeat(n)}`],
    ['fonts and addresses', (n) => '@font-face{src:url(x)}'.repeat(n / 2)], ['local fonts', (n) => '@font-face{local('.repeat(n / 2)], ['strings cut off', (n) => '"a\n'.repeat(n)], ['escapes', (n) => '\\61 \\"'.repeat(n)], ['comments', (n) => '/*/**/'.repeat(n)],
    ['a long selector', (n) => `${'a:is(b) '.repeat(n)}{}`], ['rules', (n) => 'a[value]{}'.repeat(n / 2)], ['addresses cut off', (n) => 'url(a"'.repeat(n)], ['findings, each with its line', (n) => '\n@x'.repeat(n)], ['numbers', (n) => `a{b:${'1'.repeat(8 * n)}`],
  ];
  for (const [what, make] of sheets) growsLinearly(what, 3500, (n) => says(make(n)));
  const NS = 'xmlns="http://www.w3.org/2000/svg"', drawings: [string, (n: number) => string][] = [
    ['open comments', (n) => `<svg ${NS}>${'<!--'.repeat(n)}`], ['comments', (n) => `<svg ${NS}>${'<!-- -->'.repeat(n)}</svg>`], ['url() in an SVG', (n) => `<svg ${NS}><rect fill="${'url('.repeat(n)}"/></svg>`],
    ['spaces in an SVG', (n) => `<svg ${NS}><set attributeName=${' '.repeat(n)}"x"/><rect${' '.repeat(n)}fill="url(${' '.repeat(n)}"${' '.repeat(n)}/></svg>`], ['spaces in a declaration', (n) => `<?xml version="1.0"${' '.repeat(5 * n)}`],
    ['elements', (n) => `<svg ${NS}>${'<g><use href="#a"/></g>'.repeat(n)}</svg>`], ['style sheets', (n) => `<svg ${NS}>${'<style>a{b:c}</style>'.repeat(n)}</svg>`], ['text around comments', (n) => `<svg ${NS}><style>${'a<!-- -->'.repeat(n)}</style></svg>`],
    ['attributes', (n) => `<svg ${NS}${Array.from({ length: n }, (_, i) => ` a${i}=""`).join('')}/>`], ['values of an animation', (n) => `<svg ${NS}><animate values="${'url(#a);'.repeat(n)}"/></svg>`], ['references', (n) => `<svg ${NS}><text>${'&amp;'.repeat(n)}</text></svg>`], ['ampersands', (n) => `<svg ${NS}><text>${'&amp;#'.repeat(n)}&</text></svg>`],
  ];
  for (const [what, make] of drawings) growsLinearly(what, 8000, (n) => svgProblems(make(n)));
});

test('the check on growth passes a linear scan and catches a quadratic one, however fast, and one that reads nothing', () => {
  // by a count of steps and not by time, so that no machine decides this. `speed`: steps in a millisecond
  let steps = 0;
  const grows = (size: number, work: (n: number) => number, by: number, speed: number) => growsLinearly('work', size, (n) => { steps += work(n); }, by, 3, () => steps / speed);
  for (const speed of [1e3, 1e6, 1e9]) for (const by of [4, 8, 16]) for (const size of [100, 5000]) {
    for (const work of [(n: number) => n, (n: number) => 50 * n + 9000, (n: number) => n * Math.log2(n)]) grows(size, work, by, speed);
    assert.throws(() => grows(size, (n) => n * n, by, speed), /work: .* ms for \d+, but .* ms for \d+/, `${size}, ${by} times, ${speed}`);
  }
  assert.throws(() => growsLinearly('unread', 100000, (n) => css('a'.repeat(n)).length && cssProblems('a'.repeat(n), 'a.css', 'strict', () => false, [], () => false).map((p) => p.message)), /unread: 400000 is over the limit/);
});

test('10. the compiled hash does not depend on --trust or --state', () => {
  const dir = path.join(samples, 'full');
  const a = compile((({ directorySource }) => directorySource(dir))(require_source()), { state: 'draft', trust: 'trusted' });
  const b = compile((({ directorySource }) => directorySource(dir))(require_source()), { state: 'submitted', trust: 'built-in', audio: false });
  assert.ok(a.ok && b.ok);
  assert.equal(a.compiled!.hash, b.compiled!.hash);
});
import * as sourceModule from '../src/source.ts';
function require_source() { return sourceModule; }

test('11. surround channels count, the LFE does not', () => {
  const rate = 48000, tone = sine(1000, 0.5, 2, rate), silence = new Float64Array(tone.length);
  const rs = measurePcm(parseWav(wav([silence, silence, silence, silence, silence, tone], rate)));
  assert.ok(rs.integratedLufs > -10, `${rs.integratedLufs}`);
  const lfe = measurePcm(parseWav(wav([silence, silence, silence, tone, silence, silence], rate)));
  assert.equal(lfe.integratedLufs, -Infinity);
});

test('12. flashes are counted in one-second windows', () => {
  const flashesPerSecond = (keyframes: object[], duration: number, iterations: number | 'infinite') => one({ keyframes, duration, iterations });
  const kf = [{ offset: 0, opacity: 1 }];
  for (let i = 1; i <= 12; i++) kf.push({ offset: i * 0.02, opacity: i % 2 ? 0 : 1 });
  kf.push({ offset: 1, opacity: 1 });
  assert.ok(flashesPerSecond(kf, 4000, 1) > 3, 'six flashes packed into the first second of a 4 s animation');
  assert.equal(flashesPerSecond([{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], 1000, 1), 0);
  assert.ok(flashesPerSecond([{ offset: 0, opacity: 0 }, { offset: 0.5, opacity: 1 }, { offset: 1, opacity: 0 }], 100, 'infinite') > 3);
  assert.equal(flashesPerSecond([{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], 0, 1), Infinity);
});

test('13. the preview never copies a pack\'s hex string into the SVG', () => {
  const tokens = JSON.parse(base()['tokens/base.tokens.json']);
  tokens.color.background.$value.hex = '#000" onload="alert(1)';
  const svg = drawPreview(loadModel(memorySource({ ...base(), 'tokens/base.tokens.json': JSON.stringify(tokens) })));
  assert.deepEqual(svgProblems(svg), []);
  assert.ok(!svg.includes('onload'));
});

test('14. a group $type carries into a later file that overrides the token', () => {
  const files = { ...base(), 'theme.json': theme({ tokens: ['tokens/base.tokens.json', 'tokens/over.tokens.json'] }), 'tokens/over.tokens.json': JSON.stringify({ color: { background: { $value: { colorSpace: 'srgb', components: [0, 0, 0], hex: '#000000' } } } }) };
  assert.deepEqual(errors(files), []);
});

test('15. hsl hues wrap; a hex that disagrees with its components is refused', () => {
  assert.equal(asSrgb({ colorSpace: 'hsl', components: [-120, 100, 50] }).hex, '#0000ff');
  const tokens = JSON.parse(base()['tokens/base.tokens.json']);
  tokens.color.background.$value.hex = '#ffffff';
  assert.ok(errors({ ...base(), 'tokens/base.tokens.json': JSON.stringify(tokens) }).includes('schema'));
});
