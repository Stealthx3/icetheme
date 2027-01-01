// SPDX-License-Identifier: MIT
// The web receiver's core: it loads a compiled pack, checks all of it (R2, R7), and puts the whole of it on the page or
// nothing (R9). It never asks anyone anything. What needs a person's yes is named in `waiting`, the app asks, and what the
// app passes on with `answer()` holds for that one pack. Every answer, context and trust level is looked at in the moment
// the page changes, never before, so nothing that came while a pack was loading is missed.
import { policy, type Trust } from '../../../src/data.ts';
import { assetsOf, mediaOf } from '../../../src/compiled.ts';
import { selectableContexts, type ReceiverLike } from '../../../src/contexts.ts';
import { consentNeeds, sortFiles, type ConsentNeed, type SortedFiles } from '../../../src/sanitize.ts';
import { withAddresses } from './extension.ts';
import { checkPack, MissingFile, Refused, type Checked, type PackSource, type Refusal } from './pack.ts';
import type { Font, Page, Sheet } from './page.ts';
import { schemaProblem } from './schema.ts';
import { targetsOf } from '../../../src/targets.ts';
import { contextAttribute } from '../../../src/webplan.ts';
import { contextsNow, sizeProblem, unknownFonts, valueSheet } from './values.ts';

/** A person's answers for one pack. Only `true` is a yes, and what is left out is a no. */
export interface Answer { pack: string; 'style-sheet'?: boolean; motion?: boolean }
export interface Declined { path: string; rule: string; message: string }
export type Undecodable = Omit<Declined, 'rule'>;
export interface PackName { id: string; name: string; version: string; hash: string }

export type LoadResult =
  | { outcome: 'applied'; pack: PackName; declined: Declined[]; undecodable: Undecodable[]; waiting: ConsentNeed[] }
  | { outcome: 'refused'; refusals: Refusal[] }
  /** Another `load()`, or `remove()`, came before this one was done. */
  | { outcome: 'superseded' };

export interface State {
  pack: PackName | null;
  trust: Trust | null;
  /** What needs a yes, the same whatever was answered (the fit report's `consent`). */
  waiting: ConsentNeed[];
  /** The answers that hold now. */
  answers: { 'style-sheet': boolean; motion: boolean };
  /** The pack's style sheets on the page now. */
  sheets: string[];
  /** Files that nobody can allow (R7). */
  declined: Declined[];
  /** Files that can't be decoded, or are larger than this receiver decodes (R2). The pack applies without them too. */
  undecodable: Undecodable[];
  contexts: Record<string, string>;
  reducedMotion: boolean;
  /** The app's font targets whose own list neither the profile (`ownFonts`) nor the page's root element gives (R5). With a pack in use, a letter that no font of the pack has may lose its font there. */
  unknownFonts: string[];
}

export interface Options {
  page: Page;
  /** The app's profile, which has passed `icetheme profile-check`. */
  profile: any;
  /** The level that an administrator, or the app that ships the pack, bound to exactly this hash. Anything else is `untrusted`. */
  trustOf?: (hash: string) => Trust | undefined;
}

/** What this receiver reads of the system (standard §5). */
const SELF: ReceiverLike = { id: 'web', platformSettings: { 'reduced-motion': '(prefers-reduced-motion: reduce)', contrast: '(prefers-contrast: more), (forced-colors: active)' } };
const LEVELS: Trust[] = ['untrusted', 'trusted', 'built-in'];
const ATTRIBUTE = 'data-ice-pack';
/** Keeps a byte-order mark, so that exactly one is dropped and the page reads the text that was checked (R7). */
const SHEET = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** An answer as it was passed on, with the trust the pack had then. */
interface Held { pack: string; sheet: boolean; motion: boolean; trust: Trust }
interface Extension { sheet: Sheet; addresses: string[] }
/** What the files are at one level of trust, and the style sheets made at it. */
interface Level { trust: Trust; sorted: SortedFiles; built: Map<string, Extension> }
interface Pack extends Checked {
  name: PackName;
  /** Which `load()` brought it. */
  load: number;
  level: Level;
  /** Files no check of `sortFiles()` sees: too many pixels, a font that doesn't load. */
  undecodable: Undecodable[];
  values: Sheet;
  fonts: Font[];
}

