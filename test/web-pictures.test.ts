// SPDX-License-Identifier: MIT
// The pack's pictures in the app's own elements (R5 to R8): the right one, standing still where it may not move, and never
// at the cost of what the app does with its elements itself.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import v8 from 'node:v8';
import vm from 'node:vm';
import { WebReceiver, type Answer, type Options } from '../receivers/web/src/receiver.ts';
import { movesByItself } from '../src/check/svg.ts';
import type { Trust } from '../src/spec.ts';
import { assetsOf } from '../src/compiled.ts';
import { parses } from './helpers.ts';
import { addFile, built, FakeImage, FakePage, iceRom, type Built } from './web-page.ts';

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">${inner}</svg>`;
const SPIN = '<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="9s" repeatCount="indefinite"/>';
const MOVES = svg(`<path d="M0 0h1v1z">${SPIN}</path>`), CUT = svg('<path d="M0 0h1v1z"></path>'), QUIET = svg('<circle r="2"/>'), LOGO = svg('<rect width="3" height="3"/>');
const SIGNIN = 'background.signin';
const pack = (slots: Record<string, string | string[]>, change: (doc: any, files: Map<string, Uint8Array>) => void = () => {}): Built => built('spec/samples/full', {}, (doc, files) => {
  doc.slots = {}; doc.animations = {}; doc.effects = {}; doc.actions = []; doc.extensions = {};
  for (const [k, v] of Object.entries(slots)) {
    const list: any[] = [];
    for (const [i, text] of [v].flat().entries()) addFile(files, list, `assets/${k}-${i}.svg`, Buffer.from(text), { media: 'image/svg+xml' });
    doc.slots[k] = Array.isArray(v) ? list : list[0];
  }
  change(doc, files);
});
const yes = (b: Built): Answer => ({ pack: b.doc.hash, animations: true });
const use = (page = new FakePage(), more: Partial<Options> = {}) => ({ page, receiver: new WebReceiver({ page, profile: iceRom(), ...more }) });
const settled = async () => { for (let i = 0; i < 20; i++) await null; };
const from = (b: Built) => b.source;

test("the pack's picture comes with the pack and goes with it, and the app's own stands there otherwise", async () => {
  const { page, receiver } = use(), image = new FakeImage('own.png', 'own-2x.png 2x'), missing = new FakeImage();
  receiver.show(image, 'brand.mark'); receiver.show(missing, SIGNIN);
  assert.deepEqual([page.seen(image), image.attributes.srcset], ['own.png', 'own-2x.png 2x']);
  let during = ''; page.on.show = () => { during = `${page.seen(image)}`; };
  await receiver.load(from(pack({ 'brand.logo': LOGO })));
  assert.deepEqual([during, page.seen(image), image.attributes.srcset, page.seen(missing)], ['own.png', LOGO, null, 'own.png'], 'in the same step, and the slot it falls back to');
  assert.deepEqual(receiver.state().pictures, [{ slot: 'brand.mark', file: 'assets/brand.logo-0.svg', still: false }, { slot: SIGNIN, file: null, still: false }]);
  await receiver.load(from(pack({ 'brand.mark': QUIET })));
  assert.deepEqual([page.seen(image), page.addresses.size], [QUIET, 1], 'the address of the other is given back');
  receiver.remove();
  assert.deepEqual([image.attributes, page.addresses.size], [{ src: 'own.png', srcset: 'own-2x.png 2x', decoding: null }, 0]);
});

