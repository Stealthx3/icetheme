// SPDX-License-Identifier: MIT
// The IceBreaker converter and IceBreaker's default pack (theme thread).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { profileCheck, readCatalog } from '../src/profile.ts';
import { parseColor, sameValue } from '../src/convert/css.ts';
import { containerDark, containerLight, convertIceBreaker, darken, drawnColours } from '../src/convert/icebreaker.ts';
import { gitShow, ICEBREAKER_REPOSITORY } from '../src/convert/cli.ts';

const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = readJson('profiles/icebreaker.json'), fixture = readJson('test/fixtures/icebreaker-default-6756ee9.json');
const pack = path.join(ROOT, 'packs/icebreaker-default');
const compiled = () => {
  const r = compile(directorySource(pack), { state: 'draft', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
  return r.compiled!;
};
/** What a Compose receiver reads: a variant with the compose overlay on top. */
const forCompose = (c: any, key: string) => ({ ...c.variants[key], ...(c.overlays.compose?.[key] ?? {}) });

test('IceBreaker\'s profile is valid, and covers exactly the colour slots its theme code fills', () => {
  const slots = readCatalog(fs.readFileSync(path.join(ROOT, 'test/fixtures/catalog.icebreaker.txt'), 'utf8'));
  assert.deepEqual(profileCheck(profile, slots), []);
  const drawn = new Set(fixture.targets.map((t: any) => t.target.name));
  assert.deepEqual([...slots].filter((s) => !s.startsWith('typography.') && !drawn.has(s)), []);
});

test('no visible change, by values: every slot gets IceBreaker\'s own value in dark and light', () => {
  const c = compiled(), variant = { dark: forCompose(c, 'default'), light: forCompose(c, 'scheme=light') } as const;
  assert.equal(fixture.targets.length, 55);
  for (const e of fixture.targets) for (const scheme of ['dark', 'light'] as const) {
    const v = variant[scheme][e.path]?.value, want = e.values[scheme];
    assert.ok(v, `${e.path} (${scheme}) is missing`);
    if (e.type === 'typography') {
      const s = JSON.parse(want);
      assert.deepEqual([v.fontSize, v.fontWeight, v.letterSpacing, v.fontFamily], [{ value: s.fontSize, unit: 'sp' }, s.fontWeight, { value: s.letterSpacing ?? 0, unit: 'sp' }, ['sans-serif']], e.target.name);
      assert.ok(Math.abs(v.lineHeight * s.fontSize - s.lineHeight) < 0.001, `${e.target.name}: line height ${v.lineHeight * s.fontSize}, not ${s.lineHeight}`);
    } else assert.ok(sameValue(v, parseColor(want)), `${e.target.name} (${scheme}): IceBreaker draws ${want}, the pack gives ${JSON.stringify(v)}`);
  }
});

// Read or worked out by hand from tokens.json, Theme.kt and ArgosyTokens.kt at 6756ee9. The dark destructive red
// is what Compose 1.7.3's own `lerp` returns for (#E53935, white, 0.25), run on the JVM.
const BY_HAND: [string, 'default' | 'scheme=light', string, number][] = [
  ['color.background', 'default', '#050507', 1], ['color.surface.overlay', 'scheme=light', '#dee1e9', 1],
  ['color.accent.secondary', 'default', '#40c6d6', 1], ['color.accent.secondary', 'scheme=light', '#007c91', 1], // the accent, not tokens.json's `secondary`
  ['color.text.muted', 'default', '#e6e8ec', 0.8], ['app.icebreaker.color.text-dim', 'default', '#e6e8ec', 0.7],
  ['color.text.subtle', 'default', '#e6e8ec', 0.45], ['color.text.subtle', 'scheme=light', '#1c1b1f', 0.55],
  ['color.border', 'default', '#ffffff', 0.06], ['color.border.strong', 'scheme=light', '#000000', 0.12],
  ['color.status.error', 'default', '#f27569', 1], ['color.status.error', 'scheme=light', '#e53935', 1],
  ['app.icebreaker.color.material-error', 'default', '#f2b8b5', 1], ['app.icebreaker.color.material-error', 'scheme=light', '#b3261e', 1],
  ['color.text.on-accent', 'default', '#ffffff', 1], ['app.icebreaker.color.focus-glow', 'default', '#40c6d6', 0.4],
];
test('no visible change, by hand', () => {
  const c = compiled();
  for (const [p, key, hex, alpha] of BY_HAND) { const v = c.variants[key][p]?.value; assert.deepEqual([v?.hex, v?.alpha ?? 1], [hex, alpha], `${p} ${key}`); }
});

// From a separate implementation (Python, numpy float32) of colorToHsv, colorToHSV and HSVToColor: accent → dark
// container, light container, darkened. The default accents, two of IceBreaker's swatches, and the edge cases.
const CONTAINERS: [string, string, string, string][] = [
  ['#40c6d6', '#2c3738', '#d0eff2', '#267780'], ['#007c91', '#273638', '#c2ebf2', '#004a57'],
  ['#9575cd', '#343138', '#e5ddf2', '#59467b'], ['#f06292', '#382e32', '#f2d6df', '#903b58'],
  ['#ffd700', '#383527', '#f2ebc2', '#998100'],
  ['#808080', '#383838', '#f2f2f2', '#4d4d4d'],  // no hue
  ['#d13438', '#382b2c', '#f2cecf', '#7d1f22'],  // hue wraps past 360
];
test('containers follow IceBreaker\'s formula for the default accent and for others', () => {
  for (const [accent, d, l, k] of CONTAINERS) assert.deepEqual([containerDark(accent), containerLight(accent), darken(accent)], [d, l, k], accent);
});

test('the pack\'s containers are right for its own accent only: another accent needs IceBreaker to work them out again', () => {
  const c = compiled(), tokens = { color: { scheme: { dark: { primary: '#40C6D6', surface: '#13141A', surfaceVariant: '#1C1E26', surfaceElevated: '#262834', background: '#050507', onSurface: '#E6E8EC', outline: { color: '#FFFFFF', alpha: 0.12 }, outlineVariant: { color: '#FFFFFF', alpha: 0.06 } } }, semantic: { dark: { success: '#66BB6A', warning: '#FF7043', info: '#5C6BC0', progress: '#3FD9A8' } }, domain: { difficulty: '#E53935' } } };
  const own = drawnColours(tokens, 'dark'), picked = drawnColours(tokens, 'dark', '#9575CD');
  assert.equal(c.variants.default['color.accent.subtle'].value.hex, own['cs.primaryContainer']);
  assert.equal(picked['cs.primaryContainer'], '#343138');
  const changed = Object.keys(own).filter((k) => own[k] !== picked[k]).sort();
  // exactly the slots an app must recompute when the user picks an accent; everything else stays the pack's
  const taken = ['argosy.focusAccent', 'cs.primary', 'cs.secondary', 'cs.tertiary', 'palette.effectivePrimary', 'palette.effectiveSecondary']; // the user's own colour, as it is
  assert.deepEqual(profile.appComputed.map((a: any) => a.name).sort(), changed.filter((n) => !taken.includes(n)), 'the profile names each one IceBreaker works out');
  assert.ok(profile.appComputed.every((a: any) => a.when === 'user-override' && a.from.includes('color.accent')));
  assert.deepEqual(changed, ['argosy.focusAccent', 'cs.onPrimaryContainer', 'cs.onSecondaryContainer', 'cs.onTertiaryContainer', 'cs.primary', 'cs.primaryContainer', 'cs.secondary', 'cs.secondaryContainer', 'cs.tertiary', 'cs.tertiaryContainer', 'launcher.focusGlowColor', 'palette.effectivePrimary', 'palette.effectiveSecondary']);
});

test('the pack ships values only', () => {
  assert.deepEqual(directorySource(pack).files.map((f) => f.rel).sort(), ['assets/license.txt', 'assets/notice.txt', 'pack.resolver.json', 'preview/layout.svg', 'theme.json', 'tokens/base.tokens.json', 'tokens/dark.tokens.json', 'tokens/light.tokens.json']);
});

const repo = process.env.ICEBREAKER_REPO ?? path.resolve(ROOT, '../icebreaker-client');
test('converting again from icebreaker-client gives the same pack (when ICEBREAKER_REPO holds the commit)', (t) => {
  let commit = '';
  try { commit = execFileSync('git', ['-C', repo, 'rev-parse', '--verify', `${fixture.ref}^{commit}`], { encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim(); } catch { t.skip('no repository with the pinned commit'); return; }
  const r = convertIceBreaker(JSON.parse(gitShow(repo, commit, 'design-system-docs/tokens.json').toString('utf8')), profile, { license: 'GPL-3.0-only', licenseText: gitShow(repo, commit, 'LICENSE'), source: { repository: ICEBREAKER_REPOSITORY, ref: commit } });
  assert.deepEqual(r.problems, []);
  for (const [rel, data] of r.files) assert.ok(Buffer.from(data).equals(fs.readFileSync(path.join(pack, rel))), rel);
  assert.deepEqual(JSON.parse(JSON.stringify(r.expected)), fixture.targets);
});
