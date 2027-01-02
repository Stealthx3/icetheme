// SPDX-License-Identifier: MIT
// The start of a page (R9): a pack's values before its check. That only the receiver's own values are drawn, only for the
// same checker, pack and person, and that the check replaces or removes them in one step.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { WebReceiver, type Starting } from '../receivers/web/src/receiver.ts';
import { startKey } from '../receivers/web/src/key.ts';
import { CHECKER, drawStart, isValue, LIMITS, LINK, readRecord, startOn, writeBlocks, type StartOptions, type StartRecord, type ValueBlock } from '../receivers/web/src/start.ts';
import { startFile } from '../receivers/web/src/host.ts';
import { contextPlan, listTargets, startBlocks, valueBlocks } from '../receivers/web/src/values.ts';
import { roles } from '../src/data.ts';
import { targetsOf } from '../src/targets.ts';
import { fontStack } from '../src/webplan.ts';
import { MissingFile, type PackSource } from '../receivers/web/src/pack.ts';
import { httpSource } from '../receivers/web/src/source.ts';
import { built, FakePage, iceRom, readJson, type Built } from './web-page.ts';

const SELF = { id: 'web', platformSettings: { 'reduced-motion': '(prefers-reduced-motion: reduce)', contrast: '(prefers-contrast: more), (forced-colors: active)' } };
const DARK = '.r-v2-dark', LIGHT = '.r-v2-light', MORE = '(prefers-contrast: more)', REDUCED = '(prefers-reduced-motion: reduce)';
const PACKS = ['spec/samples/full', 'spec/samples/minimal', 'packs/icerom-default', 'packs/icerom-contrast-light', 'packs/glacier'];

/** A sheet, of whose rules only a variable can be taken out. */
class Text { text = ''; get cssRules() { return [{ cssRules: [{ style: { removeProperty: (n: string) => { this.text = this.text.replaceAll(new RegExp(`\\n *${n}: [^;]*;`, 'g'), ''); return ''; } } }] }]; } }
/** A document before the receiver is there: what the early script and the receiver look at. */
class Doc {
  attributes: Record<string, string> = {};
  classes = [DARK];
  media: string[] = [];
  adoptedStyleSheets: { text: string }[] = [{ text: 'the app' }];
  link: { attributes: Record<string, string>; on: boolean; sheet?: object } | null = null;
  defaultView = (() => { const doc = this; return { CSSStyleSheet: class extends Text { replaceSync(t: string) { this.text = t; } }, performance, clearTimeout, setTimeout: (f: () => void, ms: number) => { const t = setTimeout(f, ms); t.unref(); return t; }, matchMedia: (q: string) => ({ matches: doc.media.includes(q) }) }; })();
  documentElement = { matches: (s: string) => { if (/[{}]/.test(s)) throw new SyntaxError('no selector'); return this.classes.includes(s); }, getAttributeNames: () => Object.keys(this.attributes), setAttribute: (n: string, v: string) => { this.attributes[n] = v; }, removeAttribute: (n: string) => { delete this.attributes[n]; } };
  querySelector() { const l = this.link; return l?.on ? { sheet: l.sheet ?? null, getAttribute: (n: string) => l.attributes[n] ?? null, remove: () => { l.on = false; } } : null; }
  text() { return this.adoptedStyleSheets.slice(1).map((s) => s.text).join('\n'); }
}
const source = (b: Built) => b.source;
/** An app with a storage, and the receiver on a page that begins as the document stands. */
function app({ doc = new Doc(), store = { text: null as string | null }, person = 'a' as string | null, build = '1', more = {} as Partial<Starting>, page = new FakePage(), profile = iceRom() } = {}) {
  const calls: (string | null)[] = [], who = { person };
  page.conditions = doc.classes; page.attributes = { ...doc.attributes }; page.early = startOn(doc);
  const receiver = new WebReceiver({ page, profile, start: { build, person: () => who.person, keep: (t) => { calls.push(t); store.text = t; }, kept: () => store.text, ...more } });
  return { receiver, page, store, calls, who, doc };
}
const KEY = startKey(iceRom(), '1'), wait = (ms: number) => new Promise((done) => { setTimeout(done, ms); });
/** The pack whose values are stored; null where nothing of any pack or person is. */
const packIn = ({ text }: { text: string | null }): string | null => { const r = text === null ? {} : JSON.parse(text); if (!r.pack) assert.deepEqual(Object.keys(r).filter((k) => !['format', 'none'].includes(k)), []); return r.pack ?? null; };
const begin = (store: { text: string | null }, more: Partial<StartOptions> = {}, doc = new Doc()) => ({ doc, drawn: drawStart(doc, { key: KEY, person: 'a', stored: store.text, ...more }) });
/** The text that is stored after one visit with this pack. */
async function visited(b = built('packs/icerom-default'), before: (r: WebReceiver) => void = () => {}) { const a = app(); before(a.receiver); assert.equal((await a.receiver.load(source(b))).outcome, 'applied'); return a; }

test('before the check every value is the one that comes after it, but for durations and the fonts that the pack brings', () => {
  const typeOf = new Map(roles.roles.map((r) => [r.id, r.type]));
  for (const where of PACKS) for (const profile of [iceRom(), readJson('profiles/icerom.json')]) {
    const { doc } = built(where), fonts = { registered: {}, without: () => '' }, early = startBlocks(doc, profile, SELF, () => ''), late = valueBlocks(doc, profile, SELF, fonts);
    assert.deepEqual(early.map((b) => [b.selectors, b.media]), late.map((b) => [b.selectors, b.media]), where);
    const brought: string[] = (doc.fonts ?? []).map((f: any) => f.family), of = new Map(targetsOf(profile).map((t) => [t.name, t]));
    for (const [i, b] of late.entries()) {
      const mine = new Map(early[i].values);
      for (const [name, value] of b.values) {
        const t = of.get(name), role = roles.roles.find((r) => `--ice-${r.id.replace(/\./g, '-')}` === (t?.kind === 'alias' ? profile.aliases[name] : name));
        const type = t && t.kind !== 'alias' ? (t.part === 'duration' || t.part === 'delay' ? 'duration' : typeOf.get(t.from) ?? profile.appTokens?.[Number(t.path.split('/')[2])]?.type) : role && typeOf.get(role.id);
        if (type === 'duration' || type === 'transition') assert.equal(mine.has(name), false, `${where} ${name}`);
        else if (/Font|typo/i.test(String(type)) && brought.length) assert.ok(!brought.some((f) => mine.get(name)?.includes(f)), `${where} ${name}: ${mine.get(name)}`);
        else assert.equal(mine.get(name), value, `${where} ${name}`);
        assert.ok(isValue(value), `${where} ${name}: ${value}`);
      }
      for (const [name, value] of mine) assert.ok(!value.startsWith('var(') || mine.has(value.slice(4, -1)) || b.values.length < 20, `${where}: ${name} names ${value}, which isn't there`);
    }
  }
});