test("a picture of the pack is decoded with the draw that shows it, and the app's own wish comes back", async () => {
  const b = pack({ 'brand.logo': LOGO }), { page, receiver } = use(), own = () => new FakeImage('own.png', null, 'async'), [a, c, d, e] = [own(), own(), own(), own()], all = [a, c, d, e], how = () => all.map((x) => x.attributes.decoding);
  for (const x of all) receiver.show(x, 'brand.logo');
  assert.equal((await receiver.load({ ...from(b), document: async () => new Uint8Array(3), file: async () => new Uint8Array(3) })).outcome, 'refused'); assert.deepEqual(how(), Array(4).fill('async'), 'a refused pack changes nothing');
  await receiver.load(from(b)); assert.deepEqual(how(), Array(4).fill('sync'));
  receiver.show(a, null); // given back
  c.attributes.src = 'mine.png'; receiver.setReducedMotion(true); // the app put its own there
  use(page).receiver.show(d, 'brand.logo'); // another receiver, without a pack
  assert.deepEqual([how(), c.attributes.src], [['async', 'async', 'async', 'sync'], 'mine.png']);
  receiver.show(c, 'brand.logo'); receiver.remove(); assert.deepEqual([how(), c.attributes.src], [Array(4).fill('async'), 'mine.png']);
});

test('a picture that moves waits for a yes, and until then the drawing stands there without its animations', async () => {
  const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b));
  assert.equal(page.seen(image), CUT); assert.ok(!movesByItself(CUT));
  assert.deepEqual([receiver.state().pictures, Object.values(page.media)], [[{ slot: SIGNIN, file: 'assets/background.signin-0.svg', still: true }], ['image/svg+xml', 'image/svg+xml']]);
  receiver.answer({ pack: b.doc.hash, motion: true, 'style-sheet': true }); await settled(); assert.equal(page.seen(image), CUT, 'a yes to something else');
  receiver.answer(yes(b)); assert.equal(page.seen(image), CUT, 'until the other has loaded'); await settled(); assert.equal(page.seen(image), MOVES);
  // everything that ends it ends it in the same step
  receiver.setReducedMotion(true); assert.equal(page.seen(image), CUT); receiver.setReducedMotion(false); await settled(); assert.equal(page.seen(image), MOVES);
  receiver.setContexts({ motion: 'low' }); assert.equal(page.seen(image), CUT, 'low-power mode'); receiver.setContexts({}); await settled(); assert.equal(page.seen(image), MOVES);
  receiver.answer({ pack: b.doc.hash }); assert.equal(page.seen(image), CUT); receiver.answer(yes(b)); await settled(); assert.equal(page.seen(image), MOVES);
  receiver.newPerson(); assert.equal(page.seen(image), CUT);
  receiver.answer(yes(b)); await settled(); receiver.sheetsOff(); assert.equal(page.seen(image), CUT, "R8's note");
  receiver.sheetsAgain(); await settled(); assert.equal(page.seen(image), MOVES);
});

test('a trusted pack needs no yes, and withdrawing the trust ends it at once', async () => {
  let trust: Trust = 'trusted'; const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(undefined, { trustOf: () => trust }), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b)); assert.equal(page.seen(image), MOVES);
  trust = 'untrusted'; receiver.trustChanged(); assert.equal(page.seen(image), CUT);
});

test("the slot's own still picture comes first, also where the profile lists only the slot that moves", async () => {
  const b = pack({ [SIGNIN]: MOVES, [`${SIGNIN}.still`]: QUIET }), profile = iceRom(); profile.slots = [SIGNIN];
  for (const given of [iceRom(), profile]) {
    const { page, receiver } = use(undefined, { profile: given }), image = new FakeImage(); receiver.show(image, SIGNIN);
    await receiver.load(from(b)); assert.equal(page.seen(image), QUIET);
    receiver.answer(yes(b)); await settled(); assert.equal(page.seen(image), MOVES);
    receiver.setReducedMotion(true); assert.equal(page.seen(image), QUIET);
  }
  const { page, receiver } = use(undefined, { profile }), image = new FakeImage(); receiver.show(image, 'brand.logo');
  await receiver.load(from(pack({ 'brand.logo': LOGO }))); assert.equal(page.seen(image), 'own.png', 'a slot the app says it lacks');
});

test('on or in a marked element a picture always stands still, whenever the mark comes', async () => {
  const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(undefined, { trustOf: () => 'built-in' }), image = new FakeImage(); page.holding.add(image); receiver.show(image, SIGNIN);
  await receiver.load(from(b)); receiver.answer(yes(b)); await settled(); assert.equal(page.seen(image), CUT);
  assert.ok(page.followed.has(image), 'also where a shadow tree hides it from the page');
  page.holding.clear(); page.marksChanged!(); await settled(); assert.equal(page.seen(image), MOVES);
  page.holding.add(image); page.marksChanged!(); assert.equal(page.seen(image), CUT, 'before the next draw');
  receiver.remove(); assert.equal(page.marksChanged, null, 'nothing is followed without a reason');
});

