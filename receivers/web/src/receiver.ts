// SPDX-License-Identifier: MIT
// The web receiver's core: it loads a compiled pack, checks all of it (R2, R7), and puts the whole of it on the page or
// nothing (R9). It never asks anyone anything. What needs a person's yes is named in `waiting`, the app asks, and what the
// app passes on with `answer()` holds for that one pack. Every answer, context and trust level is looked at in the moment
// the page changes, never before, so nothing that came while a pack was loading is missed.
import { countAnimations, couldPlay, mayPlay, mayStart, perSecond, sortAnimations, together, type SortedAnimations, type Start } from '../../../src/animations.ts';
import { policy, type Trust } from '../../../src/data.ts';
import { assetsOf, mediaOf, standInFor } from '../../../src/compiled.ts';
import { selectableContexts } from '../../../src/contexts.ts';
import { consentNeeds, sortFiles, usedFiles, type ConsentNeed, type SortedFiles } from '../../../src/sanitize.ts';
import { picturesFor, slotFamily, stillDrawing, type Choice } from '../../../src/still.ts';
import { utf8Text } from '../../../src/check/svg.ts';
import { flashesOf } from '../../../src/flashes.ts';
import { framesOf, heldFlashes, timingOf, type Asked, type Moving } from './animations.ts';
import { withAddresses } from './extension.ts';
import { checkPack, MissingFile, Refused, Unanswered, type Checked, type PackSource, type Refusal } from './pack.ts';
import type { Font, Page, Sheet, Stood } from './page.ts';
import { Looks, type Broken, type Control, type Marks } from './reserved.ts';
import { SELF } from './host.ts';
import { schemaProblem } from './schema.ts';
import { contextAttribute } from '../../../src/webplan.ts';
import { colorsOf, contextPlan, contextsNow, listTargets, sizeProblem, startBlocks, unknownFonts, valueSheet, type Colors } from './values.ts';
import { startKey } from './key.ts';
import { isOthers, LONGEST_WAIT, nothing, PACK, readRecord, UNCHECKED, type Early, type StartKey, type StartRecord } from './start.ts';

/** A person's answers for one pack. Only `true` is a yes, and what is left out is a no. */
export interface Answer { pack: string; 'style-sheet'?: boolean; motion?: boolean; animations?: boolean }
export interface Declined { path: string; rule: string; message: string }
export type Undecodable = Omit<Declined, 'rule'>;
/** What `play()` started. */
export interface Played { ids: string[]; cancel(): void; /** `stopped`: by `cancel()`, or because it may no longer play. */ ended: Promise<'finished' | 'stopped'> }
/** What was counted of the pack's own animations (R7). A count is no promise: it can't see everything, and no app may call a theme safe for it. */
export interface PackAnimations {
  /** How often each flashes in its worst second; 12 stands for 12 or more. Nothing is counted in a pack with more than 64. `never`: why nobody can allow it. */
  counted: { id: string; flashes?: number; never?: string }[];
  /** The same for what each of the app's hooks starts together now, where the pack has something for it. With `never` nothing plays from that hook. */
  hooks: { hook: string; flashes: number; never?: string }[];
}
/** A picture in one of the app's places. `file` is null while the app's own stands there; `still` says that the file moves and is drawn without its animations. */
export interface Shown { slot: string; file: string | null; still: boolean }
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
  /** Why style sheets stay out although the answers allow them, or null. */
  withheld: Withheld | null;
  /** The answers that hold now. */
  answers: { 'style-sheet': boolean; motion: boolean; animations: boolean };
  /** The pack's style sheets on the page now. */
  sheets: string[];
  /** Files that nobody can allow (R7). */
  declined: Declined[];
  /** Files that can't be decoded, or are larger than this receiver decodes (R2). The pack applies without them too. */
  undecodable: Undecodable[];
  /** The pack's own animations, where the app plays any. */
  animations: PackAnimations;
  /** What stands in the app's elements that were given to `show()`. */
  pictures: Shown[];
  /** The note stands that the sheets and animations of this pack are off for this person (R8). `sheetsAgain()` lifts it. */
  off: boolean;
  contexts: Record<string, string>;
  reducedMotion: boolean;
  /** The app's font targets whose own list neither the profile (`ownFonts`) nor the page's root element gives (R5). With a pack in use, a letter that no font of the pack has may lose its font there. */
  unknownFonts: string[];
}

/**
 * Why no style sheet of the pack is in use, or not every one that the answers allow (R8):
 * - `note`: one broke a reserved command, or the person switched them off. They stay off until `sheetsAgain()`
 * - `full-screen`: the app said so with `setFullScreen()`
 * - `no-way-out`: the app gave no `styleSheets`
 * - `no-scope`: this browser can't keep them inside the app's content
 * - `content-roots`: one of the app's content roots is the whole page
 * - `no-marked-element`: nothing on this screen has `data-ice-command`. They come in when something does
 * - `no-place`: the control would stand on a marked element wherever it is put. They come in when a place is free. When only the pack's own sheets leave it none, they stay out until the pack is loaded anew or `sheetsAgain()`
 * - `too-many`: so many marked elements are covered that one look couldn't check them all. They are tried again every ten seconds
 */
export type Withheld = 'note' | 'full-screen' | 'no-way-out' | 'no-scope' | 'content-roots' | 'no-marked-element' | 'no-place' | 'too-many';
/** The note that a pack's style sheets are off (R8). The app stores it for this person and this hash. */
export interface SheetsOff {
  pack: PackName;
  /** `unknown`: the check itself failed, so nobody knows whether a command still works. */
  because: 'way-out' | 'command' | 'unknown';
  /** What was broken, by the elements' `data-ice-command`. */
  commands: string[];
}
/** What an app has to have before a pack's style sheets are used (R8). */
export interface StyleSheets {
  /** Selectors of the elements below `<body>` that hold the app's content, those for menus and messages included. Only what is in them can be changed. An element in a `<dialog>` is a root of its own (`dialog > .content`). Never `html` or `body`. */
  roots: string[];
  /** The label of the control that switches the sheets off, such as "Theme off", in the person's language. The receiver shows it while a sheet is in use. `null` when the app has another way that no sheet can hide, cover, move or disable, and that calls `sheetsOff()`. */
  control: string | null;
  /** The sheets went off. Store it, tell the person, and pass it on with `keepSheetsOff()` at the next start, before the first `load()`. */
  off: (note: SheetsOff) => void;
  /** The sheets were on the page and went for now: the control has no place beside the marked elements (`no-place`), or a look couldn't check them all (`too-many`). Nothing is known to be broken, so there is nothing to store. Tell the person if the change would surprise them. */
  away?: (pack: PackName, why: 'no-place' | 'too-many') => void;
  /** Whether the pack with this hash ships inside the app and was tested with it. Only such a pack's sheets come in on a screen without a marked element. */
  shipped?: (hash: string) => boolean;
}