test('what the writer can not write is no value', () => {
  for (const good of ['#', 'url(x)', 'URL("x")', 'red;color:blue', 'red}', '{', '}a{b:c', 'image-set("x" 1x)', 'src("x")', 'rgb(0 0 0', 'rgb(0 0 0))', '"open', "'open", '"a\nb"', 'a\\', '\\75rl(x)', 'ur\\6c(x)', '/*', 'a/*b*/c', '<!--', '@import', 'red!important', 'attr(x)', 'env(x)', 'calc(1px + 1px)', 'element(#x)', 'expression(x)', 'paint(x)', '', ' ', '1px;', 'a:b', 'a=b', 'var(--x);', 'x'.repeat(20001), null, 1, ['red'], undefined]) assert.equal(isValue(good), false, String(good).slice(0, 40));
  for (const ok of ['rgb(0 51 255 / 0.5)', 'oklch(0.7 0.1 0)', 'color(display-p3 1 0 0)', '-1e+30px', '1.5', '0.5em', '50%', '"Evil\\"; } *", sans-serif', '"a\\a b"', "'Noto Sans'", '-apple-system, system-ui', 'var(--ice-color-text)', 'cubic-bezier(0.2, 0, 0, 1)', 'none', 'initial', '400 16px/1.5 "Arial"', 'linear-gradient(180deg, rgb(255 0 0) 0%, rgb(0 0 255) 100%)', '0px 2px 4px -1px rgb(0 0 0 / 0.5), inset 0px 1px 0px 0px rgb(1 2 3)']) assert.equal(isValue(ok), true, ok);
  const from = performance.now();
  for (const t of ['1', '"', 'a', '-', '(', 'rgb(', '\\', '/', '/*', ' ', '1.', '1e', '"\\']) isValue(t.repeat(Math.floor(20000 / t.length)));
  assert.ok(performance.now() - from < 1000);
});

