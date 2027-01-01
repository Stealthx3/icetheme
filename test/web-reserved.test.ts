// SPDX-License-Identifier: MIT
// Reserved commands (R8) in the web receiver: when it looks, what it does when a pack's sheet broke one, the note that the
// sheets are off, and the way out. What a look sees in a real page is tried in browsers (receivers/web/trial/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebReceiver, type Answer, type SheetsOff, type StyleSheets } from '../receivers/web/src/receiver.ts';
import type { Trust } from '../src/spec.ts';
import { built, FakePage, iceRom, STYLES, type Built } from './web-page.ts';

const PLAIN = 'extensions/web/pack.css', MOVES = 'extensions/web/moves.css', HIDES = 'extensions/web/hides.css';
const SPIN = '@keyframes pack-full__turn{to{transform:rotate(360deg)}}.ice-card{animation:pack-full__turn 4s infinite}';
const full = () => built('spec/samples/full', { moves: SPIN }), hiding = () => built('spec/samples/full', { hides: '.back{display:none}' });
const yes = (b: Built): Answer => ({ pack: b.doc.hash, 'style-sheet': true, motion: true });
const settle = () => new Promise((done) => { setImmediate(done); });
function start(more: Partial<StyleSheets> = {}, trustOf?: (hash: string) => Trust | undefined) {
  const page = new FakePage(), told: SheetsOff[] = [];
  return { page, told, r: new WebReceiver({ page, profile: iceRom(), trustOf, styleSheets: { ...STYLES, off: (n) => { told.push(n); }, ...more } }) };
}
async function used(b: Built, more: Partial<StyleSheets> = {}, set: (page: FakePage) => void = () => {}) {
  const s = start(more); set(s.page);
  assert.equal((await s.r.load(b.source, { answer: yes(b) })).outcome, 'applied');
  return s;
}
/** The sheets are off by the note: none is on the page, none is kept, the pack's values stay, and nobody follows the page. */
function off({ page, r }: { page: FakePage; r: WebReceiver }) {
  assert.deepEqual([r.state().sheets, r.state().withheld, page.shown.length, page.sheets.size, page.addresses.size], [[], 'note', 1, 1, 0]);
  assert.match(page.shown[0].text, /--r-color-canvas-bg: /);
  assert.deepEqual([page.control_, page.changed, page.timers.size], [null, null, 0]);
}

// ---- the check ----
test('the look comes in the same step as the switch, and a sheet that broke a command takes all of them out', async () => {
  const b = hiding(), { page, r, told } = start(); page.breaks = [{ text: '.back{display:none}', command: 'back' }];
  const loading = r.load(b.source, { answer: yes(b) }); let out: string[] | undefined;
  page.on.look = () => { queueMicrotask(() => { out = page.texts(); }); };
  const got = await loading;
  assert.equal(got.outcome, 'applied'); assert.equal(out!.length, 1, 'gone before anything else ran'); off({ page, r });
  assert.deepEqual(page.looks.map((l) => [l.texts.length, l.moving, l.at]), [[2, false, 0]]);
  await settle();
  assert.deepEqual(told, [{ pack: { id: b.doc.pack.id, name: b.doc.pack.name, version: b.doc.pack.version, hash: b.doc.hash }, because: 'command', commands: ['back'] }]);
});

test('nothing but its own call lifts the note, and a sheet that still breaks a command sets it again', async () => {
  const b = hiding(), s = await used(b, {}, (p) => { p.breaks = [{ text: '.back{display:none}', command: 'back' }]; }), { page, r, told } = s;
  r.answer({ pack: b.doc.hash }); r.answer(yes(b)); r.setContexts({ preset: 'x' }); r.trustChanged(); r.setReducedMotion(true); r.setReducedMotion(false); r.setFullScreen(true); r.setFullScreen(false); off(s);
  assert.equal((await r.load(b.source, { answer: yes(b) })).outcome, 'applied'); off(s);
  r.remove(); await r.load(b.source, { answer: yes(b) }); off(s);
  const other = full(); await r.load(other.source, { answer: yes(other) }); assert.deepEqual([r.state().sheets, r.state().withheld], [[PLAIN, MOVES], null], 'the note is for one pack');
  await r.load(b.source, { answer: yes(b) }); off(s); await settle(); assert.equal(told.length, 1);
  r.sheetsAgain(); off(s); await settle(); assert.equal(told.length, 2);
  page.breaks = []; r.sheetsAgain(b.doc.hash); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_], [[PLAIN, HIDES], null, 'Theme off']);
});

