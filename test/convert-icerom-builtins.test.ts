// SPDX-License-Identifier: MIT
// IceRom's built-in themes as packs (theme thread): each checked against what IceRom draws, recorded from
// romm-themeable at the pinned commit in test/fixtures/icerom-<id>-<ref>.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { composite, contrast, srgbColor, type Color } from '../src/color.ts';
import { blockPlan } from '../src/webplan.ts';
import { parseDimension, sameValue } from '../src/convert/css.ts';
import { convertIceRom, parsePart } from '../src/convert/icerom.ts';
import { gitShow, iceRomBuiltIn, iceRomSource, iceRomStock } from '../src/convert/cli.ts';

/** The commit each was converted from: IceRom 2.0.6 changed the two high-contrast themes, and nothing in the others. */
const refOf = (id: string) => (id.startsWith('contrast-') ? '052f25002' : 'e1ca4a757');
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = readJson('profiles/icerom.json');
const packDir = (id: string) => path.join(ROOT, 'packs', `icerom-${id}`);
const compiled = (id: string) => {
  const r = compile(directorySource(packDir(id)), { state: 'draft', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
  return r.compiled!;
};
const byte = (v: any) => v.components.map((x: number) => Math.round(x * 255));

/** Exchange row 17: on the pinned screen every target draws what IceRom draws there today, in each mode. */
export function signInUnchanged(c: any, fixture: any) {
  const pin = profile.pins[0];
  for (const name of pin.targets) for (const scheme of ['dark', 'light'] as const) {
    const e = fixture.targets.find((t: any) => t.target.name === name), token = pin.values?.[name];
    const drawn = token ? c.variants[scheme === 'light' ? 'scheme=light' : 'default'][token]?.value : c.variants.default[e.path].value;
    assert.ok(sameValue(drawn, parsePart(e.type, e.target, e.values[scheme])), `${name} (${scheme}): IceRom draws ${e.values[scheme]}, the pin ${JSON.stringify(drawn)}`);
  }
}

/** Per theme: values read by hand from its theme.json, not through the converter. */
const THEMES: Record<string, { /** One palette in both modes. */ oneMode?: true; hand: [string, string, (v: any) => unknown, unknown][] }> = {
  aurora: { hand: [
    ['color.background', 'default', byte, [7, 11, 24]], ['color.background', 'scheme=light', byte, [243, 246, 252]],
    ['app.icerom.color.canvas-deep', 'default', byte, [12, 20, 48]], ['app.icerom.color.canvas-deep', 'scheme=light', byte, [12, 20, 48]],
    ['color.surface.raised', 'default', (v) => [...byte(v), v.alpha], [140, 200, 255, 0.045]],
    ['app.icerom.color.avatar-gradient', 'scheme=light', (v) => v.map((s: any) => [s.color.hex, s.position]), [['#17c3b8', 0], ['#8b7bff', 1]]],
    ['app.icerom.color.browser-bar', 'scheme=light', (v) => v.hex, '#070b18']] },
  phosphor: { hand: [
    ['color.background', 'default', byte, [2, 8, 3]], ['color.background', 'scheme=light', byte, [238, 245, 236]],
    ['font.display', 'default', (v) => v, ['ui-monospace', 'Cascadia Mono', 'DejaVu Sans Mono', 'Menlo', 'Consolas', 'monospace']],
    ['app.icerom.color.crt-glow', 'default', (v) => v.hex, '#7dff9c'], ['app.icerom.cover.icon', 'scheme=light', (v) => v.hex, '#7dff9c'],
    ['color.surface.raised', 'scheme=light', (v) => [...byte(v), v.alpha], [11, 36, 18, 0.03]]] },
  signal: { hand: [
    ['color.background', 'default', byte, [13, 17, 23]], ['color.background', 'scheme=light', byte, [255, 255, 255]],
    ['size.focus.width', 'input=keyboard', (v) => v, { value: 3.5, unit: 'px' }], ['size.focus.width', 'scheme=light,input=gamepad', (v) => v, { value: 4.5, unit: 'px' }],
    ['color.surface.raised', 'default', byte, [21, 27, 36]]] },
  'contrast-dark': { oneMode: true, hand: [
    ['color.background', 'default', byte, [0, 0, 0]], ['color.background', 'scheme=light', byte, [0, 0, 0]],
    ['color.surface.raised', 'scheme=light', (v) => v.hex, '#0d0d0d'], ['size.focus.width', 'input=gamepad', (v) => v, { value: 4.5, unit: 'px' }],
    ['app.icerom.vuetify.warning', 'default', (v) => v.hex, '#ffd400'], ['app.icerom.vuetify.accent', 'scheme=light', (v) => v.hex, '#ffd400'], ['app.icerom.vuetify.romm-gray', 'default', (v) => v.hex, '#b3b3b3'], ['app.icerom.size.focus-offset', 'default', (v) => v, { value: 3, unit: 'px' }]] },
  'contrast-light': { oneMode: true, hand: [
    ['color.background', 'default', byte, [255, 255, 255]], ['app.icerom.color.canvas-deep', 'default', byte, [0, 0, 0]],
    ['color.surface.raised', 'default', (v) => [...byte(v), v.alpha], [0, 0, 0, 0.03]], ['size.focus.width', 'default', (v) => v, { value: 3, unit: 'px' }],
    ['app.icerom.vuetify.primary', 'scheme=light', (v) => v.hex, '#0b3fa8'], ['app.icerom.vuetify.accent', 'default', (v) => v.hex, '#7a2e00'], ['app.icerom.vuetify.romm-gray', 'scheme=light', (v) => v.hex, '#474747']] },
  cabinet: { hand: [
    ['color.background', 'default', byte, [7, 7, 7]], ['color.background', 'scheme=light', byte, [255, 247, 224]],
    ['font.display', 'default', (v) => v, ['Impact', 'Arial Black', 'Haettenschweiler', 'Franklin Gothic Heavy', 'sans-serif']],
    ['app.icerom.color.favorite', 'default', (v) => v.hex, '#ffcc00'], ['app.icerom.color.favorite', 'scheme=light', (v) => v.hex, '#c8102e'],
    ['radius.medium', 'default', (v) => v, { value: 4, unit: 'px' }]] },
  handheld: { hand: [
    ['color.background', 'default', byte, [11, 26, 11]], ['color.background', 'scheme=light', byte, [196, 207, 161]],
    ['app.icerom.color.panel', 'scheme=light', (v) => [...byte(v), v.alpha], [184, 196, 145, 0.98]], ['radius.card', 'default', (v) => v, { value: 2, unit: 'px' }],
    ['color.accent', 'scheme=light', (v) => v.hex, '#306230']] },
  // Ember leaves its light surfaces and the sign-in card to IceRom's stock values, so those are read from tokens.css
  ember: { hand: [
    ['color.background', 'default', byte, [18, 10, 7]], ['color.background', 'scheme=light', byte, [251, 245, 241]],
    ['color.surface', 'default', (v) => [...byte(v), v.alpha], [255, 214, 190, 0.08]], ['color.surface', 'scheme=light', (v) => [...byte(v), v.alpha], [0, 0, 0, 0.035]],
    ['app.icerom.color.canvas-deep', 'default', byte, [13, 17, 23]], ['radius.card', 'default', (v) => v, { value: 18, unit: 'px' }]] },
  neon: { hand: [
    ['color.background', 'default', byte, [10, 3, 22]], ['color.background', 'scheme=light', byte, [253, 243, 255]],
    ['color.surface', 'default', (v) => [...byte(v), v.alpha], [214, 150, 255, 0.07]], ['app.icerom.color.canvas-deep', 'default', byte, [20, 6, 44]],
    ['color.accent', 'scheme=light', (v) => v.hex, '#b0127f']] },
  carbon: { hand: [
    ['color.background', 'default', byte, [5, 7, 11]], ['color.background', 'scheme=light', byte, [242, 245, 249]],
    ['app.icerom.color.panel', 'scheme=light', (v) => [...byte(v), v.alpha], [236, 241, 247, 0.98]], ['radius.card', 'default', (v) => v, { value: 16, unit: 'px' }],
    ['color.accent', 'scheme=light', (v) => v.hex, '#0b5fd6']] },
};

for (const [id, { hand, oneMode }] of Object.entries(THEMES)) {
  const fixture = readJson(`test/fixtures/icerom-${id}-${refOf(id)}.json`);

  test(`${id}: every target gets the theme's own value, in every mode`, () => {
    const c = compiled(id);
    assert.equal(fixture.targets.length, 90);
    assert.equal(Object.keys(c.variants).length, fixture.inputs ? 6 : 2);
    for (const [key, tokens] of Object.entries<any>(c.variants)) {
      const scheme = key.includes('scheme=light') ? 'light' : 'dark', input = /input=([a-z]+)/.exec(key)?.[1] ?? 'pointer';
      for (const e of fixture.targets) {
        const css = e.path === 'size.focus.width' && fixture.inputs ? fixture.inputs[input] : e.values[scheme], tok = tokens[e.path];
        if (css === null) { assert.equal(tok, undefined, `${e.path}: IceRom keeps its own value`); continue; }
        const list = (v: unknown) => (e.type === 'shadow' ? [v].flat() : v), want: any = parsePart(e.type, e.target, css);
        assert.ok(tok && want !== null && sameValue(list(e.target.part ? tok.value[e.target.part] : tok.value), list(e.target.part ? want[e.target.part] : want)), `${e.target.name} (${key}): the theme draws ${css}, the pack gives ${JSON.stringify(tok?.value)}`);
      }
    }
  });

  test(`${id}: values read by hand from its theme.json`, () => {
    const c = compiled(id);
    for (const [p, key, pick, want] of hand) assert.deepEqual(pick(c.variants[key]?.[p]?.value), want, `${p} ${key}`);
  });

  test(`${id}: brings its art, its icons and its licence, and nothing waits for the format`, () => {
    const c = compiled(id);
    assert.deepEqual(Object.keys(c.slots).sort(), ['app.icerom.loading-logo', 'background.signin', 'background.signin.still', 'brand.icon', 'brand.icon.touch', 'brand.logo', 'brand.mark', 'cover.missing', 'cover.unmatched']);
    assert.equal(fixture.pending, undefined);
    assert.deepEqual(c.licenseFiles.map((f: any) => f.path), ['assets/license.txt', 'assets/notice.txt']);
    const notice = fs.readFileSync(path.join(packDir(id), 'assets/notice.txt'), 'utf8');
    for (const f of directorySource(packDir(id)).files.filter((x) => x.rel.startsWith('assets/') && !x.rel.endsWith('.txt'))) assert.ok(notice.includes(`  ${f.rel}  <-  `), f.rel);
  });

  test(`${id}: the sign-in screen looks as it does today, in both modes`, () => {
    const c = compiled(id), pins = blockPlan(c, profile).filter((b) => b.kind === 'pin');
    assert.ok(pins.length > 0 && pins.every((b) => b.selectors.every((s) => /[ (]\.r-v2-auth(?![\w-])/.test(s))));
    signInUnchanged(c, fixture);
    const field = (k: string) => c.variants[k]['app.icerom.color.signin-field'].value;
    assert.equal(sameValue(field('default'), field('scheme=light')), !!oneMode, 'only a theme with one palette has one field colour');
  });
}

// What "AAA text contrast" promises, on every ground a theme draws, translucent ones composited. Text IceRom fixes itself (its sign-in screen) is not the theme's: exchange row 18. Only IceRom's new screens: the classic ones pick their own text colours, row 20.
for (const [id, textMin] of [['contrast-dark', 7], ['contrast-light', 7], ['signal', 4.5]] as const) test(`${id}: every text colour reaches ${textMin}:1 on every ground, the focus ring 3:1, white button text 4.5:1`, () => {
  const c = compiled(id), white = srgbColor([1, 1, 1]);
  for (const key of ['default', 'scheme=light']) {
    const get = (p: string): Color => c.variants[key][p].value, bg = get('color.background');
    const grounds = ['color.background', 'color.surface', 'color.surface.raised', 'color.surface.overlay', 'app.icerom.color.panel', 'app.icerom.color.tooltip-bg'].map((p) => [p, srgbColor(composite(get(p), bg))] as const);
    const atLeast = (p: string, min: number) => { for (const [g, ground] of grounds) { const r = contrast(get(p), ground); assert.ok(r >= min, `${p} on ${g} (${key}): ${r.toFixed(2)}:1`); } };
    for (const p of ['color.text', 'app.icerom.color.heading', 'app.icerom.color.text-secondary', 'color.text.muted', 'color.text.subtle', 'color.status.success', 'color.status.warning', 'color.status.error', 'color.status.info', 'app.icerom.color.danger-fg', 'app.icerom.color.warning-fg']) atLeast(p, textMin);
    atLeast('color.focus', 3); atLeast('color.border.strong', 3);
    for (const p of ['color.accent', 'color.accent.hover', 'app.icerom.color.brand-primary-pressed']) assert.ok(contrast(white, get(p)) >= 4.5, `white on ${p} (${key})`);
  }
});

// Exchange row 20: IceRom's classic screens (Vuetify). `on-*` is the text on each ground; plain and secondary text take the page's.
for (const id of ['default', ...Object.keys(THEMES)]) test(`${id}: text on the classic screens reads on the page, the cards and the top layer`, () => {
  const c = compiled(id), high7 = id.startsWith('contrast-'), min = high7 ? 7 : 4.5;
  for (const [key, high, medium] of [['default', 1, 0.7], ['scheme=light', 0.87, 0.6]] as const) {
    const get = (n: string) => c.variants[key][`app.icerom.vuetify.${n}`]?.value, soft = get('medium-emphasis') ?? medium;
    for (const g of ['background', 'surface', 'toplayer']) for (const t of [g, 'background']) for (const alpha of [high, soft]) {
      const r = contrast({ ...get(`on-${t}`), alpha }, get(g));
      assert.ok(r >= min, `on-${t} at ${alpha} on ${g} (${key}): ${r.toFixed(2)}:1`);
    }
    if (high7) for (const g of ['background', 'surface', 'toplayer']) for (const n of ['romm-red', 'romm-green', 'romm-gray']) assert.ok(contrast(get(n), get(g)) >= 7, `${n} on ${g} (${key})`);
  }
});

test('only the high-contrast themes bring a style sheet: IceRom\'s own file, which passes at every trust level and never asks for motion', () => {
  for (const id of Object.keys(THEMES)) {
    const own = id.startsWith('contrast-'), src = directorySource(packDir(id)), notice = fs.readFileSync(path.join(packDir(id), 'assets/notice.txt'), 'utf8');
    assert.deepEqual(readJson(`packs/icerom-${id}/theme.json`).extensions, own ? { web: ['extensions/web/extra.css'] } : undefined, id);
    assert.equal(notice.includes('  extensions/web/extra.css  <-  classic.css'), own, id);
    if (own) for (const trust of ['untrusted', 'trusted', 'built-in'] as const) {
      const found = compile(src, { state: trust === 'built-in' ? 'built-in' : 'submitted', trust }).findings;
      assert.deepEqual(found.filter((f) => f.severity === 'error'), [], `${id} ${trust}`);
      // the one question is the one every stranger's sheet gets, never the one about motion
      assert.deepEqual(found.filter((f) => f.path === 'extensions/web/extra.css').map((f) => [f.rule, /`([\w-]+)` answer/.exec(f.message)?.[1]]), trust === 'untrusted' ? [['consent', 'style-sheet']] : [], `${id} ${trust}`);
    }
  }
});

test('the strength of secondary text comes from the theme\'s own sheet, and Vuetify\'s own fills the other mode', () => {
  for (const id of Object.keys(THEMES)) {
    const strength = readJson(`test/fixtures/icerom-${id}-${refOf(id)}.json`).targets.find((t: any) => t.target.name === '--v-medium-emphasis-opacity').values;
    assert.deepEqual(strength, id.startsWith('contrast-') ? { dark: '0.7', light: '0.7' } : { dark: null, light: null }, id);
  }
});

test('signal: the ring widens for keyboard and gamepad through IceRom\'s own input attribute', () => {
  const c = compiled('signal'), blocks = blockPlan(c, profile);
  for (const [ctx, attr] of [['keyboard', 'key'], ['gamepad', 'pad']]) {
    const b = blocks.find((x) => x.kind === 'variant' && x.key === `input=${ctx}`);
    assert.ok(b?.selectors.some((s) => s.includes(`[data-input="${attr}"]`)), `${ctx}: ${b?.selectors.join(', ')}`);
  }
  const w = readJson(`test/fixtures/icerom-signal-${refOf('signal')}.json`).inputs;
  assert.ok(parseDimension(w.pointer)!.value < parseDimension(w.keyboard)!.value && parseDimension(w.keyboard)!.value < parseDimension(w.gamepad)!.value);
});

const repo = process.env.ICEROM_REPO ?? path.resolve(ROOT, '../romm-themeable');
for (const ref of ['e1ca4a757', '052f25002']) test(`converting the built-ins again from ${ref} gives the same packs (when romm-themeable, or ICEROM_REPO, holds the commit)`, (t) => {
  if (spawnSync('git', ['-C', repo, 'cat-file', '-e', `${ref}^{commit}`]).status !== 0) { t.skip(`no repository here holds ${ref}`); return; }
  const stock = iceRomStock(repo, ref), licenseText = gitShow(repo, ref, 'LICENSE');
  for (const id of Object.keys(THEMES).filter((x) => refOf(x) === ref)) {
    const { theme, read } = iceRomBuiltIn(repo, ref, id);
    const r = convertIceRom(theme, stock, profile, read, { license: 'AGPL-3.0-only', licenseText, source: iceRomSource(repo, ref, id) });
    assert.deepEqual(r.problems, [], id);
    for (const [rel, data] of r.files) assert.ok(Buffer.from(data).equals(fs.readFileSync(path.join(packDir(id), rel))), `${id}/${rel}`);
    const f = readJson(`test/fixtures/icerom-${id}-${ref}.json`);
    assert.deepEqual(JSON.parse(JSON.stringify([r.expected, r.pinned, r.pending])), [f.targets, f.pinned, []], id);
  }
});
