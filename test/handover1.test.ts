// SPDX-License-Identifier: MIT
// Handover H1 (docs/exchange/LOG.md): what converting IceRom's and IceFin's own themes showed the format lacked,
// each with a test that fails without its change.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check, groundsOf } from '../src/check/index.ts';
import { contrast, type Color } from '../src/color.ts';
import { compile, compiledBytes } from '../src/compile.ts';
import { main } from '../src/cli.ts';
import { fitReport, fitGotWorse, verifyCompiled } from '../src/fit.ts';
import { validateProfile, profileCheck, readCatalog } from '../src/profile.ts';
import { cssName, documentValues } from '../src/webplan.ts';
import { ROOT, registry } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = read('spec/examples/app-profile.icerom.json');
const web = read('spec/examples/receiver.web.json');
const findings = (rel: string, rule: string) => check(loadModel(directorySource(path.join(ROOT, rel))), { state: 'draft', trust: 'untrusted', audio: false }).filter((f) => f.rule === rule).map((f) => f.message);

// ---- row 3: translucent surfaces ----

const rgba = (r: number, g: number, b: number, alpha = 1): Color => ({ colorSpace: 'srgb', components: [r / 255, g / 255, b / 255], alpha });

test('row 3: a translucent surface is measured as it is drawn, over what lies under it', () => {
  const colours: Record<string, Color> = { 'color.background': rgba(7, 7, 15), 'color.surface': rgba(255, 255, 255, 0.07) };
  const col = (id: string) => colours[id] ?? null;
  assert.equal(contrast(rgba(255, 255, 255), groundsOf('color.surface', col)[0]).toFixed(2), '17.59'); // 1.00 when taken as opaque
  // a raised surface may lie on the backdrop or on a card, an unset one on nothing
  colours['color.surface.raised'] = rgba(255, 255, 255, 0.5);
  assert.equal(groundsOf('color.surface.raised', col).length, 2);
  assert.deepEqual(groundsOf('color.accent', col), []);
  // a translucent backdrop has an image or a window behind it, so both extremes count
  colours['color.background'] = rgba(7, 7, 15, 0.5);
  assert.equal(groundsOf('color.background', col).length, 2);
});

test('row 3: IceRom\'s default pack has its four real shortfalls and no false ones', () => {
  assert.deepEqual(findings('packs/icerom-default', 'contrast'), ['success', 'warning', 'error', 'info'].map((s, i) => `color.status.${s} on color.surface is ${['2.81', '2.50', '4.12', '4.41'][i]}:1, needs 4.5:1 (variant scheme=light)`));
});

// ---- row 5: icons ----

/** A PNG header is all the checker reads. */
const png = (w: number, h: number) => { const b = Buffer.alloc(33); b.set([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]); b.writeUInt32BE(13, 8); b.write('IHDR', 12, 'latin1'); b.writeUInt32BE(w, 16); b.writeUInt32BE(h, 20); return b; };

/** The full sample copied, its manifest changed and files added; a function to check and one to compile it. */
function sample(change: (manifest: any) => void, files: Record<string, string | Buffer> = {}, tokens?: (t: any) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-h1-'));
  fs.cpSync(path.join(ROOT, 'spec/samples/full'), dir, { recursive: true });
  const edit = (rel: string, fn: (d: any) => void) => { const f = path.join(dir, rel), d = JSON.parse(fs.readFileSync(f, 'utf8')); fn(d); fs.writeFileSync(f, JSON.stringify(d)); };
  edit('theme.json', change);
  if (tokens) edit('tokens/base.tokens.json', tokens);
  for (const [rel, data] of Object.entries(files)) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), data); }
  return {
    check: (state: 'draft' | 'submitted' = 'draft') => check(loadModel(directorySource(dir)), { state, trust: 'untrusted', audio: false }),
    /** Compile with limits of its own, whatever the result. */
    compileWith: (receiverLimits: Record<string, number>) => compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false, receiverLimits }),
    compile: () => { const r = compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false }); assert.ok(r.ok, r.findings.map((f) => f.message).join('\n')); return r as typeof r & { compiled: any }; },
  };
}

