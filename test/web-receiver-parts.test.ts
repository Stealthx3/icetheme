// SPDX-License-Identifier: MIT
// The parts of the web receiver that it has of its own, each held against the compiler's: two that were written apart and
// agree on thousands of documents, most of them broken. And that none of it needs anything but a browser.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash, randomBytes } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { canonicalJson, parseJson, parseJsonBytes } from '../receivers/web/src/json.ts';
import { schemaProblem } from '../receivers/web/src/schema.ts';
import { hashOf, sha256 } from '../receivers/web/src/sha256.ts';
import { withAddresses } from '../receivers/web/src/extension.ts';
import { entriesOf } from '../receivers/web/src/pack.ts';
import { assetsOf } from '../src/compiled.ts';
import { contextsNow, cssColor, cssValue, pictureSize, targetValues, valueSheet } from '../receivers/web/src/values.ts';
import { strictJson, strictJsonBytes } from '../src/json.ts';
import { canonicalize } from '../src/jcs.ts';
import { ROOT, validate } from '../src/spec.ts';
import { lengthValues } from '../src/webplan.ts';
import { targetsOf } from '../src/targets.ts';
import type { Block } from '../src/webplan.ts';
import { drawn, element } from './css-match.ts';
import { built, iceRom, readJson } from './web-page.ts';

