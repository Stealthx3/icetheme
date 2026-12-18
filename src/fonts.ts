// SPDX-License-Identifier: MIT
// Font conversion per receiver: the web receiver gets WOFF2; QML and Compose get TrueType or OpenType.
// WOFF2 is written with null transforms (tables as they are, Brotli-compressed), which every WOFF2
// decoder accepts; reading WOFF2 back works for null-transformed files only.
import zlib from 'node:zlib';

export type FontFormat = 'ttf' | 'otf' | 'woff2';
export interface ConvertedFont { format: FontFormat; bytes: Buffer }

// WOFF2 §5.1: tags with a one-byte index; anything else is written out (index 63).
const KNOWN_TAGS = ['cmap', 'head', 'hhea', 'hmtx', 'maxp', 'name', 'OS/2', 'post', 'cvt ', 'fpgm', 'glyf', 'loca', 'prep', 'CFF ', 'VORG', 'EBDT', 'EBLC', 'gasp', 'hdmx', 'kern', 'LTSH', 'PCLT', 'VDMX', 'vhea', 'vmtx', 'BASE', 'GDEF', 'GPOS', 'GSUB', 'EBSC', 'JSTF', 'MATH', 'CBDT', 'CBLC', 'COLR', 'CPAL', 'SVG ', 'sbix', 'acnt', 'avar', 'bdat', 'bloc', 'bsln', 'cvar', 'fdsc', 'feat', 'fmtx', 'fvar', 'gvar', 'hsty', 'just', 'lcar', 'mort', 'morx', 'opbd', 'prop', 'trak', 'Zapf', 'Silf', 'Glat', 'Gloc', 'Feat', 'Sill'];

interface Table { tag: string; data: Buffer }

export function readSfnt(buf: Buffer): { flavor: number; tables: Table[] } {
  if (buf.length < 12) throw new Error('font too short');
  const flavor = buf.readUInt32BE(0);
  if (flavor !== 0x00010000 && flavor !== 0x4f54544f /* OTTO */ && flavor !== 0x74727565 /* true */) throw new Error('not a TrueType or OpenType font');
  const n = buf.readUInt16BE(4);
  if (12 + n * 16 > buf.length) throw new Error('font table directory is truncated');
  const tables: Table[] = [];
  for (let i = 0; i < n; i++) {
    const o = 12 + i * 16, off = buf.readUInt32BE(o + 8), len = buf.readUInt32BE(o + 12);
    if (off + len > buf.length) throw new Error('font table outside the file');
    tables.push({ tag: buf.toString('latin1', o, o + 4), data: buf.subarray(off, off + len) });
  }
  return { flavor, tables };
}

const pad4 = (n: number) => (n + 3) & ~3;
function checksum(b: Buffer): number {
  let sum = 0;
  const p = Buffer.concat([b, Buffer.alloc(pad4(b.length) - b.length)]);
  for (let i = 0; i < p.length; i += 4) sum = (sum + p.readUInt32BE(i)) >>> 0;
  return sum;
}

/** Write an sfnt (TTF/OTF) from tables, with checksums and `head.checkSumAdjustment` recomputed. */
export function writeSfnt(flavor: number, tablesIn: Table[]): Buffer {
  const tables = [...tablesIn].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0)).map((t) => ({ ...t, data: Buffer.from(t.data) }));
  const head = tables.find((t) => t.tag === 'head');
  if (head && head.data.length >= 12) head.data.writeUInt32BE(0, 8);
  const n = tables.length, es = Math.floor(Math.log2(n)), sr = 2 ** es * 16;
  const hdr = Buffer.alloc(12 + n * 16);
  hdr.writeUInt32BE(flavor, 0); hdr.writeUInt16BE(n, 4); hdr.writeUInt16BE(sr, 6); hdr.writeUInt16BE(es, 8); hdr.writeUInt16BE(n * 16 - sr, 10);
  let off = hdr.length;
  const body: Buffer[] = [];
  tables.forEach((t, i) => {
    const o = 12 + i * 16;
    hdr.write(t.tag, o, 4, 'latin1'); hdr.writeUInt32BE(checksum(t.data), o + 4); hdr.writeUInt32BE(off, o + 8); hdr.writeUInt32BE(t.data.length, o + 12);
    body.push(t.data, Buffer.alloc(pad4(t.data.length) - t.data.length));
    off += pad4(t.data.length);
  });
  const out = Buffer.concat([hdr, ...body]);
  if (head && head.data.length >= 12) {
    const at = out.readUInt32BE(12 + tables.indexOf(head) * 16 + 8);
    out.writeUInt32BE((0xb1b0afba - checksum(out)) >>> 0, at + 8);
  }
  return out;
}

