// SPDX-License-Identifier: MIT
// IceRom's built-in themes as packs (theme thread): each checked against what IceRom draws, recorded from
// romm-themeable at the pinned commit in test/fixtures/icerom-<id>-<ref>.json.
import { test } from 'node:test';
import assert from 'node:assert/strict';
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

const REF = 'e1ca4a757';
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = readJson('profiles/icerom.json');
const packDir = (id: string) => path.join(ROOT, 'packs', `icerom-${id}`);
const compiled = (id: string) => {
  const r = compile(directorySource(packDir(id)), { state: 'draft', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.filter((f) => f.severity === 'error').map((f) => f.message).join('\n'));
  return r.compiled!;
};
const byte = (v: any) => v.components.map((x: number) => Math.round(x * 255));

/** Per theme: what still waits for the format, and values read by hand from its theme.json, not through the converter. */
const THEMES: Record<string, { pending: string[]; /** One palette in both modes. */ oneMode?: true; hand: [string, string, (v: any) => unknown, unknown][] }> = {
  aurora: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [7, 11, 24]], ['color.background', 'scheme=light', byte, [243, 246, 252]],
    ['app.icerom.color.canvas-deep', 'default', byte, [12, 20, 48]], ['app.icerom.color.canvas-deep', 'scheme=light', byte, [12, 20, 48]],
    ['color.surface.raised', 'default', (v) => [...byte(v), v.alpha], [140, 200, 255, 0.045]]] },
  phosphor: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [2, 8, 3]], ['color.background', 'scheme=light', byte, [238, 245, 236]],
    ['font.display', 'default', (v) => v, ['ui-monospace', 'Cascadia Mono', 'DejaVu Sans Mono', 'Menlo', 'Consolas', 'monospace']],
    ['app.icerom.color.crt-glow', 'default', (v) => v.hex, '#7dff9c'], ['app.icerom.cover.icon', 'scheme=light', (v) => v.hex, '#7dff9c'],
    ['color.surface.raised', 'scheme=light', (v) => [...byte(v), v.alpha], [11, 36, 18, 0.03]]] },
  signal: { pending: ['tab and app icons', 'browser-bar colour'], hand: [
    ['color.background', 'default', byte, [13, 17, 23]], ['color.background', 'scheme=light', byte, [255, 255, 255]],
    ['size.focus.width', 'input=keyboard', (v) => v, { value: 3.5, unit: 'px' }], ['size.focus.width', 'scheme=light,input=gamepad', (v) => v, { value: 4.5, unit: 'px' }],
    ['color.surface.raised', 'default', byte, [21, 27, 36]]] },
  'contrast-dark': { pending: ['tab and app icons', 'browser-bar colour'], oneMode: true, hand: [
    ['color.background', 'default', byte, [0, 0, 0]], ['color.background', 'scheme=light', byte, [0, 0, 0]],
    ['color.surface.raised', 'scheme=light', (v) => v.hex, '#0d0d0d'], ['size.focus.width', 'input=gamepad', (v) => v, { value: 4.5, unit: 'px' }],
    ['app.icerom.vuetify.warning', 'default', (v) => v.hex, '#ffd400'], ['app.icerom.size.focus-offset', 'default', (v) => v, { value: 3, unit: 'px' }]] },
  'contrast-light': { pending: ['tab and app icons', 'browser-bar colour'], oneMode: true, hand: [
    ['color.background', 'default', byte, [255, 255, 255]], ['app.icerom.color.canvas-deep', 'default', byte, [0, 0, 0]],
    ['color.surface.raised', 'default', (v) => [...byte(v), v.alpha], [0, 0, 0, 0.03]], ['size.focus.width', 'default', (v) => v, { value: 3, unit: 'px' }],
    ['app.icerom.vuetify.primary', 'scheme=light', (v) => v.hex, '#0b3fa8']] },
  cabinet: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [7, 7, 7]], ['color.background', 'scheme=light', byte, [255, 247, 224]],
    ['font.display', 'default', (v) => v, ['Impact', 'Arial Black', 'Haettenschweiler', 'Franklin Gothic Heavy', 'sans-serif']],
    ['app.icerom.color.favorite', 'default', (v) => v.hex, '#ffcc00'], ['app.icerom.color.favorite', 'scheme=light', (v) => v.hex, '#c8102e'],
    ['radius.medium', 'default', (v) => v, { value: 4, unit: 'px' }]] },
  handheld: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [11, 26, 11]], ['color.background', 'scheme=light', byte, [196, 207, 161]],
    ['app.icerom.color.panel', 'scheme=light', (v) => [...byte(v), v.alpha], [184, 196, 145, 0.98]], ['radius.card', 'default', (v) => v, { value: 2, unit: 'px' }],
    ['color.accent', 'scheme=light', (v) => v.hex, '#306230']] },
  // Ember leaves its light surfaces and the sign-in card to IceRom's stock values, so those are read from tokens.css
  ember: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [18, 10, 7]], ['color.background', 'scheme=light', byte, [251, 245, 241]],
    ['color.surface', 'default', (v) => [...byte(v), v.alpha], [255, 214, 190, 0.08]], ['color.surface', 'scheme=light', (v) => [...byte(v), v.alpha], [0, 0, 0, 0.035]],
    ['app.icerom.color.canvas-deep', 'default', byte, [13, 17, 23]], ['radius.card', 'default', (v) => v, { value: 18, unit: 'px' }]] },
  neon: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [10, 3, 22]], ['color.background', 'scheme=light', byte, [253, 243, 255]],
    ['color.surface', 'default', (v) => [...byte(v), v.alpha], [214, 150, 255, 0.07]], ['app.icerom.color.canvas-deep', 'default', byte, [20, 6, 44]],
    ['color.accent', 'scheme=light', (v) => v.hex, '#b0127f']] },
  carbon: { pending: ['tab and app icons', 'browser-bar colour', 'avatar gradient'], hand: [
    ['color.background', 'default', byte, [5, 7, 11]], ['color.background', 'scheme=light', byte, [242, 245, 249]],
    ['app.icerom.color.panel', 'scheme=light', (v) => [...byte(v), v.alpha], [236, 241, 247, 0.98]], ['radius.card', 'default', (v) => v, { value: 16, unit: 'px' }],
    ['color.accent', 'scheme=light', (v) => v.hex, '#0b5fd6']] },
};