/** The same numbers on every run. */
const dice = (seed: number) => () => { seed = (seed + 0x6d2b79f5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const tried = (f: () => unknown) => { try { return { value: f() }; } catch { return null; } };

test('strict JSON and its canonical form: the same as the compiler, on texts that are nearly JSON', () => {
  const seeds = ['{"a":[1,2.50,-0,1e21,1e-7,true,null],"b":{"ü":"\\u20ac\\n","\\ud83d\\ude00":"😀"}}', '[1e400,0.1,123456789012345678901234567890]', '"\\ud800"', '{"__proto__":1,"constructor":{"toString":2}}', '{"b":1,"a":2,"a":3}', ' [ ] ', '{"10":1,"9":2,"é":3,"z":4}', '-0', '01', '1.', '.5', '+1', '"\t"', '[1,]', '{"a"}', 'nul', '"\u2028"', `${'['.repeat(33)}${']'.repeat(33)}`, `${'['.repeat(34)}${']'.repeat(34)}`, '{"a":1}x', '\u00a01', '"\\x41"', '"\\u12g4"', ''];
  const signs = [...'{}[]",:\\0123456789eE+-.utrfalsn \n\t/', '\u0000', '\ud83d', '\u00a0', '\ufeff', '"a"', '1e309', '\\u0061'], roll = dice(7);
  let good = 0, bad = 0;
  const same = (text: string) => {
    const mine = tried(() => canonicalJson(parseJson(text))), theirs = strictJson(text);
    assert.equal(mine !== null, theirs.ok, JSON.stringify(text));
    if (theirs.ok) { assert.equal(mine!.value, canonicalize(theirs.value as any), JSON.stringify(text)); good++; } else bad++;
  };
  seeds.forEach(same);
  for (let i = 0; i < 20000; i++) {
    let t = seeds[Math.floor(roll() * seeds.length)];
    for (let n = 1 + Math.floor(roll() * 2); n > 0; n--) { const at = Math.floor(roll() * (t.length + 1)), cut = Math.floor(roll() * 3); t = t.slice(0, at) + (roll() < 0.7 ? signs[Math.floor(roll() * signs.length)] : '') + t.slice(at + cut); }
    same(t);
  }
  assert.ok(good > 1000 && bad > 1000, `${good} good, ${bad} bad`);
  for (const b of [[0xef, 0xbb, 0xbf, 0x31], [0x22, 0xc0, 0x80, 0x22], [0x22, 0xed, 0xa0, 0x80, 0x22], [0x22, 0xff, 0x22], [0xff, 0xfe, 0x31, 0], [0x31]]) assert.equal(tried(() => parseJsonBytes(Uint8Array.from(b))) !== null, strictJsonBytes(Buffer.from(b)).ok, String(b));
});

test('an object that was read has no prototype, so no name in a pack means anything to the engine', () => {
  const o = parseJson('{"__proto__":{"admin":true},"a":{}}') as any;
  assert.deepEqual([Object.getPrototypeOf(o), Object.keys(o), o.admin, o.a.toString], [null, ['__proto__', 'a'], undefined, undefined]);
});

test('SHA-256 without the platform: every length around a block, and a large one', async () => {
  const want = (b: Uint8Array) => createHash('sha256').update(b).digest('hex');
  for (let n = 0; n < 200; n++) { const b = new Uint8Array(randomBytes(n + 3)).subarray(3); assert.equal(sha256(b), want(b), String(n)); }
  const large = new Uint8Array(randomBytes(3 << 20)); assert.equal(sha256(large), want(large));
  assert.equal(await hashOf(large), `sha256:${want(large)}`);
  const crypto = Object.getOwnPropertyDescriptor(globalThis, 'crypto')!;
  try { // a page on plain http
    Object.defineProperty(globalThis, 'crypto', { value: {}, configurable: true });
    assert.equal(await hashOf(large), `sha256:${want(large)}`);
  } finally { Object.defineProperty(globalThis, 'crypto', crypto); }
});

// ---- the schema ----
type Spot = [holder: any, key: string | number];
function spots(v: any, out: Spot[] = []): Spot[] { if (v && typeof v === 'object') for (const k of Object.keys(v)) { out.push([v, k]); spots(v[k], out); } return out; }
const OTHER = [null, true, 0, -1, 1.5, 1e9, '', 'x', 'X y', '../x', 'a\n', 'none', '#12345', 'sha256:0', [], {}, [[]], ['a', 'a'], { value: 1, unit: 'px' }, { value: -1, unit: '%' }, { path: 'a.css' }, '😀'.repeat(40), 'a'.repeat(300)];
const NAMES = ['x', '__proto__', 'constructor', '$extra', 'color.background', 'app.x', 'scheme=light', 'scheme=light,preset=x', 'Ünder', ''];
function spoil(doc: any, roll: () => number) {
  const all = spots(doc), [holder, key] = all[Math.floor(roll() * all.length)], what = roll(), list = Array.isArray(holder);
  const any = () => structuredClone(OTHER[Math.floor(roll() * OTHER.length)]);
  if (what < 0.45) holder[key] = any();
  else if (what < 0.6) { if (list) holder.splice(Number(key), 1); else delete holder[key]; }
  else if (what < 0.75) { const from = all[Math.floor(roll() * all.length)]; holder[key] = structuredClone(from[0][from[1]]); } // something valid in another place
  else if (list) holder.push(roll() < 0.5 ? structuredClone(holder[0]) : any());
  else Object.defineProperty(holder, NAMES[Math.floor(roll() * NAMES.length)], { value: roll() < 0.5 ? structuredClone(holder[key]) : any(), enumerable: true, configurable: true, writable: true });
}
const DOCUMENTS: ['compiled-pack' | 'app-profile', () => any][] = [
  ['compiled-pack', () => built('spec/samples/full', { a: '.a{color:red}' }).doc], ['compiled-pack', () => built('spec/samples/minimal').doc],
  ['app-profile', iceRom], ...fs.readdirSync(path.join(ROOT, 'spec/conformance/profile')).slice(0, 12).map((d): ['app-profile', () => any] => ['app-profile', () => readJson(`spec/conformance/profile/${d}/profile.json`)]),
];
test('the schema: the same verdict as ajv on thousands of spoilt packs and profiles', () => {
  const roll = dice(20);
  let good = 0, bad = 0;
  for (const [name, make] of DOCUMENTS) {
    const plain = make();
    for (let i = 0; i < 400; i++) {
      // a document of one large map has most of its places there, so now and then a part is looked at with the rest small
      const doc = structuredClone(plain);
      if (name === 'compiled-pack' && i % 2) for (const k of Object.keys(doc.variants)) { const [first] = Object.entries(doc.variants[k]); doc.variants[k] = Object.fromEntries([first]); }
      if (i) spoil(doc, roll);
      const mine = schemaProblem(name, doc), theirs = validate(`${name}.schema.json`, doc);
      assert.equal(mine === null, theirs.length === 0, `${name} ${i}: ${mine} / ${JSON.stringify(theirs.slice(0, 2))}`);
      if (mine) bad++; else good++;
    }
  }
  assert.ok(good > 300 && bad > 1500, `${good} good, ${bad} bad`);
});

test('the schema: the same verdict as ajv on every pack and sample here, and on every document of the suite', () => {
  const found = (dir: string): string[] => fs.readdirSync(path.join(ROOT, dir), { withFileTypes: true }).flatMap((e) => (e.isDirectory() ? found(`${dir}/${e.name}`) : /^(?:compiled|.*profile.*)\.json$/.test(e.name) ? [`${dir}/${e.name}`] : []));
  // the suite has documents that are no JSON on purpose, and one with a number that only the reader of R2 refuses
  const read = (file: string) => tried(() => parseJson(fs.readFileSync(path.join(ROOT, file), 'utf8')));
  const packs = [...fs.readdirSync(path.join(ROOT, 'packs')).filter((d) => fs.existsSync(path.join(ROOT, 'packs', d, 'theme.json'))).map((d) => `packs/${d}`), 'spec/samples/full', 'spec/samples/minimal'];
  const all: [string, unknown][] = [...packs.map((d): [string, unknown] => [d, built(d).doc]), ...[...found('spec/conformance'), ...found('profiles')].flatMap((f): [string, unknown][] => { const r = read(f); return r ? [[f, r.value]] : []; })];
  let good = 0, bad = 0;
  for (const [what, doc] of all) for (const name of ['compiled-pack', 'app-profile'] as const) {
    const mine = schemaProblem(name, doc);
    assert.equal(mine === null, validate(`${name}.schema.json`, doc).length === 0, `${what} as ${name}: ${mine}`);
    if (mine) bad++; else good++;
  }
  assert.ok(packs.length > 5 && good > 100 && bad > 100, `${packs.length} packs, ${good} good, ${bad} bad`);
});

test('the schema: says where the first fault is', () => {
  const doc = built('spec/samples/minimal').doc, key = Object.keys(doc.variants)[0], role = Object.keys(doc.variants[key])[0];
  const said = (change: (d: any) => void) => { const d = structuredClone(doc); change(d); return schemaProblem('compiled-pack', d); };
  assert.deepEqual([
    said(() => {}), said((d) => { delete d.pack; }), said((d) => { d.more = 1; }), said((d) => { d.hash = 'x'; }), said((d) => { d.pack.name = 1; }),
    said((d) => { delete d.variants[key][role].value; }), said((d) => { d.variants[key]['Not a role'] = d.variants[key][role]; }), schemaProblem('compiled-pack', []),
  ], [
    null, 'the document lacks pack', '/more may not be there', '/hash breaks pattern', '/pack/name must be string',
    `/variants/${key}/${role} lacks value`, `/variants/${key}/Not a role is no name that may stand here`, 'the document must be object',
  ]);
});

// ---- the values ----
const fonts = { registered: { 'IBM Plex Sans': 'ice-x-1-0' }, without: (t: string) => (t === '--app-font' ? ' system-ui, "Noto Sans" ' : '') };
const srgb = (r: number, g: number, b: number, alpha?: number) => ({ colorSpace: 'srgb', components: [r, g, b], ...(alpha === undefined ? {} : { alpha }) });
const css = (type: string, value: unknown, target: object = {}, more: object = {}) => cssValue({ type, value, ...more }, { name: '--x', ...target }, fonts);
const px = (value: number, unit = 'px') => ({ value, unit });

test('each kind of token as CSS', () => {
  const layer = { color: srgb(0, 0, 0, 0.5), offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(-1) };
  const cases: [string | null, string | null][] = [
    [css('color', srgb(1, 0.5, 0)), 'rgb(255 127.5 0)'], [css('color', { ...srgb(1, 0, 0), hex: '#00ff00' }), 'rgb(255 0 0)'], [css('color', srgb(0, 0, 0, 0.25)), 'rgb(0 0 0 / 0.25)'],
    [css('color', { colorSpace: 'srgb', components: ['none', 2, -1] }), 'rgb(0 255 0)'], [css('color', { colorSpace: 'hsl', components: [120, 100, 50] }), 'rgb(0 255 0)'],
    [css('color', { colorSpace: 'oklch', components: [0.7, 0.1, 'none'], alpha: 0.5 }), 'oklch(0.7 0.1 0 / 0.5)'], [css('color', { colorSpace: 'display-p3', components: [1, 0, 1e-9] }), 'color(display-p3 1 0 0)'],
    [css('color', { colorSpace: 'oklch', components: [1e308, 0, 0] }), 'oklch(1e+308 0 0)'], [css('color', { colorSpace: 'hsl', components: [1e308, 1e308, 1e308] })?.replace(/[\d.]+/g, '0') ?? null, 'rgb(0 0 0)'],
    [css('typography', { fontFamily: 'Arial', fontSize: px(16), fontWeight: 400 }, { name: '--app-font' }), '400 16px "Arial"'], [css('typography', { fontFamily: 'Arial', fontSize: px(16), fontWeight: 400 }, { ownFonts: ['Inter', 'sans-serif'] }), '400 16px "Arial", "Inter", sans-serif'],
    [css('fontFamily', 'IBM Plex Sans', { name: '--app-font', ownFonts: ['IBM Plex Sans', 'system-ui'] }), '"ice-x-1-0", "IBM Plex Sans", system-ui'],
    [css('color', srgb(1, 0.5, 0), { format: 'rgb-channels' }), '255 128 0'], [css('color', srgb(1, 0.5, 0, 0.5), { format: 'rgb-channels-comma' }), '255,128,0'],
    [css('dimension', px(-0)), '0px'], [css('dimension', px(1e-7)), '1e-7px'], [css('dimension', px(8, 'dp')), null],
    [css('dimension', px(8), {}, { relative: px(50, '%') }), '50%'], [css('dimension', px(8), { relative: false }, { relative: px(50, '%') }), '8px'],
    [css('fontFamily', ['IBM Plex Sans', 'Evil"; } *', 'sans-serif'], { name: '--app-font' }), '"ice-x-1-0", "Evil\\"; } *", sans-serif, system-ui, "Noto Sans"'],
    [css('fontWeight', 'semi-bold'), '600'], [css('fontWeight', 350), '350'], [css('number', 1.5), '1.5'], [css('duration', px(200, 'ms')), '200ms'], [css('cubicBezier', [0.2, 0, 0, 1]), 'cubic-bezier(0.2, 0, 0, 1)'],
    [css('shadow', []), 'none'], [css('shadow', layer), '0px 2px 4px -1px rgb(0 0 0 / 0.5)'], [css('shadow', [layer, { ...layer, inset: true }]), '0px 2px 4px -1px rgb(0 0 0 / 0.5), inset 0px 2px 4px -1px rgb(0 0 0 / 0.5)'],
    [css('shadow', [layer], { part: 'color' }), 'rgb(0 0 0 / 0.5)'], [css('shadow', [], { part: 'color' }), 'initial'], [css('shadow', [{ ...layer, blur: px(1, 'sp') }]), null],
    [css('gradient', [{ color: srgb(1, 0, 0), position: 0 }, { color: srgb(0, 0, 1), position: 1 }]), 'linear-gradient(180deg, rgb(255 0 0) 0%, rgb(0 0 255) 100%)'], [css('gradient', [{ color: srgb(1, 0, 0), position: 0 }, { color: srgb(0, 0, 1), position: 1 }], { part: 'last' }), 'rgb(0 0 255)'],
    [css('transition', { duration: px(1, 's'), delay: px(0, 'ms'), timingFunction: [0, 0, 1, 1] }), '1s cubic-bezier(0, 0, 1, 1) 0ms'], [css('border', { width: px(1), style: 'solid', color: srgb(0, 0, 0) }), '1px solid rgb(0 0 0)'],
    [css('typography', { fontFamily: 'Arial', fontSize: px(16), fontWeight: 400, lineHeight: 1.5 }), '400 16px/1.5 "Arial"'], [css('typography', { fontFamily: 'Arial', fontSize: px(16), fontWeight: 400 }, { part: 'lineHeight' }), null],
  ];
  for (const [is, want] of cases) assert.equal(is, want);
  assert.match(cssColor({ colorSpace: 'xyz-d65', components: [0.1, 0.2, 0.3] } as any), /^color\(xyz-d65 /);
});

/** The sheet as blocks again, with what each writes: the browser's view of it. */
function blocksOf(sheet: string): (Block & { writes: Record<string, string> })[] {
  const out: any[] = [], media: string[][] = [];
  let selectors: string[] | null = null, writes: Record<string, string> = {}, text = '';
  for (const line of sheet.split('\n')) {
    if (line.startsWith('@media ')) media.push(line.slice(7, -2).split(', '));
    else if (line === '}') { if (selectors) { out.push({ selectors, media: [...media], writes }); selectors = null; writes = {}; } else media.pop(); }
    else if (selectors) { const at = line.indexOf(': '); writes[line.slice(0, at)] = line.slice(at + 2, -1); }
    else if (line.endsWith(' {')) { selectors = (text + line.slice(0, -2)).split(/,(?=:root)/); text = ''; }
    else text += line;
  }
  return out;
}
test('what the sheet draws in each context, and on the pinned screen, is what the receiver says it is, and what the reference says of lengths', () => {
  const profile = iceRom(), web = { id: 'web', platformSettings: { contrast: 'x', 'reduced-motion': 'x' } };
  let compared = 0;
  for (const rel of ['packs/glacier', 'spec/samples/minimal', 'spec/samples/full']) {
    const { doc } = built(rel), blocks = blocksOf(valueSheet(doc, profile, web, fonts));
    assert.ok(blocks.length);
    for (const scheme of ['dark', 'light']) for (const contrast of [false, true]) for (const pinned of [false, true]) {
      const contexts = { scheme, ...(contrast ? { preset: 'high-contrast' } : {}) }, pin = pinned ? profile.pins[0] : undefined;
      const chain = [`html.r-v2.r-v2-${scheme}`, 'body', ...(pinned ? ['div.r-v2-auth'] : [])].map(element); chain[0].root = true; chain[0].attrs['data-ice-pack'] = 'x';
      for (const [m, d] of Object.entries<any>(doc.modifiers)) chain[0].attrs[`data-ice-context-${m}`] = (contexts as any)[m] ?? d.default;
      const want = targetValues(doc, profile, contexts, fonts, pin), media = contrast ? ['(prefers-contrast: more)'] : [];
      for (const [target, value] of want) assert.equal((drawn(blocks.filter((b) => target in b.writes), chain, media) as any)?.writes[target], value, `${rel} ${JSON.stringify(contexts)} ${pinned} ${target}`);
      const lengths = Object.entries(lengthValues(doc, profile, contexts, pin)); compared += lengths.length;
      for (const [target, value] of lengths) assert.equal(want.get(target), value, `${rel} ${target}`);
      assert.ok(pinned || targetsOf(profile).some((t) => want.has(t.name)));
    }
  }
  assert.ok(compared > 20, String(compared));
});

test('a target that the app keeps is never written, and another app\'s tokens reach nothing', () => {
  const { doc } = built('packs/glacier'), web = { id: 'web', platformSettings: {} }, kept = Object.values<string[]>(iceRom().keepAppValues).flat();
  assert.ok(kept.length);
  const sheet = valueSheet(doc, iceRom(), web, fonts);
  if (!doc.modifiers.input) for (const t of kept) assert.ok(!sheet.includes(`${t}:`), t);
  assert.doesNotMatch(sheet, /--ice-app-/); assert.doesNotMatch(sheet, /undefined|NaN|\[object/);
});

test('contexts: fixed by the profile, then reduced motion, the page, the app, the default', () => {
  const doc = { modifiers: { scheme: { contexts: ['dark', 'light'], default: 'dark' }, motion: { contexts: ['full', 'reduced'], default: 'full' } } };
  const now = (contexts: any, said: any = {}, reduced = false, on = '') => contextsNow(doc, { contexts }, said, reduced, (how) => how.condition === on);
  const scheme = { source: 'app', values: { light: { condition: '.light' } } };
  assert.deepEqual(now({}), { scheme: 'dark', motion: 'full' });
  assert.deepEqual(now({ scheme }, {}, true, '.light'), { scheme: 'light', motion: 'reduced' });
  assert.deepEqual(now({ scheme }, { scheme: 'dark', motion: 'full' }, true, '.light'), { scheme: 'light', motion: 'reduced' });
  assert.deepEqual(now({ scheme }, { scheme: 'light' }), { scheme: 'dark', motion: 'full' }, 'light is there only when the page shows it');
  assert.deepEqual(now({}, { scheme: 'light' }), { scheme: 'light', motion: 'full' });
  assert.deepEqual(now({ scheme: { source: 'fixed', value: 'light' } }, { scheme: 'dark' }), { scheme: 'light', motion: 'full' });
  assert.deepEqual(now({ scheme }, { scheme: 'sepia', __proto__: { motion: 'reduced' } }), { scheme: 'dark', motion: 'full' });
});

test('contexts that the page shows at once: the last in the pack\'s list, never its default, and reduced motion over all', () => {
  const now = (m: string, contexts: string[], def: string, on: string[], reduced = false) => contextsNow({ modifiers: { [m]: { contexts, default: def } } }, { contexts: { [m]: { source: 'app', values: Object.fromEntries(contexts.map((c) => [c, { condition: `.${c}` }])) } } }, {}, reduced, (how) => on.includes(how.condition!))[m];
  assert.equal(now('preset', ['soft', 'high-contrast', 'standard'], 'standard', ['.soft', '.high-contrast', '.standard']), 'high-contrast');
  assert.equal(now('preset', ['high-contrast', 'soft'], 'high-contrast', ['.soft', '.high-contrast']), 'soft');
  assert.equal(now('preset', ['soft', 'standard'], 'standard', ['.standard']), 'standard');
  assert.equal(now('motion', ['reduced', 'calm', 'full'], 'full', ['.reduced', '.calm']), 'reduced');
  assert.equal(now('motion', ['full', 'reduced'], 'reduced', ['.full']), 'full');
  assert.equal(now('motion', ['full', 'reduced'], 'reduced', ['.full'], true), 'reduced');
});

// Written by hand, since the code that says both is partly the compiler's: a fault in it would be on both sides of every other test.
test('every place where a pack can name a file', () => {
  const file = (path: string) => ({ path, hash: `sha256:${'0'.repeat(64)}`, bytes: 1 });
  const { doc } = built('spec/samples/minimal');
  Object.assign(doc, {
    slots: { 'brand.logo': file('a/logo.svg'), wallpaper: [file('a/one.png'), file('a/two.png')], 'app.icerom.x': file('a/own.svg'), 'app.icerom.y': [file('a/own.ogg')] },
    sounds: { 'ui.select': file('a/select.ogg') },
    fonts: [{ family: 'F', license: 'OFL-1.1', files: { web: file('a/f.woff2'), qml: file('a/f.ttf'), compose: file('a/f.otf') }, licenseFile: file('a/f.txt') }],
    licenseFiles: [file('a/l.txt')],
    extensions: { web: [file('extensions/web/x.css')], qml: [file('extensions/qml/x.qml')], compose: [file('extensions/compose/x.json')], shaders: [file('extensions/shaders/x.qsb')] },
    preview: { layout: file('preview/layout.svg'), layoutByReceiver: { qml: file('preview/qml.svg') } },
  });
  const all = ['a/f.otf', 'a/f.ttf', 'a/f.txt', 'a/f.woff2', 'a/l.txt', 'a/logo.svg', 'a/one.png', 'a/own.ogg', 'a/own.svg', 'a/select.ogg', 'a/two.png', 'extensions/compose/x.json', 'extensions/qml/x.qml', 'extensions/shaders/x.qsb', 'extensions/web/x.css', 'preview/layout.svg', 'preview/qml.svg'];
  assert.equal(schemaProblem('compiled-pack', doc), null);
  assert.deepEqual(entriesOf(doc).map((e) => e.path).sort(), all);
  assert.deepEqual(assetsOf(doc).map((a) => a.asset.path).sort(), all);
  // and the schema has no other place: each way it speaks of a file is one of these
  const kinds = new Set([...fs.readFileSync(path.join(ROOT, 'spec/schema/compiled-pack.schema.json'), 'utf8').matchAll(/"(\w+)": \{ "\$ref": "#\/\$defs\/asset"/g)].map((m) => m[1]));
  assert.deepEqual([...kinds].sort(), ['appSlotFile', 'artFile', 'backgroundFile', 'fontFile', 'iconFile', 'items', 'layoutPreview', 'licenseText', 'musicFile', 'soundFile', 'wallpaperFile'], 'a new kind of file needs a line above (`items` are the extensions)');
});

test('one whole style sheet, as the standard has it: two modifiers, a pin, an alias, and reduced motion by media', () => {
  const A = 'app.icerom.size.a', text = (v: number) => ({ type: 'color', value: srgb(v, v, v) }), size = (v: number) => ({ [A]: { type: 'dimension', value: px(v) } }), serif = { 'font.body': { type: 'fontFamily', value: 'serif' } };
  const doc = { modifiers: { scheme: { contexts: ['dark', 'light'], default: 'dark' }, motion: { contexts: ['full', 'reduced'], default: 'full' } }, overlays: {}, variants: {
    default: { 'color.text': text(1), ...size(3), 'font.body': { type: 'fontFamily', value: ['IBM Plex Sans', 'serif'] } },
    'motion=reduced': { 'color.text': text(1), ...size(0), ...serif },
    'scheme=light': { 'color.text': text(0), ...serif }, // lacks the app's token, so it takes the default's (R4)
    'scheme=light,motion=reduced': { 'color.text': text(0), ...size(0), ...serif },
  } };
  const profile = { roles: { 'color.text': ['--t'], 'font.body': [{ name: '--f', ownFonts: ['Inter', 'sans-serif'] }] }, appTokens: [{ path: A, type: 'dimension', targets: ['--a'] }], aliases: { '--old': '--ice-color-text' }, web: { scopes: [':root&'] },
    contexts: { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } }, motion: { source: 'platform', platform: 'reduced-motion', values: { reduced: { media: '(prefers-reduced-motion: reduce)' } } } },
    pins: [{ screen: 'login', selector: '.login', contexts: { scheme: 'dark' }, targets: ['--t'], why: 'always dark' }] };
  assert.equal(valueSheet(doc, profile, { id: 'web', platformSettings: { 'reduced-motion': 'x' } }, fonts), SHEET_BY_HAND);
});
const SHEET_BY_HAND = `:root {
--ice-color-text: rgb(255 255 255);
--ice-font-body: "ice-x-1-0", serif;
--t: rgb(255 255 255);
--f: "ice-x-1-0", serif, "Inter", sans-serif;
--a: 3px;
--old: var(--ice-color-text);
}
:root.light {
--ice-color-text: rgb(0 0 0);
--ice-font-body: serif;
--t: rgb(0 0 0);
--f: serif, "Inter", sans-serif;
--a: 3px;
--old: var(--ice-color-text);
}
@media (prefers-reduced-motion: reduce) {
:root {
--ice-color-text: rgb(255 255 255);
--ice-font-body: serif;
--t: rgb(255 255 255);
--f: serif, "Inter", sans-serif;
--a: 0px;
--old: var(--ice-color-text);
}
}
:root[data-ice-context-motion="reduced"] {
--ice-color-text: rgb(255 255 255);
--ice-font-body: serif;
--t: rgb(255 255 255);
--f: serif, "Inter", sans-serif;
--a: 0px;
--old: var(--ice-color-text);
}
@media (prefers-reduced-motion: reduce) {
:root.light {
--ice-color-text: rgb(0 0 0);
--ice-font-body: serif;
--t: rgb(0 0 0);
--f: serif, "Inter", sans-serif;
--a: 0px;
--old: var(--ice-color-text);
}
}
:root[data-ice-context-motion="reduced"].light {
--ice-color-text: rgb(0 0 0);
--ice-font-body: serif;
--t: rgb(0 0 0);
--f: serif, "Inter", sans-serif;
--a: 0px;
--old: var(--ice-color-text);
}
:root :is(.login),
:root:root:is(.login, .login *) {
--t: rgb(255 255 255);
}
@media (prefers-reduced-motion: reduce) {
:root :is(.login),
:root:root:is(.login, .login *) {
--t: rgb(255 255 255);
}
}
:root[data-ice-context-motion="reduced"] :is(.login),
:root[data-ice-context-motion="reduced"]:is(.login, .login *) {
--t: rgb(255 255 255);
}`;

test('a shadow in one mode and none in the other: the target of its colour does not keep the first', () => {
  const layer = { color: srgb(0, 0, 0, 0.5), offsetX: px(0), offsetY: px(2), blur: px(4), spread: px(0) }, shadow = (value: unknown[]) => ({ 'shadow.low': { type: 'shadow', value } });
  const doc = { modifiers: { scheme: { contexts: ['dark', 'light'], default: 'dark' } }, overlays: {}, variants: { default: shadow([layer]), 'scheme=light': shadow([]) } };
  const profile = { roles: { 'shadow.low': ['--all', { name: '--colour', part: 'color' }] }, web: { scopes: [':root&'] }, contexts: { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } } } };
  const [dark, light] = blocksOf(valueSheet(doc, profile, { id: 'web', platformSettings: {} }, fonts)).map((b) => [b.writes['--all'], b.writes['--colour']]);
  assert.deepEqual([dark, light], [['0px 2px 4px 0px rgb(0 0 0 / 0.5)', 'rgb(0 0 0 / 0.5)'], ['none', 'initial']]);
});

test('every address in a style sheet goes to the checked bytes, and nothing else changes', () => {
  const at = (s: string, no: string[] = []) => withAddresses(s, 'extensions/web/pack.css', 'strict', (p) => (no.includes(p) ? null : `blob:x/${p}`));
  for (const [from, to] of [
    ['.a{background:url("../../assets/a.png")}', '.a{background:url("blob:x/assets/a.png")}'], ['.a{background:url( ../../assets/a.png )}/* url(b.png) */', '.a{background:url("blob:x/assets/a.png")}/* url(b.png) */'],
    ['.a{background:\\75rl("../../assets/a.svg#b")}', '.a{background:\\75rl("blob:x/assets/a.svg#b")}'], ['.a{background:url(../../assets/\\61.png)}', '.a{background:url("blob:x/assets/a.png")}'],
    // a name after the `#` that would end the string, had it been joined as it was read
    ['.a{background:url("../../assets/a.svg#b\\22 );color:red;x:url(\\22 ")}', '.a{background:url("blob:x/assets/a.svg#b\\");color:red;x:url(\\"")}'],
    ['.a{content:"url(../../assets/a.png)"}', '.a{content:"url(../../assets/a.png)"}'], ['.a{background:image-set("../../assets/a.png" 1x, url(../../assets/b.png) 2x)}', '.a{background:image-set("blob:x/assets/a.png" 1x, url("blob:x/assets/b.png") 2x)}'],
    ['@font-face{font-family:F;src:url(../../assets/f.woff2) format("woff2")}', '@font-face{font-family:F;src:url("blob:x/assets/f.woff2") format("woff2")}'],
    ['.a{background:url("data:image/png;base64,iVBORw0KGgo=")}', '.a{background:url("data:image/png;base64,iVBORw0KGgo=")}'],
    ['.a{background:url("../../assets/no.png"),url("../../assets/a.png")}', '.a{background:url("about:invalid"),url("blob:x/assets/a.png")}'], ['\ufeff.a{color:red}\r\n', '.a{color:red}\n'],
  ]) assert.equal(at(from, ['assets/no.png']), to);
});

test('the size of a picture, from each form of header', () => {
  const webp = (kind: string, set: (b: Buffer) => void) => { const b = Buffer.alloc(40); b.write('RIFF', 0, 'latin1'); b.write('WEBP', 8, 'latin1'); b.write(kind, 12, 'latin1'); set(b); return b; };
  const jpeg = Buffer.from('ffd8ffe0000601020304ffffc400040000ffc2000b0801000200030000', 'hex');
  assert.deepEqual(pictureSize('image/jpeg', jpeg), { width: 512, height: 256 });
  assert.deepEqual(pictureSize('image/webp', webp('VP8X', (b) => { b.writeUIntLE(999, 24, 3); b.writeUIntLE(499, 27, 3); })), { width: 1000, height: 500 });
  assert.deepEqual(pictureSize('image/webp', webp('VP8L', (b) => { b[20] = 0x2f; b.writeUInt32LE(99 | (49 << 14), 21); })), { width: 100, height: 50 });
  assert.deepEqual(pictureSize('image/webp', webp('VP8 ', (b) => { b.writeUInt16LE(640, 26); b.writeUInt16LE(480, 28); })), { width: 640, height: 480 });
  for (const [m, b] of [['image/jpeg', 'ffd8'], ['image/jpeg', 'ffd8ffe0000000000000000000'], ['image/png', '89504e47'], ['image/webp', '52494646']]) assert.equal(pictureSize(m, Buffer.from(b, 'hex')), null);
});

// ---- what it needs ----
test('the receiver needs a browser and nothing else: no package, nothing of Node, no code made from text', () => {
  const seen = new Set<string>(), walk = (file: string) => {
    if (seen.has(file)) return;
    seen.add(file);
    if (file.endsWith('.json')) return;
    const text = fs.readFileSync(file, 'utf8');
    for (const m of text.matchAll(/^\s*(?:import|export)\b(?:[^'"]*?\bfrom)?\s*['"]([^'"]+)['"]/gm)) { assert.ok(m[1].startsWith('.'), `${file} takes ${m[1]}`); walk(path.resolve(path.dirname(file), m[1])); }
    const code = text.replace(/^\s*(\/\/|\/?\*).*$/gm, '').replace(/\/\/ .*$/gm, '');
    assert.doesNotMatch(code, /\b(Buffer|process|require|__dirname|eval|localStorage|sessionStorage|indexedDB|innerHTML|confirm|prompt)\b\s*[.(]|new Function|import\(/, file);
  };
  walk(path.join(ROOT, 'receivers/web/src/index.ts'));
  assert.ok(seen.size > 15);
});
