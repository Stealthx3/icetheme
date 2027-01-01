// SPDX-License-Identifier: MIT
// The screen comparison's judgement and its plan. The capture itself runs in a real browser: npm run screens-test.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { test } from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const load = (f: string): Promise<any> => import(pathToFileURL(path.join(ROOT, 'scripts/screens', f)).href);
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p), 'utf8'));
const { readPng, writePng, diffPixels, sheet } = await load('png.mjs');
const { judge, valueDiffs } = await load('compare.mjs');
const { pickTheme, loudSheet, aheadSheet, patchNames } = await load('looks.mjs');
const { sizesOf } = await load('capture.mjs');
const plan = readJson('scripts/screens/plan.json');

const picture = (rgb: number[], change: [number, number, number[]][] = []) => {
  const p = { width: 20, height: 10, data: Buffer.alloc(800, 255) };
  for (let i = 0; i < 200; i++) p.data.set(rgb, i * 4);
  for (const [x, y, c] of change) p.data.set(c, (y * 20 + x) * 4);
  return p;
};

test('a PNG reads back as it was written, and Chromium\'s own kind reads too', () => {
  const p = picture([10, 20, 30], [[3, 4, [200, 0, 90]]]);
  assert.deepEqual(readPng(writePng(p)), p);
  const icon = readPng(fs.readFileSync(path.join(ROOT, 'packs/icerom-handheld/assets/brand-icon-touch.png'))); // written by another program, with row filters
  assert.deepEqual([icon.width, icon.height, icon.data.length], [180, 180, 180 * 180 * 4]);
  assert.throws(() => readPng(Buffer.from('GIF89a..')), /not a PNG/);
});

test('rounding passes, a visible step does not, and the report says where', () => {
  const app = picture([10, 20, 30]), control = picture([90, 20, 30]);
  const of = (pack: any, again = app, ctl = control) => judge({ app, control: ctl, pack, again }, plan.rule);
  assert.equal(of(picture([12, 18, 30])).verdict, 'same', 'two steps of 255: a colour rounded, then blended');
  const off = of(picture([10, 20, 30], [[3, 4, [13, 20, 30]], [5, 6, [10, 20, 90]]]));
  assert.deepEqual([off.verdict, off.diff.count, off.diff.box, off.diff.largest], ['different', 2, [3, 4, 3, 3], 60], 'one pixel is enough');
  assert.equal(of(app, picture([10, 20, 30], [[0, 0, [99, 0, 0]]])).verdict, 'unsteady', 'the app has to match itself first');
  assert.equal(of(app, app, app).verdict, 'blind', 'a screen the control doesn\'t change proves nothing');
  assert.equal(diffPixels(app, { width: 10, height: 10, data: Buffer.alloc(400) }, 2).count, Infinity);
  const s = sheet(app, picture([10, 20, 30], [[3, 4, [99, 20, 30]]]), 2);
  assert.deepEqual([s.width, s.height, [...s.data.subarray((4 * 92 + 72 + 3) * 4, (4 * 92 + 72 + 3) * 4 + 3)]], [92, 10, [220, 0, 0]]);
});

test('values count as equal however they are written', () => {
  const targets = readJson(plan.apps.icerom.themes.signal.fixture).targets, diff = (name: string, a: string, b: string) => valueDiffs({ html: { [name]: a } }, { html: { [name]: b } }, targets).length;
  assert.equal(diff('--r-color-bg', '#0d1117', 'rgb(13 17 23)'), 0);
  assert.equal(diff('--v-theme-surface', '13,17,23', '13 17 23'), 0);
  assert.equal(diff('--r-focus-ring-width', '3px', '3.0px'), 0);
  assert.equal(diff('--r-color-bg', '#0d1117', '#0e1117'), 1);
  assert.equal(diff('--r-color-bg', '#0d1117', ''), 1, 'a value the pack doesn\'t set');
  const own = '"Twemoji Country Flags", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, "Inter", Roboto, sans-serif';
  assert.equal(diff('--r-font-family-sans', 'Pixel, serif', `Pixel, serif, ${own.replaceAll('"', "'")}`), 0, 'the pack\'s list, then IceRom\'s own');
  assert.equal(diff('--r-font-family-sans', own, own), 1, 'a receiver that leaves IceRom\'s own list out');
  assert.equal(diff('--r-font-family-sans', 'Pixel, serif', `serif, ${own}`), 1, 'a pack without the font');
  assert.equal(diff('--r-font-family-sans', '', ''), 0, 'an element without the variable');
});

const runs = Object.entries<any>(plan.apps).flatMap(([app, a]) => Object.keys(a.themes).map((theme) => ({ app, theme, run: pickTheme(plan, app, theme) })));

test('the plan names what exists: packs, profiles, fixtures, patches, sizes, and each screen once', () => {
  for (const { app, theme, run } of runs) {
    assert.equal(readJson(`packs/${run.pack}/theme.json`).id, run.pack);
    assert.equal(run.pack, `${app}-${theme}`);
    assert.equal(readJson(run.profile).app, app);
    const f = readJson(run.fixture); assert.deepEqual([f.app, f.theme.replace('icerom-', '')], [app, theme]);
    const ids = run.screens.map((s: any) => s.id); assert.equal(new Set(ids).size, ids.length);
    for (const s of run.screens) for (const z of s.sizes ?? []) assert.ok(run.sizes[z], `${s.id}: ${z}`);
    // pages that show addresses, hardware or logs stay out of the pictures
    assert.ok(run.screens.every((s: any) => !/stats|logs|administration|devices|tokens|dashboard|pane=client|selectserver/.test(s.path)));
    assert.doesNotMatch(JSON.stringify(run.screens), /<\w+>/, `${theme}: a part that isn't filled in`);
    assert.ok(run.screens.filter((s: any) => s.first).every((s: any) => sizesOf(run, s, true).length === 1), `${theme}: the first round`);
  }
});