test('row 5: brand.icon and brand.icon.touch take one square picture, large enough for every size', () => {
  const icon = (slot: string, file: string, data: string | Buffer) => sample((m) => { m.slots[slot] = file; }, { [file]: data }).check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n');
  const svg = (attrs: string) => `<svg xmlns="http://www.w3.org/2000/svg" ${attrs}><rect width="1" height="1"/></svg>`;
  assert.equal(icon('brand.icon', 'assets/icon.svg', svg('viewBox="0 0 24 24"')), '');
  assert.equal(icon('brand.icon', 'assets/icon.png', png(512, 512)), '');
  assert.equal(icon('brand.icon.touch', 'assets/touch.png', png(180, 180)), '');
  assert.match(icon('brand.icon', 'assets/icon.svg', svg('viewBox="0 0 48 24"')), /takes a square picture, not 48×24/);
  assert.match(icon('brand.icon', 'assets/icon.svg', svg('width="100%" height="100%"')), /neither a viewBox nor a width and height/);
  assert.match(icon('brand.icon', 'assets/icon.png', png(180, 180)), /at least 512×512 pixels, not 180×180/);
  assert.match(icon('brand.icon.touch', 'assets/touch.png', png(180, 200)), /square picture/);
  assert.match(icon('brand.icon', 'assets/icon.png', Buffer.from('not a picture')), /not a readable PNG/);
  assert.match(icon('brand.icon', 'assets/icon.webp', png(512, 512)), /takes svg, png/);
});

test('row 5: without an icon in the pack the app keeps its own, and a pack stays clean', () => {
  const p = { ...profile, slots: [...profile.slots, 'brand.icon', 'brand.icon.touch'] };
  assert.deepEqual(validateProfile(p), []);
  const slots = (doc: any) => Object.fromEntries(fitReport(doc, web, { profile: p, trust: 'untrusted' }).items.filter((i: any) => i.id.startsWith('brand.icon')).map((i: any) => [i.id, [i.status, i.how]]));
  assert.deepEqual(slots(sample(() => {}).compile().compiled), { 'brand.icon': ['applied', "icerom's own icon"], 'brand.icon.touch': ['applied', "icerom's own icon"] });
  const own = sample((m) => { m.slots['brand.icon'] = 'assets/icon.png'; }, { 'assets/icon.png': png(512, 512) }).compile().compiled;
  assert.deepEqual(slots(own), { 'brand.icon': ['applied', undefined], 'brand.icon.touch': ['applied', "the pack's brand.icon"] });
  assert.match(validateProfile({ ...p, neutralArt: ['brand.icon'] }).map((x) => x.message).join(), /logo and icon always stays/);
});

// ---- row 6: the browser bar ----

const errors = (p: any) => validateProfile(p).map((x) => x.message).join('\n');
const barProfile = (bar: any) => ({ ...profile, appTokens: [...profile.appTokens.filter((a: any) => !/browser-bar/.test(a.path)), ...(bar ? [bar] : [])] });
const barToken = profile.appTokens.find((a: any) => /browser-bar/.test(a.path));