export interface Options {
  page: Page;
  /** The app's profile, which has passed `icetheme profile-check`. */
  profile: any;
  /** The level that an administrator, or the app that ships the pack, bound to exactly this hash. Anything else is `untrusted`. */
  trustOf?: (hash: string) => Trust | undefined;
  /** Without it the receiver uses no style sheet of any pack. */
  styleSheets?: StyleSheets;
  /** What the next start of the page needs to draw the pack's values before the check (R9). Without it nothing is stored, and values that stand on the page already go at once. */
  start?: Starting;
  /** The colours on the page changed (R4): draw again what the app works out itself, such as a canvas, a chart or a generated picture. Called once for each change, when all of it stands and before the next draw, and never when every colour stayed the same. See `colors()`. */
  colors?: (now: Colors) => void;
}
export interface Starting {
  /** The app's build. It changes with every release, and `startKey()` and the app's server name the same. */
  build: string;
  /** Who uses the app now, as an opaque key and no name; null while nobody does, and then nothing is kept. Left out where the app's server gives the values. */
  person?: () => string | null;
  /** Stores this text for the next start, in place of the one before. Where no pack is to be drawn then, it is a short note that says so; `null` comes only when a text couldn't be stored, and then what is there has to go. It has to be done when the call comes back, so it goes into `localStorage` and not into a database. */
  keep?: (text: string | null) => void;
  /** Reads what is stored now. Another tab may have stored another pack or let go of this one, and a page that only changes its contexts leaves that alone. Needed with `keep`. */
  kept?: () => string | null;
  /** How long early values may stand until a pack is checked, in milliseconds, on a page without an early script. With one, `drawStart()` has the limit and its clock counts. */
  limit?: number;
  /** The early values went, since nothing was checked in time. A `load()` that is on its way goes on and gives its own result. Tell the person if the change would surprise them. */
  late?: () => void;
}

const LEVELS: Trust[] = ['untrusted', 'trusted', 'built-in'];
/** How long sheets stay out after a look that couldn't check every marked element, in milliseconds. */
const AGAIN = 10000;
/** Keeps a byte-order mark, so that exactly one is dropped and the page reads the text that was checked (R7). */
const SHEET = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true });

/** An answer as it was passed on, with the trust the pack had then. */
interface Held { pack: string; sheet: boolean; motion: boolean; animations: boolean; trust: Trust }
interface Extension { sheet: Sheet; addresses: string[] }
/** What the files are at one level of trust, and the style sheets made at it. */
interface Level { trust: Trust; sorted: SortedFiles; built: Map<string, Extension> }
/** A picture of the pack on its way to the app's elements. Nothing is put there before it has loaded. */
interface Picture extends Choice { state: 'loading' | 'ready' | 'failed'; loaded: Promise<void>; /** Gives its address back. */ drop(): void; address: string; /** How many elements need it, or may in a moment. */ users: number }
/** All that is needed to choose and draw a pack's pictures, whatever its level of trust. */
interface Gallery { doc: any; files: Checked['files']; moves: Set<string>; out: Set<string>; made: Map<string, Picture>; /** The drawings without their animations; null for one that can't be had so. */ still: Map<string, string | null> }
/** An element that the app gave to `show()`. The receiver doesn't keep it alive. */
interface Place {
  element: WeakRef<object>; slot: string; nth: number;
  /** What is there of the pack's, and what stood there before. */
  on: Picture | null; stood: Stood | null;
  /** While what is there moves: the still one, loaded and held, that ends it. */
  rest: Picture | null;
  needs: Set<Picture>;
}
interface Pack extends Checked {
  gallery: Gallery;
  name: PackName;
  /** Which `load()` brought it. */
  load: number;
  level: Level;
  /** Files no check of `sortFiles()` sees: too many pixels, a font that doesn't load. */
  undecodable: Undecodable[];
  values: Sheet;
  fonts: Font[];
  /** Its style sheets on the page now. */
  used: string[];
  /** Its style sheets have been drawn for this person. */
  drawn?: boolean;
  /** How often each of its animations flashes (R7). */
  flashes: Map<string, number>;
  /** Which of them wait or never play, by the level of trust. */
  moves: Map<Trust, SortedAnimations>;
  /** What each hook starts together, for one setting of motion, whatever anyone answered. */
  together: Map<string, { plays: string[]; flashes: number }>;
  /** How often a start of these counts for the limit on starting again. */
  starts: Map<string, number>;
}
/** What the app started and is still there: it runs, or its last picture is held. */
interface Run { element: object; asked: Asked; key: string; load: number; /** All that the pack has for it, also what CSS can't say. */ all: string; ids: string[]; held: boolean; /** It goes on for longer, or stays longer, than it may on a marked element. */ long: boolean; played: Played; gone(): boolean; stop(): void }

/** What was started on each element lately, for the limit on starting again (R7). It outlives the pack, and is one for all receivers of the page. */
const STARTS = new WeakMap<object, Start[]>();
/** How the receiver that an element was given to lets go of it, for another one on the same page. */
const HOLDERS = new WeakMap<object, (element: object) => void>();

export class WebReceiver {
  readonly #page: Page;
  readonly #profile: any;
  readonly #trustOf: (hash: string) => Trust | undefined;
  readonly #own = new Map<string, string>(); // what the app's own font targets hold without a pack
  readonly #stop: () => void;
  #current: Pack | null = null;
  #answer: Held | null = null; // for the pack in use
  #load: { stop: AbortController; answers: Map<string, Held> } | null = null;
  readonly #sheets: StyleSheets | null;
  readonly #control: Control | null = null;
  readonly #looks: Looks;
  /** The packs whose style sheets are off for this person. */
  readonly #off = new Set<string>();
  /** The person used the way out before it was known for which pack. It holds for the next one that comes onto the page, whichever `load()` brings it, but for those whose sheets they asked for since. */
  #owed: { but: Set<string> } | null = null;
  #full = false;
  /** What sheets wait for that the answers allow: a marked element, or a place for the control. */
  #waits: 'no-marked-element' | 'no-place' | null = null;
  /** The load whose sheets left the control no place. */
  #crowded = 0;
  /** Ends the wait after a look that couldn't check every marked element. */
  #retry: (() => void) | null = null;
  readonly #runs = new Set<Run>();
  /** Ends the watch for marked elements that come to stand in or around an animated one. */
  #marks: Marks | null = null;
  readonly #places = new Set<Place>();
  readonly #placeOf = new WeakMap<object, Place>();
  /** Where a picture moves, or would if no marked element stood around it. */
  readonly #moving = new Set<Place>();
  #said: Record<string, string> = {};
  #reduced = false;
  #attributes = new Set<string>();
  #count = 0;
  #last = '';
  #left = false; // a pack that was taken away may still stand on the page
  readonly #starting: Starting | null;
  /** What was drawn before the receiver was there, until a pack is checked. */
  #start: Early | null = null;
  readonly #key: StartKey | null = null;
  #timer: ReturnType<typeof setTimeout> | undefined;
  /** What the last stored text was made of. */
  #stored: string | null = null;
  /** That text itself; null for none of this tab's. */
  #text: string | null = null;
  /** Whose choice the pack in use is, as the app names them; null for nobody, or for the one before. */
  #person: string | null = null;
  #people = 0; // goes up with each change of person
  /** What the page's colours come from: a pack in its contexts, or none (null). `early`: values that nobody has checked. */
  #drawn: { doc: any; contexts: Record<string, string> } | null | 'early' = null;
  readonly #tell: ((now: Colors) => void) | null;
  /** The colours that the app knows, as text, and whether it is about to hear of new ones. */
  #told = '';
  #telling = false;
  #closed = false;