test('every converted pack of IceRom and IceFin is in the plan', () => {
  const packs = fs.readdirSync(path.join(ROOT, 'packs')).filter((p) => /^ice(rom|fin)-/.test(p)).sort();
  assert.deepEqual(runs.map((r) => r.run.pack).sort(), packs);
  assert.throws(() => pickTheme(plan, 'icefin', 'tide'), /the plan has no theme tide for icefin: plaza, almanac/);
});

test('Orbit is shot only at the height its corners were converted for', () => {
  const orbit = pickTheme(plan, 'icefin', 'orbit'), home = orbit.screens.find((s: any) => s.id === 'home');
  assert.deepEqual([sizesOf(orbit, home), sizesOf(pickTheme(plan, 'icefin', 'arcade'), home)], [['tv'], ['tv', 'small']]);
});

test('each IceFin theme\'s patch names the colours its pack gives', () => {
  for (const { app, run } of runs) if (app === 'icefin') {
    const names = patchNames(fs.readFileSync(path.join(ROOT, run.patch), 'utf8')), targets = new Set(readJson(run.fixture).targets.map((t: any) => t.target.name));
    assert.equal(names.length, { plaza: 61, almanac: 8, arcade: 35, baseline: 13, harbor: 38, mosaic: 39, orbit: 33 }[run.theme as string], run.pack);
    assert.deepEqual(names.filter((n: string) => !targets.has(`--icefin-color-${n}`)), [], run.pack);
  }
});

test('IceRom\'s own look gets a loud control for what its default pack sets, and nothing else', () => {
  const run = pickTheme(plan, 'icerom', 'default'), targets = readJson(run.fixture).targets;
  assert.deepEqual([run.own, run.control], ['none', 'loud']);
  for (const mode of ['dark', 'light']) {
    const { css, left } = loudSheet(targets, mode), has = (n: string) => css.includes(`${n}:`);
    for (const t of targets) if (t.target.name.startsWith('--')) assert.equal(has(t.target.name), t.values[mode] !== null && !left.includes(t.target.name), `${mode} ${t.target.name}`);
    assert.deepEqual(left, ['--r-motion-fast', '--r-motion-med', '--r-motion-slow', '--r-motion-ease-out'], 'only what no picture shows');
    assert.match(css, new RegExp(`^\\.r-v2\\.r-v2-${mode}, \\.r-v2-${mode} \\.r-v2 \\{`));
    assert.match(css, new RegExp(`\\n:root \\.v-theme--${mode} \\{--v-theme-\\w+:255,0,255`));
  }
  for (const { app, theme, run: r } of runs) assert.equal(r.control === 'loud', app === 'icerom' && theme === 'default');
});

test('the high-contrast packs are compared with IceRom as it will be once it has their fix', () => {
  const ahead = runs.filter((r) => readJson(r.run.fixture).ahead).map((r) => r.theme);
  assert.deepEqual(ahead, ['contrast-dark', 'contrast-light']);
  for (const theme of ahead) for (const mode of ['dark', 'light']) {
    const f = readJson(pickTheme(plan, 'icerom', theme).fixture), set = new Map([...aheadSheet(f.ahead, mode).matchAll(/(--[\w-]+):([^;}]+) !important/g)].map((m) => [m[1], m[2]]));
    assert.equal(set.size, Object.keys(f.ahead.vuetify).length + 1);
    for (const [name, value] of set) { const t = f.targets.find((x: any) => x.target.name === name); assert.ok(t, name); assert.deepEqual(valueDiffs({ html: { [name]: value } }, { html: { [name]: t.target.format ? value : String(t.values[mode]) } }, f.targets), []); if (t.target.format) assert.equal(value, [1, 3, 5].map((i) => parseInt(t.values[mode].slice(i, i + 2), 16)).join(','), name); }
  }
});

test('each theme\'s panels and signs are in IceFin\'s source (when icefin-player is beside this repository)', (t) => {
  const repo = path.resolve(ROOT, '../icefin-player'), git = (...a: string[]) => execFileSync('git', ['-C', repo, ...a], { encoding: 'utf8', maxBuffer: 1e8, stdio: ['ignore', 'pipe', 'ignore'] });
  try { git('cat-file', '-e', 'd7d0fb44^{commit}'); } catch { return t.skip('icefin-player d7d0fb44 is not here'); }
  const engine = git('grep', '-h', '-e', 'icefin-', 'd7d0fb44', '--', 'native/icefin');
  for (const { app, theme, run } of runs) if (app === 'icefin') {
    const source = git('grep', '-h', '-e', '', 'd7d0fb44', '--', `themes/${theme}/*.js`) + engine;
    for (const s of run.screens) for (const sel of [s.wait, ...(s.steps ?? []).flatMap((x: any) => [x.click, x.wait])]) for (const [, cls, attr] of (sel ?? '').matchAll(/\.([\w-]+)|\[([\w-]+)/g)) {
      const name = cls ?? attr; assert.ok(new RegExp(`['" ]${name}(?![\\w-])`).test(source) || source.includes(`dataset.${name.replace(/^data-/, '').replace(/-(\w)/g, (_: string, c: string) => c.toUpperCase())}`), `${theme} ${s.id}: ${name}`);
    }
    for (const s of run.screens) for (const x of s.steps ?? []) if (x.text) assert.ok(source.includes(`'${x.text}`), `${theme}: ${x.text}`);
  }
});
