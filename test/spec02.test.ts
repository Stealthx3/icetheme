// SPDX-License-Identifier: MIT
// Spec 0.2, part 2: rule font-files and receivers without system fonts (G16), neutral art for empty slots
// with the app's logo kept (G13), and the version step (0.2 packs and compiled packs alongside 0.1 ones).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import os from 'node:os';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check, faceFor, familySet } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';
import { fitReport, untrustedView, verifyCompiled } from '../src/fit.ts';
import { declinedFiles } from '../src/sanitize.ts';
import { validateProfile } from '../src/profile.ts';
import { SPEC_VERSION, SPEC_MINORS, ROOT, validate } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';
import { samples } from './helpers.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const web = read('spec/examples/receiver.web.json');
const compose = read('spec/examples/receiver.compose.json');
const compiled = (dir: string) => {
  const r = compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(r.ok, r.findings.map((f) => f.message).join('\n'));
  return r.compiled as any;
};
const glacier = compiled(path.join(ROOT, 'packs/glacier'));
const full = compiled(path.join(samples, 'full'));
const fontFindings = (dir: string) => check(loadModel(directorySource(dir)), { state: 'published', trust: 'untrusted', audio: false }).filter((f) => f.rule === 'font-files');

test('G16: font-files warns, in every state, about a family named first that the pack does not ship', () => {
  assert.deepEqual(fontFindings(path.join(ROOT, 'packs/glacier')), []); // ships DejaVu Sans since 0.1.1 (exchange row 1)
  // the full sample ships "IceTheme Sample Sans" (display) but names Inter first for body
  const f = fontFindings(path.join(samples, 'full'));
  assert.equal(f.length, 1);
  assert.equal(f[0].severity, 'warning');
  assert.match(f[0].message, /"Inter" first, but the pack doesn't ship it/);
  assert.deepEqual(fontFindings(path.join(samples, 'minimal')), []);
});

test('row 12: names are compared without case, and only a font this receiver can register counts as shipped', () => {
  assert.equal(faceFor(['Inter', 'DEJAVU sans', 'serif'], familySet([{ family: 'DejaVu Sans' }])), 'DEJAVU sans');
  const type = (change: (d: any) => void) => { const d = structuredClone(glacier); change(d); d.hash = packHash(d); return fitReport(d, compose, { trust: 'untrusted' }).items.find((i: any) => i.id === 'type')!; };
  assert.equal(type((d) => { for (const f of d.fonts) f.family = f.family.toUpperCase(); }).status, 'applied');
  assert.equal(type((d) => { for (const f of d.fonts) delete f.files.compose; }).status, 'adapted');
});

test('G16: a receiver without system fonts adapts typography for an unshipped family; others apply it', () => {
  const profile = { format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', roles: { 'type.body': ['t'], 'type.title': ['t'], 'type.display': ['t'], 'type.label': ['t'], 'font.body': ['f'], 'font.display': ['f'] }, capabilities: { typography: 1 } };
  const type = (doc: any, rec: any) => doc && fitReport(doc, rec, { profile, trust: 'untrusted' }).items.find((i: any) => i.id === 'type');
  const c = type(full, compose);
  assert.equal(c.status, 'adapted');
  assert.match(c.how, /^system-ui for Inter$/); // the next family in the list; the shipped display face is not named
  assert.equal(type(full, { ...compose, systemFonts: true }).status, 'applied');
});

test('G13, review of #7: empty slots the app covers are information; only the app\'s brand art is adapted', () => {
  const p = read('spec/examples/app-profile.icerom.json');
  const slots = Object.fromEntries(fitReport(glacier, web, { profile: p, trust: 'untrusted' }).items.filter((i: any) => i.kind === 'slot').map((i: any) => [i.id, i]));
  assert.deepEqual([slots['background.signin'].status, slots['background.signin'].how], ['applied', "neutral art in the pack's colours"]);
  assert.deepEqual([slots['cover.unmatched'].status, slots['cover.unmatched'].how], ['applied', "neutral art in the pack's colours"]);
  assert.deepEqual([slots['brand.logo'].status, slots['brand.logo'].how], ['applied', "icerom's own logo"]); // the logo always stays
  assert.equal(slots['brand.mark'].how, "icerom's own logo");
  const bg = fitReport(glacier, web, { profile: { ...p, slots: [...p.slots, 'background.app'] }, trust: 'untrusted' }).items.find((i: any) => i.id === 'background.app');
  assert.deepEqual([bg.status, bg.how], ['applied', 'color.background']); // never the app's brand art
  const own = Object.fromEntries(fitReport(glacier, web, { profile: { ...p, neutralArt: [] }, trust: 'untrusted' }).items.filter((i: any) => i.kind === 'slot').map((i: any) => [i.id, i]));
  assert.equal(own['background.signin'].how, "icerom's own art");
  assert.match(own['background.signin'].why, /no neutral art for it/);
});

test('G13: neutral art may not cover the logo, and must name slots the app has', () => {
  const p = read('spec/examples/app-profile.icerom.json');
  const msgs = validateProfile({ ...p, neutralArt: ['brand.logo', 'wallpaper'] }).map((x) => x.message).join('\n');
  assert.match(msgs, /brand.logo can't have neutral art/);
  assert.match(msgs, /neutral art for wallpaper, which is not in slots/);
});

/** The full sample copied with a licence file for its font: a pack that needs spec 0.2. */
const licensed = (() => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-licensed-'));
  fs.cpSync(path.join(samples, 'full'), dir, { recursive: true });
  fs.writeFileSync(path.join(dir, 'assets/fonts/sample-sans-license.txt'), 'CC0 1.0 Universal: the sample font is dedicated to the public domain.\n');
  const m = JSON.parse(fs.readFileSync(path.join(dir, 'theme.json'), 'utf8'));
  m.fonts[0].licenseFile = 'assets/fonts/sample-sans-license.txt';
  fs.writeFileSync(path.join(dir, 'theme.json'), JSON.stringify(m, null, 2));
  const r = compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(r.ok, r.findings.map((f) => f.message).join('\n'));
  return { dir, compiled: r.compiled as any, files: r.files };
})();

test('version step: a compiled pack is stamped with the lowest minor it needs', () => {
  assert.equal(SPEC_VERSION, '0.2.0');
  assert.deepEqual(SPEC_MINORS, ['0.1', '0.2']);
  const minimal = compiled(path.join(samples, 'minimal'));
  assert.equal(minimal.spec, '0.1.0-draft'); // nothing 0.2 in it: 0.1 receivers keep loading it
  assert.equal(licensed.compiled.spec, '0.2.0'); // fonts[].licenseFile is 0.2
  assert.deepEqual(validate('frozen/compiled-pack.0.1.schema.json', minimal), [], 'a 0.1-stamped pack meets the frozen 0.1 schema');
  assert.deepEqual(verifyCompiled(read('spec/examples/compiled.minimal.json')), []); // written by the 0.1 compiler
  assert.ok(verifyCompiled({ ...minimal, spec: '9.0.0' }).some((p) => /not supported/.test(p.message)));
});

test('licenseFile: the font\'s licence text is copied and hashed into the compiled pack', () => {
  const f = licensed.compiled.fonts[0];
  assert.equal(f.licenseFile.path, 'assets/fonts/sample-sans-license.txt');
  assert.ok(licensed.files.has('assets/fonts/sample-sans-license.txt'));
  assert.equal(f.license, 'CC0-1.0');
});

test('version step: a receiver that declares only 0.1 refuses a 0.2 pack on purpose, and loads a 0.1-stamped one', () => {
  const only01 = { ...web, spec: ['0.1'] };
  const fit = fitReport(licensed.compiled, only01, { trust: 'untrusted' });
  assert.equal(fit.outcome, 'refused');
  assert.match(fit.refusals.map((r: any) => r.message).join('\n'), /spec 0.2.0 is not supported \(supported: 0.1\)/);
  assert.notEqual(fitReport(compiled(path.join(samples, 'minimal')), only01, { trust: 'untrusted' }).outcome, 'refused');
  assert.notEqual(fitReport(read('spec/examples/compiled.minimal.json'), web, { trust: 'untrusted' }).outcome, 'refused');
});

test('a receiver\'s declaration names the suite it passed, and no draft of it', () => {
  const declaration = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/receiver.web.json'), 'utf8'));
  const errors = (suite: unknown) => validate('receiver.schema.json', { ...declaration, suite });
  assert.deepEqual(validate('receiver.schema.json', declaration), [], 'it may be left out');
  for (const v of ['1.0.0', '1.12.3']) assert.deepEqual(errors(v), [], v);
  for (const v of ['1.0.0-draft', '1.0', '01.0.0', 1, '']) assert.notDeepEqual(errors(v), [], String(v));
});

test('a pack that nobody trusted goes without its style sheets, everywhere the same, and loses nothing else', () => {
  const sheet = 'extensions/web/pack.css', built = compile(directorySource(path.join(ROOT, 'spec/samples/full')), { state: 'published', trust: 'untrusted', audio: false });
  assert.ok(built.ok, JSON.stringify(built.findings));
  assert.ok(built.findings.some((f) => f.rule === 'trust' && f.severity === 'warning' && /web-css needs a trusted pack.*left out/.test(f.message)));
  const doc = built.compiled as any;
  assert.match(untrustedView(doc)!, /1 extension file/);
  for (const id of ['web', 'qml']) {
    const receiver = JSON.parse(fs.readFileSync(path.join(ROOT, `spec/examples/receiver.${id}.json`), 'utf8'));
    const item = (trust: 'untrusted' | 'trusted') => { const r = fitReport(doc, receiver, { trust }) as any; assert.notEqual(r.outcome, 'refused'); return r.items.find((i: any) => i.id === sheet); };
    assert.deepEqual([item('untrusted').status, item('untrusted').rule, item('trusted').status], ['declined', 'trust', 'applied'], id);
  }
  // Compose reads no style sheet, trusted or not, and says that instead
  for (const trust of ['untrusted', 'trusted'] as const) { const i = (fitReport(doc, compose, { trust }) as any).items.find((x: any) => x.id === sheet); assert.deepEqual([i.status, i.rule], ['declined', undefined]); }
  const declined = (trust: 'untrusted' | 'trusted') => declinedFiles(doc, (p) => built.files.get(p)!, trust).map((f) => [f.path, f.rule]);
  assert.deepEqual(declined('untrusted'), [[sheet, 'trust']]);
  assert.deepEqual(declined('trusted'), []);
});