test('the second look comes a second after the switch and finds what moves', async () => {
  const s = await used(full(), {}, (p) => { p.breaks = [{ text: 'turn', command: 'home', moving: true }]; }), { page, r, told } = s;
  page.pass(999); assert.equal(r.state().sheets.length, 2); page.pass(1); off(s);
  assert.deepEqual(page.looks.map((l) => [l.moving, l.at]), [[false, 0], [true, 1000]]); await settle(); assert.deepEqual(told[0].commands, ['home']);
});

test('a look follows a change within a quarter of a second, and each has its second look', async () => {
  const { page } = await used(full()); page.pass(5000); page.looks = []; const t = page.time;
  page.changed!('change'); page.pass(1); assert.deepEqual(page.looks.map((l) => [l.moving, l.at - t]), [[false, 0]]);
  page.changed!('change'); page.pass(3000); assert.deepEqual(page.looks.map((l) => [l.moving, l.at - t]), [[false, 0], [false, 250], [true, 1000], [true, 2000]], 'the change before the second look gets one of its own after it');
  page.looks = []; page.pass(60000); assert.equal(page.looks.length, 0, 'a page at rest is left alone');
});

test('a page that never rests is looked at four times a second, and its second look isn\'t put off', async () => {
  const { page } = await used(full()); page.looks = [];
  for (let i = 0; i < 500; i++) { page.changed!('change'); page.pass(10); }
  const at = (moving: boolean) => page.looks.filter((l) => l.moving === moving).map((l) => l.at);
  assert.ok(at(false).length >= 15 && at(false).length <= 20, String(at(false).length)); assert.deepEqual(at(true), [1000, 2000, 3000, 4000, 5000]);
});

test('what is scrolled is looked at within a second, once for all of it', async () => {
  const { page } = await used(full()); page.pass(5000); page.looks = []; const t = page.time;
  for (let i = 0; i < 50; i++) { page.changed!('scroll'); page.pass(10); }
  page.pass(400); assert.equal(page.looks.length, 1); assert.ok(page.looks[0].at - t < 900, String(page.looks[0].at - t));
});

test('a change breaks a command later: the sheets go, and the page is no longer followed', async () => {
  const s = await used(hiding()), { page, told } = s; page.pass(5000);
  page.breaks = [{ text: '.back{display:none}', command: 'back' }, { text: '.back{display:none}', command: 'home' }];
  page.changed!('change'); page.pass(250); off(s); await settle(); assert.deepEqual(told.map((n) => [n.because, n.commands]), [['command', ['back', 'home']]]);
});

test('another context brings the look with it', async () => {
  const { page, r } = await used(full()); page.looks = [];
  page.conditions = ['.r-v2-light']; page.watched!(); assert.deepEqual(page.looks.map((l) => l.at), [0]); assert.equal(r.state().sheets.length, 2);
});

test('a look that fails says nothing about the sheets, so they go', async () => {
  for (const when of ['switch', 'later']) {
    const { page, r, told } = start(), b = full(); if (when === 'switch') page.failAt = { look: 1 };
    await r.load(b.source, { answer: yes(b) });
    if (when === 'later') { page.failAt = { look: 1 }; page.changed!('change'); page.pass(250); }
    off({ page, r }); await settle(); assert.deepEqual(told.map((n) => [n.because, n.commands]), [['unknown', []]]);
  }
});

test('a sheet broke a command and the page fails: it is empty all the same', async () => {
  const { page, r } = await used(hiding()), [, a, b] = page.shown; page.breaks = [{ text: '.back{display:none}', command: 'back' }]; page.failAt = { show: 1 };
  page.changed!('change'); page.pass(250);
  assert.deepEqual([a.text, b.text, r.state().sheets, r.state().withheld, page.addresses.size, page.control_, page.changed], ['', '', [], 'note', 0, null, null]);
});

