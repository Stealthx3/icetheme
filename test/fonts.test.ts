// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { convertFont, fromWoff2, readSfnt, toWoff2 } from '../src/fonts.ts';
import { samples } from './helpers.ts';

const ttf = fs.readFileSync(path.join(samples, 'full/assets/fonts/sample-sans.ttf'));

test('TTF → WOFF2 → TTF keeps every table', () => {
  const back = fromWoff2(toWoff2(ttf))!;
  const a = readSfnt(ttf).tables, b = readSfnt(back).tables;
  assert.deepEqual(b.map((t) => t.tag), a.map((t) => t.tag));
  for (const t of a) if (t.tag !== 'head') assert.deepEqual(b.find((x) => x.tag === t.tag)!.data, t.data, t.tag);
  // head.checkSumAdjustment is rebuilt: the whole file's checksum is the sfnt magic number
  let sum = 0;
  for (let i = 0; i < back.length; i += 4) sum = (sum + back.readUInt32BE(i)) >>> 0;
  assert.equal(sum, 0xb1b0afba);
  assert.deepEqual(b.find((x) => x.tag === 'head')!.data.subarray(12), a.find((x) => x.tag === 'head')!.data.subarray(12));
});

test('each receiver gets its format', () => {
  assert.equal(convertFont(ttf, 'ttf', 'web')!.format, 'woff2');
  assert.equal(convertFont(ttf, 'ttf', 'qml')!.format, 'ttf');
  assert.equal(convertFont(toWoff2(ttf), 'woff2', 'compose')!.format, 'ttf');
});

test('fontTools reads the WOFF2 the compiler writes (when Python and fontTools are installed)', (t) => {
  const probe = spawnSync('python3', ['-c', 'import fontTools, brotli'], { encoding: 'utf8' });
  if (probe.status !== 0) { t.skip('python3 with fontTools and brotli not installed'); return; }
  const f = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-font-')), 'x.woff2');
  fs.writeFileSync(f, toWoff2(ttf));
  const r = spawnSync('python3', ['-c', 'import sys; from fontTools.ttLib import TTFont; f = TTFont(sys.argv[1]); print(f.flavor, len(f.getGlyphOrder()))', f], { encoding: 'utf8' });
  assert.equal(r.stdout.trim(), 'woff2 5', r.stderr);
});

test('garbage is refused, not crashed on', () => {
  assert.throws(() => toWoff2(Buffer.from('not a font')));
  assert.throws(() => fromWoff2(Buffer.alloc(60)));
});
