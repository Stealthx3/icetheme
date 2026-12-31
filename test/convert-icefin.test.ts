// SPDX-License-Identifier: MIT
// The IceFin converter, Plaza's pack, and the patch that names Plaza's hard-coded colours (theme thread).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { profileCheck, readCatalog } from '../src/profile.ts';
import { parseRelative, sameValue } from '../src/convert/css.ts';
import { parsePart } from '../src/convert/icerom.ts';
import { resolveTheme, standIn, type IceFinTheme } from '../src/convert/icefin.ts';
import { addTokens, colourLiterals, expandTokens, normalizeColours, rewriteLiterals } from '../src/convert/icefin-literals.ts';
import { gitShow, iceFinPatch, iceFinRecipe, iceFinTheme, ICEFIN_CREDIT, patchProblem } from '../src/convert/cli.ts';

const readText = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const profile = JSON.parse(readText('profiles/icefin.json'));
const fixture = JSON.parse(readText('test/fixtures/icefin-plaza-d7d0fb44.json'));
const patch = readText('patches/icefin-player/plaza-named-colours.patch');
const reAdded = new Set([...patch.matchAll(/^- {4}"([A-Za-z]+)":/gm)].map((m) => m[1])); // a line that only gained a comma
const patchTokens = Object.fromEntries([...patch.matchAll(/^\+ {4}"([A-Za-z]+)": "(#[0-9a-f]{6})"/gm)].filter((m) => !reAdded.has(m[1])).map((m) => [m[1], m[2]]));
const pack = path.join(ROOT, 'packs/icefin-plaza');
const compiled = () => {
  const r = compile(directorySource(pack), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
  return r.compiled!;
};

test('IceFin\'s profile: every target is a name IceFin has, or one the patch adds', () => {
  const names = readCatalog(readText('test/fixtures/catalog.icefin.txt'));
  const missing = profileCheck(profile, names);
  assert.ok(missing.length > 0 && missing.every((p) => p.rule === 'target'), 'only the patch\'s names are missing today');
  for (const n of Object.keys(patchTokens)) { assert.ok(!names.has(`--icefin-color-${n}`), `${n} is new`); names.add(`--icefin-color-${n}`); names.add(`--icefin-color-${n}-channel`); }
  assert.deepEqual(profileCheck(profile, names), []);
});

test('no visible change, by values: every target gets Plaza\'s own value in light and dark', () => {
  const c = compiled(), variant = { light: c.variants.default, dark: c.variants['scheme=dark'] } as const;
  assert.equal(fixture.targets.length, 168);
  for (const e of fixture.targets) for (const scheme of ['light', 'dark'] as const) {
    const css = e.values[scheme], tok = variant[scheme][e.path];
    assert.ok(tok, `${e.path} (${scheme}) is missing`);
    const rel = e.type === 'dimension' ? parseRelative(css) : null, want = rel ? standIn(css) : parsePart(e.type, e.target, css);
    assert.deepEqual(tok.relative, rel ?? undefined, `${e.target.name} (${scheme})`);
    assert.ok(want !== null && sameValue(tok.value, want), `${e.target.name} (${scheme}): IceFin draws ${css}, the pack gives ${JSON.stringify(tok.value)}`);
  }
});

test('relative lengths and the header\'s shade are Plaza\'s own, written by hand from its tokens.json', () => {
  assert.deepEqual(fixture.pending, []);
  const v = compiled().variants.default;
  const lengths = ['radius.card', 'app.icefin.osd.panel-radius', 'app.icefin.osd.menu-radius', 'app.icefin.osd.button-radius'].map((p) => [v[p].relative, v[p].value]);
  assert.deepEqual(lengths, [[1.1, 1.1], [1.6, 1.6], [1.2, 1.2]].map(([em, rem]) => [{ value: em, unit: 'em' }, { value: rem, unit: 'rem' }]).concat([[{ value: 50, unit: '%' }, { value: 9999, unit: 'px' }]]));
  const stops = (v['app.icefin.osd.header-background'].value as any[]).map((s) => [s.color.hex, s.color.alpha, s.position]);
  assert.deepEqual([stops.length, stops[0], stops.at(-1)], [7, ['#3a4148', 0.8, 0], ['#000000', 0, 1]]);
});

// Written by hand from themes/plaza/{tokens.json,theme.json,styles.css} at d7d0fb44, not through the converter.
const BY_HAND: [string, 'default' | 'scheme=dark', number[], number][] = [
  ['color.background', 'default', [236, 236, 236], 1], ['color.background', 'scheme=dark', [28, 30, 33], 1],
  ['color.text.muted', 'default', [58, 65, 72], 0.66], ['color.text.muted', 'scheme=dark', [238, 240, 242], 0.7],
  ['color.accent', 'scheme=dark', [52, 189, 242], 1], ['color.border', 'scheme=dark', [74, 78, 84], 1],
  ['color.text.on-accent', 'scheme=dark', [6, 36, 51], 1], ['color.status.error', 'scheme=dark', [224, 81, 74], 1],
  ['app.icefin.color.bar', 'default', [208, 209, 216], 1], ['app.icefin.color.bar', 'scheme=dark', [38, 41, 45], 1],
  ['app.icefin.osd.panel-background', 'default', [255, 255, 255], 0.94], ['app.icefin.osd.panel-background', 'scheme=dark', [42, 45, 49], 0.94],
  ['app.icefin.plaza.channel-movies', 'default', [255, 179, 71], 1], ['app.icefin.plaza.shadow', 'scheme=dark', [0, 0, 0], 1], ['app.icefin.plaza.dim', 'default', [40, 46, 54], 1],
];
test('no visible change, by hand: values read from Plaza\'s files without the converter', () => {
  const c = compiled();
  for (const [p, key, rgb, alpha] of BY_HAND) {
    const v = c.variants[key][p]?.value;
    assert.deepEqual([v?.components.map((x: number) => Math.round(x * 255)), v?.alpha ?? 1], [rgb, alpha], `${p} ${key}`);
  }
});

test('the patch changes no colour: with the tokens put back, every line is what it was', () => {
  const removed: string[] = [], added: string[] = [];
  let file = '';
  for (const l of patch.split('\n')) {
    if (l.startsWith('--- a/')) file = l.slice(6); else if (l.startsWith('+++ ')) continue;
    else if (file.endsWith('styles.css') && l[0] === '-') removed.push(l.slice(1)); else if (file.endsWith('styles.css') && l[0] === '+') added.push(l.slice(1));
  }
  assert.equal(Object.keys(patchTokens).length, 61);
  assert.ok(removed.length > 100 && removed.length === added.length);
  removed.forEach((l, i) => assert.equal(normalizeColours(expandTokens(added[i], patchTokens)), normalizeColours(l)));
  assert.match(patch, new RegExp(`^Applies-To: icefin-player ${fixture.ref}[0-9a-f]{32}$`, 'm'));
});

test('the pack carries the same colours the patch names', () => {
  const v = compiled().variants.default, kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  for (const [n, hex] of Object.entries(patchTokens)) assert.equal(v[`app.icefin.plaza.${kebab(n)}`]?.value.hex, hex, n);
});

test('the notice names every asset and the recipe that makes it', () => {
  const notice = readText('packs/icefin-plaza/assets/notice.txt');
  const assets = directorySource(pack).files.map((f) => f.rel).filter((f) => f.startsWith('assets/') && !f.endsWith('.txt'));
  assert.equal(assets.length, 19);
  for (const a of assets) assert.match(notice, new RegExp(`${a.replace(/[.]/g, '\\.')}  <-  themes/plaza/.*made by scripts/icefin/`), a);
});

test('literals: masks are left alone, strengths kept, unknown colours refused', () => {
  const css = '.a { box-shadow: 0 1px 2px rgb(0 0 0 / 0.25); mask-image: linear-gradient(#000, transparent); color: #fff; }';
  assert.equal(rewriteLiterals(css).css, '.a { box-shadow: 0 1px 2px rgb(var(--icefin-color-shadow-channel) / 0.25); mask-image: linear-gradient(#000, transparent); color: var(--icefin-color-onArt); }');
  assert.equal(colourLiterals('#abc { margin: 0 } /* #123456 */').length, 0);
  assert.throws(() => rewriteLiterals('.x { color: #123456; }'), /no name yet/);
  assert.throws(() => addTokens('{ "color": { "text": "#000000" } }', []), /tileEmpty/);
});

test('themes resolve as IceFin resolves them: base, scheme, references, channel expressions', () => {
  const t: IceFinTheme = { manifest: { id: 'x', name: 'X', schemes: { dark: { tokens: { color: { surface: '#102030' } } } } }, tokens: { palette: { white: '#ffffff' }, color: { surface: '{palette.white}' }, osd: { panel: 'rgb(var(--icefin-color-surface-channel) / 0.5)' } } };
  assert.equal(resolveTheme(t, null)['osd.panel'], 'rgba(255, 255, 255, 0.5)');
  assert.equal(resolveTheme(t, 'dark')['osd.panel'], 'rgba(16, 32, 48, 0.5)');
  assert.throws(() => resolveTheme({ ...t, tokens: { a: '{b}', b: '{a}' } }, null), /cycle/);
});

test('a patch that no longer applies says so', () => {
  const p = iceFinPatch('0'.repeat(40), 'x', { 'themes/x/styles.css': '.a { color: #fff; }\n' }, { 'themes/x/styles.css': '.a { color: var(--icefin-color-onArt); }\n' });
  assert.equal(patchProblem(p, () => Buffer.from('.a { color: #fff; }\n')), null);
  assert.match(patchProblem(p, () => Buffer.from('.a { color: #eee; }\n'))!, /patch (failed|does not apply)/);
  assert.match(patchProblem(p, () => { throw new Error('gone'); })!, /does not exist/);
});

const repo = path.resolve(ROOT, '../icefin-player');
test('converting again from icefin-player gives the same pack and patch, and the patch applies (when the repository is beside this one)', async (t) => {
  if (!fs.existsSync(path.join(repo, '.git'))) { t.skip('icefin-player is not checked out beside icetheme'); return; }
  const { convertIceFin } = await import('../src/convert/icefin.ts');
  const commit = /^Applies-To: icefin-player ([0-9a-f]{40})$/m.exec(patch)![1];
  const src = iceFinTheme(repo, commit, 'plaza');
  assert.equal(iceFinPatch(commit, 'plaza', src.before, src.after), patch);
  assert.equal(patchProblem(patch, (rel) => gitShow(repo, commit, rel)), null);
  const r = convertIceFin(src.theme, profile, (rel) => gitShow(repo, commit, `themes/plaza/${rel}`), { license: 'GPL-2.0-only', licenseText: gitShow(repo, commit, 'LICENSE'), source: { repository: 'https://github.com/Stealthx3/icefin-player', ref: commit, path: 'themes/plaza', credit: ICEFIN_CREDIT }, recipe: iceFinRecipe('plaza') });
  assert.deepEqual(r.problems, []);
  for (const [rel, data] of r.files) assert.ok(Buffer.from(data).equals(fs.readFileSync(path.join(pack, rel))), rel);
  assert.deepEqual(JSON.parse(JSON.stringify({ pending: r.pending, targets: r.expected })), { pending: fixture.pending, targets: fixture.targets });
});