test('when nobody can say whether a picture stands on a marked element, it goes', async () => {
  const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(undefined, { trustOf: () => 'trusted' }), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b)); assert.equal(page.seen(image), MOVES);
  page.holds = () => { throw new Error('the page fails'); }; page.marksChanged!(); assert.equal(page.seen(image), 'own.png');
});

test("a picture that moves ends at once, also where the app's own one is slow, or gone", async () => {
  const b = pack({ [SIGNIN]: MOVES }), other = pack({ 'brand.logo': LOGO });
  const ends: Record<string, (r: WebReceiver, page: FakePage, image: FakeImage) => unknown> = {
    'remove()': (r) => r.remove(), 'show(null)': (r, _, image) => r.show(image, null), 'another slot': (r, _, image) => r.show(image, 'brand.logo'), 'close()': (r) => r.close(),
    'a pack without this slot': (r) => r.load(from(other)), 'a page that fails': (_, page) => { page.holds = () => { throw new Error('the page fails'); }; page.marksChanged!(); },
  };
  for (const own of ['slow', 'dead']) for (const [what, end] of Object.entries(ends)) {
    const { page, receiver } = use(undefined, { trustOf: () => 'trusted' }), image = new FakeImage(); receiver.show(image, SIGNIN);
    await receiver.load(from(b)); await settled(); assert.equal(image.drawn, MOVES, what);
    let go = () => {}; page.slow = (a) => (a === 'own.png' ? new Promise<void>((f) => { go = f; }) : null); if (own === 'dead') page.dead.push('own.png');
    await end(receiver, page, image); // what is drawn now is looked at, and not what the element says
    assert.deepEqual([image.drawn, page.seen(image)], [CUT, 'own.png'], `${what}, ${own}`);
    go(); await settled(); assert.equal(image.drawn, own === 'dead' ? 'broken' : 'own.png', what);
  }
});

test('a picture that nobody can hold still never moves', async () => {
  // both halves of an address, which the cut would join
  const bad = svg(`<style>.a{fill:u@keyframes x{}rl(x)}</style><path d="M0 0h1v1z">${SPIN}</path>`), b = pack({ [SIGNIN]: bad }), { page, receiver } = use(undefined, { trustOf: () => 'built-in' }), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b)); await settled(); assert.deepEqual([receiver.state().declined, page.seen(image)], [[], 'own.png']);
  const with_ = pack({ [SIGNIN]: bad, [`${SIGNIN}.still`]: QUIET }); await receiver.load(from(with_)); await settled(); assert.equal(image.drawn, bad, 'with a still one beside it, it may');
  receiver.setReducedMotion(true); assert.equal(image.drawn, QUIET);
});

test('two receivers on one page: the one asked last has the element, and nobody gives back an address that is gone', async () => {
  const page = new FakePage(), a = use(page).receiver, b = use(page).receiver, image = new FakeImage();
  a.show(image, 'brand.logo'); await a.load(from(pack({ 'brand.logo': LOGO }))); assert.equal(page.seen(image), LOGO);
  await b.load(from(pack({ 'brand.logo': QUIET }))); b.show(image, 'brand.logo'); await settled(); assert.equal(page.seen(image), QUIET);
  assert.deepEqual([a.state().pictures, b.state().pictures.length], [[], 1]);
  a.remove(); assert.equal(page.seen(image), QUIET); b.remove(); assert.deepEqual([image.attributes.src, page.addresses.size], ['own.png', 0]);
});

