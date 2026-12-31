// SPDX-License-Identifier: MIT
// Loudness measurement for the `loudness` rule: ITU-R BS.1770-4 / EBU R 128.
// WAV (PCM 8/16/24/32-bit, IEEE float 32/64) is decoded and measured here; compressed formats
// (Ogg, Opus, MP3) are measured through ffmpeg's ebur128 filter when ffmpeg is installed.
import { spawnSync } from 'node:child_process';

export interface Pcm { sampleRate: number; channels: Float64Array[] }
export interface Loudness { integratedLufs: number; truePeakDbtp: number; seconds: number; method: 'native' | 'ffmpeg' }

/**
 * Whether a file starts as the audio format its extension says (R7). Players look at the content, not the name: a
 * playlist saved as `.ogg` could send one to an address outside the pack.
 */
export function isAudio(ext: string, buf: Uint8Array): boolean {
  const at = (from: number, s: string) => [...s].every((ch, i) => buf[from + i] === ch.charCodeAt(0));
  switch (ext.toLowerCase()) {
    case 'ogg': case 'opus': return at(0, 'OggS');
    case 'wav': return at(0, 'RIFF') && at(8, 'WAVE');
    case 'mp3': return isLayer3(buf, afterId3(buf));
    default: return false;
  }
}

/** Where the audio of an MP3 starts: past an ID3v2 tag (10 bytes and its syncsafe size, 10 more with a footer) and zero padding; -1 for a broken tag. */
function afterId3(buf: Uint8Array): number {
  if (buf[0] !== 0x49 || buf[1] !== 0x44 || buf[2] !== 0x33) return 0;
  const size = buf.subarray(6, 10);
  if (size.length < 4 || size.some((b) => b > 0x7f)) return -1;
  let at = 10 + size.reduce((n, b) => n * 128 + b, 0) + (buf[5] & 0x10 ? 10 : 0);
  while (buf[at] === 0) at++;
  return at;
}
/** An MPEG audio frame header: 11 sync bits, a known version, Layer III (UTF-16 text starts FF FE, which would read as Layer I), and no reserved bit rate or sample rate. */
const isLayer3 = (buf: Uint8Array, at: number) => at >= 0 && at + 4 <= buf.length && buf[at] === 0xff && (buf[at + 1] & 0xe0) === 0xe0 && (buf[at + 1] & 0x18) !== 0x08 && (buf[at + 1] & 0x06) === 0x02 && (buf[at + 2] & 0xf0) !== 0xf0 && (buf[at + 2] & 0x0c) !== 0x0c;

export function parseWav(buf: Buffer): Pcm {
  if (buf.length < 12 || buf.toString('ascii', 0, 4) !== 'RIFF' || buf.toString('ascii', 8, 12) !== 'WAVE') throw new Error('not a RIFF/WAVE file');
  let fmt: { format: number; channels: number; rate: number; bits: number } | null = null;
  let data: Buffer | null = null;
  for (let off = 12; off + 8 <= buf.length;) {
    const id = buf.toString('ascii', off, off + 4), size = buf.readUInt32LE(off + 4), body = buf.subarray(off + 8, Math.min(buf.length, off + 8 + size));
    if (id === 'fmt ') {
      let format = body.readUInt16LE(0);
      if (format === 0xfffe && body.length >= 26) format = body.readUInt16LE(24); // WAVE_FORMAT_EXTENSIBLE: sub-format GUID's first two bytes
      fmt = { format, channels: body.readUInt16LE(2), rate: body.readUInt32LE(4), bits: body.readUInt16LE(14) };
    } else if (id === 'data') data = body;
    off += 8 + size + (size & 1);
  }
  if (!fmt || !data) throw new Error('WAV without fmt or data chunk');
  const { format, channels: nch, rate, bits } = fmt;
  if (nch < 1 || nch > 8 || rate < 8000 || rate > 384000) throw new Error(`unsupported WAV: ${nch} channels at ${rate} Hz`);
  const bytes = bits / 8, frames = Math.floor(data.length / (bytes * nch));
  const read: (o: number) => number =
    format === 1 && bits === 8 ? (o) => (data!.readUInt8(o) - 128) / 128
    : format === 1 && bits === 16 ? (o) => data!.readInt16LE(o) / 32768
    : format === 1 && bits === 24 ? (o) => data!.readIntLE(o, 3) / 8388608
    : format === 1 && bits === 32 ? (o) => data!.readInt32LE(o) / 2147483648
    : format === 3 && bits === 32 ? (o) => data!.readFloatLE(o)
    : format === 3 && bits === 64 ? (o) => data!.readDoubleLE(o)
    : (() => { throw new Error(`unsupported WAV sample format ${format}/${bits}-bit`); })();
  const channels = Array.from({ length: nch }, () => new Float64Array(frames));
  for (let i = 0; i < frames; i++) for (let c = 0; c < nch; c++) channels[c][i] = read((i * nch + c) * bytes);
  return { sampleRate: rate, channels };
}

/** The two K-weighting biquads (high shelf, then high pass) for a sample rate, as libebur128 derives them. */
function kWeighting(fs: number): [number[], number[]][] {
  let f0 = 1681.974450955533, G = 3.999843853973347, Q = 0.7071752369554196;
  let K = Math.tan((Math.PI * f0) / fs);
  const Vh = 10 ** (G / 20), Vb = Vh ** 0.4996667741545416;
  let a0 = 1 + K / Q + K * K;
  const shelf: [number[], number[]] = [
    [(Vh + (Vb * K) / Q + K * K) / a0, (2 * (K * K - Vh)) / a0, (Vh - (Vb * K) / Q + K * K) / a0],
    [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0],
  ];
  f0 = 38.13547087602444; Q = 0.5003270373238773;
  K = Math.tan((Math.PI * f0) / fs);
  a0 = 1 + K / Q + K * K;
  const highpass: [number[], number[]] = [[1, -2, 1], [1, (2 * (K * K - 1)) / a0, (1 - K / Q + K * K) / a0]];
  return [shelf, highpass];
}