test('row 6: meta:theme-color is one opaque colour that follows the active variant', () => {
  const doc = compile(directorySource(path.join(ROOT, 'packs/icerom-default')), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
  assert.deepEqual(documentValues(doc, profile, { scheme: 'dark' }), { 'meta:theme-color': '#07070f' }, 'without its own token, the background');
  assert.deepEqual(documentValues(doc, profile, { scheme: 'light' }), { 'meta:theme-color': '#f5f5fa' });
  assert.deepEqual(documentValues(doc, profile, { scheme: 'sepia' }), { 'meta:theme-color': '#07070f' }, 'a context the pack lacks falls back to its default (R4.1)');
  doc.variants.default['app.icerom.color.browser-bar'] = { type: 'color', value: rgba(42, 1, 69) };
  assert.equal(documentValues(doc, profile)['meta:theme-color'], '#2a0145', 'the pack\'s own token wins');
  doc.variants.default['app.icerom.color.browser-bar'].value.alpha = 0.5;
  assert.equal(documentValues(doc, profile)['meta:theme-color'], '#19042a', 'a translucent colour is drawn over the background');
  const derived = { ...barProfile(null), derive: [...profile.derive, { target: 'meta:theme-color', from: { derive: 'over', of: 'color.text', base: 'color.background', amount: 0 } }] };
  assert.equal(errors(derived), '');
  assert.equal(documentValues(doc, derived)['meta:theme-color'], '#07070f');
});

test('row 6: a document target is the web\'s, known, a colour, and never reaches CSS or a pin', () => {
  assert.equal(errors(profile), '');
  assert.match(errors(barProfile({ ...barToken, targets: ['meta:viewport'] })), /not a document target of the web receiver/);
  assert.match(errors(barProfile({ ...barToken, type: 'dimension', fallback: undefined })), /takes one color, not a dimension/);
  assert.notEqual(errors({ ...profile, pins: [{ selector: '.x', contexts: { scheme: 'dark' }, targets: ['meta:theme-color'], why: 'test' }] }), '');
  assert.notEqual(errors(barProfile({ ...barToken, targets: ['meta:theme-color"><script>'] })), '');
  const qml = read('spec/examples/receiver.qml.json');
  assert.match(errors({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: qml.id, roles: { 'color.background': ['meta:theme-color'] }, capabilities: { color: 1 } }), /not a document target of the qml receiver/);
  assert.deepEqual(profileCheck(profile, new Set(readCatalog(fs.readFileSync(path.join(ROOT, 'test/fixtures/catalog.icerom.txt'), 'utf8')))), []);
});

// ---- row 7: gradients ----

test('row 7: the app gives a gradient\'s angle on the web; every receiver may take its end colours', () => {
  const token = (target: any, extra: any = {}) => ({ path: 'app.icerom.color.avatar', type: 'gradient', targets: [target], ...extra });
  const webErrors = (target: any, extra?: any) => errors({ ...profile, appTokens: [...profile.appTokens, token(target, extra)] });
  const name = '--r-color-avatar-gradient';
  for (const ok of [name, { name, format: 'linear-gradient', angle: 135 }, { name, format: 'linear-gradient' }, { name, part: 'first' }, { name, part: 'last', format: 'rgb-channels' }]) assert.equal(webErrors(ok), '', JSON.stringify(ok));
  assert.match(webErrors({ name, format: 'linear-gradient', angle: 135 }, { type: 'color' }), /needs a whole gradient token/);
  assert.match(webErrors({ name, format: 'linear-gradient', part: 'first' }), /needs a whole gradient token/);
  assert.match(webErrors({ name, angle: 135 }), /angle goes with format linear-gradient/);
  assert.match(webErrors({ name, format: 'rgb-channels' }), /needs a colour/);
  assert.notEqual(webErrors({ name, format: 'linear-gradient', angle: '135deg;}x{' }), '');
  const qml = (target: any) => errors({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'qml', roles: {}, appTokens: [{ path: 'app.icebreaker.color.shade', type: 'gradient', targets: [target] }], capabilities: { color: 1 } });
  assert.equal(qml({ name: 'shade.top', part: 'first' }), '');
  assert.match(qml({ name: 'shade.all', format: 'linear-gradient', angle: 90 }), /web only; take the parts first and last/);
});

// ---- row 8: licence texts ----

test('row 8: a pack\'s licence texts are copied and hashed into the compiled pack, which then needs spec 0.2', () => {
  const texts = { 'assets/license.txt': 'The licence text.\n', 'assets/notice.txt': 'Who made the art.\n' };
  const { compiled, files } = sample((m) => { m.licenseFiles = Object.keys(texts); }, texts).compile();
  assert.deepEqual(compiled.licenseFiles.map((a: any) => a.path), Object.keys(texts));
  assert.equal(compiled.spec, '0.2.0-draft');
  assert.equal(files.get('assets/notice.txt')!.toString(), texts['assets/notice.txt']);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-lic-'));
  for (const [rel, buf] of files) { fs.mkdirSync(path.dirname(path.join(dir, rel)), { recursive: true }); fs.writeFileSync(path.join(dir, rel), buf); }
  assert.deepEqual(verifyCompiled(compiled, dir), []);
  fs.writeFileSync(path.join(dir, 'assets/notice.txt'), 'Who made the bug.\n');
  assert.match(verifyCompiled(compiled, dir).map((x) => x.message).join('\n'), /licenseFiles\.1: .* does not match its hash/);
  assert.ok(sample((m) => { m.licenseFiles = ['assets/license.html']; }, { 'assets/license.html': 'x' }).check().some((f) => f.rule === 'schema'));
});

test('row 8: license-files warns in a draft and fails once submitted, unless the licence wants no notice', () => {
  const found = (license: string, state: 'draft' | 'submitted', more: (m: any) => void = () => {}) => sample((m) => { m.license = license; more(m); }, { 'assets/license.txt': 'x' }).check(state).filter((f) => f.rule === 'license-files').map((f) => f.severity);
  for (const free of ['CC0-1.0', '0BSD', 'Unlicense', 'MIT OR CC0-1.0', '(CC0-1.0 AND 0BSD)']) assert.deepEqual(found(free, 'submitted'), [], free);
  for (const bound of ['AGPL-3.0-only', 'CC-BY-4.0', 'CC0-1.0 AND MIT', 'LicenseRef-DejaVu']) {
    assert.deepEqual(found(bound, 'draft'), ['warning'], bound); assert.deepEqual(found(bound, 'submitted'), ['error'], bound);
    assert.deepEqual(found(bound, 'submitted', (m) => { m.licenseFiles = ['assets/license.txt']; }), [], bound);
  }
  const font = (licenseFile?: string) => found('CC0-1.0', 'submitted', (m) => { m.fonts[0].license = 'OFL-1.1'; if (licenseFile) m.fonts[0].licenseFile = licenseFile; });
  assert.deepEqual(font(), ['error']); assert.deepEqual(font('assets/license.txt'), []);
  assert.equal(findings('packs/icerom-default', 'license-files').length, read('packs/icerom-default/theme.json').licenseFiles ? 0 : 1);
});

// ---- row 9: relative lengths ----

test('row 9: a relative length rides beside a DTCG dimension, for the web only, and makes the pack 0.2', () => {
  const relative = { value: 50, unit: '%' };
  const { compiled } = sample(() => {}, {}, (t) => {
    t.shape = { round: { $type: 'dimension', $value: { value: 9999, unit: 'px' }, $extensions: { 'org.icesuite.relative': relative } }, pill: { $type: 'dimension', $value: '{shape.round}' } };
    t.radius = { ...t.radius, $type: 'dimension', medium: { $value: '{shape.round}' } };
    delete t.radius.card; // falls back to a copy of radius.medium
  }).compile();
  const base = compiled.variants.default;
  for (const p of ['shape.round', 'shape.pill', 'radius.medium', 'radius.card']) assert.deepEqual(base[p], { type: 'dimension', value: { value: 9999, unit: 'px' }, relative }, p);
  assert.deepEqual(compiled.overlays.compose.default['radius.medium'], { type: 'dimension', value: { value: 9999, unit: 'dp' } });
  assert.ok(!('relative' in compiled.overlays.qml.default['radius.medium']));
  assert.equal(compiled.spec, '0.2.0-draft');
  assert.deepEqual(verifyCompiled(compiled), []);
  const shape = (rid: string) => fitReport(compiled, read(`spec/examples/receiver.${rid}.json`), { trust: 'untrusted' }).items.find((i: any) => i.id === 'shape');
  assert.equal(shape('web').status, 'applied');
  assert.deepEqual([shape('compose').status, /fixed length for .*radius\.medium/.test(shape('compose').how)], ['adapted', true]);
});

test('row 9: only em and %, and only on a dimension', () => {
  const token = ($type: string, $value: unknown, relative: unknown) => sample(() => {}, {}, (t) => { t.x = { y: { $type, $value, $extensions: { 'org.icesuite.relative': relative } } }; }).check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n');
  const px = { value: 4, unit: 'px' };
  assert.equal(token('dimension', px, { value: 1.1, unit: 'em' }), '');
  assert.notEqual(token('dimension', px, { value: 1.1, unit: 'vw' }), '');
  assert.notEqual(token('dimension', px, { value: '1em;}x{', unit: 'em' }), '');
  assert.match(token('number', 4, { value: 1.1, unit: 'em' }), /goes on a dimension, not a number/);
});

// ---- row 11: audio on the web ----

test('row 11: an app that turns audio on gets a pack\'s sounds and music on the web; elsewhere the app keeps its own', () => {
  const doc = sample((m) => { m.slots['music.ambient'] = 'assets/ambient.ogg'; }, { 'assets/ambient.ogg': 'not decoded here' }).compile().compiled;
  assert.ok('select' in doc.sounds);
  const audio = (p: any) => Object.fromEntries(fitReport(doc, web, { profile: p, trust: 'untrusted' }).items.filter((i: any) => i.id === 'music.ambient' || i.id === 'select' && i.kind === 'sound').map((i: any) => [i.id, i]));
  const plays = { ...profile, slots: [...profile.slots, 'music.ambient'], soundEvents: ['select'], capabilities: { ...profile.capabilities, sounds: 1, music: 1 } };
  assert.deepEqual(validateProfile(plays), []);
  assert.deepEqual(Object.values<any>(audio(plays)).map((i) => i.status), ['applied', 'applied']);
  const quiet = audio(profile);
  assert.equal(quiet['music.ambient'].status, 'declined');
  assert.match(quiet['music.ambient'].why, /own music/);
  assert.match(quiet.select.why, /own sound/);
  for (const id of ['sounds', 'music']) assert.doesNotMatch(registry.families.find((f) => f.id === id)!.fallback, /silence/i);
});

// ---- fonts (rows 12 and 13) and what the second reading of #7 left ----

test('row 13: a font the app itself supplies is not missing from a pack', () => {
  const compose = read('spec/examples/receiver.compose.json');
  const p = (appFonts?: string[]) => ({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', roles: { 'type.body': ['t'], 'font.body': ['f'] }, capabilities: { typography: 1 }, ...(appFonts ? { appFonts } : {}) });
  assert.equal(errors(p(['Inter'])), '');
  const how = (profileUsed: any) => fitReport(sample(() => {}).compile().compiled, compose, { profile: profileUsed, trust: 'untrusted' }).items.find((i: any) => i.id === 'type').how;
  assert.match(how(p()), /for Inter/);
  assert.doesNotMatch(how(p(['Inter'])) ?? '', /for Inter/);
});

test('an empty wallpaper slot replaces nothing, so it is not adapted', () => {
  const p = { ...profile, slots: [...profile.slots, 'wallpaper'] };
  assert.equal(fitReport(sample(() => {}).compile().compiled, web, { profile: p, trust: 'untrusted' }).items.find((i: any) => i.id === 'wallpaper').status, 'applied');
});

test('font-files sees a font named only in a receiver context', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-rfont-'));
  fs.cpSync(path.join(ROOT, 'packs/glacier'), dir, { recursive: true });
  const f = path.join(dir, 'tokens/receiver.compose.tokens.json'), t = JSON.parse(fs.readFileSync(f, 'utf8'));
  t.font = { $type: 'fontFamily', body: { $value: ['Only On Compose', 'sans-serif'] } };
  fs.writeFileSync(f, JSON.stringify(t));
  const found = check(loadModel(directorySource(dir)), { state: 'draft', trust: 'untrusted', audio: false }).filter((x) => x.rule === 'font-files').map((x) => x.message);
  assert.ok(found.some((m) => /\(compose receiver\) names "Only On Compose" first/.test(m)), found.join('\n'));
});

// ---- from the third reading of #7 ----

test('the compiler refuses to write a pack every receiver would refuse for its size', () => {
  const s = sample(() => {});
  const over = (receiverLimits: Record<string, number>) => {
    const r = s.compileWith({ maxCompiledBytes: 1e9, maxAssetBytes: 1e9, maxTotalAssetBytes: 1e9, ...receiverLimits });
    return r.ok ? '' : r.findings.filter((f: any) => f.severity === 'error').map((f: any) => f.message).join('\n') + (r.compiled || r.files.size ? ' WROTE' : '');
  };
  assert.equal(over({}), '');
  assert.match(over({ maxCompiledBytes: 1000 }), /every receiver would refuse the compiled pack: compiled pack: \d+ bytes, over the 1000-byte limit$/);
  assert.match(over({ maxAssetBytes: 10 }), /preview\.layout: \S+ is \d+ bytes, over the 10-byte limit/);
  assert.match(over({ maxTotalAssetBytes: 10 }), /the assets add up to \d+ bytes, over the 10-byte limit$/);
  // the bytes counted are the bytes written
  const { compiled } = s.compile();
  assert.equal(compiledBytes(compiled).toString(), `${JSON.stringify(compiled, null, 2)}\n`);
});

test('icetheme fit applies the compiled pack\'s size limit before reading it', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-big-')), file = path.join(dir, 'compiled.json');
  const doc = JSON.stringify(sample(() => {}).compile().compiled);
  const fit = () => {
    const said: string[] = [], was = console.error;
    console.error = (m: string) => { said.push(m); };
    try { return [main(['fit', file, '--receiver', path.join(ROOT, 'spec/examples/receiver.web.json'), '--out', path.join(dir, 'fit.json')]), said.join('\n')]; } finally { console.error = was; }
  };
  fs.writeFileSync(file, doc);
  assert.equal(fit()[0], 1); // read and reported on: this folder has no asset files, so the report is a refusal
  fs.writeFileSync(file, doc + ' '.repeat(4194304));
  const [code, said] = fit();
  assert.equal(code, 2);
  assert.match(String(said), /over the 4194304-byte limit/);
});

test('motion can be fixed or pinned only at reduced (R6)', () => {
  const fixed = (value: string) => errors({ ...profile, contexts: { ...profile.contexts, motion: { source: 'fixed', value } } });
  const pinned = (value: string) => errors({ ...profile, pins: [{ screen: 'login', selector: '.x', contexts: { motion: value }, why: 'test' }] });
  assert.equal(fixed('reduced') + pinned('reduced'), '');
  for (const v of ['full', 'low']) { assert.match(fixed(v), /only be fixed at reduced/); assert.match(pinned(v), /only fix motion at reduced/); }
});

test('a web scope has one & at most', () => {
  const scoped = (t: string) => errors({ ...profile, web: { scopes: [t] } });
  assert.equal(scoped(':root& .app'), '');
  assert.match(scoped(':root& .app&'), /more than one &/);
});

test('R9: at a later start the user is asked again only if the result got worse', () => {
  const doc = sample(() => {}).compile().compiled;
  const report = () => fitReport(doc, web, { profile, trust: 'untrusted' });
  const accepted = report();
  const after = (fn: (r: any) => void) => { const r = structuredClone(accepted); fn(r); return fitGotWorse(accepted, r); };
  const first = (status: string) => (r: any) => r.items.find((i: any) => i.status === status);
  assert.deepEqual(fitGotWorse(accepted, report()), []);
  assert.deepEqual(after((r) => { first('declined')(r).status = 'applied'; }), [], 'better is not worse');
  assert.equal(after((r) => { first('applied')(r).status = 'adapted'; })!.length, 1);
  assert.equal(after((r) => { first('adapted')(r).status = 'declined'; })!.length, 1);
  assert.equal(after((r) => { r.items.push({ kind: 'sound', id: 'new', status: 'declined', why: 'x' }); })!.length, 1, 'an item the accepted report lacks counts as applied there');
  assert.equal(after((r) => { r.findings = [...(r.findings ?? []), { rule: 'contrast-app', severity: 'warning', message: 'new' }]; })!.length, 1);
  // a lower trust level shows up in the items, whatever the stored report says about trust
  assert.match(fitGotWorse(fitReport(doc, web, { trust: 'trusted' }), fitReport(doc, web, { trust: 'untrusted' }))!.join('\n'), /applied before, declined now/);
  // nothing to compare with: ask as for a new pack
  for (const none of [undefined, {}, { ...accepted, outcome: 'refused' }, { ...accepted, pack: { ...accepted.pack, hash: 'sha256:0' } }]) assert.equal(fitGotWorse(none, accepted), null);
});

// ---- row 15: colours the app works out itself ----

test('row 15: a colour the app works out itself is no target, and its role is not missing', () => {
  const compose = read('spec/examples/receiver.compose.json');
  const text = { 'color.text': ['cs.onSurface'], 'color.text.muted': ['a.dim'], 'color.text.subtle': ['a.mute'] };
  const p = (appComputed?: any[], roles: any = text) => ({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', roles, capabilities: { color: 1 }, ...(appComputed ? { appComputed } : {}) });
  const ink = { name: 'argosy.accentInk', role: 'color.text.on-accent', from: ['color.accent', 'color.surface'], why: 'must read on any accent' };
  assert.equal(errors(p([ink])), '');
  assert.equal(errors(p([{ ...ink, role: undefined }].map((x) => JSON.parse(JSON.stringify(x))))), '');
  const doc = sample(() => {}).compile().compiled;
  const group = (profileUsed: any) => fitReport(doc, compose, { profile: profileUsed, trust: 'untrusted' }).items.find((i: any) => i.id === 'text');
  assert.match(group(p()).why, /no target for color\.text\.on-accent/);
  assert.equal(group(p([ink])).status, 'applied');
  assert.match(group(p([ink])).how, /works out color\.text\.on-accent itself, from color\.accent, color\.surface/);
  // it hides no other gap
  const gap = group(p([ink], { 'color.text': ['cs.onSurface'] }));
  assert.equal(gap.status, 'adapted');
  assert.doesNotMatch(gap.why, /on-accent/);
  assert.equal(group(p([ink], {})).status, 'declined');
  for (const [bad, message] of [
    [{ ...ink, name: 'cs.onSurface' }, /no entry may write it/], [{ ...ink, role: 'color.text' }, /has targets/], [{ ...ink, role: 'radius.medium' }, /not a colour role/],
    [{ ...ink, from: ['color.nope'] }, /not a colour role/], [{ ...ink, from: ['color.text.on-accent'] }, /can't be worked out from the role/],
  ] as [any, RegExp][]) assert.match(errors(p([bad])), message);
  assert.match(errors(p([ink, { ...ink, name: 'b' }])), /twice/);
});

// ---- free text that a receiver might write into CSS ----

test('an animation or effect id becomes a valid CSS name that no other id gets', () => {
  assert.equal(cssName('glacier', 'motion.enter'), 'ice-glacier__motion_enter');
  const packs = ['a-b', 'a.b.c', 'a-b.c.d', 'a.b-c.d'], ids = ['enter', 'a.b', 'a-b', 'a.b.c', 'a-b.c', 'a.b-c', 'b.c', '-', '--.a'];
  const names = packs.flatMap((p) => ids.map((i) => cssName(p, i)));
  assert.equal(new Set(names).size, names.length);
  for (const n of names) assert.match(n, /^ice-[a-z0-9_-]+$/);
});

test('triggers, animation hooks, effect parameters and the pack id hold no free text', () => {
  const evil = 'x;}body{display:none';
  const source = (parameters: any, trigger = 'card.appear') => sample(() => {}, {}, (t) => {
    t.fx = { glow: { $type: 'number', $value: 1, $extensions: { 'org.icesuite.effect': { use: 'glass', fallback: 'none', parameters } } } };
    t.enter = { $type: 'transition', $value: { duration: { value: 1, unit: 'ms' }, delay: { value: 0, unit: 'ms' }, timingFunction: [0, 0, 1, 1] }, $extensions: { 'org.icesuite.animation': { keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], cost: 'light', reduced: 'none', trigger } } };
  });
  const problems = (s: ReturnType<typeof sample>) => s.check().filter((f) => f.severity === 'error' && f.rule !== 'trust').map((f) => f.message).join('\n');
  const red = { colorSpace: 'srgb', components: [1, 0, 0] };
  const good = source({ blur: 24, on: true, tint: red, edge: '{color.accent}' });
  assert.equal(problems(good), '');
  const { compiled } = good.compile();
  assert.deepEqual(compiled.effects['fx.glow'].parameters, { blur: 24, on: true, tint: red, edge: 'color.accent' });
  assert.deepEqual(verifyCompiled(compiled), []);
  assert.notEqual(problems(source({ a: evil })), '');
  assert.notEqual(problems(source({ [evil]: 1 })), '');
  assert.notEqual(problems(source({}, evil)), '');
  const many = (n: number) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`p${i}`, i]));
  assert.equal(problems(source(many(16))), '');
  assert.notEqual(problems(source(many(17))), '');
  assert.match(problems(source({ a: '{font.body}' })), /refers to a fontFamily/);
  assert.notEqual(problems(source({ a: '{color.nope}' })), '');
  for (const fn of [(d: any) => { d.effects['fx.glow'].parameters.a = evil; }, (d: any) => { d.effects['fx.glow'].parameters[evil] = 1; }, (d: any) => { d.effects['fx.glow'].parameters.a = { x: evil }; }, (d: any) => { d.effects['fx.glow'].parameters = many(17); }, (d: any) => { d.animations.enter.trigger = evil; }, (d: any) => { d.pack.id = evil; }]) {
    const d = structuredClone(compiled); fn(d);
    assert.ok(verifyCompiled(d).some((p) => p.rule === 'schema'), String(fn));
  }
  assert.notEqual(errors({ ...profile, animationHooks: [evil] }), '');
});