function base128(n: number): Buffer {
  const bytes = [n & 0x7f];
  for (n = Math.floor(n / 128); n > 0; n = Math.floor(n / 128)) bytes.unshift((n & 0x7f) | 0x80);
  return Buffer.from(bytes);
}
function readBase128(buf: Buffer, at: { o: number }): number {
  let v = 0;
  for (let i = 0; i < 5; i++) {
    const b = buf[at.o++];
    if (i === 0 && b === 0x80) throw new Error('WOFF2: leading zero in UIntBase128');
    v = v * 128 + (b & 0x7f);
    if (!(b & 0x80)) return v;
  }
  throw new Error('WOFF2: UIntBase128 too long');
}

/** TTF/OTF → WOFF2 with null transforms. */
export function toWoff2(sfnt: Buffer): Buffer {
  const { flavor, tables: unsorted } = readSfnt(sfnt);
  const tables = [...unsorted].sort((a, b) => (a.tag < b.tag ? -1 : a.tag > b.tag ? 1 : 0));
  const dir: Buffer[] = [];
  for (const t of tables) {
    const idx = KNOWN_TAGS.indexOf(t.tag);
    const nullTransform = t.tag === 'glyf' || t.tag === 'loca' ? 3 : 0;
    const flags = ((nullTransform << 6) | (idx >= 0 ? idx : 63)) & 0xff;
    dir.push(Buffer.from([flags]));
    if (idx < 0) dir.push(Buffer.from(t.tag, 'latin1'));
    dir.push(base128(t.data.length));
  }
  const directory = Buffer.concat(dir);
  const stream = Buffer.concat(tables.map((t) => t.data));
  const compressed = zlib.brotliCompressSync(stream, { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_FONT, [zlib.constants.BROTLI_PARAM_SIZE_HINT]: stream.length } });
  const totalSfntSize = 12 + 16 * tables.length + tables.reduce((s, t) => s + pad4(t.data.length), 0);
  const unpadded = 48 + directory.length + compressed.length;
  const length = pad4(unpadded);
  const header = Buffer.alloc(48);
  header.write('wOF2', 0, 'latin1');
  header.writeUInt32BE(flavor === 0x74727565 ? 0x00010000 : flavor, 4);
  header.writeUInt32BE(length, 8);
  header.writeUInt16BE(tables.length, 12);
  header.writeUInt32BE(totalSfntSize, 16);
  header.writeUInt32BE(compressed.length, 20);
  header.writeUInt16BE(1, 24); // majorVersion: the font's own version is not known here
  return Buffer.concat([header, directory, compressed, Buffer.alloc(length - unpadded)]);
}

/** WOFF2 → TTF/OTF; null when the file uses glyf/loca transforms (which this reader does not rebuild). */
export function fromWoff2(buf: Buffer): Buffer | null {
  if (buf.length < 48 || buf.toString('latin1', 0, 4) !== 'wOF2') throw new Error('not a WOFF2 file');
  const flavor = buf.readUInt32BE(4), n = buf.readUInt16BE(12), compLen = buf.readUInt32BE(20);
  if (flavor === 0x74746366 /* ttcf */) return null;
  const at = { o: 48 };
  const entries: { tag: string; length: number }[] = [];
  for (let i = 0; i < n; i++) {
    const flags = buf[at.o++], idx = flags & 0x3f, version = flags >> 6;
    const tag = idx === 63 ? buf.toString('latin1', at.o, (at.o += 4)) : KNOWN_TAGS[idx];
    const origLength = readBase128(buf, at);
    const transformed = tag === 'glyf' || tag === 'loca' ? version !== 3 : version !== 0;
    if (transformed) return null;
    entries.push({ tag, length: origLength });
  }
  const stream = zlib.brotliDecompressSync(buf.subarray(at.o, at.o + compLen), { maxOutputLength: 64 * 1024 * 1024 });
  let o = 0;
  const tables = entries.map((e) => { const data = stream.subarray(o, o + e.length); o += e.length; return { tag: e.tag, data }; });
  if (o !== stream.length) throw new Error('WOFF2: table lengths do not match the data');
  return writeSfnt(flavor, tables);
}

/** The font file a receiver gets, or null when this compiler cannot make one (the fit report says so). */
export function convertFont(src: Buffer, format: FontFormat, receiver: 'web' | 'qml' | 'compose'): ConvertedFont | null {
  if (receiver === 'web') return format === 'woff2' ? { format, bytes: src } : { format: 'woff2', bytes: toWoff2(src) };
  if (format !== 'woff2') return { format, bytes: src };
  const sfnt = fromWoff2(src);
  if (!sfnt) return null;
  return { format: sfnt.readUInt32BE(0) === 0x4f54544f ? 'otf' : 'ttf', bytes: sfnt };
}