function biquad(x: Float64Array, [b, a]: [number[], number[]]): Float64Array {
  const y = new Float64Array(x.length);
  let x1 = 0, x2 = 0, y1 = 0, y2 = 0;
  for (let i = 0; i < x.length; i++) {
    const v = b[0] * x[i] + b[1] * x1 + b[2] * x2 - a[1] * y1 - a[2] * y2;
    x2 = x1; x1 = x[i]; y2 = y1; y1 = v; y[i] = v;
  }
  return y;
}

/** True peak: the largest absolute sample after 4× oversampling with a windowed-sinc interpolator (BS.1770-4 Annex 2). */
function truePeak(x: Float64Array): number {
  const taps = 12, os = 4;
  const h: number[][] = [];
  for (let p = 0; p < os; p++) {
    const row: number[] = [];
    for (let k = -taps; k < taps; k++) {
      const t = k + p / os;
      const sinc = t === 0 ? 1 : Math.sin(Math.PI * t) / (Math.PI * t);
      const w = 0.5 + 0.5 * Math.cos((Math.PI * t) / (taps + 1)); // Hann window over the support
      row.push(sinc * w);
    }
    h.push(row);
  }
  let peak = 0;
  for (let i = 0; i < x.length; i++) {
    peak = Math.max(peak, Math.abs(x[i]));
    for (let p = 1; p < os; p++) {
      let acc = 0;
      for (let k = -taps; k < taps; k++) { const j = i + k; if (j >= 0 && j < x.length) acc += x[j] * h[p][k + taps]; }
      peak = Math.max(peak, Math.abs(acc));
    }
  }
  return peak;
}

/** Integrated loudness (gated, 400 ms blocks with 75 % overlap) and true peak of PCM audio. */
export function measurePcm(pcm: Pcm): Loudness {
  const fs = pcm.sampleRate, n = pcm.channels[0].length, seconds = n / fs;
  const [shelf, hp] = kWeighting(fs);
  // BS.1770 channel weights in WAV order: L, R, C at 1, LFE not counted, surrounds at 1.41
  // (quad is L R Ls Rs; 5.0 is L R C Ls Rs; 5.1 and 7.1 have the LFE fourth).
  const n_ = pcm.channels.length;
  const weights = n_ <= 3 ? Array(n_).fill(1) : n_ === 4 ? [1, 1, 1.41, 1.41] : n_ === 5 ? [1, 1, 1, 1.41, 1.41]
    : [1, 1, 1, 0, ...Array(n_ - 4).fill(1.41)];
  const used = pcm.channels.map((c, i) => [c, weights[i]] as const).filter(([, w]) => w > 0);
  const weighted = used.map(([c]) => biquad(biquad(c, shelf), hp));
  const weight = (c: number) => used[c][1];
  const block = Math.round(0.4 * fs), step = Math.round(0.1 * fs);
  const blockPower = (start: number, len: number) => weighted.reduce((sum, ch, c) => {
    let s = 0; for (let i = start; i < start + len; i++) s += ch[i] * ch[i];
    return sum + weight(c) * (s / len);
  }, 0);
  const powers: number[] = [];
  if (n < block) powers.push(blockPower(0, n)); // shorter than one block: the whole clip is the block
  else for (let start = 0; start + block <= n; start += step) powers.push(blockPower(start, block));
  const lufs = (p: number) => -0.691 + 10 * Math.log10(p);
  const absGated = powers.filter((p) => lufs(p) > -70);
  let integrated = -Infinity;
  if (absGated.length) {
    const rel = lufs(absGated.reduce((a, b) => a + b, 0) / absGated.length) - 10;
    const relGated = absGated.filter((p) => lufs(p) > rel);
    if (relGated.length) integrated = lufs(relGated.reduce((a, b) => a + b, 0) / relGated.length);
  }
  const peak = Math.max(...pcm.channels.map(truePeak));
  return { integratedLufs: integrated, truePeakDbtp: peak > 0 ? 20 * Math.log10(peak) : -Infinity, seconds, method: 'native' };
}

/** Measure a compressed file through ffmpeg's ebur128 filter; null when ffmpeg is not installed. */
export function measureWithFfmpeg(file: string): Loudness | null {
  const r = spawnSync('ffmpeg', ['-hide_banner', '-nostats', '-i', file, '-filter_complex', 'ebur128=peak=true', '-f', 'null', '-'], { encoding: 'utf8', timeout: 60000 });
  if (r.error) return null;
  const log = r.stderr ?? '';
  const i = /Integrated loudness:\s*\n\s*I:\s*(-?[\d.]+|-inf)\s*LUFS/i.exec(log);
  const tp = /True peak:\s*\n\s*Peak:\s*(-?[\d.]+|-inf)\s*dBFS/i.exec(log);
  const d = /Duration:\s*(\d+):(\d+):([\d.]+)/.exec(log);
  if (!i || !tp) throw new Error('ffmpeg could not measure the file');
  const num = (s: string) => (s === '-inf' ? -Infinity : Number(s));
  return { integratedLufs: num(i[1]), truePeakDbtp: num(tp[1]), seconds: d ? Number(d[1]) * 3600 + Number(d[2]) * 60 + Number(d[3]) : 0, method: 'ffmpeg' };
}
