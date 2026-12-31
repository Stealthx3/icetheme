// SPDX-License-Identifier: MIT
// The review of #7 (spec 0.2 part 2): asset paths and sizes (blocker 2), the schema bar for R2 step 1
// (blocker 3), platform settings only where declared (blocker 4), clean packs (blocker 5) and font-files in
// every variant and type token (blocker 6). The block plan's cases are in webplan.test.ts.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { fitReport, verifyCompiled, verifyCompiledBytes, selectableContexts } from '../src/fit.ts';
import { ROOT, policy, validate, ajv } from '../src/spec.ts';
import { validateProfile } from '../src/profile.ts';
import { main } from '../src/cli.ts';
import { packHash } from '../src/hash.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const web = read('spec/examples/receiver.web.json');
const profile = read('spec/examples/app-profile.icerom.json');
/** Glacier compiled into a folder, so asset checks can read its files. */
const out = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-r7-'));
const r = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted', audio: false });
for (const [rel, buf] of r.files) { fs.mkdirSync(path.dirname(path.join(out, rel)), { recursive: true }); fs.writeFileSync(path.join(out, rel), buf); }
const glacier = r.compiled as any;
const rehash = (d: any) => { d.hash = packHash(d); return d; };
const copy = (fn: (d: any) => void) => { const d = structuredClone(glacier); fn(d); return rehash(d); };

test('blocker 2: an asset path must be relative and inside the pack, with no scheme', () => {
  for (const p of ['https://evil.invalid/x.svg', '/etc/passwd', '../outside.svg', 'preview/../../x.svg', '.hidden/x.svg', 'a\\b.svg']) {
    const d = copy((x) => { x.preview.layout.path = p; });
    assert.ok(verifyCompiled(d, out).some((e) => e.rule === 'schema'), p);
  }
});

test('blocker 2: an asset\'s size is checked against its bytes and the limit before it is hashed', () => {
  const wrong = copy((x) => { x.preview.layout.bytes += 1; });
  assert.match(verifyCompiled(wrong, out).map((e) => e.message).join('\n'), /bytes, not the \d+ its entry says/);
  assert.deepEqual(verifyCompiled(glacier, out), []);
});

test('blocker 3: R2 step 1 refuses what the schema refuses, from the bytes: size, strict JSON, typed tokens', () => {
  assert.match(verifyCompiledBytes(Buffer.alloc(policy.receiver.maxCompiledBytes + 1, 32)).problems[0].message, /over the \d+-byte limit/);
  assert.match(verifyCompiledBytes(Buffer.from('{"a":1,"a":2}')).problems[0].message, /appears twice/);
  const colourString = copy((x) => { x.variants.default['color.text'] = { type: 'color', value: '#ffffff' }; });
  assert.ok(verifyCompiled(colourString).some((e) => e.rule === 'schema'));
});

test('blocker 4: a declaration that omits platformSettings reads none; one that lists a setting reads it', () => {
  const { platformSettings: _, ...none } = web;
  const contextOf = (rec: any) => fitReport(glacier, rec, { profile, trust: 'untrusted', assetsDir: out }).items.find((i: any) => i.kind === 'context' && i.id === 'preset');
  assert.equal(contextOf(none).status, 'adapted');
  assert.equal(contextOf(web).status, 'applied');
  assert.deepEqual(selectableContexts(glacier, profile, none).preset, ['default']);
});

test('blocker 5: empty slots the app covers don\'t stop a pack being clean', () => {
  const fit = fitReport(glacier, web, { profile, trust: 'untrusted', assetsDir: out });
  const slots = fit.items.filter((i: any) => i.kind === 'slot');
  assert.ok(slots.length > 0);
  assert.ok(slots.every((i: any) => i.status === 'applied'), JSON.stringify(slots.filter((i: any) => i.status !== 'applied')));
});

test('blocker 6: font-files reads every variant and every type token, and generic names ignore case', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-fonts-'));
  fs.cpSync(path.join(ROOT, 'spec/samples/full'), dir, { recursive: true });
  const base = path.join(dir, 'tokens/base.tokens.json');
  const t = JSON.parse(fs.readFileSync(base, 'utf8'));
  t.font.body.$value = ['System-UI', 'sans-serif']; // generic, written in capitals
  t.type.body.$value.fontFamily = ['Named Directly', 'serif']; // a family named in a type token itself
  fs.writeFileSync(base, JSON.stringify(t));
  const found = check(loadModel(directorySource(dir)), { state: 'draft', trust: 'untrusted', audio: false }).filter((f) => f.rule === 'font-files');
  assert.ok(found.some((f) => /type.body names "Named Directly" first/.test(f.message) && /"serif" is used/.test(f.message)));
  assert.ok(!found.some((f) => /System-UI/.test(f.message)));
});

