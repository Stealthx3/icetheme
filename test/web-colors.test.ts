// SPDX-License-Identifier: MIT
// The colours that an app works its own out from (R4): that they are the ones on the page, in every context and on a pinned
// screen, and that the app hears of each change once, when all of it stands, and of nothing else.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebReceiver } from '../receivers/web/src/receiver.ts';
import { startKey } from '../receivers/web/src/key.ts';
import { colorsOf, targetValues, type Colors } from '../receivers/web/src/values.ts';
import { built, FakePage, iceRom, readJson } from './web-page.ts';

const DARK = '.r-v2-dark', LIGHT = '.r-v2-light', MORE = '(prefers-contrast: more)', FONTS = { registered: {}, without: () => '' };
const pause = () => new Promise((done) => { setImmediate(done); });
/** An app that draws a picture from the pack's colours. `early`: values from before the check stand on the page. */
function app({ early = false, profile = iceRom(), more = {} as object } = {}) {
  const page = new FakePage(), heard: { now: Colors; sheets: number; early: boolean }[] = []; page.conditions = [DARK];
  let there = early;
  if (early) page.early = { by: startKey(profile, '1').by, attributes: ['data-ice-pack'], without: () => true, drop: () => { there = false; } } as unknown as FakePage['early'];
  const r: WebReceiver = new WebReceiver({ page, profile, start: { build: '1' }, colors: (now) => { heard.push({ now, sheets: page.shown.length, early: there }); }, ...more });
  return { page, r, heard, bg: () => heard.map(({ now }) => now.page['--r-color-bg'] ?? null) };
}

test('the colours are those that the sheet draws, in each context and inside each pin', () => {
  let same = 0, mixed = 0;
  for (const profile of [iceRom(), readJson('profiles/icerom.json')]) for (const rel of ['packs/icerom-default', 'packs/icerom-contrast-light', 'packs/glacier', 'spec/samples/full']) for (const scheme of ['dark', 'light']) for (const more of [false, true]) {
    const { doc } = built(rel), contexts: Record<string, string> = { scheme, ...(more ? { preset: 'high-contrast' } : {}) }, { page, pins } = colorsOf(profile, { doc, contexts }), drawn = targetValues(doc, profile, contexts, FONTS);
    assert.equal(pins.length, profile.pins.length);
    for (const [colors, all] of [[page, drawn], ...pins.map((p, i) => [p.colors, new Map([...drawn, ...targetValues(doc, profile, contexts, FONTS, profile.pins[i])])] as const)] as [Record<string, string>, Map<string, string>][]) for (const [name, color] of Object.entries(colors)) {
      let text = all.get(name)!; if (text.startsWith('var(')) text = drawn.get(text.slice(4, -1))!;
      assert.match(color, /^(?:rgb|lab|oklab|lch|oklch|color)\([^()]+\)$/, name);
      if (color === text) same++; else { assert.equal(color, `rgb(${text.replaceAll(',', ' ')})`, name); mixed++; }
    }
    // and none is missing, inside a pin neither
    for (const { colors } of pins) for (const name of Object.keys(page)) assert.ok(name in colors, name);
    for (const [name, text] of drawn) if (/^(?:rgb|lab|oklab|lch|oklch|color)\([^()]+\)$/.test(text)) assert.ok(name in page, name);
    for (const role of ['accent', 'text', 'background']) assert.ok(page[`--ice-color-${role}`], `the role ${role} itself`);
  }
  assert.ok(same > 1000 && mixed > 20, `${same} ${mixed}`);
});

test('a pinned screen has colours of its own, and a pack that sets none leaves the app its own', () => {
  const { doc } = built('packs/glacier'), now = colorsOf(iceRom(), { doc, contexts: { scheme: 'light' } });
  assert.ok(now.pins.some(({ colors }) => JSON.stringify(colors) !== JSON.stringify(now.page)));
  const none = colorsOf(iceRom(), null); assert.deepEqual([none.page, none.pins.map((p) => p.colors)], [{}, iceRom().pins.map(() => ({}))]);
  const cover = (rel: string) => colorsOf(readJson('profiles/icerom.json'), { doc: built(rel).doc, contexts: {} }).page['--themeable-cover-base'];
  assert.equal(cover('packs/glacier'), undefined);
});

test('the app hears of a change once, when the page has it, and never of colours that stayed', async () => {
  const { page, r, heard, bg } = app(), good = built('packs/icerom-default');
  await pause(); assert.deepEqual([heard, r.colors()!.page], [[], {}], 'nothing has changed yet');
  assert.equal((await r.load(good.source)).outcome, 'applied');
  assert.equal(heard.length, 1); assert.equal(heard[0].sheets, 1, 'the page has the values already'); assert.deepEqual(heard[0].now, r.colors());
  const dark = bg()[0];
  // the same pack again, a switch that changes no colour, and one that is taken back in the same step
  await r.load(good.source); r.setReducedMotion(true); await pause(); r.setReducedMotion(false); r.newPerson(); r.trustChanged(); await pause();
  page.conditions = [LIGHT]; page.watched!(); page.conditions = [DARK]; page.watched!(); await pause(); assert.equal(heard.length, 1);
  page.conditions = [LIGHT]; page.watched!(); assert.equal(heard.length, 1, 'not in the middle of it'); assert.notEqual(r.colors()!.page['--r-color-bg'], dark, 'but who asks is told');
  await null; assert.equal(heard.length, 2); assert.notEqual(bg()[1], dark);
  // several at once are one
  page.system.media = [MORE]; page.watched!(); page.conditions = [DARK]; page.watched!(); r.setReducedMotion(true); await pause();
  assert.equal(heard.length, 3); assert.equal(heard.at(-1)!.now.page['--r-color-bg'], r.colors()!.page['--r-color-bg']);
  const before = heard.length; await r.load(built('packs/glacier').source); assert.equal(heard.length, before + 1);
  r.remove(); await null; assert.equal(heard.length, before + 2); assert.deepEqual([heard.at(-1)!.now.page, heard.at(-1)!.sheets], [{}, 0]);
  r.remove(); r.close(); await pause(); assert.equal(heard.length, before + 2);
});

