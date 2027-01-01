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
import { parseColor, parseGradient, parseRelative, parseShadow, parseFontFamily, parseDimension, sameValue } from '../src/convert/css.ts';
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
  assert.deepEqual([parseRelative('1.1em'), parseRelative('50%'), parseRelative('12px')], [{ value: 1.1, unit: 'em' }, { value: 50, unit: '%' }, null]);
  const g = parseGradient('linear-gradient(rgb(1 2 3 / 0.5) 0%, #fff 40%, transparent 100%)')!;
  assert.deepEqual([g.angle, g.stops.map((s) => [s.position, s.color.alpha ?? 1])], [180, [[0, 0.5], [0.4, 1], [1, 0]]]);
  for (const bad of ['radial-gradient(#000, #fff)', 'linear-gradient(to right, #000, #fff)', 'linear-gradient(#000, #111, #fff)', 'linear-gradient(#000 80%, #fff 20%)']) assert.equal(parseGradient(bad), null, bad);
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
  assert.equal(fixture.targets.length, 89);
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

// Written by hand from romm-themeable e1ca4a757 (frontend/src/v2/styles/tokens.css and styles/themes.ts),
// not through the converter's parser, so a parser fault can't pass on both sides.
const BY_HAND: [string, 'default' | 'scheme=light', (v: any) => unknown, unknown][] = [
  ['color.surface', 'default', (v) => v, { colorSpace: 'srgb', components: [1, 1, 1], alpha: 0.07 }],                      // rgba(255, 255, 255, 0.07)
  ['color.surface', 'scheme=light', (v) => v, { colorSpace: 'srgb', components: [0, 0, 0], alpha: 0.035 }],               // rgba(0, 0, 0, 0.035)
  ['color.background', 'scheme=light', (v) => v.components.map((x: number) => Math.round(x * 255)), [245, 245, 250]],    // #f5f5fa
  ['color.status.error', 'default', (v) => v.components.map((x: number) => Math.round(x * 255)), [255, 80, 80]],         // #ff5050
  ['app.icerom.color.title-shadow', 'scheme=light', (v) => v.alpha, 0],                                                   // transparent
  ['shadow.low', 'default', (v) => [v.offsetX, v.offsetY, v.blur, v.spread].map((d: any) => d.value).concat(v.color.alpha), [0, 2, 8, 0, 0.2]], // 0 2px 8px rgba(0, 0, 0, 0.2)
  ['motion.easing.standard', 'default', (v) => v, [0.22, 1, 0.36, 1]],                                                    // cubic-bezier(0.22, 1, 0.36, 1)
  ['motion.duration.medium', 'default', (v) => v, { value: 220, unit: 'ms' }],                                            // 220ms
  ['font.body', 'default', (v) => v, ['Twemoji Country Flags', 'Segoe UI', '-apple-system', 'BlinkMacSystemFont', 'system-ui', 'Inter', 'Roboto', 'sans-serif']],
  ['type.display', 'default', (v) => v.fontSize, { value: 32, unit: 'px' }],                                              // --r-font-size-3xl: 32px
  ['radius.card', 'default', (v) => v, { value: 14, unit: 'px' }],                                                        // 14px
  ['app.icerom.color.browser-bar', 'scheme=light', (v) => v.hex, '#2a0145'],                                              // index.html's theme-color, in both modes
  ['app.icerom.color.avatar-gradient', 'default', (v) => v.map((s: any) => [s.color.hex, s.position]), [['#a18fff', 0], ['#6043c8', 1]]], // linear-gradient(135deg, #a18fff, #6043c8)
  ['app.icerom.color.signin-field', 'scheme=light', (v) => v, { components: [0, 0, 0], alpha: 0.025 }],                   // --r-color-bg-elevated, light: rgba(0, 0, 0, 0.025)
  ['app.icerom.vuetify.primary', 'default', (v) => v.components.map((x: number) => Math.round(x * 255)).join(','), '139,116,232'], // Vuetify dark primary #8B74E8, written as R,G,B
  ['app.icerom.vuetify.background', 'scheme=light', (v) => v.components.map((x: number) => Math.round(x * 255)).join(','), '242,244,248'], // light background #F2F4F8
];

test('no visible change, by hand: values written from IceRom\'s sources without the parser', () => {
  const c = compiled();
  for (const [path, key, pick, want] of BY_HAND) {
    const tok = c.variants[key][path];
    assert.ok(tok, `${path} missing in ${key}`);
    const got = pick(tok.value);
    if (want && typeof want === 'object' && !Array.isArray(want)) for (const [k, v] of Object.entries(want)) assert.deepEqual((got as any)[k], v, `${path} ${key} ${k}`);
    else assert.deepEqual(got, want, `${path} ${key}`);
  }
});