// ---- where no sheet comes in ----
test('on a screen without a marked element no sheet comes in, and once one is there they do', async () => {
  const b = full(), { page, r } = await used(b, {}, (p) => { p.commands = []; });
  assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.looks.length], [[], 'no-marked-element', null, 0]);
  page.changed!('change'); page.pass(250); assert.deepEqual(r.state().sheets, []);
  page.commands = ['back']; page.changed!('change'); page.pass(250); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_], [[PLAIN, MOVES], null, 'Theme off']); assert.ok(page.looks.length);
  page.commands = []; page.changed!('change'); page.pass(5000); assert.deepEqual([r.state().sheets, r.state().withheld], [[PLAIN, MOVES], null], 'in use already, they stay');
  r.answer({ pack: b.doc.hash, 'style-sheet': true }); assert.deepEqual(r.state().sheets, [PLAIN]);
  r.answer(yes(b)); assert.deepEqual([r.state().sheets, r.state().withheld], [[PLAIN], 'no-marked-element'], 'a further one waits');
  await r.load(b.source, { answer: yes(b) }); assert.deepEqual(r.state().sheets, [], 'so do all of a pack that is loaded there');
  r.remove(); assert.deepEqual([page.changed, page.timers.size], [null, 0]);
});

test('where the control would stand on a marked element wherever it is put, no sheet comes in until a place is free', async () => {
  const b = full(), s = await used(b, {}, (p) => { p.room = () => false; }), { page, r, told } = s;
  assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.looks.length, page.history.map((h) => h.length)], [[], 'no-place', null, 0, [1]], 'never shown');
  page.changed!('change'); page.pass(250); assert.deepEqual([r.state().sheets, page.control_], [[], null]);
  page.room = () => true; page.changed!('change'); page.pass(250); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_], [[PLAIN, MOVES], null, 'Theme off']); assert.ok(page.looks.length);
  page.room = () => false; page.changed!('change'); page.pass(250); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.shown.length], [[], 'no-place', null, 1], 'taken later, they go');
  page.room = () => true; page.changed!('change'); page.pass(250); assert.equal(r.state().sheets.length, 2, 'and come back');
  const own = await used(b, { control: null }, (p) => { p.room = () => false; }); assert.equal(own.r.state().sheets.length, 2, 'an app with its own way out places it itself');
  await settle(); assert.equal(told.length, 0, 'no note, as no command broke');
});

test('the app hears of it when sheets go in use because the control has no place, and not before they were drawn', async () => {
  const b = full(), went: string[] = [], more = { away: (p: { hash: string }, why: string) => { assert.equal(why, 'no-place'); went.push(p.hash); } };
  const s = await used(b, more), { page, r, told } = s; await settle(); assert.deepEqual(went, []);
  page.room = (texts) => texts.length < 2; page.changed!('change'); page.pass(250); assert.deepEqual([r.state().sheets, r.state().withheld], [[], 'no-place']); assert.deepEqual(went, [], 'once the receiver is done'); await settle(); assert.deepEqual(went, [b.doc.hash]);
  r.setContexts({}); await settle(); assert.equal(went.length, 1, 'once'); assert.equal(told.length, 0, 'no note');
  const never = await used(b, more, (p) => { p.room = (texts) => texts.length < 2; }); await settle(); assert.deepEqual([never.r.state().withheld, went.length], ['no-place', 1], 'nobody saw them');
});

test('a look that could not check everything sets no note: the sheets go and are tried again', async () => {
  const b = full(), went: string[] = [], s = await used(b, { away: (_, why) => { went.push(why); } }), { page, r, told } = s, covered = [{ text: 'turn', command: 'back', unsure: true }], state = () => [r.state().sheets.length, r.state().withheld, page.control_ !== null];
  page.breaks = covered; page.changed!('change'); page.pass(250); await settle(); assert.deepEqual([state(), told, went], [[0, 'too-many', false], [], ['too-many']]);
  const n = page.looks.length; r.setContexts({}); page.pass(9000); assert.deepEqual([state(), page.looks.length], [[0, 'too-many', false], n], 'not at each change');
  page.pass(1100); await settle(); assert.deepEqual([state(), page.looks.length, went.length], [[0, 'too-many', false], n + 1, 1], 'still too many'); page.breaks = []; page.pass(10000); assert.deepEqual(state(), [2, null, true], 'back by themselves');
  page.breaks = covered; page.changed!('change'); page.pass(250); page.breaks = []; r.sheetsAgain(); assert.deepEqual(state(), [2, null, true]); page.breaks = covered; page.changed!('change'); page.pass(250); r.remove(); assert.equal(page.timers.size, 0);
  const t = await used(b); t.page.breaks = [...covered, { text: 'turn', command: 'home' }]; t.page.changed!('change'); t.page.pass(250); off(t); await settle(); assert.deepEqual(t.told.map((x) => [x.because, x.commands]), [['command', ['home']]], 'what is known to be broken counts');
});

