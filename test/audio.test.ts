// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { measurePcm, parseWav } from '../src/audio.ts';
import { sine, wav } from './helpers.ts';

test('EBU R 128: a stereo 1 kHz sine at -23 dBFS reads -23 LUFS', () => {
  const amp = 10 ** (-23 / 20), s = sine(1000, amp, 5, 48000);
  const l = measurePcm(parseWav(wav([s, s], 48000)));
  assert.ok(Math.abs(l.integratedLufs - -23) < 0.1, `${l.integratedLufs}`);
  assert.ok(Math.abs(l.truePeakDbtp - -23) < 0.2, `${l.truePeakDbtp}`);
  assert.equal(l.seconds, 5);
});

test('a mono clip at another rate, shorter than one block, is still measured', () => {
  const s = sine(1000, 0.5, 0.2, 44100);
  const l = measurePcm(parseWav(wav([s], 44100)));
  assert.ok(Math.abs(l.integratedLufs - (20 * Math.log10(0.5) - 3.01)) < 0.3, `${l.integratedLufs}`);
});

test('true peak finds inter-sample peaks', () => {
  // fs/4 sine sampled at 45° phase: samples at 0.707, the true peak is 1.0
  const rate = 48000, s = Float64Array.from({ length: rate }, (_, i) => 0.9 * Math.sin(Math.PI / 4 + (Math.PI / 2) * i));
  const l = measurePcm(parseWav(wav([s], rate)));
  assert.ok(l.truePeakDbtp > 20 * Math.log10(0.9 * 0.707) + 2, `${l.truePeakDbtp}`);
});

test('rejects what is not WAV', () => { assert.throws(() => parseWav(Buffer.from('OggS0000000000000000'))); });
