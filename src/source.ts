// SPDX-License-Identifier: MIT
// A pack's files, read from a directory (or, see archive.ts, from a `.icetheme` zip).
// Nothing is followed outside the pack: symlinks are listed, never read.
import fs from 'node:fs';
import path from 'node:path';
import { policy } from './spec.ts';

export interface PackFile {
  rel: string;          // pack-relative path with `/` separators
  bytes: number;        // uncompressed size
  compressed?: number;  // archive entries only
  symlink: boolean;
}

export interface PackSource {
  kind: 'directory' | 'archive';
  label: string;
  archiveBytes?: number;
  files: PackFile[];
  /** Structural problems found while opening (archive rule). */
  problems?: string[];
  has(rel: string): boolean;
  read(rel: string): Buffer;
}

/** The policy's cap for one file, by type; files of other types are capped at the archive's unpacked limit. */
export function fileCap(rel: string): number {
  const ext = path.posix.extname(rel).slice(1).toLowerCase(), A = policy.archive;
  const kind = ['png', 'webp', 'jpg', 'jpeg', 'svg'].includes(ext) ? 'image' : ['ogg', 'opus', 'mp3', 'wav'].includes(ext) ? 'audio'
    : ['woff2', 'ttf', 'otf'].includes(ext) ? 'font' : ext === 'css' ? 'css' : ext === 'json' ? 'json' : null;
  return kind ? A.maxFileBytes[kind] : A.maxUncompressedBytes;
}
/** Why a file must not be read (over its cap, or a likely bomb), or null. The archive rule reports the same limits. */
export function readRefusal(f: PackFile): string | null {
  if (f.bytes > fileCap(f.rel)) return `${f.rel} is over its size limit; not read`;
  if (f.compressed !== undefined && f.compressed > 0 && f.bytes / f.compressed > policy.archive.maxCompressionRatio) return `${f.rel} is compressed beyond the policy's ratio; not read`;
  if (f.compressed === 0 && f.bytes > 0) return `${f.rel} claims data from nothing; not read`;
  return null;
}

const IGNORED = new Set(['expect.json']); // conformance metadata beside the samples, not part of a pack

export function directorySource(dir: string): PackSource {
  const files: PackFile[] = [];
  const walk = (abs: string, rel: string) => {
    for (const name of fs.readdirSync(abs).sort()) {
      const p = path.join(abs, name), r = rel ? `${rel}/${name}` : name, st = fs.lstatSync(p);
      if (st.isDirectory()) walk(p, r);
      else if (!(rel === '' && IGNORED.has(name))) files.push({ rel: r, bytes: st.size, symlink: st.isSymbolicLink() });
    }
  };
  walk(dir, '');
  const byRel = new Map(files.map((f) => [f.rel, f]));
  return {
    kind: 'directory', label: dir, files,
    has: (rel) => { const f = byRel.get(rel); return !!f && !f.symlink; },
    read: (rel) => {
      const f = byRel.get(rel);
      if (!f || f.symlink) throw new Error(`${rel} is not a file of the pack`);
      const why = readRefusal(f);
      if (why) throw new Error(why);
      return fs.readFileSync(path.join(dir, ...rel.split('/')));
    },
  };
}

/** A pack held in memory (path → bytes), for tests and the web app. */
export function memorySource(entries: Record<string, string | Buffer>, label = 'memory'): PackSource {
  const map = new Map(Object.entries(entries).map(([k, v]) => [k, Buffer.isBuffer(v) ? v : Buffer.from(v)]));
  return {
    kind: 'directory', label,
    files: [...map].map(([rel, b]) => ({ rel, bytes: b.length, symlink: false })),
    has: (rel) => map.has(rel),
    read: (rel) => {
      const b = map.get(rel);
      if (!b) throw new Error(`${rel} is not a file of the pack`);
      const why = readRefusal({ rel, bytes: b.length, symlink: false });
      if (why) throw new Error(why);
      return b;
    },
  };
}
