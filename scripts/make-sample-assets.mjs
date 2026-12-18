#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Writes the sample packs' generated assets, deterministically, so they can be checked and rebuilt:
//   spec/samples/full/assets/sounds/{select,navigate}.wav   short cues around -20 LUFS (within the policy)
//   spec/samples/hostile/loudness/assets/sounds/select.wav  a full-scale square wave (over the policy)
// The sample font (assets/fonts/sample-sans.ttf) is drawn by scripts/make-sample-font.py (fontTools).
import fs from 'node:fs';
import path from 'node:path';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const RATE = 48000;

function wav(samples) {
  const data = Buffer.alloc(samples.length * 2);
  samples.forEach((v, i) => data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(v * 32767))), i * 2));
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(1, 22); h.writeUInt32LE(RATE, 24); h.writeUInt32LE(RATE * 2, 28); h.writeUInt16LE(2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
/** A sine cue with a short attack and an exponential decay. */
const cue = (freq, seconds, amp) => Array.from({ length: Math.round(seconds * RATE) }, (_, i) => {
  const t = i / RATE, env = Math.min(1, t / 0.004) * Math.exp(-t / (seconds / 4));
  return amp * env * Math.sin(2 * Math.PI * freq * t);
});
const square = (freq, seconds, amp) => Array.from({ length: Math.round(seconds * RATE) }, (_, i) => (Math.sin(2 * Math.PI * freq * (i / RATE)) >= 0 ? amp : -amp));

const out = (rel, buf) => { const f = path.join(ROOT, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, buf); console.log(`${rel} (${buf.length} bytes)`); };
out('spec/samples/full/assets/sounds/select.wav', wav(cue(880, 0.12, 0.35)));
out('spec/samples/full/assets/sounds/navigate.wav', wav(cue(1320, 0.06, 0.25)));
out('spec/samples/hostile/loudness/assets/sounds/select.wav', wav(square(440, 0.5, 1)));