test('a refused pack, one that was overtaken and a page that fails say nothing', async () => {
  const { page, r, heard } = app(), bad = built('packs/icerom-default'); bad.files.delete([...bad.files.keys()][0]);
  assert.equal((await r.load(bad.source)).outcome, 'refused'); await pause(); assert.equal(heard.length, 0);
  page.failAt = { show: 1 }; assert.equal((await r.load(built('packs/icerom-default').source)).outcome, 'refused'); await pause(); assert.equal(heard.length, 0);
  const first = r.load(built('packs/glacier').source); await r.load(built('packs/icerom-default').source); assert.equal((await first).outcome, 'superseded'); assert.equal(heard.length, 1);
  const was = r.colors(); page.failAt = { show: 1 }; page.conditions = [LIGHT]; assert.throws(() => page.watched!()); await pause();
  assert.deepEqual([heard.length, r.colors()], [1, was], 'what stands is what is said');
  page.failAt = { show: 1 }; assert.throws(() => r.remove()); await pause(); assert.equal(heard.length, 1); r.remove(); await pause(); assert.equal(heard.length, 2);
});

test('of values that nobody has checked the app hears nothing, and always when they are over', async () => {
  const good = built('packs/icerom-default');
  const a = app({ early: true }); assert.equal(a.r.colors(), null); await pause();
  const loading = a.r.load(good.source); await null; assert.deepEqual([a.r.colors(), a.heard.length], [null, 0]);
  assert.equal((await loading).outcome, 'applied'); assert.deepEqual([a.heard.length, a.heard[0].early], [1, false], 'the early ones are gone by then'); assert.ok(a.bg()[0]);
  // without a pack in their place, too: the app has drawn nothing so far
  const bad = built('packs/icerom-default'); bad.files.delete([...bad.files.keys()][0]);
  for (const over of [(r: WebReceiver) => r.load(bad.source), (r: WebReceiver) => r.remove(), (r: WebReceiver) => r.newPerson()]) {
    const b = app({ early: true }); await over(b.r); await pause(); assert.deepEqual([b.heard.map(({ now, early }) => [now.page, early]), b.r.colors()!.page], [[[{}, false]], {}]);
  }
  const shut = app({ early: true }); shut.r.close(); await pause(); assert.deepEqual([shut.heard, shut.r.colors()!.page], [[], {}]);
  const late = app({ early: true, more: { start: { build: '1', limit: 5 } } }); await new Promise((done) => { setTimeout(done, 60); }); assert.deepEqual(late.bg(), [null]);
  const fails = app({ early: true, more: { start: { build: '1', limit: 5 } } }); fails.page.failAt = { show: 1 }; await new Promise((done) => { setTimeout(done, 60); }); assert.deepEqual(fails.bg(), [null], 'they are gone, also where the page fails');
  // those of another build went before the app could ask
  const old = app({ early: true, more: { start: { build: '2' } } }); assert.deepEqual(old.r.colors()!.page, {}); await pause(); assert.equal(old.heard.length, 0);
});

test('after close() the app hears nothing more, and a function that throws harms nothing', async () => {
  const { page, r, heard } = app(); await r.load(built('packs/icerom-default').source); assert.equal(heard.length, 1);
  page.conditions = [LIGHT]; page.watched!(); r.close(); await pause(); assert.equal(heard.length, 1, 'nor of a change just before');
  // an error of the app's is one that nobody caught, as with any function of a page; node's own test runner mustn't take it for its own
  const before = process.listeners('uncaughtException'), errors: unknown[] = [], note = (e: unknown) => { errors.push(e); }; process.removeAllListeners('uncaughtException'); process.on('uncaughtException', note);
  try {
    let calls = 0; const q = new FakePage(); q.conditions = [DARK];
    const s = new WebReceiver({ page: q, profile: iceRom(), colors: () => { calls++; throw new Error('mine'); } });
    assert.equal((await s.load(built('packs/icerom-default').source)).outcome, 'applied'); await pause();
    assert.deepEqual([calls, errors.map(String), q.shown.length, !!s.state().pack], [1, ['Error: mine'], 1, true]);
    q.conditions = [LIGHT]; q.watched!(); await pause(); assert.deepEqual([calls, errors.length, s.state().contexts.scheme], [2, 2, 'light'], 'the next change is told as ever');
  } finally { process.removeListener('uncaughtException', note); for (const f of before) process.on('uncaughtException', f); }
});

test('the page is never asked for the colours, and the app may act on what it hears', async () => {
  const { page, r, heard } = app(); let asked = 0; page.on.value = () => { asked++; };
  await r.load(built('packs/icerom-default').source); const before = asked; r.colors(); await pause(); assert.equal(asked, before);
  r.colors()!.page['--r-color-bg'] = 'mine'; assert.notEqual(r.colors()!.page['--r-color-bg'], 'mine');
  const all: Colors[] = [], q = new FakePage(); q.conditions = [DARK];
  const s: WebReceiver = new WebReceiver({ page: q, profile: iceRom(), colors: (now) => { all.push(now); if (all.length === 1) s.remove(); } });
  await s.load(built('packs/icerom-default').source); await pause(); assert.deepEqual([all.length, all[1]?.page, heard.length], [2, {}, 1]);
});
