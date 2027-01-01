// SPDX-License-Identifier: MIT
// The IceFin converter, its packs, and the patches that name the themes' hard-coded colours (theme thread).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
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
import { gitShow, iceFinColours, iceFinPatch, iceFinRecipe, iceFinTheme, ICEFIN_CREDIT, patchProblem } from '../src/convert/cli.ts';

const readText = (rel: string) => fs.readFileSync(path.join(ROOT, rel), 'utf8');
const profile = JSON.parse(readText('profiles/icefin.json'));
const load = (id: string, targets: number, names: number, assets: number) => {
  const patch = readText(`patches/icefin-player/${id}-named-colours.patch`), pack = path.join(ROOT, `packs/icefin-${id}`);
  const reAdded = new Set([...patch.matchAll(/^- {4}"([A-Za-z]+)":/gm)].map((m) => m[1])); // a line that only gained a comma
  const patchTokens = Object.fromEntries([...patch.matchAll(/^\+ {4}"([A-Za-z]+)": "(#[0-9a-f]{6})"/gm)].filter((m) => !reAdded.has(m[1])).map((m) => [m[1], m[2]]));
  const compiled = () => {
    const r = compile(directorySource(pack), { state: 'draft', trust: 'untrusted', audio: false });
    assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
    return r.compiled!;
  };
  return { id, targets, names, assets, patch, pack, patchTokens, compiled, fixture: JSON.parse(readText(`test/fixtures/icefin-${id}-d7d0fb44.json`)), table: iceFinColours(id) };
};
const plaza = load('plaza', 168, 61, 19);
const THEMES = [
  plaza,
  load('almanac', 61, 8, 8),
  load('arcade', 134, 35, 9),
  load('baseline', 78, 13, 8),
  load('harbor', 150, 38, 9),
  load('mosaic', 138, 39, 9),
  load('orbit', 120, 33, 9),
];

test('IceFin\'s profile: every target is a name IceFin has, or one a patch adds', () => {
  const names = readCatalog(readText('test/fixtures/catalog.icefin.txt'));
  const missing = profileCheck(profile, names);
  assert.ok(missing.length > 0 && missing.every((p) => p.rule === 'target'), 'only the patches\' names are missing today');
  for (const n of THEMES.flatMap((t) => Object.keys(t.patchTokens))) { assert.ok(!names.has(`--icefin-color-${n}`), `${n} is new, and one theme's`); names.add(`--icefin-color-${n}`); names.add(`--icefin-color-${n}-channel`); }
  assert.deepEqual(profileCheck(profile, names), []);
});

for (const { id, targets, compiled, fixture } of THEMES) test(`no visible change, by values: every target gets ${id}'s own value in light and dark`, () => {
  const c = compiled(), variant = { light: c.variants.default, dark: c.variants['scheme=dark'] } as const;
  assert.equal(fixture.targets.length, targets);
  for (const e of fixture.targets) for (const scheme of ['light', 'dark'] as const) {
    const css = e.values[scheme], tok = variant[scheme][e.path];
    assert.ok(tok, `${e.path} (${scheme}) is missing`);
    const rel = e.type === 'dimension' ? parseRelative(css) : null, want = rel ? standIn(css) : parsePart(e.type, e.target, css);
    assert.deepEqual(tok.relative, rel ?? undefined, `${e.target.name} (${scheme})`);
    assert.ok(want !== null && sameValue(tok.value, want), `${e.target.name} (${scheme}): IceFin draws ${css}, the pack gives ${JSON.stringify(tok.value)}`);
  }
});