test('sheets that leave the control no place stay out, without coming in and out at every change', async () => {
  const b = full(), s = await used(b, {}, (p) => { p.room = (texts) => texts.length < 2; }), { page, r, told } = s, out = () => assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.shown.length, page.timers.size], [[], 'no-place', null, 1, 0]);
  out(); const n = page.history.length; r.setContexts({}); r.setFullScreen(true); r.setFullScreen(false); page.watched!(); out(); assert.equal(page.history.length, n);
  page.room = () => true; r.setContexts({}); out(); r.sheetsAgain(); assert.equal(r.state().sheets.length, 2); await settle(); assert.equal(told.length, 0);
  page.room = (texts) => texts.length < 2; page.changed!('change'); page.pass(250); out(); page.room = () => true; await r.load(b.source, { answer: yes(b) }); assert.equal(r.state().sheets.length, 2, 'a new load tries again');
  page.room = (texts) => texts.length < 2; page.breaks = [{ text: 'turn', command: 'back' }]; page.changed!('change'); page.pass(250); off(s); await settle(); assert.deepEqual(told.map((t) => t.because), ['command'], 'a broken command counts first');
});

test('only a pack that the app says it ships comes in without a marked element', async () => {
  const b = full(), none = (p: FakePage) => { p.commands = []; };
  assert.equal((await used(b, { shipped: (hash) => hash === b.doc.hash }, none)).r.state().sheets.length, 2);
  for (const shipped of [() => false, () => 'yes' as unknown as boolean, () => { throw new Error('no'); }]) assert.deepEqual((await used(b, { shipped }, none)).r.state().sheets, []);
  const s = start({}, () => 'built-in'); none(s.page); await s.r.load(b.source, { answer: yes(b) }); assert.deepEqual(s.r.state().sheets, [], 'built-in alone is not shipped');
});

test('an app without a way out, a browser without `@scope`, and content roots that are the whole page get no sheet', async () => {
  const b = full(), page = new FakePage(), r = new WebReceiver({ page, profile: iceRom() });
  await r.load(b.source, { answer: yes(b) }); assert.deepEqual([r.state().sheets, r.state().withheld, page.shown.length], [[], 'no-way-out', 1]);
  const old = await used(b, {}, (p) => { p.scopes = false; }); assert.deepEqual([old.r.state().sheets, old.r.state().withheld], [[], 'no-scope']);
  const s = await used(b); s.page.whole = ['#app']; s.page.changed!('change'); s.page.pass(250);
  assert.deepEqual([s.r.state().sheets, s.r.state().withheld, s.page.control_, s.page.sheets.size], [[], 'content-roots', null, 1], 'also when a root becomes the whole page later');
  assert.equal((await used(built('spec/samples/minimal'))).r.state().withheld, null, 'a pack without sheets has none to keep out');
});

test('what an app says about its style sheets has to be whole', () => {
  for (const bad of [{ roots: [] }, { roots: '#app' }, { roots: ['a{}'] }, { control: '' }, { control: ' ' }, { control: undefined }, { off: undefined }]) assert.throws(() => start(bad as unknown as Partial<StyleSheets>), /style|roots/, JSON.stringify(bad));
  start({ control: null });
});

test('a sheet that breaks out of the app\'s content is declined, and the others stay', async () => {
  const { page, r } = start(), b = full(), ext = page.extension.bind(page); page.extension = (text) => (text === SPIN ? null : ext(text));
  const got = await r.load(b.source, { answer: yes(b) }); assert.ok(got.outcome === 'applied');
  assert.deepEqual([r.state().sheets, got.declined.map((d) => [d.path, d.rule])], [[PLAIN], [[MOVES, 'sanitize-css']]]);
  r.trustChanged(); page.watched!(); assert.equal(r.state().declined.length, 1);
});