export class WebReceiver {
  readonly #page: Page;
  readonly #profile: any;
  readonly #trustOf: (hash: string) => Trust | undefined;
  readonly #own = new Map<string, string>(); // what the app's own font targets hold without a pack
  readonly #stop: () => void;
  #current: Pack | null = null;
  #answer: Held | null = null; // for the pack in use
  #load: { stop: AbortController; answers: Map<string, Held> } | null = null;
  #said: Record<string, string> = {};
  #reduced = false;
  #shown: string[] = [];
  #attributes = new Set<string>();
  #count = 0;
  #last = '';
  #left = false; // a pack that was taken away may still stand on the page

  constructor({ page, profile, trustOf = () => undefined }: Options) {
    const problem = schemaProblem('app-profile', profile) ?? (profile.receiver === 'web' ? null : `is for the ${profile.receiver} receiver`);
    if (problem) throw new Error(`the app's profile can't be used: ${problem}`);
    this.#page = page; this.#profile = structuredClone(profile); this.#trustOf = trustOf;
    const media = Object.values<any>(this.#profile.contexts ?? {}).flatMap((c) => Object.values<any>(c.values ?? {}).flatMap((h) => h.media ?? []));
    this.#stop = page.watch(media, () => this.#again());
  }

  /**
   * Loads a pack and puts it on the page. Until then, and when it is refused, the page stays as it is. The last call wins:
   * one that is still on its way gives up.
   * @param answer what this person has answered for this pack before. Without one everything that needs a yes stays out, whatever was answered earlier
   */
  async load(source: PackSource, { answer }: { answer?: Answer | null } = {}): Promise<LoadResult> {
    this.#load?.stop.abort();
    const mine = this.#load = { stop: new AbortController(), answers: new Map<string, Held>() }, gone = () => this.#load !== mine;
    this.#hold(mine.answers, answer);
    let fonts: Font[] = [];
    try {
      const checked = await checkPack(source, mine.stop.signal);
      if (gone()) return { outcome: 'superseded' };
      const { doc } = checked, pack = { id: doc.pack.id, name: doc.pack.name, version: doc.pack.version, hash: doc.hash };
      const undecodable = this.#tooLarge(checked), registered: Record<string, string> = Object.create(null), n = ++this.#count;
      if (this.#uses('fonts')) for (const [i, f] of (doc.fonts ?? []).entries()) if (f.files.web) {
        const family = Object.keys(registered).find((x) => x.toLowerCase() === f.family.toLowerCase()), name = family ? registered[family] : `ice-${pack.id.replace(/\./g, '_')}-${n}-${i}`;
        try {
          const font = await this.#page.font(name, checked.files.get(f.files.web.path)!, { ...(f.weight === undefined ? {} : { weight: String(f.weight) }), ...(f.style ? { style: f.style } : {}) });
          fonts.push(font); registered[family ?? f.family] = name;
        } catch { undecodable.push({ path: f.files.web.path, message: `the font ${f.family} can't be loaded` }); }
        if (gone()) return { outcome: 'superseded' };
      }
      if (!this.#current && !this.#left) for (const t of targetsOf(this.#profile)) this.#own.set(t.name, this.#page.value(t.name));
      // from here on nothing waits: what is true now is true when the page changes
      const trust = this.#trust(doc.hash), old = this.#current, oldAnswer = this.#answer;
      const next: Pack = { ...checked, name: pack, load: n, level: { trust, sorted: this.#sort(checked, trust), built: new Map() }, undecodable, values: this.#page.sheet(valueSheet(doc, this.#profile, SELF, { registered, without: this.#without })), fonts };
      this.#current = next; this.#answer = mine.answers.get(doc.hash) ?? null;
      try { this.#show(); } catch (e) { this.#current = old; this.#answer = oldAnswer; this.#dropSheets(next.level); throw e; }
      this.#load = null; fonts = [];
      if (old) this.#drop(old);
      const { declined, undecodable: left, waiting } = this.state();
      return { outcome: 'applied', pack: { ...pack }, declined, undecodable: left, waiting };
    } catch (e) {
      if (gone()) return { outcome: 'superseded' };
      this.#load = null;
      const refusal: Refusal = e instanceof Refused ? { rule: e.rule, message: e.message } : e instanceof MissingFile ? { rule: 'integrity', message: 'there is no compiled pack at this place' } : { rule: 'apply', message: `this app couldn't use the theme; nothing is wrong with the theme itself (${String((e as Error)?.message ?? e).slice(0, 200)})` };
      return { outcome: 'refused', refusals: [refusal] };
    } finally { for (const f of fonts) this.#quietly(() => this.#page.dropFont(f)); }
  }

  /** Passes on what this person answered for a pack. It replaces the whole earlier answer for that pack and holds at once; for a pack that is neither in use nor on its way it does nothing. */
  answer(answer: Answer): void {
    if (this.#load) this.#hold(this.#load.answers, answer);
    const held = this.#held(answer);
    if (!held || held.pack !== this.#current?.name.hash) return;
    this.#answer = held;
    this.#again();
  }

  /** Another person uses the app now: every answer is forgotten, and theirs, if the app has one, takes its place. */
  newPerson(answer?: Answer | null): void {
    this.#load?.answers.clear();
    this.#answer = null;
    if (answer) this.answer(answer);
    this.#again();
  }

  /** The app's trust in packs changed: `trustOf` is asked again, and the pack in use is checked anew for its level. */
  trustChanged(): void {
    for (const held of this.#load?.answers.values() ?? []) this.#settle(held);
    this.#again();
  }

  /** The contexts that the app itself chooses and the page doesn't show by a class or a system setting, such as a preset from its preferences. They replace the ones it said before. */
  setContexts(contexts: Record<string, string>): void { this.#said = { ...contexts }; this.#again(); }

  /** The app's own switch for reduced motion. The system's setting counts beside it: either one is enough. */
  setReducedMotion(on: boolean): void { this.#reduced = on === true; this.#again(); }

  /** Takes the pack off the page, and gives up one that is on its way. When it throws, the page failed: the pack's sheets are empty, and another call takes the rest away. */
  remove(): void {
    this.#load?.stop.abort(); this.#load = null;
    const old = this.#current;
    if (!old && !this.#left) return;
    this.#current = null; this.#answer = null; this.#left = true;
    try { this.#show(); } finally { if (old) this.#drop(old); this.#shown = []; this.#last = ''; }
  }

  /** The same, and the receiver no longer follows the page. */
  close(): void { this.#stop(); this.remove(); }

  /** The pack's pictures and style sheets that R7 and the answers let be drawn now, by their paths. Whether each can be decoded is another question (`undecodable`). */
  usable(): string[] { const p = this.#current; return p && this.#trust(p.name.hash) === p.level.trust ? this.#usable(p, p.level.sorted) : []; }

  state(): State {
    const p = this.#current, yes = this.#answer, uses = p && this.#uses('web-css');
    return {
      pack: p && { ...p.name }, trust: p && p.level.trust, waiting: uses ? consentNeeds(p.level.sorted).map((c) => ({ ...c, files: [...c.files], reasons: [...c.reasons] })) : [],
      answers: { 'style-sheet': yes?.sheet ?? false, motion: yes?.motion ?? false }, sheets: [...this.#shown],
      declined: (p?.level.sorted.declined ?? []).map(({ path, rule, message }) => ({ path, rule, message })), undecodable: (p?.undecodable ?? []).map((u) => ({ ...u })),
      contexts: p ? this.#contexts(p) : {}, reducedMotion: this.#still(), unknownFonts: p ? unknownFonts(this.#profile, this.#without) : [],
    };
  }

  // ---- what holds now ----
  #uses(family: string) { return Object.hasOwn(this.#profile.capabilities, family); }
  /** Reduced motion counts whoever asks for it: either of the app's calls, the system, or the class or setting that stands for it in the profile. */
  #still() { const c = this.#profile.contexts?.motion; return this.#reduced || this.#said.motion === 'reduced' || this.#page.reducedMotion() || (c?.source === 'fixed' ? c.value === 'reduced' : !!c?.values?.reduced && this.#page.shows(c.values.reduced)); }
  readonly #without = (target: string) => this.#own.get(target) ?? '';
  /** What the app chose counts only where the sheet has a block for it, so the root element never names a context that isn't drawn. */
  #contexts(p: Pack) {
    const can = selectableContexts(p.doc, this.#profile, SELF), said = Object.fromEntries(Object.entries(this.#said).filter(([m, c]) => Object.hasOwn(can, m) && can[m].includes(c)));
    return contextsNow(p.doc, this.#profile, said, this.#still(), (how) => this.#page.shows(how));
  }
  /** Whoever can't say clearly that a pack is trusted hasn't said it. */
  #trust(hash: string): Trust { let level: unknown; try { level = this.#trustOf(hash); } catch { /* no level */ } return LEVELS.find((l) => l === level) ?? 'untrusted'; }

  /** An answer as the app gives it, copied: what the app does with its object later changes nothing here. */
  #held(a: Answer | null | undefined): Held | null {
    return a !== null && typeof a === 'object' && typeof a.pack === 'string' ? { pack: a.pack, sheet: a['style-sheet'] === true, motion: a.motion === true, trust: this.#trust(a.pack) } : null;
  }
  #hold(answers: Map<string, Held>, a: Answer | null | undefined) { const held = this.#held(a); if (held) answers.set(held.pack, held); }
  /** When trust was withdrawn, the answer about the style sheet goes with it (R7). */
  #settle(held: Held): void {
    const now = this.#trust(held.pack);
    if (LEVELS.indexOf(now) < LEVELS.indexOf(held.trust)) held.sheet = false;
    held.trust = now;
  }

  #sort({ doc, files }: Checked, trust: Trust): SortedFiles { return sortFiles(doc, (p) => files.get(p)!, trust); }
  #tooLarge({ doc, files }: Checked): Undecodable[] {
    const seen = new Set<string>();
    return assetsOf(doc).flatMap(({ asset }) => {
      const path: string = asset.path, media = mediaOf(asset);
      if (seen.has(path) || !media?.startsWith('image/') || media === 'image/svg+xml') return [];
      seen.add(path);
      const message = sizeProblem(media, files.get(path)!);
      return message ? [{ path, message }] : [];
    });
  }

  // ---- the page ----
  /** The files that may be drawn now by R7: none that was refused, and one that needs a yes only with a yes to all of it. Reduced motion wins over a yes to `motion`. */
  #usable(p: Pack, { declined, checked, needs }: SortedFiles): string[] {
    const refused = new Set(declined.map((d) => d.path)), yes = this.#answer?.pack === p.name.hash ? this.#answer : null, still = this.#still();
    return checked.filter((path) => {
      const need = needs.get(path);
      return !refused.has(path) && (!need?.has('style-sheet') || yes?.sheet === true) && (!need?.has('motion') || (yes?.motion === true && !still));
    });
  }
  /** Of those, the pack's style sheets in its own order, where the app uses any. */
  #allowed(p: Pack, sorted: SortedFiles): string[] {
    const usable = new Set(this.#usable(p, sorted));
    return this.#uses('web-css') ? [...new Set<string>((p.doc.extensions?.web ?? []).map((a: any) => a.path))].filter((path) => usable.has(path)) : [];
  }

  #build(p: Pack, { trust, sorted }: Level, path: string): Extension {
    const addresses: string[] = [], no = new Set([...sorted.declined, ...p.undecodable].map((d) => d.path)), media = new Map(assetsOf(p.doc).map(({ asset }) => [asset.path, mediaOf(asset)])), known = new Map<string, string>();
    const addressOf = (file: string) => {
      if (no.has(file) || !p.files.has(file)) return null;
      if (!known.has(file)) { const a = this.#page.address(p.files.get(file)!, media.get(file) ?? 'application/octet-stream'); addresses.push(a); known.set(file, a); }
      return known.get(file)!;
    };
    try { return { sheet: this.#page.sheet(withAddresses(SHEET.decode(p.files.get(path)!), path, policy.trustLevels[trust].css, addressOf)), addresses }; } catch (e) { this.#dropAddresses(addresses); throw e; }
  }

  /** Something changed that may change the page. A sheet that may not be shown any more goes, whatever else fails. */
  #again(): void {
    const p = this.#current;
    if (!p) return;
    try { this.#show(); } catch (e) {
      let stays = new Set<string>();
      const was = p.level;
      try {
        const trust = this.#trust(p.name.hash);
        if (trust === was.trust) stays = new Set(this.#allowed(p, was.sorted)); else p.level = { trust, sorted: this.#sort(p, trust), built: new Map() }; // what the app is told is true all the same
      } catch { /* then none stays */ }
      this.#dropSheets(was, stays);
      this.#shown = this.#shown.filter((path) => stays.has(path));
      this.#last = ''; // the page isn't as it was, so the same again is something new
      throw e;
    }
  }

  /** Brings the page in line with what holds now, in one step. When it throws, the page is as it was. */
  #show(): void {
    const p = this.#current, attributes: Record<string, string | null> = { [ATTRIBUTE]: p && `${p.name.id}@${p.name.version}` };
    for (const name of this.#attributes) attributes[name] = null;
    if (!p) { this.#page.show([], attributes); this.#shown = []; this.#attributes.clear(); this.#last = ''; this.#left = false; return; }
    if (this.#answer) this.#settle(this.#answer);
    const trust = this.#trust(p.name.hash), was = p.level;
    const level: Level = trust === was.trust ? was : { trust, sorted: this.#sort(p, trust), built: new Map() }; // nothing of the other level is kept
    const allowed = this.#allowed(p, level.sorted), contexts = Object.entries(this.#contexts(p)).map(([m, c]) => [contextAttribute(m), c]);
    const now = JSON.stringify([p.load, trust, allowed, contexts]);
    if (now === this.#last) return;
    const made: Extension[] = [];
    try {
      for (const path of allowed) if (!level.built.has(path)) { const x = this.#build(p, level, path); made.push(x); level.built.set(path, x); }
      this.#page.show([p.values, ...allowed.map((path) => level.built.get(path)!.sheet)], { ...attributes, ...Object.fromEntries(contexts) });
    } catch (e) { for (const [path, x] of level.built) if (made.includes(x)) { level.built.delete(path); this.#dropAddresses(x.addresses); } throw e; }
    this.#last = now; this.#left = false; this.#shown = allowed; this.#attributes = new Set(contexts.map(([name]) => name)); p.level = level;
    if (level !== was) this.#dropSheets(was);
    this.#dropSheets(level, new Set(allowed));
  }

  // ---- letting go ----
  /** What is being thrown away may not stop what comes after it. */
  #quietly(f: () => void): void { try { f(); } catch { /* it is gone either way */ } }
  #dropAddresses(list: string[]): void { for (const a of list) this.#quietly(() => this.#page.dropAddress(a)); }
  /** Empties the style sheets that don't stay, and forgets them with their files' addresses. */
  #dropSheets({ built }: Level, stay: Set<string> = new Set()): void {
    for (const [path, { sheet, addresses }] of built) if (!stay.has(path)) { built.delete(path); this.#quietly(() => this.#page.empty(sheet)); this.#dropAddresses(addresses); }
  }
  #drop(p: Pack): void {
    this.#dropSheets(p.level);
    this.#quietly(() => this.#page.empty(p.values));
    for (const f of p.fonts) this.#quietly(() => this.#page.dropFont(f));
  }
}