  constructor({ page, profile, trustOf = () => undefined, styleSheets, start, colors }: Options) {
    const problem = schemaProblem('app-profile', profile) ?? (profile.receiver === 'web' ? null : `is for the ${profile.receiver} receiver`);
    if (problem) throw new Error(`the app's profile can't be used: ${problem}`);
    this.#page = page; this.#profile = structuredClone(profile); this.#trustOf = trustOf; this.#tell = colors ?? null;
    if (styleSheets) {
      const { roots, control, off } = styleSheets;
      if (!Array.isArray(roots) || !roots.length || typeof off !== 'function' || !(control === null || (typeof control === 'string' && control.trim()))) throw new Error('`styleSheets` needs the content roots, a label for the control or null, and `off`');
      try { page.contains(roots); } catch (e) { throw new Error(`the content roots are no selectors: ${String(e)}`); }
      if (control !== null && page.scopes) this.#control = page.control(control, () => this.sheetsOff());
    }
    this.#sheets = styleSheets ? { ...styleSheets, roots: [...styleSheets.roots] } : null;
    this.#looks = new Looks(page, (moving) => { if (!moving) this.#quietly(() => this.#again()); return this.#look(moving); });
    const media = Object.values<any>(this.#profile.contexts ?? {}).flatMap((c) => Object.values<any>(c.values ?? {}).flatMap((h) => h.media ?? []));
    if (start && (typeof start.build !== 'string' || !start.build || (start.keep && (typeof start.person !== 'function' || typeof start.kept !== 'function')) || (start.limit !== undefined && !(start.limit > 0)))) throw new Error('`start` needs the `build`, with `keep` also `person` and `kept`, and a `limit` above 0 where it has one');
    this.#starting = start ? { ...start } : null; if (start) this.#key = startKey(this.#profile, start.build);
    this.#start = page.start();
    if (this.#start) {
      this.#left = true; this.#drawn = 'early'; this.#attributes = new Set(this.#start.attributes.filter((n) => n !== PACK));
      if (this.#start.by !== this.#key?.by) this.#unstart(); // another version, app or profile wrote them
      else this.#timer = setTimeout(() => this.#expire(), this.#start.left ?? Math.min(start!.limit ?? UNCHECKED, LONGEST_WAIT));
    }
    this.#stop = page.watch(media, () => this.#again());
    if (this.#tell) this.#told = JSON.stringify(this.colors());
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
    const people = this.#people; let whose: string | null = null, was: string | null = null;
    this.#quietly(() => { whose = this.#starting?.person?.() ?? null; }); // who asks for it, not who is there when it's through
    this.#quietly(() => {
      const kept = () => this.#starting?.kept?.() ?? null; was = kept();
      if (was !== null && isOthers(was, whose)) { this.#keep('gone'); was = kept(); } // theirs go, whatever becomes of this load
    });
    let fonts: Font[] = [], gallery: Gallery | null = null, calm: (() => void) | null = null;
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
      let level = this.#trust(doc.hash), sorted = this.#sort(checked, level);
      gallery = { doc, files: checked.files, moves: sorted.moving, out: new Set([...sorted.declined, ...undecodable].map((d) => d.path)), made: new Map(), still: new Map() };
      for (let wait = this.#loading(gallery); wait.length; wait = this.#loading(gallery)) { await Promise.all(wait); if (gone()) return { outcome: 'superseded' }; } // so that they change with the rest
      // from here on nothing waits: what is true now is true when the page changes
      if (!this.#current && (!this.#left || this.#start)) { this.#quietly(() => { calm = this.#start && this.#page.calm(); });
        // the page says the app's own font lists only without the early ones. Nothing else goes before the pack is there: to read a value is enough to start the app's transitions, and those in a shadow tree can't be ended from here
        const lists = listTargets(this.#profile); if (this.#start && !this.#start.without(lists)) this.#quietly(() => this.#start!.drop());
        for (const name of lists) this.#own.set(name, this.#page.value(name)); }
      const trust = this.#trust(doc.hash);
      if (trust !== level) { level = trust; sorted = this.#sort(checked, trust); }
      const flashes = this.#animates(doc) ? countAnimations(doc) : new Map<string, number>(), old = this.#current, oldAnswer = this.#answer;
      const next: Pack = { ...checked, gallery, name: pack, load: n, flashes, moves: new Map(), together: new Map(), starts: new Map(), level: { trust, sorted, built: new Map() }, undecodable, values: this.#page.sheet(valueSheet(doc, this.#profile, SELF, { registered, without: this.#without })), fonts, used: [] };
      if (this.#owed && !this.#owed.but.has(doc.hash)) this.#note(pack, 'way-out');
      this.#sure();
      this.#current = next; this.#answer = mine.answers.get(doc.hash) ?? null;
      try { this.#show(); this.#quietly(() => calm?.()); } catch (e) { this.#current = old; this.#answer = oldAnswer; this.#dropSheets(next.level); this.#guard(); throw e; }
      this.#load = null; this.#owed = null; fonts = []; this.#halt();
      if (old) this.#drop(old);
      this.#person = people === this.#people ? whose : null; this.#keep('chosen', was);
      const { declined, undecodable: left, waiting } = this.state();
      return { outcome: 'applied', pack: { ...pack }, declined, undecodable: left, waiting };
    } catch (e) {
      if (gone()) return { outcome: 'superseded' };
      this.#load = null;
      // what can't be checked doesn't stay. It is forgotten too, unless nobody gave an answer about the pack; else an old look would flash at every start
      if (!this.#current) { this.#unstart(); if (!(e instanceof Unanswered)) this.#keep('gone'); }
      const refusal: Refusal = e instanceof Refused ? { rule: e.rule, message: e.message } : e instanceof MissingFile ? { rule: 'integrity', message: 'there is no compiled pack at this place' } : { rule: 'apply', message: `this app couldn't use the theme; nothing is wrong with the theme itself (${String((e as Error)?.message ?? e).slice(0, 200)})` };
      return { outcome: 'refused', refusals: [refusal] };
    } finally { for (const f of fonts) this.#quietly(() => this.#page.dropFont(f)); if (gallery && this.#current?.gallery !== gallery) this.#close(gallery); }
  }

  /** Passes on what this person answered for a pack. It replaces the whole earlier answer for that pack and holds at once; for a pack that is neither in use nor on its way it does nothing. */
  answer(answer: Answer): void {
    if (this.#load) this.#hold(this.#load.answers, answer);
    const held = this.#held(answer);
    if (!held || held.pack !== this.#current?.name.hash) return;
    this.#answer = held;
    this.#again();
  }

  /**
   * Another person uses the app now: every answer and every note that sheets are off is forgotten, and theirs take their place.
   * @param off the packs whose style sheets are off for them, by their hashes
   */
  newPerson(answer?: Answer | null, off: string[] = []): void {
    this.#load?.answers.clear(); this.#owed = null; this.#halt(true); this.#people++; this.#person = null; this.#unstart(); this.#keep('gone');
    this.#crowded = 0; this.#sure(); if (this.#current) this.#current.drawn = false; this.#off.clear(); for (const hash of [off].flat()) this.#off.add(hash);
    this.#answer = null;
    if (answer) this.answer(answer);
    this.#again();
  }

  // ---- the way out (R8) ----
  /** The way out: takes every style sheet off the page and stops every animation of the pack at once, before the next draw, and keeps them off for the pack in use and the one on its way. When that one never arrives, or none is there yet, for the next that does. Never throws. */
  sheetsOff(): void {
    if (this.#load || !this.#current) this.#owed = { but: new Set() };
    if (!this.#current) return;
    this.#note(this.#current.name, 'way-out');
    this.#quietly(() => this.#again()); // when the page fails, they are emptied all the same
  }
  /** The person asked for a pack's style sheets and animations again. Nothing else brings them back, and no other reason is good enough for this call (R8). Without a hash it is for the pack in use and the one on its way. */
  sheetsAgain(pack?: string): void {
    if (pack === undefined) this.#owed = null; else this.#owed?.but.add(pack);
    const hash = pack ?? this.#current?.name.hash;
    if (hash !== undefined) this.#off.delete(hash);
    if (hash === this.#current?.name.hash) { this.#crowded = 0; this.#sure(); }
    this.#again();
  }
  /** The packs whose style sheets are off for this person, as the app stored it. Call it before the first `load()`. */
  keepSheetsOff(packs: string[]): void { for (const hash of [packs].flat()) this.#off.add(hash); this.#again(); }
  /** Something of the app's fills the screen from now on, or no longer does: meanwhile no style sheet is used, and no control stands over it. Call it before the screen is filled and after it is free again. For an app that wants the sheets to stay, there is nothing to call. */
  setFullScreen(on: boolean): void { this.#full = on === true; this.#again(); }

  /** The app's trust in packs changed: `trustOf` is asked again, and the pack in use is checked anew for its level. */
  trustChanged(): void {
    for (const held of this.#load?.answers.values() ?? []) this.#settle(held);
    this.#again();
  }

  /** The contexts that the app itself chooses and the page doesn't show by a class or a system setting, such as a preset from its preferences. They replace the ones it said before. */
  setContexts(contexts: Record<string, string>): void { this.#said = { ...contexts }; this.#again(); }

  /** The app's own switch for reduced motion. The system's setting counts beside it: either one is enough. */
  setReducedMotion(on: boolean): void { this.#reduced = on === true; this.#again(); }

  // ---- what the app works out itself (R4) ----
  /** The colours that stand on the page now: the pack's, or none without one. `null` while values from before the check are there, since nobody knows yet whether they stay; `colors` among the options is called when that is over. */
  colors(): Colors | null { return this.#drawn === 'early' ? null : colorsOf(this.#profile, this.#drawn); }
  /** The page stands. The app hears it when whatever changed it is through, so several changes in one step are one. The page isn't asked for anything. */
  #stands(drawn: { doc: any; contexts: Record<string, string> } | null): void {
    this.#drawn = drawn;
    if (!this.#tell || this.#telling) return;
    this.#telling = true;
    queueMicrotask(() => {
      this.#telling = false;
      if (this.#closed) return; // the app may have put away by now what it draws with
      const now = this.colors(), text = JSON.stringify(now);
      if (now && text !== this.#told) { this.#told = text; this.#tell!(now); }
    });
  }

  // ---- the pack's animations (R4 to R8) ----
  /**
   * Plays what the pack has for one of the app's hooks, or one of its animations or effects by id, on this element.
   * Nothing plays unless the app calls this. `null` when nothing starts: the pack has nothing for it, the person hasn't
   * said yes to a stranger's animations, reduced motion leaves nothing, it flashes too fast, or it was started so often
   * lately that once more could. While the same still runs on the element it goes on, and that is given back.
   */
  play(element: object, asked: Asked): Played | null {
    const p = this.#current, all = p ? this.#plays(p, asked) : [];
    if (!p || !all.length) return null;
    for (const x of this.#runs) if (x.gone()) x.stop();
    const key = JSON.stringify([(asked as any).hook, (asked as any).id]), here = [...this.#runs].filter((x) => x.element === element), runs = here.find((x) => !x.held && x.ids.some((id) => all.includes(id)));
    if (runs) return runs.key === key ? runs.played : null;
    const marked = this.#page.holds(element), list = all.flatMap((id) => { const a = p.doc.animations[id], frames = framesOf(a), timing = timingOf(a, marked); return frames && timing ? [{ id, frames, timing }] : []; }), ids = list.map((x) => x.id);
    const now = this.#page.now(), starts = (STARTS.get(element) ?? []).filter((s) => s.end === undefined || now - s.end < 1000), name = ids.join(), flashes = p.starts.get(name) ?? flashesOf(ids.map((id) => p.doc.animations[id]), true);
    p.starts.set(name, flashes);
    if (!list.length || !mayStart(starts, now, flashes)) return null;
    const moving: Moving[] = [], cancel = () => { for (const m of moving) this.#quietly(() => m.cancel()); };
    try { for (const { frames, timing } of list) moving.push(this.#page.animate(element, frames, timing)); } catch (e) { cancel(); throw e; }
    for (const x of here) if (x.held && x.ids.some((id) => ids.includes(id))) x.stop(); // the new one takes its place
    const start: Start = { at: now, flashes }; let rest: Start | null = null, left = moving.length, end!: (how: 'finished' | 'stopped') => void;
    starts.push(start); STARTS.set(element, starts);
    const ended = new Promise<'finished' | 'stopped'>((done) => { end = done; }), held = list.filter(({ timing }) => /^(?:forwards|both)$/.test(timing.fill)).map(({ id }) => p.doc.animations[id]);
    const run: Run = { element, asked: { ...asked }, key, load: p.load, all: all.join(), ids, held: false, long: !marked && ids.some((id) => { const a = p.doc.animations[id]; return JSON.stringify(timingOf(a, true)) !== JSON.stringify(timingOf(a, false)); }), gone: () => moving.every((m) => m.gone()), stop: () => { if (!this.#runs.delete(run)) return; (rest ?? start).end = this.#page.now(); cancel(); end('stopped'); this.#follow(); }, played: { ids: [...ids], cancel: () => run.stop(), ended } };
    this.#runs.add(run); if (run.long) this.#marks?.around(element); this.#follow();
    for (const m of moving) m.over((finished) => {
      if (!this.#runs.has(run)) return;
      if (!finished) { run.stop(); return; } // the page cancelled it, or took away its last picture
      if (run.held) return;
      if (--left) return;
      start.end = this.#page.now(); run.held = held.length > 0; end('finished');
      if (!run.held) { this.#runs.delete(run); this.#follow(); return; }
      // its last picture stays until something takes it away, which may be one more flash
      const away = held.reduce((n, a) => n + heldFlashes(a), 0); rest = { at: start.end, flashes: away }; STARTS.get(element)!.push(rest);
    });
    return run.played;
  }
  /** Whether this app plays this pack's animations. Of a pack that needs a later version of the family none plays (R5). */
  #animates(doc: any): boolean { return this.#uses('animations') && (doc.coverage?.families?.animations ?? 1) <= 1; }
  #hooks(): string[] { return this.#profile.animationHooks ?? []; }
  #moves(p: Pack, trust: Trust): SortedAnimations { if (!p.moves.has(trust)) p.moves.set(trust, sortAnimations(p.doc, trust, p.flashes)); return p.moves.get(trust)!; }
  /** What a hook starts together, before anyone is asked. */
  #together(p: Pack, hook: string, reduced = this.#still(), low = !reduced && this.#low()) {
    const key = `${reduced} ${low} ${hook}`;
    if (!p.together.has(key)) p.together.set(key, together(p.doc, this.#moves(p, 'built-in'), hook, { reduced, low }));
    return p.together.get(key)!;
  }
  /** What may play now for what the app asks. */
  #plays(p: Pack, asked: Asked): string[] {
    if (!this.#animates(p.doc)) return [];
    if (this.#answer) this.#settle(this.#answer); // a yes given to a pack that was trusted then is none now
    const { hook, id } = (asked ?? {}) as { hook?: unknown; id?: unknown }, hash = p.name.hash, yes = this.#answer, moves = this.#moves(p, this.#trust(hash));
    const may = (x: string) => mayPlay(moves, x, hash, { consent: yes && { pack: yes.pack, animations: yes.animations }, note: this.#off.has(hash) });
    if (typeof hook === 'string') return this.#hooks().includes(hook) ? this.#together(p, hook).plays.filter(may) : [];
    if (typeof id !== 'string') return [];
    const own = Object.hasOwn(p.doc.animations ?? {}, id) && !Object.hasOwn(p.doc.effects ?? {}, id) ? p.doc.animations[id] : null;
    if (own?.trigger && (!this.#hooks().includes(own.trigger) || !this.#together(p, own.trigger).plays.length)) return []; // where its hook plays nothing, the person wasn't asked about it
    const to = standInFor(p.doc, id, 'web', () => false, { reduced: this.#still(), low: this.#low() }); // this receiver draws no effect, so each gives way to its fallback
    return to && 'animation' in to && may(to.animation) ? [to.animation] : [];
  }
  /** Follows the marked elements as long as something plays, or a picture moves, that couldn't on or around one. */
  #follow(): void {
    const long = [...this.#runs].filter((x) => x.long);
    if (!this.#moving.size && !long.length) { this.#marks?.end(); this.#marks = null; return; }
    if (this.#marks) return;
    this.#marks = this.#page.marks(() => { for (const x of [...this.#runs]) if (x.long && this.#page.holds(x.element)) x.stop(); this.#draw([...this.#moving]); });
    for (const x of long) this.#marks.around(x.element);
    for (const { element } of this.#moving) { const e = element.deref(); if (e) this.#marks.around(e); }
  }
  /** Stops what may no longer play, or no longer in this way. The app may ask again. */
  #halt(all = false): void { const p = this.#current; for (const x of [...this.#runs]) if (all || x.load !== p?.load || this.#plays(p, x.asked).join() !== x.all) x.stop(); this.#draw(); }

  // ---- the pack's pictures (R5 to R8) ----
  /**
   * Shows the pack's picture for this slot in an `<img>` of the app's, and keeps it right from then on: with another pack
   * or none, another answer, reduced motion, low-power mode, the way out. Where the pack has none that can be shown, the
   * element's own picture stays. Calling it again changes nothing. An app that puts another picture there itself has the
   * element back, until it calls this again.
   * @param slot null gives the element back with its own picture
   * @param nth which one, of a slot that holds a list (`cover.missing`); past its end it starts again
   */
  show(element: object, slot: string | null, nth = 0): void {
    this.#page.picture(element); // throws for what is no such element
    let place = this.#placeOf.get(element);
    if (place && this.#taken(place, element)) place = undefined;
    if (slot === null) { this.#leave(element); return; }
    if (!place) {
      HOLDERS.get(element)?.(element); HOLDERS.set(element, this.#leave);
      place = { element: new WeakRef(element), slot, nth, on: null, stood: null, rest: null, needs: new Set() }; this.#places.add(place); this.#placeOf.set(element, place);
    }
    place.slot = slot; place.nth = Number.isInteger(nth) && nth > 0 ? nth : 0;
    this.#draw([place]);
  }
  /** Gives an element back with its own picture, if it is this receiver's. */
  readonly #leave = (element: object): void => {
    const place = this.#placeOf.get(element);
    if (!place || this.#taken(place, element)) return;
    try { this.#put(place, element, null); } finally { this.#forget(place, element); this.#follow(); }
  };
  #forget(place: Place, element?: object): void {
    this.#places.delete(place); this.#moving.delete(place); this.#need(place, new Set());
    if (element) { this.#placeOf.delete(element); if (HOLDERS.get(element) === this.#leave) HOLDERS.delete(element); }
  }
  /** What an element needs from now on. What nobody needs any more gives its address back. */
  #need(place: Place, needs: Set<Picture>): void {
    for (const x of needs) x.users++;
    for (const x of place.needs) if (!--x.users && x.state !== 'failed') this.#quietly(() => x.drop());
    place.needs = needs;
  }
  /** The app has put something else there since, so the element is its own again. */
  #taken(place: Place, element: object): boolean {
    if (!place.on || this.#page.keepsPicture(element, place.on.address)) return false;
    this.#quietly(() => this.#page.releasePicture(element, place.stood!));
    this.#forget(place, element);
    return true;
  }
  #put(place: Place, element: object, picture: Picture | null): void {
    if (place.on === picture) return;
    if (picture) { const stood = place.stood ?? this.#page.picture(element); this.#page.putPicture(element, picture.address); place.stood = stood; } else {
      // an element goes on drawing what it has until the next picture has loaded, and the app's own may be slow or gone
      const { rest } = place; if (rest?.address) this.#quietly(() => this.#page.putPicture(element, rest.address));
      this.#page.putPicture(element, place.stood!); place.stood = null;
    }
    place.on = picture; place.rest = null;
  }
  /** Whether the app has this slot and takes its family from this pack. */
  #has(doc: any, slot: string): boolean { const family = slotFamily(slot); return (this.#profile.slots ?? []).includes(slot) && this.#uses(family) && (doc.coverage?.families?.[family] ?? 1) <= 1; }
  /** Whether pictures of this pack may move for this person now. */
  #mayMove({ name: { hash } }: Pack): boolean {
    if (this.#answer) this.#settle(this.#answer);
    return !this.#still() && !this.#low() && !this.#off.has(hash) && (!policy.consent.animations.trust.includes(this.#trust(hash)) || this.#answer?.animations === true);
  }
  /** The picture for a choice, loading from its first use on. */
  #picture(g: Gallery, c: Choice): Picture {
    const key = `${c.cut} ${c.path}`, known = g.made.get(key);
    if (known) return known;
    let done = () => {}, unload = () => {};
    const made: Picture = { ...c, state: 'loading', address: '', users: 0, loaded: new Promise((f) => { done = f; }), drop: () => { if (made.state !== 'failed' && g.made.get(key) === made) g.made.delete(key); unload(); if (made.address) this.#dropAddresses([made.address]); made.address = ''; done(); } };
    g.made.set(key, made);
    const end = (ok: boolean) => { if (made.state !== 'loading' || g.made.get(key) !== made) return; made.state = ok ? 'ready' : 'failed'; if (ok) done(); else made.drop(); if (this.#current?.gallery === g) this.#draw(); };
    try {
      const bytes = g.files.get(c.path)!, media = mediaOf(assetsOf(g.doc).find(({ asset }) => asset.path === c.path)!.asset) ?? 'application/octet-stream';
      if (c.cut && !g.still.has(c.path)) g.still.set(c.path, stillDrawing(utf8Text(bytes) ?? ''));
      const text = c.cut ? g.still.get(c.path)! : null;
      if (c.cut && text === null) { made.state = 'failed'; done(); return made; }
      made.address = this.#page.address(text === null ? bytes : new TextEncoder().encode(text), media);
      unload = this.#page.loadPicture(made.address, end);
    } catch { made.state = 'failed'; made.drop(); }
    return made;
  }
  /** The first of them that can be shown; null when none can, and undefined while that isn't known. Notes each it had to ask. */
  #first(g: Gallery, list: Choice[], asked: Set<Picture>): Picture | null | undefined {
    for (const c of list) { const x = this.#picture(g, c); asked.add(x); if (x.state !== 'failed') return x.state === 'ready' ? x : undefined; }
    return null;
  }
  #choices(g: Gallery, { slot, nth }: Place, may: boolean): Choice[] { return this.#has(g.doc, slot) ? picturesFor(g.doc, slot, g.moves, (path) => g.out.has(path), may, nth) : []; }
  /** What a pack on its way still has to load for the app's elements. */
  #loading(g: Gallery): Promise<void>[] {
    const asked = new Set<Picture>();
    for (const place of this.#places) if (place.element.deref()) for (const may of [false, true]) this.#first(g, this.#choices(g, place, may), asked);
    return [...asked].filter((x) => x.state === 'loading').map((x) => x.loaded);
  }
  /**
   * Brings elements in line with what holds now, all of them unless it is told which. A picture moves only where a still one
   * of the pack has loaded and is held, so that it can be stopped in one step whatever comes after it. Never throws.
   */
  #draw(some?: Place[]): void {
    const p = this.#current;
    let may = false;
    this.#quietly(() => { may = !!p && this.#places.size > 0 && this.#mayMove(p); });
    for (const place of some ?? [...this.#places]) this.#quietly(() => {
      const element = place.element.deref();
      if (!element) { this.#forget(place); return; }
      if (this.#taken(place, element)) return;
      const needed = new Set<Picture>();
      try { this.#place(p, place, element, may, needed); } catch { if (place.on) this.#put(place, element, null); } finally { // who doesn't know whether it may move doesn't let it
        for (const x of [place.on, place.rest]) if (x) needed.add(x);
        this.#need(place, needed);
      }
    });
    if (!some && p) for (const x of [...p.gallery.made.values()]) if (!x.users && x.state !== 'failed') this.#quietly(() => x.drop());
    this.#quietly(() => this.#follow());
  }
  #place(p: Pack | null, place: Place, element: object, may: boolean, needed: Set<Picture>): void {
    if (!p) { this.#moving.delete(place); this.#put(place, element, null); return; }
    const g = p.gallery, all = may ? this.#choices(g, place, true) : [];
    if (all.some((c) => !c.cut && g.moves.has(c.path))) { this.#moving.add(place); this.#marks?.around(element); } else this.#moving.delete(place);
    const quiet = this.#first(g, this.#choices(g, place, false), needed), free = this.#moving.has(place) && !!quiet && !this.#page.holds(element);
    const now = free ? this.#first(g, all, needed) : quiet, on = place.on, stays = !!on && g.made.get(`${on.cut} ${on.path}`) === on && (free || on.cut || !g.moves.has(on.path));
    if (now !== undefined) this.#put(place, element, now); else if (!stays) this.#put(place, element, quiet ?? null); // nothing of another pack, and nothing that may not move, while the right one loads
    place.rest = place.on && !place.on.cut && g.moves.has(place.on.path) ? quiet ?? null : null;
  }
  #close(g: Gallery): void { for (const x of g.made.values()) x.drop(); g.made.clear(); }

  // ---- the start of a page (R9) ----
  /** Takes away what was drawn before the check, in one step. */
  #unstart(): void {
    const start = this.#start;
    if (!start) return;
    this.#start = null; clearTimeout(this.#timer);
    if (!this.#current) this.#quietly(() => this.#show());
    this.#quietly(() => start.drop());
    if (!this.#current) this.#stands(null);
  }
  /** Nothing was checked in time: the early values go, and the app hears it. A load goes on, and what is stored stays, since nothing is known to be wrong with it. */
  #expire(): void { this.#unstart(); this.#quietly(() => this.#starting?.late?.()); }
  /**
   * Gives the app what the next start may draw: this person's pack as it is now, or nothing. What can't be stored takes the
   * old one with it. A pack that is `gone` counts for every tab. One that was `chosen` does too, unless another tab stored
   * something else since its `load()` began (`was`): nobody knows which choice is the newer one, so nothing stays. "Nothing" is a
   * note too, another one each time, or a pack that was chosen and taken away meanwhile would leave no trace. One whose
   * contexts `changed` is written again only where the stored text is still this tab's own.
   */
  #keep(why: 'chosen' | 'changed' | 'gone', was: string | null = null): void {
    const s = this.#starting, p = this.#current;
    if (!s?.keep) return;
    let key: string | null = null, text: string | null = null;
    try {
      if (why === 'changed' && (this.#text === null || s.kept!() !== this.#text)) return;
      const person = why !== 'gone' && p ? s.person!() : null;
      if (p && typeof person === 'string' && person === this.#person) {
        const plan = contextPlan(p.doc, this.#profile, selectableContexts(p.doc, this.#profile, SELF)), said = Object.fromEntries(plan.flatMap(({ modifier: m, app }) => (app.includes(this.#said[m]) ? [[m, this.#said[m]]] : []))), reduced = this.#reduced || this.#said.motion === 'reduced';
        key = JSON.stringify([p.load, said, reduced]);
        if (why === 'changed' && key === this.#stored) return;
        const blocks = startBlocks(p.doc, this.#profile, SELF, this.#without);
        text = JSON.stringify({ format: 'icetheme-start', by: this.#key!.by, person, pack: p.name.hash, name: `${p.name.id}@${p.name.version}`, blocks, plan, said, reduced } satisfies StartRecord);
        if (!readRecord(text, this.#key!)) text = null; // the next start would refuse it, such as one that is too long
        if (why === 'chosen') { const now = s.kept!(); if (now !== was && now !== text && (now === null || now !== this.#text)) text = null; }
      }
    } catch { text = null; }
    this.#text = null; this.#stored = key;
    try { s.keep(text ?? nothing()); this.#text = text; } catch { this.#quietly(() => s.keep!(null)); this.#quietly(() => s.keep!(nothing())); } // once it's empty there is room for the note
  }

  /** Takes the pack off the page, and gives up one that is on its way. When it throws, the page failed: the pack's sheets are empty, and another call takes the rest away. */
  remove(): void {
    this.#load?.stop.abort(); this.#load = null;
    try { this.#take(); } finally { this.#unstart(); this.#keep('gone'); }
  }
  #take(): void {
    const old = this.#current;
    if (!old && !this.#left) return;
    this.#current = null; this.#answer = null; this.#left = true; this.#sure(); this.#halt();
    try { this.#show(); } finally { if (old) { this.#drop(old); old.used = []; } this.#waits = null; this.#last = ''; this.#guard(); }
  }

  /** The same, and the receiver no longer follows the page. What was stored for the next start stays. */
  close(): void { this.#closed = true; this.#stop(); this.#load?.stop.abort(); this.#load = null; try { this.#take(); } finally { this.#unstart(); this.#places.clear(); this.#moving.clear(); this.#follow(); } }

  /** The pack's pictures and style sheets that R7 and the answers let be drawn now, by their paths. A picture that moves and isn't among them may only be shown still, which `show()` does by itself. Whether each can be decoded is another question (`undecodable`). */
  usable(): string[] { const p = this.#current; return p && this.#trust(p.name.hash) === p.level.trust ? this.#usable(p, p.level.sorted) : []; }

  state(): State {
    const p = this.#current, yes = this.#answer, uses = p && this.#uses('web-css'), animates = p && this.#animates(p.doc);
    const never = new Map(animates ? this.#moves(p, p.level.trust).refused.map((r) => [r.id, r.message]) : []);
    const hooks = animates ? this.#hooks().filter((h) => Object.values<any>(p.doc.animations ?? {}).some((a) => a.trigger === h)).map((hook) => { const { flashes } = this.#together(p, hook); return { hook, flashes, ...(flashes > policy.motion.maxFlashesPerSecond ? { never: `together they flash ${perSecond(flashes)}; nobody can allow that` } : {}) }; }) : [];
    return {
      pack: p && { ...p.name }, trust: p && p.level.trust, waiting: p ? consentNeeds({ needs: new Map([...p.level.sorted.needs].filter(([path]) => uses || !p.level.sorted.sheets.has(path))) }, animates ? couldPlay(p.doc, this.#moves(p, p.level.trust), 'web', this.#hooks(), (h, now) => this.#together(p, h, !!now.reduced, !!now.low)) : []).map((c) => ({ ...c, files: [...c.files], reasons: [...c.reasons], ...(c.animations ? { animations: c.animations.map((a) => ({ ...a })) } : {}) })) : [],
      withheld: uses && p.doc.extensions?.web?.length ? this.#withheld(p) ?? this.#waits : null,
      answers: { 'style-sheet': yes?.sheet ?? false, motion: yes?.motion ?? false, animations: yes?.animations ?? false }, sheets: [...p?.used ?? []],
      declined: (p?.level.sorted.declined ?? []).map(({ path, rule, message }) => ({ path, rule, message })), undecodable: (p?.undecodable ?? []).map((u) => ({ ...u })),
      animations: { counted: animates ? Object.keys(p.doc.animations ?? {}).map((id) => { const no = never.get(id), flashes = p.flashes.get(id); return { id, ...(flashes === undefined ? {} : { flashes }), ...(no ? { never: no } : {}) }; }) : [], hooks }, pictures: [...this.#places].filter((x) => { const e = x.element.deref(); return e && (!x.on || this.#page.keepsPicture(e, x.on.address)); }).map(({ slot, on }) => ({ slot, file: on?.path ?? null, still: on?.cut ?? false })), off: !!p && this.#off.has(p.name.hash),
      contexts: p ? this.#contexts(p) : {}, reducedMotion: this.#still(), unknownFonts: p ? unknownFonts(this.#profile, this.#without) : [],
    };
  }

  // ---- what holds now ----
  #uses(family: string) { return Object.hasOwn(this.#profile.capabilities, family); }
  /** Reduced motion counts whoever asks for it: either of the app's calls, the system, or the class or setting that stands for it in the profile. */
  #still() { const c = this.#profile.contexts?.motion; return this.#reduced || this.#said.motion === 'reduced' || this.#page.reducedMotion() || (c?.source === 'fixed' ? c.value === 'reduced' : !!c?.values?.reduced && this.#page.shows(c.values.reduced)); }
  /** The app's low-power mode, which has to be told apart from reduced motion: only heavy animations give way. */
  #low() { const how = this.#profile.contexts?.motion?.values?.low; return this.#said.motion === 'low' || (!!how && this.#page.shows(how)); }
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
    return a !== null && typeof a === 'object' && typeof a.pack === 'string' ? { pack: a.pack, sheet: a['style-sheet'] === true, motion: a.motion === true, animations: a.animations === true, trust: this.#trust(a.pack) } : null;
  }
  #hold(answers: Map<string, Held>, a: Answer | null | undefined) { const held = this.#held(a); if (held) answers.set(held.pack, held); }
  /** When trust was withdrawn, every answer goes with it (R7). */
  #settle(held: Held): void {
    const now = this.#trust(held.pack);
    if (LEVELS.indexOf(now) < LEVELS.indexOf(held.trust)) held.sheet = held.motion = held.animations = false;
    held.trust = now;
  }

  #sort({ doc, files, drawings }: Checked, trust: Trust): SortedFiles { return sortFiles(doc, (p) => files.get(p)!, trust, undefined, drawings); }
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
  /** The files that may be drawn now by R7, with this person's answers, reduced motion and the note of R8. */
  #usable(p: Pack, sorted: SortedFiles): string[] {
    const yes = this.#answer;
    return usedFiles(sorted, p.name.hash, yes && { pack: yes.pack, 'style-sheet': yes.sheet, motion: yes.motion, animations: yes.animations }, this.#still(), this.#off.has(p.name.hash), this.#low());
  }
  /** What keeps all of a pack's style sheets out, whatever the answers are (R8). */
  #withheld(p: Pack): Withheld | null {
    return this.#off.has(p.name.hash) ? 'note' : this.#full ? 'full-screen' : this.#crowded === p.load ? 'no-place' : this.#retry ? 'too-many' : !this.#sheets ? 'no-way-out' : !this.#page.scopes ? 'no-scope' : !this.#page.contains(this.#sheets.roots) ? 'content-roots' : null;
  }
  /** Of those, the pack's style sheets in its own order, where the app uses any. */
  #allowed(p: Pack, sorted: SortedFiles): string[] {
    if (this.#withheld(p)) return [];
    const usable = new Set(this.#usable(p, sorted));
    return this.#uses('web-css') ? [...new Set<string>((p.doc.extensions?.web ?? []).map((a: any) => a.path))].filter((path) => usable.has(path)) : [];
  }

  /** `null` for a sheet that breaks out of the app's content. */
  #build(p: Pack, { trust, sorted }: Level, path: string): Extension | null {
    const addresses: string[] = [], no = new Set([...sorted.declined, ...p.undecodable].map((d) => d.path)), media = new Map(assetsOf(p.doc).map(({ asset }) => [asset.path, mediaOf(asset)])), known = new Map<string, string>();
    const addressOf = (file: string) => {
      if (no.has(file) || !p.files.has(file)) return null;
      if (!known.has(file)) { const a = this.#page.address(p.files.get(file)!, media.get(file) ?? 'application/octet-stream'); addresses.push(a); known.set(file, a); }
      return known.get(file)!;
    };
    try {
      const sheet = this.#page.extension(withAddresses(SHEET.decode(p.files.get(path)!), path, policy.trustLevels[trust].css, addressOf), this.#sheets!.roots);
      if (sheet) return { sheet, addresses };
      this.#dropAddresses(addresses); return null;
    } catch (e) { this.#dropAddresses(addresses); throw e; }
  }

  /** Something changed that may change the page. A sheet that may not be shown any more goes, whatever else fails. */
  #again(): void {
    const p = this.#current;
    if (!p) return;
    this.#halt(); // before the page is asked for anything, which may fail
    try { this.#show(); this.#keep('changed'); } catch (e) {
      let stays = new Set<string>();
      const was = p.level;
      try {
        const trust = this.#trust(p.name.hash);
        if (trust === was.trust) stays = new Set(this.#allowed(p, was.sorted)); else p.level = { trust, sorted: this.#sort(p, trust), built: new Map() }; // what the app is told is true all the same
      } catch { /* then none stays */ }
      this.#dropSheets(was, stays);
      p.used = p.used.filter((path) => stays.has(path));
      this.#guard();
      this.#last = ''; // the page isn't as it was, so the same again is something new
      throw e;
    }
  }

  /** Brings the page in line with what holds now, in one step, and looks at the reserved commands in the same. When it throws, the page is as it was. */
  #show(): void {
    const p = this.#current, attributes: Record<string, string | null> = { [PACK]: p && `${p.name.id}@${p.name.version}` };
    for (const name of this.#attributes) attributes[name] = null;
    if (!p) { this.#page.show([], attributes); this.#attributes.clear(); this.#last = ''; this.#left = false; this.#started(); this.#stands(null); return; }
    if (this.#answer) this.#settle(this.#answer);
    const trust = this.#trust(p.name.hash), was = p.level;
    const level: Level = trust === was.trust ? was : { trust, sorted: this.#sort(p, trust), built: new Map() }; // nothing of the other level is kept
    let allowed = this.#allowed(p, level.sorted);
    const holds = this.#contexts(p), contexts = Object.entries(holds).map(([m, c]) => [contextAttribute(m), c]);
    // on a screen without a marked element none comes in, and those in use stay
    const some = allowed.length, marked = !some || this.#page.marked() || this.#shipped(p.name.hash);
    if (!marked) allowed = allowed.filter((path) => p.used.includes(path));
    // neither does one where the way out has no place. With sheets in use the look sees to that
    const room = !allowed.length || p.used.length > 0 || !this.#control || this.#control.show();
    if (!room) allowed = [];
    const waits = allowed.length === some ? null : room ? 'no-marked-element' : 'no-place', now = JSON.stringify([p.load, trust, allowed, contexts]);
    if (allowed.length || waits) this.#looks.start(); // a page that can't be followed gets no sheet
    if (now === this.#last) { this.#waits = waits; this.#guard(); return; }
    const made: Extension[] = [];
    try {
      for (const path of allowed) if (!level.built.has(path)) {
        const x = this.#build(p, level, path);
        if (x) { made.push(x); level.built.set(path, x); } else level.sorted.declined.push({ path, rule: 'sanitize-css', message: `${path} doesn't stay inside the app's content` });
      }
      allowed = allowed.filter((path) => level.built.has(path));
      if (allowed.length) this.#control?.show(); // the way out comes before what it is for
      this.#page.show([p.values, ...allowed.map((path) => level.built.get(path)!.sheet)], { ...attributes, ...Object.fromEntries(contexts) });
    } catch (e) { for (const [path, x] of level.built) if (made.includes(x)) { level.built.delete(path); this.#dropAddresses(x.addresses); } throw e; }
    this.#started(); this.#last = now; this.#left = false; p.used = allowed; this.#waits = waits; this.#attributes = new Set(contexts.map(([name]) => name)); p.level = level; this.#stands({ doc: p.doc, contexts: holds });
    if (level !== was) this.#dropSheets(was);
    this.#dropSheets(level, new Set(allowed));
    this.#guard();
    if (allowed.length && this.#look(false)) { p.drawn = true; this.#looks.looked(); }
  }

  /** The page has what comes after the early values, so they go in the same step. */
  #started(): void { const s = this.#start; if (s) { this.#start = null; clearTimeout(this.#timer); this.#quietly(() => s.drop()); } }

  // ---- reserved commands (R8) ----
  #shipped(hash: string): boolean { try { return this.#sheets?.shipped?.(hash) === true; } catch { return false; } }
  /** The control and the looks are there as long as a sheet is. */
  #guard(): void {
    const used = !!this.#current?.used.length;
    if (!used) this.#quietly(() => this.#control?.hide());
    if (used || (this.#current && this.#waits)) this.#looks.start(); else this.#looks.stop();
  }
  /** Looks at the reserved commands. When a sheet broke one, all of the pack's sheets go, in the same step. Gives back whether sheets are in use. */
  #look(moving: boolean): boolean {
    const p = this.#current;
    if (!p?.used.length) return false;
    let broken: Broken[] | null, fits = true;
    try { broken = this.#page.look(p.used.map((path) => p.level.built.get(path)!.sheet), moving); fits = broken.length > 0 || !this.#control || this.#control.fits(); } catch { broken = null; } // who can't look doesn't know, and no sheet stays on that
    if (!fits) { this.#crowd(p); return false; }
    if (broken && !broken.length) return true;
    if (broken?.every((b) => b.unsure)) { this.#away(p, 'too-many'); this.#unsure(); this.#out(p); return false; }
    this.#note(p.name, broken ? 'command' : 'unknown', broken?.filter((b) => !b.unsure) ?? []);
    this.#out(p);
    return false;
  }
  /** Takes the sheets out, now that something keeps them out. */
  #out(p: Pack): void { try { this.#show(); } catch { this.#dropSheets(p.level); p.used = []; this.#last = ''; this.#guard(); } }
  /** The app hears that sheets went which had been drawn. */
  #away(p: Pack, why: 'no-place' | 'too-many'): void {
    const tell = this.#sheets?.away, pack = { ...p.name };
    if (tell && p.drawn) queueMicrotask(() => tell(pack, why));
    p.drawn = false;
  }
  /** Keeps the sheets out for a while, and then tries them again: a harmless one doesn't stay out because there was too much to check. */
  #unsure(): void { this.#retry?.(); this.#retry = this.#page.later(AGAIN, () => { this.#retry = null; this.#quietly(() => this.#again()); }); }
  #sure(): void { this.#retry?.(); this.#retry = null; }
  /** With the sheets in use the control stands on a marked element wherever it is put. If it has a place without them it is their doing, and they stay out: in again and out again at every change would show. Otherwise they wait for a place. That is no note, as no command broke, but the app hears of it if they had been drawn. */
  #crowd(p: Pack): void {
    this.#away(p, 'no-place'); this.#crowded = p.load; this.#out(p);
    let free = true;
    try { free = this.#control!.show(); } catch { /* as if it had one: then they stay out */ }
    if (!free) { this.#crowded = 0; this.#waits = 'no-place'; }
    this.#guard();
  }
  /** Notes that a pack's sheets are off, and tells the app once the receiver is done. */
  #note(pack: PackName, because: SheetsOff['because'], broken: Broken[] = []): void {
    if (this.#off.has(pack.hash)) return;
    this.#off.add(pack.hash);
    if (pack.hash === this.#current?.name.hash) this.#halt(true); // without asking the page, which may fail
    const tell = this.#sheets?.off, note: SheetsOff = { pack: { ...pack }, because, commands: [...new Set(broken.map((b) => b.command))] };
    if (tell) queueMicrotask(() => tell(note));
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
    this.#close(p.gallery);
    this.#dropSheets(p.level);
    this.#quietly(() => this.#page.empty(p.values));
    for (const f of p.fonts) this.#quietly(() => this.#page.dropFont(f));
  }
}