// ---- second reading of #7 ----

const refused = (fn: (d: any) => void, dir?: string) => verifyCompiled(copy(fn), dir).map((e) => e.message).join('\n');

test('second reading, 3: strings that reach CSS from fonts, animations and typed values are refused, not escaped', () => {
  const bad = 'normal;}body{display:none';
  const black = { colorSpace: 'srgb', components: [0, 0, 0] }, px = { value: 1, unit: 'px' };
  const animation = { duration: 1, delay: 0, timingFunction: [0, 0, 1, 1], keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], cost: 'light', reduced: 'none' };
  const font = { family: 'Any "name"', weight: 400, style: 'italic', files: {} };
  const token = (type: string, value: unknown) => (d: any) => { d.variants.default['app.x.t'] = { type, value }; };
  const good: [string, (d: any) => void][] = [
    ['font', (d) => { d.fonts = [font, { ...font, weight: '100 900' }]; }],
    ['animation', (d) => { d.animations = { a: { ...animation, direction: 'alternate', fill: 'both', iterations: 'infinite' } }; }],
    ['border', token('border', { color: black, width: px, style: 'solid' })],
    ['stroke', token('strokeStyle', { dashArray: [px], lineCap: 'round' })],
    ['gradient', token('gradient', [{ color: black, position: 0 }, { color: black, position: 1 }])],
  ];
  for (const [name, fn] of good) assert.equal(refused(fn), '', name);
  const evil: [string, (d: any) => void][] = [
    ['font style', (d) => { d.fonts = [{ ...font, style: bad }]; }],
    ['font weight', (d) => { d.fonts = [{ ...font, weight: bad }]; }],
    ['direction', (d) => { d.animations = { a: { ...animation, direction: bad } }; }],
    ['fill', (d) => { d.animations = { a: { ...animation, fill: bad } }; }],
    ['keyframe value', (d) => { d.animations = { a: { ...animation, keyframes: [{ offset: 0, opacity: bad }, { offset: 1 }] } }; }],
    ['keyframe property', (d) => { d.animations = { a: { ...animation, keyframes: [{ offset: 0, [bad]: 1 }, { offset: 1 }] } }; }],
    ['border style', token('border', { color: black, width: px, style: bad })],
    ['border width', token('border', { color: black, width: bad, style: 'solid' })],
    ['stroke style', token('strokeStyle', bad)],
    ['line cap', token('strokeStyle', { dashArray: [px], lineCap: bad })],
    ['gradient colour', token('gradient', [{ color: bad, position: 0 }, { color: black, position: 1 }])],
    ['gradient position', token('gradient', [{ color: black, position: bad }, { color: black, position: 1 }])],
  ];
  for (const [name, fn] of evil) assert.match(refused(fn), /compiled pack:/, name);
});

/** The full sample copied, its base tokens changed. */
function fullWith(fn: (tokens: any) => void) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-full-'));
  fs.cpSync(path.join(ROOT, 'spec/samples/full'), dir, { recursive: true });
  const base = path.join(dir, 'tokens/base.tokens.json'), t = JSON.parse(fs.readFileSync(base, 'utf8'));
  fn(t); fs.writeFileSync(base, JSON.stringify(t));
  return compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false });
}

test('third reading: animation and effect ids are token paths, and so are the ids they point at', () => {
  const evil = 'x{}body{display:none}';
  const animation = (more: any = {}) => ({ duration: 1, delay: 0, timingFunction: [0, 0, 1, 1], keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], cost: 'light', reduced: 'none', ...more });
  const effect = (more: any = {}) => ({ use: 'glass', intensity: 1, fallback: 'none', ...more });
  assert.equal(refused((d) => { d.animations = { 'motion.enter': animation({ reduced: 'motion.fade' }), 'motion.fade': animation() }; d.effects = { 'app.icerom.glow': effect({ fallback: 'motion.fade' }) }; }), '');
  for (const fn of [
    (d: any) => { d.animations = { [evil]: animation() }; }, (d: any) => { d.animations = { a: animation({ reduced: evil }) }; },
    (d: any) => { d.effects = { [evil]: effect() }; }, (d: any) => { d.effects = { a: effect({ fallback: evil }) }; }, (d: any) => { d.effects = { a: effect({ use: evil }) }; },
  ]) assert.match(refused(fn), /compiled pack:/, String(fn));
});