test('one more element costs the page nothing for those already there', async () => {
  const b = pack({ [SIGNIN]: MOVES, 'brand.logo': LOGO }), { page, receiver } = use(undefined, { trustOf: () => 'trusted' }); await receiver.load(from(b));
  const images = Array.from({ length: 50 }, () => new FakeImage()); for (const i of images) receiver.show(i, SIGNIN); await settled();
  const asked: unknown[] = [], holds = page.holds.bind(page); page.holds = (e) => { asked.push(e); return holds(e); };
  const one = new FakeImage(); receiver.show(one, SIGNIN); assert.deepEqual([asked, page.seen(one)], [[one], MOVES]);
  for (const i of [...images, one]) receiver.show(i, null); assert.equal(page.addresses.size, 0);
});

test('the address changes only when the picture does', async () => {
  const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(), image = new FakeImage(), second = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b), { answer: yes(b) }); const address = image.attributes.src; page.puts.length = 0;
  for (let i = 0; i < 5; i++) { receiver.show(image, SIGNIN); receiver.answer(yes(b)); receiver.setContexts({ scheme: i % 2 ? 'dark' : 'light' }); page.watched!(); }
  await settled(); assert.deepEqual([page.puts, image.attributes.src], [[], address]);
  receiver.show(second, SIGNIN); await settled();
  assert.equal(second.attributes.src, address, 'one address for the same picture');
  receiver.show(image, null); receiver.show(second, null); assert.deepEqual([image.attributes.src, second.attributes.src, page.addresses.size], ['own.png', 'own.png', 0], 'and none when nobody shows it');
});

test("where the page's policy forbids the address the app's own picture stays, without an error", async () => {
  const b = pack({ [SIGNIN]: MOVES, 'brand.logo': LOGO }), page = new FakePage(); page.policy = true;
  const { receiver } = use(page), image = new FakeImage(), logo = new FakeImage(); receiver.show(image, SIGNIN); receiver.show(logo, 'brand.logo');
  assert.equal((await receiver.load(from(b), { answer: yes(b) })).outcome, 'applied'); await settled();
  assert.deepEqual([page.seen(image), page.seen(logo), page.addresses.size, page.puts], ['own.png', 'own.png', 0, []]);
  assert.deepEqual(receiver.state().pictures.map((x) => x.file), [null, null]);
});

test('a picture that fails gives way to the next, and one that moves never stands in for a still one', async () => {
  const b = pack({ [SIGNIN]: MOVES, [`${SIGNIN}.still`]: QUIET, 'background.app': svg(`<path d="M3 3h1v1z">${SPIN}</path>`) });
  for (const [spoilt, want] of [[['circle'], CUT], [['circle', 'M0 0'], svg('<path d="M3 3h1v1z"></path>')], [['circle', 'M0 0', 'M3 3'], 'own.png']] as [string[], string][]) {
    const page = new FakePage(); page.spoilt = spoilt; const { receiver } = use(page), image = new FakeImage(); receiver.show(image, SIGNIN);
    await receiver.load(from(b)); await settled(); assert.equal(page.seen(image), want);
  }
  const bad = pack({ [SIGNIN]: MOVES }, (doc, files) => { addFile(files, [], 'x', Buffer.from('')); const text = svg('<rect width="9" height="9"><animate attributeName="opacity" values="1;0;1" dur="0.1s" repeatCount="indefinite"/></rect>'), list: any[] = []; addFile(files, list, 'assets/flash.svg', Buffer.from(text), { media: 'image/svg+xml' }); doc.slots[SIGNIN] = list[0]; });
  const { page, receiver } = use(undefined, { trustOf: () => 'built-in' }), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(bad)); assert.equal(page.seen(image), 'own.png', 'a file that is refused is not cut into a good one');
});

test("an app that changes the picture itself has its element back, and isn't fought", async () => {
  const b = pack({ [SIGNIN]: MOVES }), { page, receiver } = use(), image = new FakeImage(); receiver.show(image, SIGNIN);
  await receiver.load(from(b)); page.puts.length = 0; image.attributes.src = 'mine.png';
  assert.deepEqual(receiver.state().pictures, []);
  receiver.answer(yes(b)); receiver.setReducedMotion(true); await settled(); receiver.remove();
  assert.deepEqual([image.attributes.src, page.puts, page.addresses.size], ['mine.png', [], 0]);
  await receiver.load(from(b)); assert.equal(image.attributes.src, 'mine.png');
  receiver.show(image, SIGNIN); await settled(); assert.equal(page.seen(image), CUT, 'until the app asks again');
  receiver.remove(); assert.equal(image.attributes.src, 'mine.png', 'with what stood there then');
});