// ---- the way out ----
test('the control is there exactly as long as a sheet is, and comes before it', async () => {
  const b = full(), { page, r } = start(); let before = -1; page.on.control = () => { before = page.shown.length; };
  await r.load(b.source); assert.equal(page.control_, null);
  r.answer(yes(b)); assert.deepEqual([page.control_, before], ['Theme off', 1]);
  r.answer({ pack: b.doc.hash }); assert.equal(page.control_, null);
  r.answer(yes(b)); r.remove(); assert.equal(page.control_, null);
  const own = await used(b, { control: null }); assert.deepEqual([own.r.state().sheets.length, own.page.control_], [2, null], 'an app with its own way out');
});

test('without the control there is no sheet, and the pack before it stays with its own', async () => {
  const b = full(), { page, r } = start(); await r.load(b.source); const before = page.all();
  page.failAt = { control: 1 }; assert.throws(() => r.answer(yes(b))); assert.deepEqual([page.all(), r.state().sheets], [before, []]);
});

test('a press takes every sheet out at once and keeps them out, also when the page fails', async () => {
  for (const fails of [false, true]) {
    const b = full(), s = await used(b), { page, r, told } = s, [, plain, moves] = page.shown;
    if (fails) page.failAt = { show: 1 };
    page.press(); assert.deepEqual([plain.text, moves.text, r.state().sheets, r.state().withheld, page.control_], ['', '', [], 'note', null]);
    await settle(); assert.deepEqual(told.map((n) => [n.pack.hash, n.because]), [[b.doc.hash, 'way-out']]);
    r.sheetsOff(); await settle(); assert.equal(told.length, 1, 'said once');
    r.answer(yes(b)); off(s); r.sheetsAgain(); assert.equal(r.state().sheets.length, 2);
  }
});

test('used while a pack is loading, the way out counts for that one too', async () => {
  for (const [then, sheets] of [[() => {}, 0], [(r: WebReceiver) => r.sheetsAgain(), 1], [(r: WebReceiver, b: Built, a: Built) => r.sheetsAgain(a.doc.hash), 0], [(r: WebReceiver, b: Built) => r.sheetsAgain(b.doc.hash), 1], [(r: WebReceiver, b: Built) => { r.sheetsAgain(b.doc.hash); r.sheetsOff(); }, 0]] as [(r: WebReceiver, b: Built, a: Built) => void, number][]) {
    const a = full(), b = built('spec/samples/full'), s = await used(a), { page, r, told } = s; let go!: () => void; const wait = new Promise<void>((done) => { go = done; });
    b.source.hold = () => wait; const loading = r.load(b.source, { answer: yes(b) }); await settle();
    r.sheetsOff(); off(s); then(r, b, a); go(); await loading; await settle();
    assert.equal(r.state().pack!.hash, b.doc.hash); assert.equal(r.state().sheets.length, sheets); assert.equal(page.control_, sheets ? 'Theme off' : null); assert.equal(told.some((n) => n.pack.hash === b.doc.hash), !sheets);
  }
});