test('a two-layer shadow parses layer by layer (no stock IceRom target has one)', () => {
  const s = parseShadow('0 1px 2px rgba(0, 0, 0, 0.3), inset 0 8px 24px #000')!;
  assert.deepEqual(s.map((l) => [l.offsetY.value, l.blur.value, l.color.alpha ?? 1, !!l.inset]), [[1, 2, 0.3, false], [8, 24, 1, true]]);
});

// IceRom sets its fonts on `.r-v2`, where a receiver doesn't look, so its profile has to give them. IceFin's maps no font.
test('each web target for fonts gives the app\'s own list, as its style sheet has it', () => {
  const fonts = (app: string) => { const p = JSON.parse(fs.readFileSync(path.join(ROOT, `profiles/${app}.json`), 'utf8')); return [...Object.entries<any[]>(p.roles), ...p.appTokens.map((a: any) => [a.type === 'fontFamily' ? 'font.' : '', a.targets ?? []])].filter(([k]) => k.startsWith('font.')).flatMap(([, ts]) => ts); };
  const stock = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/fixtures/icerom-stock-e1ca4a757.json'), 'utf8')).targets;
  assert.deepEqual(fonts('icerom').map((t) => t.name), ['--r-font-family-sans', '--r-font-family-display']);
  for (const t of fonts('icerom')) assert.deepEqual(t.ownFonts, parseFontFamily(stock.find((x: any) => x.target.name === t.name).values.dark), t.name);
  assert.deepEqual(fonts('icefin'), []);
});

test('the converter refuses to run without a licence', async () => {
  const { convertIceRom } = await import('../src/convert/icerom.ts');
  assert.throws(() => convertIceRom({ id: 'x', name: 'X' }, { ref: 'r', catalog: [], vuetify: { dark: {}, light: {} }, themeColor: '#000000' }, profile, () => Buffer.alloc(0), undefined as any), /licence/);
});

// Read by hand from both apps' styles: every other length a `radius.*` or `app.*` token feeds ends in a border-radius, which takes em and %.
test('the profiles mark the one length that takes no %, the focus ring\'s offset', () => {
  const marked = ['icerom', 'icefin'].flatMap((app) => {
    const p = JSON.parse(fs.readFileSync(path.join(ROOT, `profiles/${app}.json`), 'utf8'));
    return [...Object.values<any[]>(p.roles).flat(), ...p.appTokens.flatMap((a: any) => a.targets ?? [])].filter((t) => t.relative === false).map((t) => t.name);
  });
  assert.deepEqual(marked, ['--r-focus-ring-offset']);
});

test('the sign-in screen looks as it does today: its card stays, its fields follow the mode (exchange row 17)', () => {
  const c = compiled(), pin = profile.pins[0];
  assert.deepEqual(pin.values, { '--r-color-bg-elevated': 'app.icerom.color.signin-field' });
  for (const name of pin.targets) for (const scheme of ['dark', 'light'] as const) {
    const e = fixture.targets.find((x: any) => x.target.name === name), token = pin.values[name];
    const drawn = token ? c.variants[scheme === 'light' ? 'scheme=light' : 'default'][token].value : c.variants.default[e.path].value;
    assert.ok(sameValue(drawn, parsePart(e.type, e.target, e.values[scheme])), `${name} (${scheme})`);
  }
});

const repo = path.resolve(ROOT, '../romm-themeable');
test('converting again from romm-themeable gives the same pack (when the repository is beside this one)', async (t) => {
  if (!fs.existsSync(path.join(repo, '.git'))) { t.skip('romm-themeable is not checked out beside icetheme'); return; }
  const { iceRomStock, STOCK_THEME, STOCK_CREDIT, gitShow } = await import('../src/convert/cli.ts');
  const { convertIceRom } = await import('../src/convert/icerom.ts');
  const { execFileSync } = await import('node:child_process');
  const full = execFileSync('git', ['-C', repo, 'rev-parse', '--verify', `${fixture.ref}^{commit}`], { encoding: 'utf8' }).trim();
  const r = convertIceRom(STOCK_THEME, iceRomStock(repo, fixture.ref), profile, (rel) => gitShow(repo, fixture.ref, rel), {
    license: 'AGPL-3.0-only', licenseText: gitShow(repo, fixture.ref, 'LICENSE'),
    source: { app: 'RomM, as carried in IceRom (romm-themeable)', repository: 'https://github.com/Stealthx3/romm-themeable (RomM upstream: https://github.com/rommapp/romm)', ref: full, credit: STOCK_CREDIT },
  });
  assert.deepEqual(r.problems, []);
  for (const [rel, data] of r.files) assert.equal(Buffer.from(data).toString('base64'), fs.readFileSync(path.join(ROOT, 'packs/icerom-default', rel)).toString('base64'), rel);
  assert.deepEqual(JSON.parse(JSON.stringify([r.expected, r.pinned, r.pending])), [fixture.targets, fixture.pinned, []]);
});