test('another slot, a list, and elements that come while a pack loads', async () => {
  const b = pack({ 'cover.missing': [LOGO, QUIET], [SIGNIN]: MOVES }), { page, receiver } = use(), covers = [0, 1, 2].map(() => new FakeImage()), late = new FakeImage();
  covers.forEach((c, i) => receiver.show(c, 'cover.unmatched', i));
  b.source.hold = (p) => { if (p === 'compiled.json') receiver.show(late, SIGNIN); };
  await receiver.load(from(b));
  assert.deepEqual([...covers, late].map((c) => page.seen(c)), [LOGO, QUIET, LOGO, CUT]);
  receiver.show(covers[0], SIGNIN); await settled(); assert.equal(page.seen(covers[0]), CUT);
  assert.throws(() => receiver.show({}, SIGNIN), TypeError);
});

test('nothing of a pack is shown while another that was asked for later is on its way, and a page that fails is no harm', async () => {
  const one = pack({ 'brand.logo': LOGO }), two = pack({ 'brand.logo': QUIET }), { page, receiver } = use(), image = new FakeImage(); receiver.show(image, 'brand.logo');
  let go = () => {}; page.slow = () => new Promise<void>((f) => { go = f; });
  const first = receiver.load(from(one)); while (!page.addresses.size) await new Promise((f) => setImmediate(f));
  page.slow = () => {}; assert.equal((await receiver.load(from(two))).outcome, 'applied'); go();
  assert.deepEqual([(await first).outcome, page.seen(image), page.addresses.size], ['superseded', QUIET, 1]);
  page.failAt.show = 1; assert.equal((await receiver.load(from(one))).outcome, 'refused');
  assert.deepEqual([page.seen(image), page.addresses.size], [QUIET, 1]);
  page.failAt.putPicture = 1; await receiver.load(from(one)); receiver.remove(); assert.equal(page.addresses.size, 0);
  receiver.close(); receiver.show(image, 'brand.logo');
});

test('an element that the app lets go of is not kept', async () => {
  v8.setFlagsFromString('--expose-gc'); const gc = vm.runInNewContext('gc') as () => void;
  const { page, receiver } = use(); await receiver.load(from(pack({ 'brand.logo': LOGO })));
  (() => { receiver.show(new FakeImage(), 'brand.logo'); })(); await new Promise((f) => setTimeout(f, 20));
  assert.deepEqual(receiver.state().pictures.map((x) => x.file), ['assets/brand.logo-0.svg']);
  page.puts.length = 0; await new Promise((f) => setTimeout(f, 20)); gc(); await new Promise((f) => setTimeout(f, 20));
  assert.equal(receiver.state().pictures.length, 0); receiver.setReducedMotion(true); assert.equal(page.addresses.size, 0, 'and its address goes at the next change');
});

test('load() reads each drawing once, and a change of trust none', async () => {
  let trust: Trust = 'trusted'; const { page, receiver } = use(new FakePage(), { trustOf: () => trust }), image = new FakeImage(), b = pack({ 'brand.logo': LOGO, 'cover.missing': [QUIET, MOVES] });
  assert.equal(await parses(async () => { assert.equal((await receiver.load(from(b))).outcome, 'applied'); }), assetsOf(b.doc).filter(({ asset }) => asset.path.endsWith('.svg')).length, 'its own three, and its two previews');
  assert.equal(await parses(() => { trust = 'untrusted'; receiver.trustChanged(); }), 0); assert.equal(receiver.state().trust, 'untrusted');
  // one that has to stand still is cut and checked again, when it is asked for
  assert.equal(await parses(async () => { receiver.show(image, 'cover.missing', 1); await settled(); }), 3, 'its text, its parts, and what is left of it'); assert.equal(page.seen(image), CUT);
});