for (const [id, { pending, hand, oneMode }] of Object.entries(THEMES)) {
  const fixture = readJson(`test/fixtures/icerom-${id}-${REF}.json`);

  test(`${id}: every target gets the theme's own value, in every mode`, () => {
    const c = compiled(id);
    assert.equal(fixture.targets.length, 81);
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

  test(`${id}: brings its art, and names what still waits for the format`, () => {
    const c = compiled(id);
    assert.deepEqual(Object.keys(c.slots).sort(), ['app.icerom.loading-logo', 'background.signin', 'background.signin.still', 'brand.logo', 'brand.mark', 'cover.missing', 'cover.unmatched']);
    assert.deepEqual((fixture.pending ?? []).map((p: any) => p.what), pending);
    const notice = fs.readFileSync(path.join(packDir(id), 'notice.txt'), 'utf8');
    for (const f of directorySource(packDir(id)).files.filter((x) => x.rel.startsWith('assets/'))) assert.ok(notice.includes(`  ${f.rel}  <-  `), f.rel);
  });

  test(`${id}: the sign-in pin changes at most the text fields, in light mode`, () => {
    const c = compiled(id), pins = blockPlan(c, profile).filter((b) => b.kind === 'pin');
    assert.ok(pins.length > 0 && pins.every((b) => b.selectors.every((s) => /[ (]\.r-v2-auth(?![\w-])/.test(s))));
    const path_: Record<string, string> = Object.fromEntries(fixture.targets.map((t: any) => [t.target.name, t.path]));
    const differ = profile.pins[0].targets.filter((t: string) => !sameValue(c.variants.default[path_[t]].value, c.variants['scheme=light'][path_[t]].value));
    assert.deepEqual(differ, oneMode ? [] : ['--r-color-bg-elevated'], 'a theme with one palette has nothing to pin');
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

test('signal: the ring widens for keyboard and gamepad through IceRom\'s own input attribute', () => {
  const c = compiled('signal'), blocks = blockPlan(c, profile);
  for (const [ctx, attr] of [['keyboard', 'key'], ['gamepad', 'pad']]) {
    const b = blocks.find((x) => x.kind === 'variant' && x.key === `input=${ctx}`);
    assert.ok(b?.selectors.some((s) => s.includes(`[data-input="${attr}"]`)), `${ctx}: ${b?.selectors.join(', ')}`);
  }
  const w = readJson(`test/fixtures/icerom-signal-${REF}.json`).inputs;
  assert.ok(parseDimension(w.pointer)!.value < parseDimension(w.keyboard)!.value && parseDimension(w.keyboard)!.value < parseDimension(w.gamepad)!.value);
});

const repo = path.resolve(ROOT, '../romm-themeable');
test('converting the built-ins again gives the same packs (when romm-themeable is beside this repository)', (t) => {
  if (!fs.existsSync(path.join(repo, '.git'))) { t.skip('romm-themeable is not checked out beside icetheme'); return; }
  const stock = iceRomStock(repo, REF), licenseText = gitShow(repo, REF, 'LICENSE');
  for (const id of Object.keys(THEMES)) {
    const { theme, read } = iceRomBuiltIn(repo, REF, id);
    const r = convertIceRom(theme, stock, profile, read, { license: 'AGPL-3.0-only', licenseText, source: iceRomSource(repo, REF, id) });
    assert.deepEqual(r.problems, [], id);
    for (const [rel, data] of r.files) assert.ok(Buffer.from(data).equals(fs.readFileSync(path.join(packDir(id), rel))), `${id}/${rel}`);
    assert.deepEqual(JSON.parse(JSON.stringify(r.expected)), readJson(`test/fixtures/icerom-${id}-${REF}.json`).targets, id);
  }
});
