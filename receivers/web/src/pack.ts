// SPDX-License-Identifier: MIT
// Receiver rule R2: nothing of a compiled pack is used before all of it is checked. Written from the standard's text and not
// taken from the compiler, so that the two can disagree.
import { policy } from '../../../src/data.ts';
import type { Drawings } from '../../../src/check/svg.ts';
import { canonicalJson, JsonError, parseJsonBytes } from './json.ts';
import { schemaProblem } from './schema.ts';
import { hashOf } from './sha256.ts';

/** The spec minors whose packs this receiver loads. */
export const SPEC = ['0.1', '0.2'];

export interface Refusal { rule: 'schema' | 'integrity' | 'apply'; message: string }
/** Thrown by a check; `load()` turns it into its result. */
export class Refused extends Error {
  readonly rule: Refusal['rule'];
  constructor(rule: Refusal['rule'], message: string) { super(message); this.rule = rule; }
}
/** The place of the pack answered, and there is no such file for this page, whatever the reason (a source throws it). Anything else a source throws means that nobody gave an answer about the pack, such as a network that is down. */
export class MissingFile extends Error {}
/** What a source threw otherwise. `load()` tells it from a failure of the page, which has an answer. */
export class Unanswered extends Error {}

/** Where a pack's bytes come from. Each is asked for once, and only the bytes it gave are ever used. */
export interface PackSource {
  /** `compiled.json`. It needn't give more than `limit` bytes and one. */
  document(limit: number, signal: AbortSignal): Promise<Uint8Array>;
  /** A file by its path in the pack, of which the pack says that it has `bytes` bytes. It needn't give more than one byte beyond that. */
  file(path: string, bytes: number, signal: AbortSignal): Promise<Uint8Array>;
}
export interface Entry { path: string; hash: string; bytes: number; media?: string }
export interface Checked { doc: any; files: Map<string, Uint8Array<ArrayBuffer>>; /** What its SVGs were found to be, once they were looked at. */ drawings: Drawings }

type Contexts = Record<string, string>;
const own = (o: any, k: string): any => (o && Object.hasOwn(o, k) ? o[k] : undefined);

/** A copy that nobody else holds: what is checked must be what is used, whatever a source does to its own bytes later. */
function copied(bytes: unknown, what: string): Uint8Array<ArrayBuffer> {
  if (!(bytes instanceof Uint8Array)) throw new Refused('apply', `${what}: the source gave no bytes`);
  return new Uint8Array(bytes);
}

/** The pairs of a variant's key; none for `default`. */
const pairs = (key: string): [string, string][] => (key === 'default' ? [] : key.split(',').map((p) => [p.slice(0, p.indexOf('=')), p.slice(p.indexOf('=') + 1)]));
const setOf = (list: [string, string][]) => list.map((p) => p.join('=')).sort().join(',');

/** The key of the variant for these contexts, by the set of its pairs (R4). A context the pack doesn't have counts as the modifier's default. */
export function variantOf(doc: any, contexts: Contexts): string {
  const want = setOf(Object.entries<any>(doc.modifiers).flatMap(([m, d]): [string, string][] => { const c = own(contexts, m); return c !== undefined && c !== d.default && d.contexts.includes(c) ? [[m, c]] : []; }));
  return Object.keys(doc.variants).find((k) => setOf(pairs(k)) === want)!; // R2 found one for every combination
}

/** R2's references, each of which has to lead somewhere. The document meets the schema. */
function referenceProblem(doc: any): string | null {
  const modifiers = Object.entries<any>(doc.modifiers), keys = Object.keys(doc.variants);
  for (const [m, d] of modifiers) if (!d.contexts.includes(d.default)) return `the modifier ${m} starts from ${d.default}, which it doesn't have`;
  // as many keys as combinations, each a different set of pairs that the modifiers have: then every combination has its key
  const combinations = modifiers.reduce((n, [, d]) => n * d.contexts.length, 1), sets = new Set<string>();
  if (combinations !== keys.length) return `${keys.length} variants, where its modifiers make ${combinations}`;
  const order = keys.map(pairs).reduce((a, b) => (b.length > a.length ? b : a), []).map(([m]) => m);
  for (const key of keys) {
    const list = pairs(key), places = list.map(([m]) => order.indexOf(m));
    for (const [m, c] of list) { const d = own(doc.modifiers, m); if (!d || !d.contexts.includes(c) || c === d.default) return `the variant ${key} names ${m}=${c}, which no variant may`; }
    if (places.some((p, i) => p < 0 || (i > 0 && p <= places[i - 1]))) return `the variant ${key} names its modifiers in an order of its own`;
    sets.add(setOf(list));
  }
  if (sets.size !== keys.length) return 'two variants for one combination of contexts';
  for (const [receiver, overlay] of Object.entries<any>(doc.overlays)) for (const k of Object.keys(overlay)) if (!own(doc.variants, k)) return `the ${receiver} overlay ${k} lies over no variant`;
  const animations = doc.animations ?? {}, effects = doc.effects ?? {};
  for (const [id, a] of Object.entries<any>(animations)) if (a.reduced !== 'none') {
    const calm = own(animations, a.reduced);
    if (!calm) return `the animation ${id} has the alternative ${a.reduced}, which isn't there`;
    if (calm.keyframes.some((k: any) => (k.translateX?.value ?? 0) !== 0 || (k.translateY?.value ?? 0) !== 0 || (k.scale ?? 1) !== 1 || (k.rotate ?? 0) !== 0)) return `the animation ${id} has the alternative ${a.reduced}, which moves`;
  }
  const ends = new Set<string>(); // effects whose fallbacks are known to come to an end
  for (const id of Object.keys(effects)) {
    const passed = new Set<string>();
    for (let at = id; own(effects, at) && !ends.has(at); at = effects[at].fallback) {
      if (passed.has(at)) return `the effect ${at} falls back to itself`;
      passed.add(at);
      const next = effects[at].fallback;
      if (next !== 'none' && !own(effects, next) && !own(animations, next)) return `the effect ${at} falls back to ${next}, which isn't there`;
    }
    for (const x of passed) ends.add(x);
  }
  for (const a of doc.actions ?? []) for (const step of a.steps) {
    const ref = step['play-animation']?.animation;
    if (ref !== undefined && !own(animations, String(ref).replace(/^\{|\}$/g, '').replace(/\.\$root$/, ''))) return `the action ${a.id} plays ${ref}, which isn't there`;
  }
  return null;
}

