// SPDX-License-Identifier: MIT
// Just enough PNG for screenshots: 8-bit RGB or RGBA, not interlaced, which is all Chromium writes. No dependencies.
import zlib from 'node:zlib';

const SIGNATURE = Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** A PNG file as { width, height, data }, data being RGBA. */
export function readPng(buf) {
  if (!buf.subarray(0, 8).equals(SIGNATURE)) throw new Error('not a PNG');
  let at = 8, head = null; const idat = [];
  while (at < buf.length) {
    const n = buf.readUInt32BE(at), type = buf.toString('latin1', at + 4, at + 8), body = buf.subarray(at + 8, at + 8 + n);
    if (type === 'IHDR') head = { width: body.readUInt32BE(0), height: body.readUInt32BE(4), depth: body[8], colour: body[9], interlace: body[12] };
    if (type === 'IDAT') idat.push(body);
    at += 12 + n;
  }
  const bpp = { 2: 3, 6: 4 }[head?.colour];
  if (!bpp || head.depth !== 8 || head.interlace) throw new Error('only 8-bit RGB or RGBA PNGs without interlacing');
  const { width, height } = head, row = width * bpp, raw = zlib.inflateSync(Buffer.concat(idat)), px = Buffer.alloc(row * height);
  if (raw.length !== (row + 1) * height) throw new Error('truncated PNG');
  for (let y = 0; y < height; y++) {
    const filter = raw[y * (row + 1)];
    for (let i = 0; i < row; i++) {
      const o = y * row + i, a = i >= bpp ? px[o - bpp] : 0, b = y ? px[o - row] : 0, c = y && i >= bpp ? px[o - row - bpp] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      px[o] = raw[y * (row + 1) + 1 + i] + [0, a, b, (a + b) >> 1, pa <= pb && pa <= pc ? a : pb <= pc ? b : c][filter];
    }
  }
  const data = Buffer.alloc(width * height * 4, 255);
  for (let i = 0; i < width * height; i++) px.copy(data, i * 4, i * bpp, i * bpp + bpp);
  return { width, height, data };
}

const chunk = (type, body) => {
  const out = Buffer.alloc(12 + body.length);
  out.writeUInt32BE(body.length, 0); out.write(type, 4, 'latin1'); body.copy(out, 8);
  out.writeUInt32BE(zlib.crc32(out.subarray(4, 8 + body.length)), 8 + body.length);
  return out;
};

export function writePng({ width, height, data }) {
  const head = Buffer.alloc(13); head.writeUInt32BE(width, 0); head.writeUInt32BE(height, 4); head.set([8, 6, 0, 0, 0], 8);
  const raw = Buffer.alloc((width * 4 + 1) * height);
  for (let y = 0; y < height; y++) data.copy(raw, y * (width * 4 + 1) + 1, y * width * 4, (y + 1) * width * 4);
  return Buffer.concat([SIGNATURE, chunk('IHDR', head), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}

/** The pixels in which any channel differs by more than `tolerance`: how many, their share, the box around them, and the largest step seen anywhere. */
export function diffPixels(a, b, tolerance) {
  if (a.width !== b.width || a.height !== b.height) return { count: Infinity, share: 1, box: null, largest: 255, size: `${a.width}x${a.height} and ${b.width}x${b.height}` };
  let count = 0, largest = 0, x0 = a.width, y0 = a.height, x1 = -1, y1 = -1;
  for (let i = 0; i < a.data.length; i += 4) {
    let d = 0;
    for (let c = 0; c < 4; c++) d = Math.max(d, Math.abs(a.data[i + c] - b.data[i + c]));
    largest = Math.max(largest, d);
    if (d <= tolerance) continue;
    const p = i / 4, x = p % a.width, y = (p - x) / a.width;
    count++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y);
  }
  return { count, share: count / (a.width * a.height), box: count ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : null, largest };
}

/** App, pack, and where they differ (red on a pale copy), side by side. */
export function sheet(a, b, tolerance) {
  const w = a.width, gap = 16, out = { width: w * 3 + gap * 2, height: a.height, data: Buffer.alloc((w * 3 + gap * 2) * a.height * 4, 255) };
  const mark = Buffer.alloc(a.data.length, 255);
  for (let i = 0; i < a.data.length; i += 4) {
    const differs = [0, 1, 2, 3].some((c) => Math.abs(a.data[i + c] - b.data[i + c]) > tolerance), grey = 200 + ((a.data[i] + a.data[i + 1] + a.data[i + 2]) / 3) * 0.2;
    mark.set(differs ? [220, 0, 0] : [grey, grey, grey], i);
  }
  [a.data, b.data, mark].forEach((d, k) => { for (let y = 0; y < a.height; y++) d.copy(out.data, (y * out.width + k * (w + gap)) * 4, y * w * 4, (y + 1) * w * 4); });
  return out;
}
