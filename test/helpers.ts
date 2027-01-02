// SPDX-License-Identifier: MIT
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import zlib from 'node:zlib';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { loadModel } from '../src/model.ts';
import { check } from '../src/check/index.ts';
import { compile } from '../src/compile.ts';

export const samples = path.join(ROOT, 'spec/samples');

/**
 * Asserts that the work grows with the size of the input and not with its square: `by` times the input may cost at
 * most halfway between `by` and its square, in ratio: 8 for 4 times, 23 for 8 times, 64 for 16 times. The further apart,
 * the less a busy machine matters, so a shape that is still read in full at 16 times takes that. It counts processor time and takes the best of three, so a
 * busy or slow machine changes both sides alike. A short run is repeated until it takes 5 ms, since shorter ones measure
 * badly and would let a quadratic scan through. `size` is the smaller input. `run` returns what the check said, so an
 * input that was refused unread, which measures nothing, fails here. `clock` gives milliseconds, in place of the processor's time.
 */
const spent = () => { const { user, system } = process.cpuUsage(); return (user + system) / 1000; };
export function growsLinearly(what: string, size: number, run: (n: number) => unknown, by = 4, rounds = 8, clock = spent) {
  const most = by ** 1.5;
  const once = (n: number, times: number) => { const from = clock(); for (let i = 0; i < times; i++) run(n); return clock() - from; };
  const cost = (n: number, times: number) => Math.min(...[1, 2, 3].map(() => once(n, times)));
  for (const n of [size, by * size]) assert.doesNotMatch(JSON.stringify(run(n) ?? ''), by > 4 ? /not read further|rules, more than|angles in keyframes/ : /not read further/, `${what}: ${n} is over the limit, so nothing was read`);
  let times = 1;
  while (cost(size, times) < 5) times *= 2; // the fastest of three, since the first runs are slow until the engine has compiled them
  let one = Infinity, many = Infinity;
  // On a busy machine either run can look slow, so the fastest of each counts: a clearly good result ends it at once, one
  // that is only just good is looked at twice more, and one that isn't good eight times. A quadratic scan stays slow.
  for (let round = 0; round < rounds && !(many < (round < 2 ? by * 1.5 : most) * one + 10); round++) { many = Math.min(many, cost(by * size, times)); one = Math.min(one, cost(size, times)); } // the small one after the large, when the engine has compiled what both run: else a slow first look at it lets a quadratic scan through
  assert.ok(many < most * one + 10, `${what}: ${one.toFixed(1)} ms for ${size}, but ${many.toFixed(1)} ms for ${by * size}${times > 1 ? `, ${times} times each` : ''}`); // 10 ms, for what else the process does
}

const crcTable = Array.from({ length: 256 }, (_, n) => { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; return c >>> 0; });
const crc32 = (b: Buffer) => { let c = 0xffffffff; for (const x of b) c = crcTable[(c ^ x) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };

export interface ZipEntry { name: string; data: Buffer; deflate?: boolean; symlink?: boolean }
/** A minimal zip writer for tests (stored or deflated entries, optional symlink mode bits). */
export function zip(entries: ZipEntry[]): Buffer {
  const locals: Buffer[] = [], centrals: Buffer[] = [];
  let offset = 0;
  for (const e of entries) {
    const name = Buffer.from(e.name, 'utf8');
    const body = e.deflate ? zlib.deflateRawSync(e.data) : e.data;
    const lh = Buffer.alloc(30);
    lh.writeUInt32LE(0x04034b50, 0); lh.writeUInt16LE(20, 4); lh.writeUInt16LE(e.deflate ? 8 : 0, 8);
    lh.writeUInt32LE(crc32(e.data), 14); lh.writeUInt32LE(body.length, 18); lh.writeUInt32LE(e.data.length, 22); lh.writeUInt16LE(name.length, 26);
    const ch = Buffer.alloc(46);
    ch.writeUInt32LE(0x02014b50, 0); ch.writeUInt16LE((3 << 8) | 20, 4); ch.writeUInt16LE(20, 6); ch.writeUInt16LE(e.deflate ? 8 : 0, 10);
    ch.writeUInt32LE(crc32(e.data), 16); ch.writeUInt32LE(body.length, 20); ch.writeUInt32LE(e.data.length, 24); ch.writeUInt16LE(name.length, 28);
    ch.writeUInt32LE(((e.symlink ? 0o120777 : 0o100644) << 16) >>> 0, 38); ch.writeUInt32LE(offset, 42);
    locals.push(lh, name, body); centrals.push(ch, name);
    offset += 30 + name.length + body.length;
  }
  const cd = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0); end.writeUInt16LE(entries.length, 8); end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(cd.length, 12); end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, cd, end]);
}

/** PCM WAV (16-bit) from per-channel float samples. */
export function wav(channels: Float64Array[], rate: number): Buffer {
  const n = channels[0].length, nch = channels.length, data = Buffer.alloc(n * nch * 2);
  for (let i = 0; i < n; i++) for (let c = 0; c < nch; c++) data.writeInt16LE(Math.max(-32768, Math.min(32767, Math.round(channels[c][i] * 32767))), (i * nch + c) * 2);
  const h = Buffer.alloc(44);
  h.write('RIFF', 0); h.writeUInt32LE(36 + data.length, 4); h.write('WAVE', 8); h.write('fmt ', 12); h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20); h.writeUInt16LE(nch, 22); h.writeUInt32LE(rate, 24); h.writeUInt32LE(rate * nch * 2, 28); h.writeUInt16LE(nch * 2, 32); h.writeUInt16LE(16, 34);
  h.write('data', 36); h.writeUInt32LE(data.length, 40);
  return Buffer.concat([h, data]);
}
export const sine = (freq: number, amp: number, seconds: number, rate: number) => Float64Array.from({ length: Math.round(seconds * rate) }, (_, i) => amp * Math.sin((2 * Math.PI * freq * i) / rate));

/** A copy of the full sample (or `from`, a pack's folder) with its manifest, files and base tokens changed. */
export function sample(change: (manifest: any) => void, files: Record<string, string | Buffer> = {}, tokens?: (t: any) => void, from = 'spec/samples/full') {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-h1-'));
  fs.cpSync(path.join(ROOT, from), dir, { recursive: true });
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

/** How often a drawing's text is taken up while this runs, as each parse does. The reader drops a byte-order mark first, once for each text; so does the one of style sheets, which doesn't count. */
export async function parses(run: () => unknown): Promise<number> {
  const own = String.prototype.replace; let n = 0;
  String.prototype.replace = function (this: string, ...given: any[]) { if (given[0] instanceof RegExp && given[0].source === '^\\ufeff' && /^\s*<svg/.test(this)) n++; return (own as any).apply(this, given); } as typeof own;
  try { await run(); } finally { String.prototype.replace = own; }
  return n;
}