/** Members of a compiled pack that hold tokens and names, and never a file. */
const NO_FILES = new Set(['modifiers', 'variants', 'overlays', 'animations', 'effects', 'coverage']);
/** Every mention of a file, wherever it stands: what has a path, a hash and a size is one, so a place nobody thought of is still checked. */
export function entriesOf(doc: any): Entry[] {
  const out: Entry[] = [], open: unknown[] = Object.keys(doc).filter((k) => !NO_FILES.has(k)).map((k) => doc[k]);
  while (open.length) {
    const v = open.pop() as any;
    if (v === null || typeof v !== 'object') continue;
    if (typeof own(v, 'path') === 'string' && typeof own(v, 'hash') === 'string' && typeof own(v, 'bytes') === 'number') out.push(v);
    else open.push(...Object.values(v));
  }
  return out;
}

/** R2 for the document alone: its version, its form, its references, its hash and what it says about its files. */
export async function checkDocument(bytes: Uint8Array<ArrayBuffer>): Promise<any> {
  const limits = policy.receiver;
  if (bytes.length > limits.maxCompiledBytes) throw new Refused('schema', `the document has more than ${limits.maxCompiledBytes} bytes`);
  let doc: any;
  try { doc = parseJsonBytes(bytes); } catch (e) { if (e instanceof JsonError) throw new Refused('schema', `the document isn't strict JSON: ${e.message}`); throw e; }
  const minor = typeof doc?.spec === 'string' ? /^(\d+\.\d+)\./.exec(doc.spec)?.[1] : undefined;
  if (minor && !SPEC.includes(minor)) throw new Refused('integrity', `it was made for IceTheme ${minor}, and this app reads ${SPEC.join(' and ')}`);
  const problem = schemaProblem('compiled-pack', doc) ?? referenceProblem(doc);
  if (problem) throw new Refused('schema', problem);
  const { hash, ...rest } = doc;
  if (await hashOf(new TextEncoder().encode(canonicalJson(rest))) !== hash) throw new Refused('integrity', 'the document was changed: its hash is another one');
  const entries = entriesOf(doc), total = entries.reduce((n, e) => n + e.bytes, 0), large = entries.find((e) => e.bytes > limits.maxAssetBytes);
  if (entries.length > limits.maxAssets) throw new Refused('integrity', `it names ${entries.length} files, more than ${limits.maxAssets}`);
  if (large) throw new Refused('integrity', `${large.path} has more than ${limits.maxAssetBytes} bytes`);
  if (total > limits.maxTotalAssetBytes) throw new Refused('integrity', `its files have more than ${limits.maxTotalAssetBytes} bytes together`);
  return doc;
}

/** What a source promises, or the signal's abort if that comes first: a source that doesn't listen can't keep a load waiting. */
function unless<T>(signal: AbortSignal, ask: () => Promise<T>): Promise<T> {
  return new Promise((done, fail) => {
    const end = () => fail(signal.reason);
    if (signal.aborted) return end();
    signal.addEventListener('abort', end, { once: true });
    Promise.resolve().then(ask).then(done, (e) => fail(e instanceof MissingFile || e instanceof Refused ? e : new Unanswered(String((e as Error)?.message ?? e), { cause: e }))).finally(() => signal.removeEventListener('abort', end));
  });
}

/** How many files are on their way at a time. */
const AT_ONCE = 6;

/** R2 whole: the document, then every file it names. Gives the bytes that were checked, and throws `Refused` otherwise. */
export async function checkPack(source: PackSource, signal: AbortSignal): Promise<Checked> {
  const doc = await checkDocument(copied(await unless(signal, () => source.document(policy.receiver.maxCompiledBytes, signal)), 'compiled.json'));
  const mentions = new Map<string, Entry[]>();
  for (const e of entriesOf(doc)) mentions.set(e.path, [...mentions.get(e.path) ?? [], e]);
  const files = new Map<string, Uint8Array<ArrayBuffer>>(), waiting = [...mentions], stop = new AbortController(), end = () => stop.abort();
  signal.throwIfAborted();
  signal.addEventListener('abort', end);
  const next = async () => {
    for (let one = waiting.shift(); one; one = waiting.shift()) {
      const [path, entries] = one;
      let bytes: Uint8Array<ArrayBuffer>;
      try { bytes = copied(await unless(stop.signal, () => source.file(path, entries[0].bytes, stop.signal)), path); } catch (e) { if (e instanceof MissingFile) throw new Refused('integrity', `${path} is missing`); throw e; }
      stop.signal.throwIfAborted();
      if (entries.some((e) => e.bytes !== bytes.length)) throw new Refused('integrity', `${path} has another size than the document says`);
      const hash = await hashOf(bytes);
      if (entries.some((e) => e.hash !== hash)) throw new Refused('integrity', `${path} was changed: its hash is another one`);
      files.set(path, bytes);
    }
  };
  try { await Promise.all(Array.from({ length: AT_ONCE }, next)); } catch (e) { end(); throw e; } finally { signal.removeEventListener('abort', end); }
  return { doc, files, drawings: new Map() };
}
