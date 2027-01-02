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
import type { Frame, Timing } from '../receivers/web/src/animations.ts';
import type { Page } from '../receivers/web/src/page.ts';
import type { Early } from '../receivers/web/src/start.ts';
import type { Broken, Change } from '../receivers/web/src/reserved.ts';

type Method = Exclude<keyof Page, 'scopes' | 'later' | 'now'>;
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
  // what R8 asks of a page
  scopes = true;
  /** The elements of the page that carry a command, and the root selectors that take in all of it. */
  commands = ['back', 'home'];
  whole: string[] = [];
  /** A sheet with one of these in its text breaks the command; each `look` is noted with the sheets it saw and whether it was the second. */
  breaks: { text: string; command: string; moving?: boolean; unsure?: boolean }[] = [];
  looks: { texts: string[]; moving: boolean; at: number }[] = [];
  /** Tells the receiver of a change, while it follows the page. */
  changed: ((what: Change) => void) | null = null;
  /** The label of the control while it is there, and how it is pressed. */
  control_: string | null = null;
  press = () => {};
  time = 0;
  /** Every animation that was started, and whether it still plays. `end` lets it get to its end, or the page cancel it. */
  moving: { element: unknown; frames: Frame[]; timing: Timing; on: boolean; end: (finished?: boolean) => void }[] = [];
  /** Elements that are marked or hold one that is, and those that left the page. */
  holding = new Set<unknown>();
  away = new Set<unknown>();
  timers = new Map<object, { at: number; f: () => void }>();
  #n = 0;
  #call(m: Method) { this.on[m]?.(); if (this.failAt[m] !== undefined && --this.failAt[m]! <= 0) { delete this.failAt[m]; throw new Error(`the page fails at ${m}`); } }
  holds(element: unknown) { return this.holding.has(element); }
  /** Tells the receiver that marked elements came or went, while it follows them. */
  marksChanged: (() => void) | null = null;
  marks(changed: () => void) { this.marksChanged = changed; this.followed.clear(); return { around: (e: unknown) => { this.followed.add(e); }, end: () => { this.marksChanged = null; } }; }
  /** The elements whose shadow trees it follows. */
  followed = new Set<unknown>();
  animate(element: unknown, frames: Frame[], timing: Timing) {
    this.#call('animate'); let over = (_: boolean) => {};
    const m = { element, frames, timing, on: true, end: (finished = true) => { m.on = finished && /forwards|both/.test(timing.fill); over(finished); } }; this.moving.push(m);
    return { cancel: () => { m.on = false; }, over: (f: (finished: boolean) => void) => { over = f; }, gone: () => this.away.has(element) };
  }
  marked() { this.#call('marked'); return this.commands.length > 0; }
  contains(roots: string[]) { if (roots.some((r) => /[{}]/.test(r))) throw new SyntaxError('no selector'); return !roots.some((r) => this.whole.includes(r)); }
  extension(text: string) { this.#call('extension'); if (text.startsWith('}')) return null; const s = { text }; this.sheets.add(s); return s; }
  look(sheets: object[], moving: boolean): Broken[] {
    this.#call('look');
    const texts = (sheets as { text: string }[]).map((s) => s.text);
    if (sheets.some((s) => !this.shown.includes(s as { text: string }))) throw new Error('a look at sheets that are not on the page');
    this.looks.push({ texts, moving, at: this.time });
    return this.breaks.filter((b) => texts.some((t) => t.includes(b.text)) && this.commands.includes(b.command) && (b.moving ?? moving) === moving).map(({ command, unsure }) => ({ command, what: 'not drawn', ...(unsure ? { unsure } : {}) }));
  }
  follow(changed: (what: Change) => void) { this.#call('follow'); this.changed = changed; return () => { this.changed = null; }; }
  /** Whether the control has a place without a marked element, with these sheets on the page. */
  room: (texts: string[]) => boolean = () => true;
  control(label: string, press: () => void) { const fits = () => this.room(this.texts()); this.press = press; return { fits, show: () => { this.on.control?.(); if (this.failAt.control !== undefined && --this.failAt.control <= 0) { delete this.failAt.control; throw new Error('the page fails at control'); } if (!fits()) { this.control_ = null; return false; } this.control_ = label; return true; }, hide: () => { this.control_ = null; } }; }
  now() { return this.time; }
  later(ms: number, f: () => void) { const k = {}; this.timers.set(k, { at: this.time + ms, f }); return () => { this.timers.delete(k); }; }
  /** Lets this much time pass. */
  pass(ms: number) {
    const end = this.time + ms;
    for (;;) { const [next] = [...this.timers].filter(([, t]) => t.at <= end).sort((a, b) => a[1].at - b[1].at); if (!next) break; this.timers.delete(next[0]); this.time = next[1].at; next[1].f(); }
    this.time = end;
  }
  // the app's own <img> elements, each a FakeImage, and how the page loads a picture
  /** Addresses whose text or bytes can't be shown, by what is in them; `policy` forbids every one. */
  policy = false;
  spoilt: string[] = [];
  /** How often an element was given another picture. */
  puts: [element: unknown, src: string | null][] = [];
  /** Waited for before a picture has loaded. */
  slow: (address: string) => unknown = () => {};
  #own(e: unknown): FakeImage { if (!(e instanceof FakeImage)) throw new TypeError('no <img>'); return e; }
  picture(e: unknown) { this.#call('picture'); return { ...this.#own(e).attributes }; }
  putPicture(e: unknown, what: string | Record<string, string | null>) {
    this.#call('putPicture');
    if (typeof what === 'string' && !this.addresses.has(what)) throw new Error(`${what} leads nowhere`);
    const image = this.#own(e); image.attributes = typeof what === 'string' ? { src: what, srcset: null, decoding: 'sync' } : { ...what } as FakeImage['attributes'];
    this.puts.push([e, image.attributes.src]);
    const { src } = image.attributes, text = src?.startsWith('blob:') ? this.text(src) : src;
    if (src === null || this.#held.has(src)) { image.drawn = text; return; }
    void (async () => { await null; await this.slow(src); if (image.attributes.src === src) image.drawn = this.dead.includes(src) ? 'broken' : text; })(); // until then the old one goes on
  }
  releasePicture(e: unknown, stood: Record<string, string | null>) { this.#call('releasePicture'); this.#own(e).attributes.decoding = stood.decoding; }
  /** The app's own addresses behind which there is nothing. */
  dead: string[] = [];
  /** Addresses that have loaded and that somebody still holds. */
  #held = new Set<string>();
  keepsPicture(e: unknown, address: string) { const a = this.#own(e).attributes; return a.src === address && a.srcset === null; }
  loadPicture(address: string, done: (ok: boolean) => void) {
    this.#call('loadPicture'); let on = true;
    void (async () => { await null; await this.slow(address); if (!on) return; const ok = !this.policy && !this.spoilt.some((t) => this.text(address).includes(t)); if (ok) this.#held.add(address); done(ok); })();
    return () => { on = false; this.#held.delete(address); };
  }
  text(address: string) { const b = this.addresses.get(address); return b ? new TextDecoder().decode(b) : ''; }
  /** What an element shows: the text of the pack's drawing, or the app's own address. */
  seen(e: FakeImage) { const { src } = e.attributes; return src?.startsWith('blob:') ? this.text(src) || 'gone' : src; }
  sheet(text: string) { this.#call('sheet'); const s = { text }; this.sheets.add(s); return s; }
  empty(s: object) { this.#call('empty'); (s as { text: string }).text = ''; this.sheets.delete(s as { text: string }); }
  async font(name: string) { this.#call('font'); await null; const f = {}; this.fonts.set(f, name); return f; }
  dropFont(f: object) { this.#call('dropFont'); this.fonts.delete(f); }
  address(bytes: Uint8Array, media: string) { this.#call('address'); const a = `blob:page/${++this.#n}`; this.addresses.set(a, bytes); this.media[a] = media; return a; }
  dropAddress(a: string) { this.#call('dropAddress'); this.addresses.delete(a); }
  show(sheets: object[], attributes: Record<string, string | null>) {
    this.#call('show'); this.#calm?.push('show');
    this.shown = sheets as { text: string }[];
    for (const [k, v] of Object.entries(attributes)) if (v === null) delete this.attributes[k]; else this.attributes[k] = v;
    this.history.push(this.texts());
  }
  /** What was drawn before the receiver was there. */
  early: Early | null = null;
  start() { return this.early; }
  shows({ condition, media }: { condition?: string; media?: string | string[] }) { return condition === undefined ? [media ?? []].flat().some((q) => this.system.media.includes(q)) : this.conditions.includes(condition); }
  reducedMotion() { return this.system.reduced; }
  value(name: string) { this.#call('value'); if (!this.#calm?.includes('value')) this.#calm?.push('value'); return this.values[name] ?? ''; }
  /** What happened while no transition may be seen, one list for each time. */
  calms: string[][] = []; #calm: string[] | null = null;
  calm() { this.#call('calm'); const during: string[] = this.#calm = []; return () => { this.calms.push(during); this.#calm = null; }; }
  watch(_: string[], changed: () => void) { this.watched = changed; return () => { this.watched = null; }; }
  texts() { return this.shown.map((s) => s.text); }
  /** All of it, to compare before and after. */
  all() { return JSON.stringify([this.texts(), this.attributes, this.control_, [...this.fonts.values()], [...this.addresses.keys()]]); }
}

/** An `<img>` of the app's. `drawn` is what is on the screen, which as in a browser stays until the next one has loaded. */
export class FakeImage { attributes: { src: string | null; srcset: string | null; decoding: string | null }; drawn: string | null; constructor(src: string | null = 'own.png', srcset: string | null = null, decoding: string | null = null) { this.attributes = { src, srcset, decoding }; this.drawn = src; } }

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
/** What an app that uses style sheets passes. */
export const STYLES = { roots: ['#app', 'dialog > .content'], control: 'Theme off', off: () => {} };