// ---- row 17: a pin takes an app token's value ----

test('row 17: a pin\'s token is declared, of the target\'s type, for a target the pin lists', () => {
  const T = '--r-color-bg-elevated', P = 'app.icerom.color.signin-field', pin = profile.pins[0];
  assert.equal(errors(profile), '');
  assert.equal(pin.values[T], P);
  const values = (v: any, more: any = {}) => errors({ ...profile, pins: [{ ...pin, values: v, ...more }] });
  assert.match(values({ [T]: 'app.icerom.color.nope' }), /not in appTokens/);
  assert.match(values({ [T]: 'app.icerom.font.mono' }), /takes a color, not the fontFamily/);
  assert.match(values({ '--r-color-fg': P }), /not in the pin's targets/);
  assert.match(values({ [T]: P }, { targets: undefined }).replace(/^$/, 'none'), /not in the pin's targets/);
  assert.match(errors({ ...profile, fixedPairs: [{ ...profile.fixedPairs[0], screen: 'home' }] }), /no pin covers/);
  const pair = (more: any) => errors({ ...profile, fixedPairs: [{ ...profile.fixedPairs[0], ...more }] });
  assert.match(pair({ target: '--r-color-fg' }), /not a target of color\.surface\.raised/);
  assert.match(pair({ screen: undefined }), /needs a screen/);
});

test('row 17: the fit report says when a pack uses it, and the fixed pairs are checked with what is drawn there', () => {
  const T = '--r-color-bg-elevated', P = 'app.icerom.color.signin-field';
  const glacier = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
  const white = { type: 'color', value: rgba(255, 255, 255) };
  const report = (fn: (d: any) => void, p: any = profile) => { const d = structuredClone(glacier); fn(d); d.hash = packHash(d); return fitReport(d, web, { profile: p, trust: 'untrusted' }); };
  const field = (r: any) => (r.findings ?? []).filter((f: any) => /fields/.test(f.message)).map((f: any) => f.message);
  const region = (r: any) => r.items.find((i: any) => i.kind === 'region' && i.id === 'login');
  // Glacier's light raised surface is white, but the pin keeps the fields dark
  const plain = report(() => {});
  assert.deepEqual([field(plain), region(plain)], [[], undefined]);
  // without the pair's screen the same colours fail, so the pin is what counts
  assert.ok(field(report(() => {}, { ...profile, fixedPairs: profile.fixedPairs.map(({ screen, target, ...x }: any) => x) })).length > 0);
  // a pack that sets the token white in light mode only
  const used = report((d) => { for (const k of Object.keys(d.variants)) d.variants[k][P] = k.includes('scheme=light') ? white : d.variants.default['color.surface.raised']; });
  assert.deepEqual([region(used).status, region(used).how], ['applied', `${T} from ${P}`]);
  assert.ok(field(used).length > 0 && field(used).every((m: string) => /drawn there from app\.icerom\.color\.signin-field\) is 1\.00:1 in variant scheme=light/.test(m)), field(used).join('\n'));
});