test('second reading, 3: the compiler refuses to write such a value, with the type on the token or on its group', () => {
  const evil = { color: '{color.text}', width: { value: 1, unit: 'px' }, style: 'solid;}x{' };
  for (const line of [{ thin: { $type: 'border', $value: evil } }, { $type: 'border', thin: { $value: evil } }]) {
    const res = fullWith((t) => { t.line = line; });
    assert.equal(res.ok, false);
    assert.ok(res.findings.some((f) => f.rule === 'schema' && f.severity === 'error'));
  }
  const fine = fullWith((t) => { t.line = { $type: 'border', thin: { $value: { ...evil, style: 'solid' } } }; });
  assert.ok(fine.ok, fine.findings.map((f) => f.message).join('\n'));
});

test('second reading, 4: the unchanged full sample is still stamped 0.1 and meets the frozen 0.1 schema', () => {
  const full = compile(directorySource(path.join(ROOT, 'spec/samples/full')), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
  assert.ok(full.fonts.length);
  assert.equal(full.spec, '0.1.0-draft');
  assert.ok(full.fonts.every((f: any) => !('license' in f)), 'a font licence id alone never locks out 0.1 receivers');
  assert.deepEqual(validate('frozen/compiled-pack.0.1.schema.json', full), []);
});

test('second reading: the frozen 0.1 schemas reference only frozen files', () => {
  const dir = path.join(ROOT, 'spec/schema/frozen');
  for (const f of fs.readdirSync(dir)) for (const [, target] of fs.readFileSync(path.join(dir, f), 'utf8').matchAll(/"\$ref": "([^#"]+)#/g)) assert.ok(fs.existsSync(path.join(dir, target)) && !target.includes('/'), `${f} → ${target}`);
  assert.ok(ajv.getSchema('https://icetheme.invalid/schema/0.1/frozen/compiled-pack.0.1.schema.json'));
});

test('second reading: compiled packs use the manifest\'s path rule: lowercase, no trailing dot, no Windows device name', () => {
  const manifestPath = ajv.getSchema('https://icetheme.invalid/schema/0.2/theme.schema.json#/$defs/path')!;
  const refuses = (p: string) => [/pattern/.test(refused((x) => { x.slots = { 'app.icerom.art': { ...x.preview.layout, path: p } }; })), !manifestPath(p)];
  for (const p of ['assets/Logo.svg', 'assets/logo.svg.', 'assets./logo.svg', 'assets/con.svg', 'aux/logo.svg', 'com1', 'assets/lpt9.tar.svg', 'assets//x.svg', 'assets/']) assert.deepEqual(refuses(p), [true, true], p);
  for (const p of ['assets/console.svg', 'assets/logo.v2.svg', 'assets/my-aux.svg']) assert.deepEqual(refuses(p), [false, false], p);
});

test('second reading: all assets together have a limit, checked before any file is read', () => {
  const huge = (x: any) => { const file = (_: unknown, i: number) => ({ path: `assets/no-such-${i}.png`, hash: `sha256:${'0'.repeat(64)}`, bytes: policy.receiver.maxAssetBytes }); x.slots = { 'background.app': Array.from({ length: 8 }, file), wallpaper: file(0, 8) }; };
  assert.match(refused(huge, out), /^the assets add up to \d+ bytes, over the \d+-byte limit$/);
});

test('second reading: a symbolic link anywhere on an asset\'s path is refused, a linked folder too', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-links-'));
  fs.cpSync(out, dir, { recursive: true });
  const rel: string = glacier.preview.layout.path, top = rel.split('/')[0];
  assert.ok(rel.includes('/'));
  fs.renameSync(path.join(dir, top), path.join(dir, 'elsewhere'));
  fs.symlinkSync('elsewhere', path.join(dir, top));
  assert.match(verifyCompiled(glacier, dir).map((e) => e.message).join('\n'), /goes through a symbolic link/);
});

test('second reading: `icetheme fit` reads its files as strict JSON', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-strict-'));
  const text = JSON.stringify(glacier);
  const f = path.join(dir, 'compiled.json');
  fs.writeFileSync(f, `{"format":"icetheme-compiled",${text.slice(1)}`); // `format` twice: JSON.parse would take it
  const errors: string[] = [], was = console.error;
  console.error = (m: string) => { errors.push(String(m)); };
  try { assert.equal(main(['fit', f, '--receiver', path.join(ROOT, 'spec/examples/receiver.web.json')]), 2); } finally { console.error = was; }
  assert.match(errors.join('\n'), /"format" appears twice/);
});

test('second reading: a web scope starts at the root element, where the receiver marks the active contexts', () => {
  const msgs = (scopes: any[]) => validateProfile({ ...profile, web: { scopes } }).map((x) => x.message).join('\n');
  assert.match(msgs(['.r-v2&']), /must start with :root/);
  assert.doesNotMatch(msgs(profile.web.scopes), /must start with :root/);
});
