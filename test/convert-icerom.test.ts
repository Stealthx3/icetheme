// SPDX-License-Identifier: MIT
// The IceRom converter and IceRom's default pack (theme thread).
// Fidelity: compiled with IceRom's profile, the default pack gives every target IceRom's own value in both
// schemes, as recorded from romm-themeable at the pinned commit (test/fixtures/icerom-stock-<ref>.json).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { readCatalog, profileCheck } from '../src/profile.ts';
import { parseColor, parseShadow, parseFontFamily, parseDimension, sameValue } from '../src/convert/css.ts';
import { parsePart } from '../src/convert/icerom.ts';
import { parseVuetifyThemes } from '../src/convert/cli.ts';

const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'profiles/icerom.json'), 'utf8'));
const fixture = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/icerom-stock-e1ca4a757.json'), 'utf8'));
const compiled = () => {
  const r = compile(directorySource(path.join(ROOT, 'packs/icerom-default')), { state: 'draft', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
  return r.compiled!;
};

test('CSS values parse exactly, or not at all', () => {
  assert.deepEqual(parseColor('rgba(255, 255, 255, 0.07)'), { colorSpace: 'srgb', components: [1, 1, 1], alpha: 0.07, hex: '#ffffff' });
  assert.equal(parseColor('#abc')!.hex, '#aabbcc');
  assert.equal(parseColor('transparent')!.alpha, 0);
  assert.equal(parseColor('color-mix(in srgb, red, blue)'), null);
  assert.deepEqual(parseShadow('0 2px 8px rgba(0, 0, 0, 0.2)')!.map((s) => s.blur.value), [8]);
  assert.deepEqual(parseShadow('none'), []);
  assert.equal(parseShadow('0 2px var(--x)'), null);
  assert.deepEqual(parseFontFamily('"Segoe UI", -apple-system, system-ui, sans-serif'), ['Segoe UI', '-apple-system', 'system-ui', 'sans-serif']);
  assert.equal(parseDimension('calc(58px + var(--r-safe-t))'), null);
});

test('Vuetify themes are read from RomM\'s themes.ts', () => {
  const src = 'const commonColors = { "romm-red": "#DA3633" };\nexport const dark = { dark: true, colors: { primary: "#8B74E8", ...commonColors } };\nexport const light = { dark: false, colors: { primary: "#371f69", ...commonColors } };';
  assert.deepEqual(parseVuetifyThemes(src), { dark: { 'romm-red': '#da3633', primary: '#8b74e8' }, light: { 'romm-red': '#da3633', primary: '#371f69' } });
});

test('IceRom\'s profile is valid and every target is a name IceRom has', () => {
  assert.deepEqual(profileCheck(profile, readCatalog(fs.readFileSync(path.join(ROOT, 'test/fixtures/catalog.icerom.txt'), 'utf8'))), []);
});

test('no visible change: every target gets IceRom\'s own value in both schemes', () => {
  const c = compiled();
  const variant = { dark: c.variants.default, light: c.variants['scheme=light'] } as const;
  const fallbackOf = (p: string) => (profile.appTokens ?? []).find((a: any) => a.path === p)?.fallback;
  assert.equal(fixture.targets.length, 81);
  for (const e of fixture.targets) for (const scheme of ['dark', 'light'] as const) {
    const css = e.values[scheme], tok = variant[scheme][e.path];
    if (css === null) {
      assert.equal(tok, undefined, `${e.target.name}: IceRom keeps its own value, so the pack must not set ${e.path}`);
      assert.equal(fallbackOf(e.path), undefined, `${e.path} needs no fallback, or the receiver would write it`);
      continue;
    }
    assert.ok(tok, `${e.path} (${scheme}) missing from the compiled pack`);
    const want: any = parsePart(e.type, e.target, css);
    const list = (v: unknown) => (e.type === 'shadow' ? [v].flat() : v); // one shadow layer is stored as an object
    const got = list(e.target.part ? tok.value[e.target.part] : tok.value);
    assert.ok(sameValue(got, list(e.target.part ? want[e.target.part] : want)), `${e.target.name} (${scheme}): IceRom draws ${css}, the pack gives ${JSON.stringify(got)}`);
  }
});

test('the sign-in screen stays dark: the pin\'s targets have dark values', () => {
  const c = compiled();
  for (const t of profile.pins[0].targets) {
    const e = fixture.targets.find((x: any) => x.target.name === t);
    assert.ok(e, `${t} is recorded`);
    assert.ok(sameValue(c.variants.default[e.path].value, parsePart(e.type, e.target, e.values.dark)), t);
  }
});

const repo = path.resolve(ROOT, '../romm-themeable');
test('converting again from romm-themeable gives the same pack (when the repository is beside this one)', async (t) => {
  if (!fs.existsSync(path.join(repo, '.git'))) { t.skip('romm-themeable is not checked out beside icetheme'); return; }
  const { iceRomStock, STOCK_THEME, gitShow } = await import('../src/convert/cli.ts');
  const { convertIceRom } = await import('../src/convert/icerom.ts');
  const r = convertIceRom(STOCK_THEME, iceRomStock(repo, fixture.ref), profile, (rel) => gitShow(repo, fixture.ref, rel));
  assert.deepEqual(r.problems, []);
  for (const [rel, data] of r.files) assert.equal(Buffer.from(data).toString('base64'), fs.readFileSync(path.join(ROOT, 'packs/icerom-default', rel)).toString('base64'), rel);
  assert.deepEqual(JSON.parse(JSON.stringify(r.expected)), fixture.targets);
});
