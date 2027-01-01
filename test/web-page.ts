// SPDX-License-Identifier: MIT
// A page without a browser for the web receiver's tests: it remembers what stands on it, what is still held, and fails
// where a test wants it to. And packs to put on it, which a test may spoil.
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile, compiledBytes } from '../src/compile.ts';
import { packHash, sha256 } from '../src/hash.ts';
import { ROOT } from '../src/spec.ts';
import { MissingFile, type PackSource } from '../receivers/web/src/pack.ts';
import type { Page } from '../receivers/web/src/page.ts';

type Method = keyof Page;
export class FakePage implements Page {
  /** What stands on the page now, in order; each change of it is one entry of `history`. */
  shown: { text: string }[] = [];
  attributes: Record<string, string> = {};
  history: string[][] = [];
  sheets = new Set<{ text: string }>();
  fonts = new Map<object, string>();
  addresses = new Map<string, Uint8Array>();
  /** The media type that came with each address. */
  media: Record<string, string> = {};
  system = { reduced: false, media: [] as string[] };
  /** The conditions that the root element meets. */
  conditions: string[] = [];
  values: Record<string, string> = {};
  /** Throws at the nth next call of a method. */
  failAt: Partial<Record<Method, number>> = {};
  /** Runs at each call of a method, before it does anything. */
  on: Partial<Record<Method, () => void>> = {};
  watched: (() => void) | null = null;
  #n = 0;
  #call(m: Method) { this.on[m]?.(); if (this.failAt[m] !== undefined && --this.failAt[m]! <= 0) { delete this.failAt[m]; throw new Error(`the page fails at ${m}`); } }
  sheet(text: string) { this.#call('sheet'); const s = { text }; this.sheets.add(s); return s; }
  empty(s: object) { this.#call('empty'); (s as { text: string }).text = ''; this.sheets.delete(s as { text: string }); }
  async font(name: string) { this.#call('font'); await null; const f = {}; this.fonts.set(f, name); return f; }
  dropFont(f: object) { this.#call('dropFont'); this.fonts.delete(f); }
  address(bytes: Uint8Array, media: string) { this.#call('address'); const a = `blob:page/${++this.#n}`; this.addresses.set(a, bytes); this.media[a] = media; return a; }
  dropAddress(a: string) { this.#call('dropAddress'); this.addresses.delete(a); }
  show(sheets: object[], attributes: Record<string, string | null>) {
    this.#call('show');
    this.shown = sheets as { text: string }[];
    for (const [k, v] of Object.entries(attributes)) if (v === null) delete this.attributes[k]; else this.attributes[k] = v;
    this.history.push(this.texts());
  }
  shows({ condition, media }: { condition?: string; media?: string | string[] }) { return condition === undefined ? [media ?? []].flat().some((q) => this.system.media.includes(q)) : this.conditions.includes(condition); }
  reducedMotion() { return this.system.reduced; }
  value(name: string) { this.#call('value'); return this.values[name] ?? ''; }
  watch(_: string[], changed: () => void) { this.watched = changed; return () => { this.watched = null; }; }
  texts() { return this.shown.map((s) => s.text); }
  /** All of it, to compare before and after. */
  look() { return JSON.stringify([this.texts(), this.attributes, [...this.fonts.values()], [...this.addresses.keys()]]); }
}

export interface Built { doc: any; files: Map<string, Uint8Array>; source: MemorySource }
/** A source that says what was asked of it, and lets a test hold an answer back or change it. */
export class MemorySource implements PackSource {
  asked: string[] = [];
  compiled: Uint8Array;
  readonly files: Map<string, Uint8Array>;
  /** Waited for before a file (`compiled.json` included) is given. */
  hold: (path: string) => unknown = () => {};
  constructor(compiled: Uint8Array, files: Map<string, Uint8Array>) { this.compiled = compiled; this.files = files; }
  async document() { this.asked.push('compiled.json'); await this.hold('compiled.json'); return this.compiled; }
  async file(p: string) { this.asked.push(p); await this.hold(p); const b = this.files.get(p); if (!b) throw new MissingFile(p); return b; }
}
/** Hashes a changed document anew, as whoever makes a hostile pack would. */
export function sealed(doc: any, files: Map<string, Uint8Array>): Built {
  doc.hash = packHash(doc);
  return { doc, files, source: new MemorySource(compiledBytes(doc), files) };
}

const made = new Map<string, { doc: any; files: Map<string, Uint8Array> }>();
/** A pack of the repository, compiled; `sheets` are added as extension CSS, and `change` spoils it before it is sealed. */
export function built(rel = 'spec/samples/full', sheets: Record<string, string> = {}, change: (doc: any, files: Map<string, Uint8Array>) => void = () => {}): Built {
  if (!made.has(rel)) {
    const r = compile(directorySource(path.join(ROOT, rel)), { state: 'draft', trust: 'untrusted', audio: false });
    if (!r.ok) throw new Error(JSON.stringify(r.findings));
    made.set(rel, { doc: r.compiled, files: r.files });
  }
  const doc = structuredClone(made.get(rel)!.doc), files = new Map(made.get(rel)!.files);
  for (const [name, text] of Object.entries(sheets)) addFile(files, ((doc.extensions ??= {}).web ??= []), `extensions/web/${name}.css`, Buffer.from(text));
  change(doc, files);
  return sealed(doc, files);
}
export function addFile(files: Map<string, Uint8Array>, list: any[], file: string, bytes: Uint8Array, more: object = {}) {
  files.set(file, bytes);
  const was = list.findIndex((a) => a.path === file), entry = { path: file, hash: sha256(Buffer.from(bytes)), bytes: bytes.length, ...more };
  if (was < 0) list.push(entry); else list[was] = entry;
}
export const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
export const iceRom = () => readJson('spec/examples/app-profile.icerom.json');