test('relative lengths and the header\'s shade are Plaza\'s own, written by hand from its tokens.json', () => {
  const { fixture, compiled } = plaza;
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
// The same for the other themes. What one leaves out is what native/icefin/osdLayout.js draws then.
const OTHERS_BY_HAND: Record<string, typeof BY_HAND> = {
  almanac: [
    ['color.background', 'default', [7, 26, 61], 1], ['color.background', 'scheme=dark', [2, 8, 26], 1],
    ['color.text.muted', 'scheme=dark', [238, 243, 255], 0.65], ['color.focus', 'scheme=dark', [200, 230, 57], 1],
    ['app.icefin.color.live', 'default', [30, 76, 150], 1], ['app.icefin.color.live', 'scheme=dark', [18, 48, 95], 1], ['app.icefin.color.now-line', 'default', [255, 90, 60], 1],
    ['app.icefin.osd.panel-background', 'default', [13, 42, 92], 0.86], ['app.icefin.osd.panel-background', 'scheme=dark', [7, 26, 61], 0.86],
    ['app.icefin.osd.focus-ring', 'default', [0, 0, 0], 0], ['app.icefin.osd.text', 'default', [238, 243, 255], 1],
    ['app.icefin.almanac.player-shade', 'scheme=dark', [7, 26, 61], 1], ['app.icefin.almanac.recording-focused', 'default', [184, 38, 26], 1],
  ],
  arcade: [
    ['color.surface', 'default', [23, 29, 37], 1],
    ['color.surface', 'scheme=dark', [14, 20, 27], 1],
    ['app.icefin.color.on-focus', 'scheme=dark', [4, 18, 31], 1],
    ['color.scrim', 'scheme=dark', [4, 6, 9], 0.8],
    ['app.icefin.color.focus-ring', 'scheme=dark', [232, 234, 236], 1],
    ['app.icefin.osd.menu-background', 'scheme=dark', [28, 32, 38], 1],
    ['app.icefin.arcade.play-top', 'default', [89, 191, 64], 1],
  ],
  baseline: [
    ['color.background', 'scheme=dark', [0, 0, 0], 1],
    ['color.text.on-accent', 'default', [0, 0, 0], 0.87],
    ['app.icefin.color.button', 'scheme=dark', [42, 42, 42], 1],
    ['app.icefin.color.toast-text', 'default', [255, 255, 255], 0.87],
    ['app.icefin.osd.text', 'default', [255, 255, 255], 1],
    ['app.icefin.baseline.page', 'scheme=dark', [16, 16, 16], 1],
  ],
  harbor: [
    ['color.accent.hover', 'default', [10, 91, 113], 1],
    ['app.icefin.color.rail', 'scheme=dark', [5, 8, 8], 1],
    ['app.icefin.color.glow', 'default', [8, 60, 81], 1],
    ['app.icefin.osd.focus-fill', 'default', [15, 133, 165], 1],
    ['app.icefin.osd.panel-background', 'scheme=dark', [7, 11, 12], 0.86],
    ['app.icefin.harbor.dim', 'scheme=dark', [1, 6, 7], 1],
  ],
  mosaic: [
    ['color.focus', 'default', [0, 122, 0], 1],
    ['color.focus', 'scheme=dark', [0, 154, 0], 1],
    ['app.icefin.color.tile', 'scheme=dark', [0, 154, 0], 1],
    ['app.icefin.osd.text', 'default', [255, 255, 255], 1],
    ['app.icefin.osd.text-muted', 'scheme=dark', [255, 255, 255], 0.75],
    ['app.icefin.mosaic.panel', 'scheme=dark', [255, 255, 255], 1],
  ],
  orbit: [
    ['color.background', 'default', [44, 74, 11], 1],
    ['color.text.on-accent', 'scheme=dark', [16, 32, 10], 1],
    ['app.icefin.color.backdrop-mid', 'default', [204, 225, 138], 1],
    ['app.icefin.color.input-background', 'scheme=dark', [244, 246, 242], 1],
    ['app.icefin.orbit.blade-top', 'default', [244, 246, 248], 1],
  ],
};
test('no visible change, by hand: values read from the themes\' files without the converter', () => {
  for (const [c, rows] of THEMES.map((t) => [t.compiled(), t === plaza ? BY_HAND : OTHERS_BY_HAND[t.id]] as const)) for (const [p, key, rgb, alpha] of rows) {
    const v = c.variants[key][p]?.value;
    assert.deepEqual([v?.components.map((x: number) => Math.round(x * 255)), v?.alpha ?? 1], [rgb, alpha], `${p} ${key}`);
  }
});

for (const { id, names, patch, patchTokens, compiled, fixture } of THEMES) test(`${id}: the patch changes no colour in either mode; with the tokens put back, every line is what it was`, () => {
  const removed: string[] = [], added: string[] = [];
  let file = '';
  for (const l of patch.split('\n')) {
    if (l.startsWith('--- a/')) file = l.slice(6); else if (l.startsWith('+++ ')) continue;
    else if (file.endsWith('styles.css') && l[0] === '-') removed.push(l.slice(1)); else if (file.endsWith('styles.css') && l[0] === '+') added.push(l.slice(1));
  }
  assert.equal(Object.keys(patchTokens).length, names);
  assert.ok(removed.length > 20 && removed.length === added.length);
  // a literal may also have become one of the theme's own colours: put those back from each mode, so a mode can't differ
  const c = compiled(), named = [...new Set([...added.join('\n').matchAll(/--icefin-color-([A-Za-z]+?)(?:-channel)?\)/g)].map((m) => m[1]))].filter((n) => !(n in patchTokens));
  const pathOf = (n: string) => [...Object.entries<any>(profile.roles), ...profile.appTokens.map((a: any) => [a.path, a.targets])].find(([, t]) => t.some((x: any) => (x.name ?? x) === `--icefin-color-${n}`))?.[0];
  const own = named.map((n) => [n, pathOf(n)!] as const).filter(([, p]) => c.variants.default[p]);
  for (const key of ['default', 'scheme=dark']) {
    const all = { ...patchTokens, ...Object.fromEntries(own.map(([n, p]) => [n, (c.variants[key][p].value as any).hex])) };
    removed.forEach((l, i) => assert.equal(normalizeColours(expandTokens(added[i], all)), normalizeColours(expandTokens(l, all)), key));
  }
  assert.match(patch, new RegExp(`^Applies-To: icefin-player ${fixture.ref}[0-9a-f]{32}$`, 'm'));
});

for (const { id, patchTokens, compiled, table } of THEMES) test(`${id}: the pack carries the same colours the patch names`, () => {
  const v = compiled().variants.default, kebab = (s: string) => s.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
  for (const [n, hex] of Object.entries(patchTokens)) {
    const own = n.slice(table.prefix.length);
    assert.equal(v[`app.icefin.${id}.${kebab(own[0].toLowerCase() + own.slice(1))}`]?.value.hex, hex, n);
  }
});

for (const { id, assets: count, pack } of THEMES) test(`${id}: the notice names every asset and the recipe that makes it`, () => {
  const notice = readText(`packs/icefin-${id}/assets/notice.txt`);
  const assets = directorySource(pack).files.map((f) => f.rel).filter((f) => f.startsWith('assets/') && !f.endsWith('.txt'));
  assert.equal(assets.length, count);
  for (const a of assets) assert.match(notice, new RegExp(`${a.replace(/[.]/g, '\\.')}  <-  themes/${id}/.*made by scripts/icefin/`), a);
});

test('literals: masks are left alone, strengths kept, colours the table lacks refused', () => {
  const table = { prefix: 'x', 'styles.css': [{ colour: '#000000', prop: 'shadow', name: 'shadow' }, { colour: '#ffffff', name: 'onArt' }] };
  const css = '.a { box-shadow: 0 1px 2px rgb(0 0 0 / 0.25); mask-image: linear-gradient(#000, transparent); color: #fff; }';
  assert.equal(rewriteLiterals(css, table).css, '.a { box-shadow: 0 1px 2px rgb(var(--icefin-color-xShadow-channel) / 0.25); mask-image: linear-gradient(#000, transparent); color: var(--icefin-color-xOnArt); }');
  assert.equal(colourLiterals('#abc { margin: 0 } /* #123456 */').length, 0);
  assert.throws(() => rewriteLiterals('.x { color: #123456; }', table), /not in the theme's colour table/);
  assert.throws(() => rewriteLiterals('.x { color: #fff; }', table), /lines nothing uses: #000000 shadow/);
  assert.throws(() => rewriteLiterals(css, table, [{ 'color.xShadow': '#010203' }]), /already has color\.xShadow/);
  assert.throws(() => addTokens('{ "shape": {} }', [{ name: 'a', value: '#000000', uses: 1 }]), /colours are not where/);
});

test('literals: one becomes a theme\'s own colour only if it is that colour in every mode, and never gains a strength', () => {
  const to = (token: string, css: string, ...own: Record<string, string>[]) => rewriteLiterals(css, { prefix: 'x', 'styles.css': [{ colour: '#a0beff', token }] }, own).css;
  const edge = { 'color.divider': 'rgba(160, 190, 255, 0.22)' };
  assert.equal(to('color.divider', '.a { color: #a0beff33; }'.replace('33', ''), edge, edge), '.a { color: rgb(var(--icefin-color-divider-channel)); }', 'opaque stays opaque');
  assert.equal(to('color.divider', '.a { color: rgb(160 190 255 / 0.3); }', edge, edge), '.a { color: rgb(var(--icefin-color-divider-channel) / 0.3); }');
  assert.throws(() => to('color.divider', '.a { color: #a0beff; }', edge, { 'color.divider': '#ffffff' }), /not color\.divider in every mode/);
  assert.throws(() => to('color.nothing', '.a { color: #a0beff; }', edge), /not color\.nothing in every mode/);
});

test('what a pack can\'t hold, and lengths by the screen\'s height, are named and not guessed', () => {
  const pending = (id: string) => THEMES.find((t) => t.id === id)!.fixture.pending.map((p: any) => [p.target, p.value, p.now]);
  assert.deepEqual(pending('mosaic'), [['--icefin-osd-titleTransform', 'lowercase', "left to IceFin's own theme, so it is unchanged"]]);
  assert.deepEqual(pending('orbit'), [['--icefin-shape-cardRadius', '0.3vh', '3.24px, which it is at 1080p']]);
});

test('a colour IceFin leaves to another one is the profile\'s fallback for it', () => {
  // by hand, from native/icefin/jellyfin-web.css and osdLayout.js
  const same = { errorSoft: 'color.status.error', inputBorder: 'color.border', focusTint: 'color.state.hover', button: 'color.surface.raised', buttonHover: 'color.state.hover', toast: 'color.surface.raised', toastText: 'color.text', menuBackground: 'color.surface.raised', textSecondary: 'color.text.muted' };
  const unset = JSON.parse(readText('src/convert/icefin-colours/unset.json'));
  const marked = Object.keys(unset).filter((k) => unset[k] === 'fallback').map((k) => k.split('.')[1]);
  assert.deepEqual(marked.sort(), Object.keys(same).sort());
  for (const [n, role] of Object.entries(same)) assert.deepEqual(profile.appTokens.find((a: any) => a.targets.some((t: any) => /^--icefin-(color|osd)-/.test(t.name ?? t) && (t.name ?? t).endsWith(`-${n}`))).fallback, { role }, n);
});

test('literals: a panel and a wash of the same colour can have two names', () => {
  const table = { prefix: 'x', 'styles.css': [{ colour: '#ffffff', solid: true, name: 'panel' }, { colour: '#ffffff', name: 'gloss' }] };
  assert.equal(rewriteLiterals('.a { background: #fff; } .b { background: rgb(255 255 255 / 0.1); }', table).css, '.a { background: var(--icefin-color-xPanel); } .b { background: rgb(var(--icefin-color-xGloss-channel) / 0.1); }');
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

test('the patch check judges only a commit it can read', () => {
  const run = (ref: string) => spawnSync(process.execPath, [path.join(ROOT, 'dist/src/convert/cli.js'), 'icefin-patch-check', '--repo', ROOT, '--ref', ref, '--patch', path.join(ROOT, 'patches/icefin-player/almanac-named-colours.patch')], { encoding: 'utf8' });
  for (const [ref, says] of [['origin/main', /must be a commit hash, not origin\/main: the patch was not checked/], ['0'.repeat(40), /has no commit 0+: the patch was not checked/]] as const) {
    const r = run(ref); assert.deepEqual([r.status, r.stdout], [2, '']); assert.match(r.stderr, says);
  }
});

const repo = path.resolve(ROOT, '../icefin-player');
for (const { id, patch, pack, fixture, table } of THEMES) test(`${id}: converting again from icefin-player gives the same pack and patch, and the patch applies (when the repository is beside this one)`, async (t) => {
  if (!fs.existsSync(path.join(repo, '.git'))) { t.skip('icefin-player is not checked out beside icetheme'); return; }
  const { convertIceFin } = await import('../src/convert/icefin.ts');
  const commit = /^Applies-To: icefin-player ([0-9a-f]{40})$/m.exec(patch)![1];
  const src = iceFinTheme(repo, commit, id);
  assert.equal(iceFinPatch(commit, id, src.before, src.after), patch);
  assert.equal(patchProblem(patch, (rel) => gitShow(repo, commit, rel)), null);
  const r = convertIceFin(src.theme, profile, (rel) => gitShow(repo, commit, `themes/${id}/${rel}`), { license: 'GPL-2.0-only', licenseText: gitShow(repo, commit, 'LICENSE'), source: { repository: 'https://github.com/Stealthx3/icefin-player', ref: commit, path: `themes/${id}`, credit: ICEFIN_CREDIT }, recipe: iceFinRecipe(id), ...(table.description ? { description: table.description } : {}) });
  assert.deepEqual(r.problems, []);
  const css = src.after[`themes/${id}/styles.css`];
  assert.deepEqual(r.unread.filter((n) => new RegExp(`--icefin-${n.replace('.', '-')}(-channel)?\\b(?!-)`).test(css)), [], 'only what the theme never reads is left out');
  for (const [rel, data] of r.files) assert.ok(Buffer.from(data).equals(fs.readFileSync(path.join(pack, rel))), rel);
  assert.deepEqual(JSON.parse(JSON.stringify({ pending: r.pending, targets: r.expected })), { pending: fixture.pending, targets: fixture.targets });
});