test('the way out wins in every order: it holds until a pack has come onto the page with it', async () => {
  const held = (b: Built) => { let go!: () => void; const wait = new Promise<void>((done) => { go = done; }); b.source.hold = () => wait; return go; };
  const orders: [string, (r: WebReceiver, b: Built) => Promise<unknown>][] = [
    ['a second load takes the place of the one it was used in', async (r, b) => { const a = full(); held(a); void r.load(a.source, { answer: yes(a) }); await settle(); r.sheetsOff(); await r.load(b.source, { answer: yes(b) }); }],
    ['so does a third', async (r, b) => { for (let i = 0; i < 2; i++) { const a = full(); held(a); void r.load(a.source, { answer: yes(a) }); await settle(); if (!i) r.sheetsOff(); } await r.load(b.source, { answer: yes(b) }); }],
    ['used in the second load', async (r, b) => { const a = full(), go = held(b); held(a); void r.load(a.source, { answer: yes(a) }); await settle(); const second = r.load(b.source, { answer: yes(b) }); await settle(); r.sheetsOff(); go(); await second; }],
    ['the first try fails', async (r, b) => { const file = b.source.file; b.source.file = async () => { throw new TypeError('Failed to fetch'); }; const first = r.load(b.source, { answer: yes(b) }); r.sheetsOff(); assert.equal((await first).outcome, 'refused'); b.source.file = file; await r.load(b.source, { answer: yes(b) }); }],
    ['the load is given up', async (r, b) => { const a = full(); held(a); void r.load(a.source, { answer: yes(a) }); await settle(); r.sheetsOff(); r.remove(); await r.load(b.source, { answer: yes(b) }); }],
    ['before any load', async (r, b) => { r.sheetsOff(); await r.load(b.source, { answer: yes(b) }); }],
  ];
  for (const [what, order] of orders) {
    const b = full(), s = start(), { page, r, told } = s; await order(r, b);
    off(s); assert.deepEqual(page.history.map((h) => h.length).filter((n) => n > 1), [], `${what}: never shown`);
    await settle(); assert.deepEqual(told.map((n) => [n.pack.hash, n.because]), [[b.doc.hash, 'way-out']], what);
    const other = hiding(); await r.load(other.source, { answer: yes(other) }); assert.equal(r.state().sheets.length, 2, `${what}: it was for that one pack`);
  }
  // what ends it: the person asks again, or another person comes
  for (const end of [(r: WebReceiver) => r.sheetsAgain(), (r: WebReceiver, b: Built) => r.sheetsAgain(b.doc.hash), (r: WebReceiver) => r.newPerson()]) { const b = full(), { r } = start(); r.sheetsOff(); end(r, b); await r.load(b.source, { answer: yes(b) }); assert.equal(r.state().sheets.length, 2); }
  const b = full(), { r } = await used(b); r.sheetsOff(); const other = hiding(); await r.load(other.source, { answer: yes(other) }); assert.equal(r.state().sheets.length, 2, 'used while nothing is on its way, it is for the pack in use');
});

test('the note belongs to a person, and the app can pass it on before the first pack', async () => {
  const b = full(), { page, r, told } = start(); r.keepSheetsOff([b.doc.hash]);
  await r.load(b.source, { answer: yes(b) }); off({ page, r }); assert.deepEqual(page.history.map((h) => h.length), [1], 'never shown');
  r.newPerson(yes(b)); assert.equal(r.state().sheets.length, 2);
  r.newPerson(yes(b), [b.doc.hash]); off({ page, r }); await settle(); assert.equal(told.length, 0, 'what the app said itself it is not told');
});

test('another person while a pack is on its way: neither the answer nor the way out of the one before counts for it', async () => {
  for (const [answer, notes, sheets, withheld] of [[false, false, 0, null], [true, false, 2, null], [true, true, 0, 'note']] as [boolean, boolean, number, string | null][]) {
    const b = full(), { page, r, told } = start(); let go!: () => void; const wait = new Promise<void>((done) => { go = done; }); b.source.hold = () => wait;
    const loading = r.load(b.source, { answer: yes(b) }); await settle(); r.sheetsOff(); r.newPerson(answer ? yes(b) : null, notes ? [b.doc.hash] : []); go();
    assert.equal((await loading).outcome, 'applied'); await settle();
    assert.deepEqual([r.state().sheets.length, r.state().withheld, page.control_, told.length], [sheets, withheld, sheets ? 'Theme off' : null, 0]);
  }
});

test('while something fills the screen no sheet and no control is there, and afterwards they come back with a look', async () => {
  const b = full(), { page, r, told } = await used(b);
  r.setFullScreen(true); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.shown.length, page.changed], [[], 'full-screen', null, 1, null]);
  await r.load(b.source, { answer: yes(b) }); r.newPerson(yes(b)); assert.deepEqual(r.state().sheets, []); page.looks = [];
  r.setFullScreen(false); assert.deepEqual([r.state().sheets, r.state().withheld, page.control_, page.looks.length], [[PLAIN, MOVES], null, 'Theme off', 1]);
  r.setFullScreen(true); r.sheetsOff(); r.setFullScreen(false); off({ page, r }); await settle(); assert.equal(told.length, 1);
  const s = await used(b), [, plain] = s.page.shown; s.page.failAt = { show: 1 }; assert.throws(() => s.r.setFullScreen(true)); assert.deepEqual([plain.text, s.r.state().sheets, s.page.control_], ['', [], null]);
});

test('closed, the receiver leaves no timer, no control and nobody who follows the page', async () => {
  const { page, r } = await used(full()); page.changed!('change'); page.changed!('scroll'); r.close();
  assert.deepEqual([page.timers.size, page.changed, page.watched, page.control_, page.shown.length], [0, null, null, null, 0]);
});
