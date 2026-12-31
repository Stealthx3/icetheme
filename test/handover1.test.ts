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
import { compile } from '../src/compile.ts';
import { fitReport } from '../src/fit.ts';
import { validateProfile } from '../src/profile.ts';
import { ROOT } from '../src/spec.ts';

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