test('a stored start is drawn for the same checker, person and pack, and for no other', async () => {
  const b = built('packs/icerom-default'), { store } = await visited(b), other = `sha256:${'0'.repeat(64)}`;
  const { doc, drawn } = begin(store);
  assert.equal(drawn, true);
  assert.match(doc.text(), /--r-color-bg: rgb\(/);
  assert.equal(doc.attributes['data-ice-pack'], `${b.doc.pack.id}@${b.doc.pack.version}`);
  assert.equal(begin(store, { pack: b.doc.hash }).drawn, true);
  const fresh = JSON.stringify([new Doc().attributes, new Doc().text()]);
  const no: [string, Partial<StartOptions>][] = [['another build', { key: startKey(iceRom(), '2') }], ['another app', { key: startKey({ ...iceRom(), app: 'icefin' }, '1') }], ['another profile', { key: startKey({ ...iceRom(), version: '9.9.9' }, '1') }], ['another person', { person: 'b' }], ['nobody', { person: undefined }], ['another pack', { pack: other }], ['no pack', { pack: null }], ['nothing stored', { stored: null }], ['no JSON', { stored: '{' }]];
  for (const [what, more] of no) { const r = begin(store, more); assert.deepEqual([r.drawn, JSON.stringify([r.doc.attributes, r.doc.text()])], [false, fresh], what); }
  const spoilt: [string, (r: any) => void][] = [
    ['another checker', (r) => { r.by = r.by.replace(/\d/, '9'); }], ['an address in a value', (r) => { r.blocks[0].values[0][1] = 'url(https://x.invalid/)'; }], ['a second rule in a value', (r) => { r.blocks[0].values[0][1] = 'red} body{display:none'; }],
    ['a property that is no variable', (r) => { r.blocks[0].values[0][0] = 'background'; }], ['a rule in a name', (r) => { r.blocks[0].values[0][0] = '--a:1}b{--c'; }], ['a rule in a selector', (r) => { r.blocks[0].selectors[0] = 'a{}:root'; }], ['a comment in a selector', (r) => { r.blocks[0].selectors[0] = ':root/*'; }],
    ['a rule in a query', (r) => { r.blocks.at(-1).media = [['(x)){}@import "y";']]; }], ['no list', (r) => { r.blocks = {}; }], ['no blocks', (r) => { r.blocks = []; }], ['another attribute', (r) => { r.plan[0].attribute = 'onclick'; }], ['a list for a text', (r) => { r.said = { scheme: ['dark'] }; }],
    ['a name that is none', (r) => { r.name = 'x y'; }], ['a name that the profile lacks', (r) => { r.blocks[0].values[0][0] = '--mine'; }], ['a marked button', (r) => { r.blocks[0].selectors[0] = '[data-ice-command]'; }], ['one below the root', (r) => { r.blocks[0].selectors[0] += ' [data-ice-command]'; }], ['a look at what is typed', (r) => { r.blocks[0].selectors[0] += ' input[value^="a"]'; }], ['a look at what is inside', (r) => { r.blocks[0].selectors[0] += ':has(input)'; }],
    ['a query that no profile has', (r) => { r.blocks.at(-1).media = [['(min-width: 1px)']]; }], ['a query that another profile may have', (r) => { r.blocks.at(-1).media = [['(prefers-reduced-transparency: reduce)']]; }], ['a context that the pack lacks, in a selector', (r) => { r.blocks[0].selectors[0] = r.blocks[0].selectors[0].replace(':root', ':root[data-ice-context-mine="x"]'); }], ['the attribute of another modifier', (r) => { r.plan[0].attribute += 'x'; }], ['a context shown another way than the profile says', (r) => { const on = r.plan.find((p: any) => p.page.length); on.page[0][1] = { media: '(prefers-contrast: more)', condition: Object.values<any>(on.page[0][1]).flat()[0] }; }], ['a way for a modifier that the profile lacks', (r) => { const on = r.plan.find((p: any) => p.page.length); on.modifier = 'mine'; on.attribute = 'data-ice-context-mine'; }], ['a default that is no context', (r) => { r.plan[0].default = 'mine'; }], ['a condition that the profile lacks', (r) => { r.plan[0].page[0][1] = { condition: '.other' }; }],
    ['too many values', (r) => { r.blocks = [{ ...r.blocks[0], values: Array.from({ length: LIMITS.values + 1 }, () => [r.blocks[0].values[0][0], 'red']) }]; }], ['too many selectors', (r) => { const v = r.blocks[0].selectors[0]; r.blocks[0].selectors = Array.from({ length: LIMITS.selectors + 1 }, () => v); }], ['too long', (r) => { r.person = 'a'; r.more = 'x'.repeat(LIMITS.characters); }],
    ['null in the plan', (r) => { r.plan = [null]; }], ['null in the blocks', (r) => { r.blocks = [null]; }], ['another format', (r) => { r.format = 'x'; }],
  ];
  for (const [what, spoil] of spoilt) { const r = JSON.parse(store.text!); spoil(r); const at = begin({ text: JSON.stringify(r) }); assert.deepEqual([at.drawn, JSON.stringify([at.doc.attributes, at.doc.text()])], [false, fresh], what); }
  // a page that fails is left as it was
  for (const fail of [(d: Doc) => { d.defaultView.matchMedia = () => { throw new Error('no'); }; }, (d: Doc) => { d.defaultView.CSSStyleSheet = class extends Text { replaceSync() { throw new Error('no'); } }; }]) { const d = new Doc(); fail(d); assert.deepEqual([begin(store, {}, d).drawn, JSON.stringify([d.attributes, d.text()])], [false, fresh]); }
});

test('the contexts are those of this start, whatever held at the last one', async () => {
  const modes = (d: any) => { const base = d.variants.default; d.modifiers = { scheme: { contexts: ['dark', 'light'], default: 'dark' }, preset: { contexts: ['default', 'high-contrast', 'calm'], default: 'default' }, motion: { contexts: ['full', 'reduced'], default: 'full' } }; d.variants = Object.fromEntries(['default', 'scheme=light', 'preset=high-contrast', 'preset=calm', 'motion=reduced', 'scheme=light,preset=high-contrast', 'scheme=light,preset=calm', 'scheme=light,motion=reduced', 'preset=high-contrast,motion=reduced', 'preset=calm,motion=reduced', 'scheme=light,preset=high-contrast,motion=reduced', 'scheme=light,preset=calm,motion=reduced'].map((k) => [k, base])); d.overlays = {}; };
  const { store } = await visited(built('packs/icerom-default', {}, modes)), at = (d: Doc, more: Partial<StartOptions> = {}) => { assert.equal(begin(store, more, d).drawn, true); return ['scheme', 'preset', 'motion'].map((m) => d.attributes[`data-ice-context-${m}`]).join(); };
  const page = (classes: string[], media: string[] = []) => { const d = new Doc(); d.classes = classes; d.media = media; return d; };
  assert.deepEqual([at(page([DARK])), at(page([LIGHT])), at(page([DARK], [MORE])), at(page([LIGHT], [REDUCED])), at(page([DARK]), { reducedMotion: true })], ['dark,default,full', 'light,default,full', 'dark,high-contrast,full', 'light,default,reduced', 'dark,default,reduced']);
  // the app's own switch as it stood last, unless the app says it anew
  const off = await visited(built('packs/icerom-default', {}, modes), (r) => r.setReducedMotion(true));
  const d = new Doc(); begin(off.store, {}, d); assert.equal(d.attributes['data-ice-context-motion'], 'reduced');
  const e = new Doc(); begin(off.store, { reducedMotion: false }, e); assert.equal(e.attributes['data-ice-context-motion'], 'full');
  // the same contexts as the receiver finds after the check
  for (const [classes, media] of [[[DARK], []], [[LIGHT], [MORE]]] as [string[], string[]][]) { const doc = page(classes, media); begin(store, {}, doc); const a = app({ doc, store }); a.page.system.media = media; await a.receiver.load(source(built('packs/icerom-default', {}, modes))); assert.deepEqual(a.page.attributes, doc.attributes); }
});

test('the check takes the place of the early values in one step, and a failed one takes them away', async () => {
  const good = built('packs/icerom-default'), { store } = await visited(good);
  const start = () => { const { doc } = begin(store), a = app({ doc, store: { ...store } }), steps: string[] = []; let same = false; const taken = doc.adoptedStyleSheets; a.page.on.show = () => { same = true; steps.push(doc.text() ? 'early still there' : 'early gone before'); }; Object.defineProperty(doc, 'adoptedStyleSheets', { get: () => list, set: (v) => { list = v; queueMicrotask(() => { if (!same) steps.push('a frame without either'); }); } }); let list = taken; return { ...a, steps }; };
  const a = start(); assert.equal(a.page.history.length, 0, 'the receiver alone changes nothing');
  const loading = a.receiver.load(source(good)); await null; assert.ok(a.doc.text()); await loading;
  assert.deepEqual([a.steps, a.doc.text(), a.page.history.length, a.receiver.state().pack?.hash], [['early still there'], '', 1, good.doc.hash]);
  assert.match(a.page.texts()[0], /ms|[\d.]s/, 'durations come with the check');
  // refused, unreadable, and another pack than the one that was drawn. Only where nobody gave an answer does it stay stored
  const broken = built('packs/icerom-default'); broken.source.compiled = new TextEncoder().encode(new TextDecoder().decode(broken.source.compiled).replace('"version"', '"vers1on"'));
  const offline = async () => { throw new Error('offline'); }, missing = async () => { throw new MissingFile('compiled.json'); }, answers = (status: number) => httpSource('https://app.invalid/x/', async () => (status === 301 ? { ok: false, status: 0, type: 'opaqueredirect', body: null } as Response : new Response('<html>Sign in</html>', { status }))), cut = httpSource('https://app.invalid/x/', async () => new Response(new ReadableStream({ start(c) { c.enqueue(good.source.compiled.slice(0, 9)); }, pull(c) { c.error(new TypeError('cut off')); } })));
  for (const [bad, kept] of [[source(broken), false], [answers(200), false], [answers(301), false], [answers(401), false], [answers(403), false], [answers(404), false], [answers(410), false], [answers(408), true], [answers(429), true], [answers(500), true], [answers(503), true], [httpSource('https://app.invalid/x/', async () => { throw new TypeError('no network'); }), true], [cut, true], [{ document: missing, file: missing }, false], [{ document: offline, file: offline }, true], [{ document: source(good).document, file: offline }, true]] as [PackSource, boolean][]) {
    const b = start(), r = await b.receiver.load(bad); // without a network nobody knows, so nothing stays on the page, and the next start has it again
    assert.deepEqual([r.outcome, b.doc.text(), b.page.attributes, b.page.texts(), b.store.text, packIn(b.store)], ['refused', '', {}, [], kept ? store.text : b.store.text, kept ? good.doc.hash : null]);
  }
  const c = start(), next = built('packs/glacier'); assert.equal((await c.receiver.load(source(next))).outcome, 'applied'); assert.deepEqual([c.doc.text(), JSON.parse(c.store.text!).pack], ['', next.doc.hash]);
  // one that was overtaken says nothing about the pack
  const d = start(), first = d.receiver.load(source(broken)), second = d.receiver.load(source(good)); assert.equal((await first).outcome, 'superseded'); assert.ok(d.doc.text()); await second; assert.deepEqual([d.doc.text(), d.steps.length], ['', 1]);
  // the page fails: gone all the same
  const e = start(); e.page.failAt.show = 1; assert.equal((await e.receiver.load(source(good))).outcome, 'refused'); assert.deepEqual([e.doc.text(), e.page.attributes, packIn(e.store)], ['', {}, null], 'or it would do so at every start');
  const f = start(); f.receiver.remove(); assert.deepEqual([f.doc.text(), f.page.attributes, packIn(f.store)], ['', {}, null]);
  const g = start(); g.receiver.newPerson(); assert.deepEqual([g.doc.text(), g.page.attributes, packIn(g.store)], ['', {}, null]);
  const h = start(); h.receiver.close(); assert.deepEqual([h.doc.text(), h.page.attributes, h.store.text], ['', {}, store.text]);
});

/** A profile that doesn't say the app's own font lists, and the variables that take one. */
function openProfile() { const profile = iceRom(); for (const list of Object.values<any[]>(profile.roles)) list.forEach((t) => { if (typeof t === 'object') delete t.ownFonts; }); return { profile, lists: listTargets(profile) }; }

test("no transition of the app's is seen when the pack takes the place of the early values", async () => {
  const b = built('packs/icerom-default'), { profile, lists } = openProfile(), first = app({ profile }); await first.receiver.load(source(b)); const key = startKey(profile, '1'), stored = first.store.text!;
  assert.ok(lists.length > 1); assert.deepEqual(listTargets(iceRom()).filter((n) => !lists.includes(n)), []);
  const without = (text: string) => text.split('\n').filter((l) => !lists.some((n) => l.trim().startsWith(`${n}: `))).join('\n');
  /** What stood there each time the page was asked for a list, and when the pack came. */
  const visit = async (doc: Doc, text: () => string, page = new FakePage()) => { const seen: string[] = []; page.on.value = page.on.show = () => { seen.push(text()); }; const a = app({ doc, page, profile, store: { text: stored } }); assert.equal((await a.receiver.load(source(b))).outcome, 'applied'); return { ...a, seen }; };
  const { doc } = begin({ text: stored }, { key }), all = doc.text(), page = new FakePage(); for (const n of lists) page.values[n] = '"App Sans"';
  const a = await visit(doc, () => doc.text(), page);
  assert.notEqual(without(all), all); assert.deepEqual(a.seen, Array(lists.length + 1).fill(without(all)), 'only the font lists are taken out, and all else goes when the pack is there'); assert.equal(doc.text(), ''); assert.match(page.texts()[0], /"App Sans"/);
  assert.deepEqual(a.page.calms, [['value', 'show']], 'for the rest, such as a length in ch');
  // the same for a server's file, and where its sheet can't be changed all of it goes before
  const file = await startFile(source(b), { profile, build: '1' }), sheet = new Text(); sheet.text = `${file.css}\n${lists[0]}: "Pack Sans";`;
  for (const [what, want] of [[sheet, without(file.css)], [{ get cssRules() { throw new Error('another origin'); } }, 'gone']] as const) { const d = new Doc(); d.link = { attributes: file.link, on: true, sheet: what }; Object.assign(d.attributes, file.root()); const s = await visit(d, () => (d.link!.on ? sheet.text : 'gone')); assert.deepEqual([...new Set(s.seen)], [want]); assert.equal(d.link.on, false); }
  // one that hasn't come yet has drawn nothing: it goes with its element, and the page says its own lists
  { const d = new Doc(); d.link = { attributes: file.link, on: true }; const own = new FakePage(); for (const n of lists) own.values[n] = '"App Sans"'; const s = await visit(d, () => String(d.link!.on), own); assert.deepEqual([[...new Set(s.seen)], d.link.on], [['true'], false]); assert.match(own.texts()[0], /"App Sans"/); assert.equal(own.texts()[0], page.texts()[0]); }
  // where the profile says every list, nobody asks
  const { doc: known } = begin(await visited(b).then((v) => v.store)), k = app({ doc: known }), asked: string[] = []; k.page.on.value = () => { asked.push('once'); }; assert.deepEqual(listTargets(iceRom()), []); await k.receiver.load(source(b)); assert.deepEqual([asked, k.page.texts().length], [[], 1]);
  await a.receiver.load(source(built('packs/glacier'))); assert.equal(a.page.calms.length, 1, 'another pack later changes as the app wants it');
  const c = app(); await c.receiver.load(source(b)); assert.deepEqual(c.page.calms, [], 'so does one without early values');
  // a page that can't do it has the pack all the same
  const d = app({ doc: begin({ text: stored }, { key }).doc, profile }); d.page.failAt.calm = 1; assert.equal((await d.receiver.load(source(b))).outcome, 'applied'); assert.equal(d.doc.text(), '');
});

test('values that another version wrote go as soon as the receiver is there', async () => {
  const { store } = await visited(), { doc } = begin(store); assert.ok(doc.text());
  const a = app({ doc, store, build: '2' }); assert.deepEqual([doc.text(), a.page.attributes], ['', {}]);
  const again = begin(store).doc, page = new FakePage(); page.attributes = { ...again.attributes }; page.early = startOn(again);
  new WebReceiver({ page, profile: iceRom() }); assert.deepEqual([again.text(), page.attributes], ['', {}], 'an app that says nothing of a start');
});

test('what is kept follows the pack and the person', async () => {
  const one = built('packs/icerom-default'), two = built('packs/glacier'), a = await visited(one), kept = () => (a.store.text ? JSON.parse(a.store.text) as StartRecord : null);
  assert.deepEqual([a.calls.length, kept()!.pack, kept()!.person, kept()!.by], [1, one.doc.hash, 'a', KEY.by]); assert.ok(readRecord(a.store.text, KEY));
  a.receiver.setContexts({}); a.receiver.trustChanged(); a.receiver.answer({ pack: one.doc.hash, motion: true }); assert.equal(a.calls.length, 1, 'nothing new, nothing stored');
  a.receiver.setReducedMotion(true); assert.deepEqual([a.calls.length, kept()!.reduced], [2, true]); assert.ok(!/motion":true|trust|answer/.test(a.store.text!));
  const bad = built('packs/glacier'); bad.files.clear(); assert.equal((await a.receiver.load(source(bad))).outcome, 'refused'); assert.equal(kept()!.pack, one.doc.hash, 'the last good one stays');
  await a.receiver.load(source(two)); assert.equal(kept()!.pack, two.doc.hash);
  a.who.person = 'b'; a.receiver.newPerson(); assert.equal(packIn(a.store), null); a.receiver.setReducedMotion(false); assert.equal(packIn(a.store), null, "the pack on the page is still the one before's choice");
  await a.receiver.load(source(one)); assert.equal(kept()!.person, 'b');
  a.receiver.remove(); assert.equal(packIn(a.store), null);
  a.who.person = 'x'.repeat(LIMITS.characters); await a.receiver.load(source(one)); assert.equal(packIn(a.store), null, 'what the next start would refuse is never stored');
  a.who.person = null; await a.receiver.load(source(one)); assert.equal(packIn(a.store), null, 'nobody is there');
  // a storage that is full lets go of the old one
  const store = { text: 'old' as string | null }, full = app({ store, more: { keep: (t) => { if (t !== null) throw new Error('full'); store.text = null; } } });
  assert.equal((await full.receiver.load(source(one))).outcome, 'applied'); assert.equal(packIn(store), null);
  assert.throws(() => new WebReceiver({ page: new FakePage(), profile: iceRom(), start: { build: '' } }), /build/); assert.throws(() => new WebReceiver({ page: new FakePage(), profile: iceRom(), start: { build: '1', keep() {} } }), /person/); assert.throws(() => new WebReceiver({ page: new FakePage(), profile: iceRom(), start: { build: '1', keep() {}, person: () => 'a' } }), /kept/);
});

test("the app's own font lists are drawn early too, and read anew when the early values go", async () => {
  const profile = iceRom(), target = targetsOf(profile).find((t) => t.kind === 'role' && !t.part && roles.roles.find((r) => r.id === t.from)?.type === 'fontFamily')!.name; for (const list of Object.values<any[]>(profile.roles)) list.forEach((t) => { if (typeof t === 'object') delete t.ownFonts; });
  const b = built('packs/icerom-default'), page = new FakePage(); page.values[target] = ' "App Sans", serif'; const first = app({ page, profile }); await first.receiver.load(source(b));
  const { doc, drawn } = begin(first.store, { key: startKey(profile, '1') }); assert.equal(drawn, true); assert.match(doc.text(), new RegExp(`${target}: [^;]*"App Sans", serif;`));
  // the page says it again once the early ones are out: another language may have another list
  const second = app({ doc, page: new (class extends FakePage { value(t: string) { return doc.text().includes(`\n${t}: `) ? 'what the early values say' : t === target ? '"New Sans", serif' : ''; } })(), profile, store: first.store }); await second.receiver.load(source(b));
  assert.equal(second.page.texts()[0], page.texts()[0].replaceAll('"App Sans"', '"New Sans"')); assert.ok(second.store.text!.includes('New Sans') && !second.store.text!.includes('App Sans'));
});

test('a pack that one person asked for is never kept for the next', async () => {
  const one = built('packs/icerom-default'), a = app(), loading = a.receiver.load(source(one));
  a.who.person = 'b'; a.receiver.newPerson(); await loading; assert.equal(packIn(a.store), null, 'the change came while the pack was checked');
  a.receiver.setReducedMotion(true); assert.equal(packIn(a.store), null);
  // an app that says so before its own key changes
  const d = app(), going = d.receiver.load(source(one)); d.receiver.newPerson(); await going; assert.equal(packIn(d.store), null);
  // an app that forgot to say that the person changed
  const b = await visited(one); b.who.person = 'b'; b.receiver.setReducedMotion(true); assert.equal(packIn(b.store), null);
  const c = app(), late = c.receiver.load(source(one)); c.who.person = 'b'; await late; assert.equal(packIn(c.store), null);
});

test('a page never puts back what another page of the app replaced or took away', async () => {
  const one = built('packs/icerom-default'), two = built('packs/glacier'), tabs = async () => { const a = await visited(one), b = app({ store: a.store }); return { a, b, store: a.store }; };
  const t = await tabs(); await t.b.receiver.load(source(two)); const theirs = t.store.text; t.a.receiver.setReducedMotion(true); assert.equal(t.store.text, theirs, 'another pack');
  t.b.receiver.setReducedMotion(true); assert.deepEqual([JSON.parse(t.store.text!).pack, JSON.parse(t.store.text!).reduced], [two.doc.hash, true], 'the one that wrote it goes on');
  await t.a.receiver.load(source(one)); assert.equal(JSON.parse(t.store.text!).pack, one.doc.hash, 'a new choice counts in either');
  for (const gone of [(r: WebReceiver) => r.remove(), (r: WebReceiver) => r.newPerson()]) { const u = await tabs(); gone(u.b.receiver); assert.equal(packIn(u.store), null); u.a.receiver.setReducedMotion(true); assert.equal(packIn(u.store), null, 'taken away, or signed out'); }
});

test('a check that ends after another tab chose again stores nothing of the old pack', async () => {
  const one = built('packs/icerom-default'), two = built('packs/glacier'), slow = () => { let go = () => {}; const gate = new Promise<void>((done) => { go = done; }); return { go, source: { document: async () => { await gate; return one.source.document(); }, file: (p: string) => one.source.file(p) } as PackSource }; };
  for (const [what, act] of [['changed', (r: WebReceiver) => r.load(source(two))], ['taken away', async (r: WebReceiver) => r.remove()], ['signed out', async (r: WebReceiver) => r.newPerson()]] as [string, (r: WebReceiver) => Promise<unknown>][]) {
    const { store } = await visited(one), a = app({ store, doc: begin(store).doc }), b = app({ store }), s = slow(), loading = a.receiver.load(s.source);
    await act(b.receiver); s.go(); assert.equal((await loading).outcome, 'applied'); assert.notEqual(store.text && JSON.parse(store.text).pack, one.doc.hash, what); assert.equal(begin(store).drawn, false, what);
  }
  // several tabs that start at once with the same pack agree
  const { store } = await visited(one), tabs = [app({ store }), app({ store })]; await Promise.all(tabs.map((t) => t.receiver.load(source(one)))); assert.equal(JSON.parse(store.text!).pack, one.doc.hash);
  const fresh = { text: null as string | null }, both = [app({ store: fresh }), app({ store: fresh })]; await Promise.all(both.map((t) => t.receiver.load(source(one)))); assert.equal(JSON.parse(fresh.text!).pack, one.doc.hash);
});

test('a storage that is blocked or full only means a start without', async () => {
  const one = built('packs/icerom-default'), no = () => { throw new Error('SecurityError'); };
  const doc = new Doc(); assert.equal(drawStart(doc, { key: KEY, person: 'a', stored: no }), false); assert.deepEqual([doc.text(), doc.attributes], ['', {}]);
  const a = app({ more: { keep: no, kept: no } }); assert.equal((await a.receiver.load(source(one))).outcome, 'applied'); a.receiver.setReducedMotion(true); a.receiver.newPerson(); a.receiver.remove();
  const { store } = await visited(one), d = new Doc(); assert.equal(drawStart(d, { key: KEY, person: 'a', stored: () => store.text }), true);
  // full from one moment to the next: the old values go, and come back with the next load only
  let room = true; const b = app({ more: {} }), held = b.store, c = app({ store: held, more: { keep: (t) => { if (t !== null && !room) throw new Error('full'); held.text = t; } } });
  await c.receiver.load(source(one)); room = false; c.receiver.setReducedMotion(true); assert.equal(held.text, null); room = true; c.receiver.setReducedMotion(false); assert.equal(held.text, null); await c.receiver.load(source(one)); assert.ok(held.text);
});

test('everything that the writer writes for a profile of ours passes the test at the start', () => {
  for (const file of fs.readdirSync('profiles').filter((f) => f.endsWith('.json'))) {
    const profile = readJson(`profiles/${file}`); if (profile.receiver !== 'web') continue;
    const key = startKey(profile, '1');
    for (const where of [...PACKS, 'packs/icerom-contrast-dark', 'packs/icerom-signal', 'packs/icefin-orbit']) {
      const { doc } = built(where), record = { format: 'icetheme-start', by: key.by, person: 'a', pack: doc.hash, name: `${doc.pack.id}@${doc.pack.version}`, blocks: startBlocks(doc, profile, SELF, () => ''), plan: contextPlan(doc, profile), said: {}, reduced: false, own: [] };
      assert.ok(readRecord(JSON.stringify(record), key), `${file}, ${where}`);
    }
  }
});

test("where a list names nothing but the pack's own font, sizes and line heights don't wait for it", () => {
  const { doc } = built('packs/icerom-default', {}, (d) => { d.fonts = [{ family: 'Own', files: {} }]; for (const v of Object.values<any>(d.variants)) for (const t of Object.values<any>(v)) { if (t.type === 'typography') t.value.fontFamily = ['Own']; if (t.type === 'fontFamily') t.value = ['Own']; } });
  const profile = iceRom(), early = new Map(startBlocks(doc, profile, SELF, () => '')[0].values), late = new Map(valueBlocks(doc, profile, SELF, { registered: {}, without: () => '' })[0].values);
  assert.match(late.get('--ice-type-body')!, /^\d+ [\d.]+px\/[\d.]+ "Own"$/); assert.equal(early.get('--ice-type-body'), late.get('--ice-type-body')!.replace('"Own"', 'sans-serif'));
  assert.equal(early.has('--ice-font-body'), false);
  const own = targetsOf(profile).find((t) => t.ownFonts && !t.part && t.kind === 'role' && roles.roles.find((r) => r.id === t.from)?.type === 'fontFamily')!; assert.equal(early.get(own.name), fontStack([], {}, own.ownFonts));
});

test('early values that nobody checks in time go, and the load goes on', async () => {
  const good = built('packs/icerom-default'), { store } = await visited(good), gate = () => { let go = () => {}; const open = new Promise<void>((done) => { go = done; }); return { go, source: { document: async () => { await open; return good.source.document(); }, file: (p: string) => good.source.file(p) } as PackSource }; };
  const start = (limit: number, more: Partial<Starting> = {}) => { const told: string[] = [], at = begin(store, { limit }), a = app({ doc: at.doc, store: { ...store }, more: { late: () => { told.push(at.doc.text() ? 'too early' : 'late'); }, ...more } }); return { ...a, told }; };
  const a = start(30), s = gate(), loading = a.receiver.load(s.source); await wait(60);
  assert.deepEqual([a.doc.text(), a.doc.adoptedStyleSheets.length, a.page.attributes, a.store.text, a.told], ['', 1, {}, store.text, ['late']]);
  s.go(); assert.equal((await loading).outcome, 'applied', 'as it is where nothing was drawn early'); assert.deepEqual([a.receiver.state().pack?.hash, packIn(a.store), a.told], [good.doc.hash, good.doc.hash, ['late']]);
  const b = start(30); await wait(60); assert.deepEqual([b.doc.text(), b.page.attributes, b.told], ['', {}, ['late']], 'an app that never loads');
  const c = start(500); await c.receiver.load(source(good)); const on = c.page.texts(); await wait(560); // a busy machine needs more than 30 ms for a load
  assert.deepEqual([c.page.texts(), c.told], [on, []], 'a pack that was checked stays');
  const d = start(30, { late: () => { throw new Error('no'); } }); await wait(60); assert.equal((await d.receiver.load(source(good))).outcome, 'applied');
  const e = start(30), never = e.receiver.load({ document: () => new Promise(() => {}), file: () => new Promise(() => {}) }); await wait(60); e.receiver.remove(); assert.equal((await never).outcome, 'superseded', 'an app ends one that hangs itself');
  for (const limit of [0, -1, Number.NaN]) assert.throws(() => app({ more: { limit } }), /limit/);
});

test('the clock runs from the first draw, whether the receiver comes or not', async () => {
  const good = built('packs/icerom-default'), { store } = await visited(good), clean = (d: Doc) => [d.text(), d.attributes, d.link?.on ?? false];
  // it never comes
  const a = begin(store, { limit: 30 }); assert.ok(a.drawn && a.doc.text()); await wait(60); assert.deepEqual(clean(a.doc), ['', {}, false]);
  const file = await startFile(source(good), { profile: iceRom(), build: '1' }), linked = () => { const d = new Doc(); d.link = { attributes: file.link, on: true }; return d; }, link = linked(); Object.assign(link.attributes, file.root());
  assert.equal(drawStart(link, { key: KEY, limit: 30 }), true); await wait(60); assert.deepEqual(clean(link), ['', {}, false], "a server's file goes the same way");
  // it comes late, and the app still hears of it
  let told = 0; const late = app({ doc: a.doc, store: { ...store }, more: { late: () => { told++; } } }); await wait(10); assert.deepEqual([told, packIn(late.store)], [1, good.doc.hash]); assert.equal((await late.receiver.load(source(good))).outcome, 'applied');
  // it takes over what is left, not the whole time again and not its own limit
  const b = begin(store, { limit: 150 }); await wait(90); const taken = app({ doc: b.doc, store: { ...store }, more: { limit: 5000, late: () => { told++; } } }); assert.ok(b.doc.text()); await wait(90); assert.deepEqual([b.doc.text(), taken.page.attributes, told], ['', {}, 2]);
  // and only the receiver's own clock counts then: a pack that it has applied isn't touched
  const c = begin(store, { limit: 40 }), on = app({ doc: c.doc, store: { ...store } }); await on.receiver.load(source(good)); c.doc.attributes['data-ice-pack'] = 'x'; await wait(70); assert.equal(c.doc.attributes['data-ice-pack'], 'x'); assert.ok(on.page.texts().length);
  // without an early script the receiver's limit holds
  const d = linked(); app({ doc: d, more: { limit: 30 } }); await wait(60); assert.deepEqual(clean(d), ['', {}, false]);
  for (const limit of [0, -1, Number.NaN, Infinity]) { const e = begin(store, { limit }); await wait(5); assert.ok(e.drawn && e.doc.text(), 'the early script never throws, and takes its own limit'); app({ doc: e.doc }).receiver.remove(); }
  // a page that fails is left without a clock
  const f = new Doc(); let clocks = 0; const was = f.defaultView; f.defaultView = { ...was, setTimeout: (g: () => void, ms: number) => { clocks++; return was.setTimeout(g, ms); }, clearTimeout: ((t: any) => { clocks--; clearTimeout(t); }) as typeof clearTimeout }; const sheets = f.adoptedStyleSheets; Object.defineProperty(f, 'adoptedStyleSheets', { get: () => sheets, set: () => { throw new Error('no'); } }); assert.deepEqual([begin(store, {}, f).drawn, clocks, startOn(f)], [false, 0, null]);
});

test('a pack that was taken away never comes back, also where nothing was stored before', async () => {
  const one = built('packs/icerom-default'), two = built('packs/glacier');
  for (const [what, act] of [['removed', (r: WebReceiver) => r.remove()], ['signed out', (r: WebReceiver) => r.newPerson()]] as [string, (r: WebReceiver) => void][]) for (const first of [true, false]) {
    const store = { text: null as string | null }, a = app({ store }), b = app({ store }); let go = () => {}; const gate = new Promise<void>((done) => { go = done; });
    if (!first) { await b.receiver.load(source(two)); b.receiver.remove(); } // the same with a store that holds "nothing" already
    const loading = a.receiver.load({ document: async () => { await gate; return one.source.document(); }, file: (p) => one.source.file(p) });
    await b.receiver.load(source(two)); act(b.receiver); go(); assert.equal((await loading).outcome, 'applied'); assert.deepEqual([packIn(store), begin(store).drawn], [null, false], `${what}, ${first}`);
  }
  // the other tab's pack doesn't fit, and a note does: then too the old one doesn't come back
  for (const [before, room] of [[true, 200], [false, 200], [true, 0]] as [boolean, number][]) { // the last one has no room for a note either
    const store = { text: null as string | null }; if (before) { const c = app({ store }); await c.receiver.load(source(one)); }
    const a = app({ store }), b = app({ store, more: { keep: (t) => { if (t !== null && t.length > room) throw new Error('full'); store.text = t; } } }); let go = () => {}; const gate = new Promise<void>((done) => { go = done; });
    const loading = a.receiver.load({ document: async () => { await gate; return one.source.document(); }, file: (p) => one.source.file(p) });
    assert.equal((await b.receiver.load(source(two))).outcome, 'applied'); go(); assert.equal((await loading).outcome, 'applied'); assert.deepEqual([packIn(store), begin(store).drawn], [null, false], `full, ${before}, ${room}`);
  }
  // a storage that takes no such note is emptied
  const store = { text: 'x' as string | null }, full = app({ store, more: { keep: (t) => { if (t !== null) throw new Error('full'); store.text = null; } } }); full.receiver.remove(); assert.equal(store.text, null);
});

test("somebody else's values go, whatever becomes of the load", async () => {
  const one = built('packs/icerom-default'), no: PackSource = { document: async () => { throw new Error('offline'); }, file: async () => { throw new Error('offline'); } };
  for (const person of ['b', null]) { const { store } = await visited(one), b = app({ store, person }); assert.equal((await b.receiver.load(no)).outcome, 'refused'); assert.equal(packIn(store), null, String(person)); }
  const old = await visited(one), c = app({ store: old.store, person: 'b', build: '2' }); await c.receiver.load(no); assert.equal(packIn(c.store), null, 'of another version too');
  const mine = await visited(one), text = mine.store.text; await app({ store: mine.store }).receiver.load(no); assert.equal(mine.store.text, text, 'their own stay');
  const empty = { text: null as string | null }, d = app({ store: empty }); await d.receiver.load(no); assert.deepEqual([empty.text, d.calls], [null, []]);
});

test('a tab that wrote its own contexts while it loads another pack still stores that one', async () => {
  const one = built('packs/icerom-default'), two = built('packs/glacier'), a = await visited(one); let go = () => {}; const gate = new Promise<void>((done) => { go = done; });
  const loading = a.receiver.load({ document: async () => { await gate; return two.source.document(); }, file: (p) => two.source.file(p) }); a.receiver.setReducedMotion(true); go(); await loading; assert.equal(packIn(a.store), two.doc.hash);
});

test('a sign-out forgets what any tab stored', async () => {
  const one = built('packs/icerom-default'), a = app(); a.receiver.newPerson(); a.receiver.newPerson();
  const b = app({ store: a.store }); await b.receiver.load(source(one)); assert.ok(a.store.text); a.receiver.newPerson(); assert.equal(packIn(a.store), null, 'this one stored nothing');
  // a tab that only notices that somebody else is there leaves the new one's values alone
  const c = await visited(one), d = app({ store: c.store, person: 'b' }); await d.receiver.load(source(one)); const theirs = c.store.text; c.who.person = 'b'; c.receiver.setReducedMotion(true); assert.equal(c.store.text, theirs);
});

test('the version of the checker changes with its code and its data', () => {
  const seen = new Map<string, string>(), add = (file: string) => {
    if (seen.has(file)) return;
    const text = fs.readFileSync(file, 'utf8').replace(/\r\n/g, '\n'); seen.set(file, text.replace(/CHECKER = '[^']*'/, 'CHECKER'));
    for (const [, to] of text.matchAll(/^(?:import|export)\s[^;]*?from '(\.[^']+)'/gm)) add(path.posix.join(path.posix.dirname(file), to));
  };
  add('receivers/web/src/host.ts'); assert.ok(seen.size > 15 && seen.has('receivers/web/src/values.ts') && seen.has('receivers/web/src/schema.ts') && [...seen.keys()].some((f) => f.endsWith('roles.json')), [...seen.keys()].join());
  const now = createHash('sha256').update(JSON.stringify([...seen].sort(([a], [b]) => (a < b ? -1 : 1)))).digest('hex').slice(0, 12);
  assert.equal(CHECKER, `0.2.0-draft.${now}`, 'The code or the data that checks a pack or writes its values has changed, so values that the old one wrote may not be drawn any more. Write the new version into CHECKER in receivers/web/src/start.ts');
});

test("a server's file: the same values, for the page that it was written for", async () => {
  const b = built('packs/icerom-default'), profile = iceRom(), file = await startFile(source(b), { profile, build: '1' });
  assert.equal(file.css, writeBlocks(startBlocks(b.doc, profile, SELF, () => '')));
  assert.match(file.name, new RegExp(`^${b.doc.hash.slice(7)}\\.[0-9a-f]{16}\\.css$`)); assert.equal(file.link.integrity, `sha256-${createHash('sha256').update(file.css).digest('base64')}`);
  for (const other of [{ ...profile, app: 'icefin' }, { ...profile, version: '9.9.9' }]) assert.notEqual(file.name, (await startFile(source(b), { profile: other, build: '1' })).name);
  assert.notEqual(file.name, (await startFile(source(b), { profile, build: '2' })).name);
  assert.deepEqual([file.link[LINK.pack], file.link[LINK.by]], [b.doc.hash, KEY.by]);
  const page = (link = file.link) => { const d = new Doc(); d.link = { attributes: link, on: true }; d.adoptedStyleSheets = [{ text: 'the app' }]; return d; };
  // with the early script, and without it with what the server writes on the root element
  const d = page(); assert.equal(drawStart(d, { key: KEY }), true); assert.equal(d.attributes['data-ice-context-scheme'] ?? 'dark', 'dark'); assert.equal(d.attributes['data-ice-pack'], file.root()['data-ice-pack']);
  for (const [more, link] of [[{ key: startKey(profile, '2') }, file.link], [{ key: KEY, pack: null }, file.link], [{ key: KEY }, { ...file.link, [LINK.plan]: '[{}]' }]] as [StartOptions, Record<string, string>][]) { const x = page(link); assert.deepEqual([drawStart(x, more), x.link!.on, x.attributes], [false, false, {}]); }
  for (const how of ['applied', 'refused'] as const) {
    const x = page(); Object.assign(x.attributes, file.root()); const a = app({ doc: x }); assert.ok(x.link!.on);
    const given = built('packs/icerom-default'); if (how === 'refused') given.files.clear();
    assert.equal((await a.receiver.load(source(given))).outcome, how); assert.deepEqual([x.link!.on, Object.keys(a.page.attributes).length > 0], [false, how === 'applied']);
  }
  // it can't know the font lists that only the page has: it leaves those targets alone, and the receiver still asks the page
  const open = iceRom(); for (const list of Object.values<any[]>(open.roles)) list.forEach((t) => { if (typeof t === 'object') delete t.ownFonts; });
  const target = targetsOf(open).find((t) => t.kind === 'role' && !t.part && roles.roles.find((r) => r.id === t.from)?.type === 'fontFamily')!.name, css = (await startFile(source(b), { profile: open, build: '1' })).css;
  assert.ok(file.css.includes(`\n${target}: `)); assert.ok(!css.includes(`\n${target}: `)); assert.match(css, /\n--ice-font-body: /);
  const x = page(); Object.assign(x.attributes, file.root()); const on = new FakePage(); on.values[target] = '"App Sans"'; const late = app({ doc: x, page: on, profile: open }); await late.receiver.load(source(b)); assert.match(on.texts()[0], new RegExp(`\\n${target}: [^;]*, "App Sans";`));
  const broken = built('packs/icerom-default'); broken.files.clear(); await assert.rejects(startFile(source(broken), { profile, build: '1' }));
  await assert.rejects(startFile(source(b), { profile, build: '' }), /build/); await assert.rejects(startFile(source(b), { profile: {}, build: '1' }), /profile/);
});
