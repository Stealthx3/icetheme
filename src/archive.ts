// SPDX-License-Identifier: MIT
// `.icetheme` archives: zip files read entirely in memory, within the policy's archive limits.
// Entries are listed from the central directory; each is inflated only when read, with its output
// capped at its declared size, so a zip bomb cannot grow past what the archive rule already refused.
import fs from 'node:fs';
import zlib from 'node:zlib';
import { directorySource, readRefusal, type PackFile, type PackSource } from './source.ts';
import { policy } from './spec.ts';

interface Entry extends PackFile { method: number; offset: number; encrypted: boolean }

export function archiveSource(buf: Buffer, label: string): PackSource {
  const problems: string[] = [];
  const entries: Entry[] = [];
  // End of central directory: the last 22+ bytes, with up to 64 KiB of comment.
  let eocd = -1;
  for (let i = buf.length - 22; i >= Math.max(0, buf.length - 22 - 65535); i--) if (buf.readUInt32LE(i) === 0x06054b50) { eocd = i; break; }
  if (eocd < 0) problems.push('not a zip archive (no end of central directory)');
  else {
    const count = buf.readUInt16LE(eocd + 10), cdOffset = buf.readUInt32LE(eocd + 16);
    if (count === 0xffff || cdOffset === 0xffffffff) problems.push('zip64 archives are not accepted');
    if (cdOffset > eocd) problems.push('central directory is outside the archive');
    let o = cdOffset;
    for (let i = 0; i < count && problems.length === 0; i++) {
      if (o + 46 > buf.length || buf.readUInt32LE(o) !== 0x02014b50) { problems.push('central directory is damaged'); break; }
      const flags = buf.readUInt16LE(o + 8), method = buf.readUInt16LE(o + 10);
      const compressed = buf.readUInt32LE(o + 20), bytes = buf.readUInt32LE(o + 24);
      const nameLen = buf.readUInt16LE(o + 28), extraLen = buf.readUInt16LE(o + 30), commentLen = buf.readUInt16LE(o + 32);
      const madeBy = buf.readUInt16LE(o + 4) >> 8, external = buf.readUInt32LE(o + 38), offset = buf.readUInt32LE(o + 42);
      const name = buf.toString('utf8', o + 46, o + 46 + nameLen);
      o += 46 + nameLen + extraLen + commentLen;
      if (name.endsWith('/')) continue; // folder entry
      const symlink = madeBy === 3 && ((external >>> 16) & 0o170000) === 0o120000;
      if (compressed === 0xffffffff || bytes === 0xffffffff) { problems.push(`${name}: zip64 entries are not accepted`); continue; }
      entries.push({ rel: name, bytes, compressed, symlink, method, offset, encrypted: (flags & 1) === 1 });
    }
  }
  for (const e of entries) {
    if (e.encrypted) problems.push(`${e.rel}: encrypted entries are not accepted`);
    if (e.method !== 0 && e.method !== 8) problems.push(`${e.rel}: compression method ${e.method} is not accepted (stored or deflate only)`);
  }
  const seen = new Set<string>();
  for (const e of entries) { if (seen.has(e.rel)) problems.push(`${e.rel}: the archive holds this name twice`); seen.add(e.rel); }
  const total = entries.reduce((n, e) => n + e.bytes, 0);
  const byRel = new Map<string, Entry>();
  for (const e of entries) if (!byRel.has(e.rel)) byRel.set(e.rel, e); // the first entry, as most unzip tools take
  const read = (rel: string): Buffer => {
    const e = byRel.get(rel);
    if (!e || e.symlink || e.encrypted) throw new Error(`${rel} is not a file of the pack`);
    const why = readRefusal(e) ?? (total > policy.archive.maxUncompressedBytes ? 'the archive unpacks beyond its limit; nothing is read' : null);
    if (why) throw new Error(why);
    if (e.offset + 30 > buf.length) throw new Error(`${rel}: local header is outside the archive`);
    if (buf.readUInt32LE(e.offset) !== 0x04034b50) throw new Error(`${rel}: local header is damaged`);
    const start = e.offset + 30 + buf.readUInt16LE(e.offset + 26) + buf.readUInt16LE(e.offset + 28);
    const data = buf.subarray(start, start + (e.compressed ?? 0));
    let out: Buffer;
    try { out = e.method === 0 ? Buffer.from(data) : zlib.inflateRawSync(data, { maxOutputLength: Math.max(1, e.bytes) }); }
    catch (err) { throw new Error(`${rel}: cannot be inflated (${(err as Error).message})`); }
    if (out.length !== e.bytes) throw new Error(`${rel}: size does not match the archive's directory`);
    return out;
  };
  return {
    kind: 'archive', label, archiveBytes: buf.length, files: entries, problems,
    has: (rel) => { const e = byRel.get(rel); return !!e && !e.symlink && !e.encrypted && (e.method === 0 || e.method === 8); },
    read,
  };
}

/** A pack folder, or a `.icetheme` (zip) archive. */
export function openSource(p: string): PackSource {
  const st = fs.statSync(p);
  if (st.isDirectory()) return directorySource(p);
  if (st.size > policy.archive.maxBytes * 2) throw new Error(`${p} is far larger than the archive limit`);
  return archiveSource(fs.readFileSync(p), p);
}
