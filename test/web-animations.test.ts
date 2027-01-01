// SPDX-License-Identifier: MIT
// A pack's own animations in the web receiver (R4 to R8): the app starts each one, and it plays only what the count, the
// pack's trust, the person's answer, reduced motion and the note allow. The suite asks what plays; here is what it can't
// ask, since it has no clock: what stops, when, and how often something may start again. In a browser: motion-check.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebReceiver, type Answer, type Options } from '../receivers/web/src/receiver.ts';
import { heldFlashes } from '../receivers/web/src/animations.ts';
import type { Trust } from '../src/spec.ts';
import { built, FakePage, iceRom, STYLES, type Built } from './web-page.ts';

const RISE = 'motion.animation.card-rise', FADE = 'motion.animation.fade-in', PULSE = 'motion.animation.focus-pulse', GLASS = 'motion.effect.glass';
const A = (id: string) => `motion.animation.${id}`, CARD = { hook: 'card.appear' }, FOCUS = { hook: 'focus.enter' }, SCREEN = { hook: 'screen.enter' };
const white = { colorSpace: 'srgb', components: [1, 1, 1] }, black = { colorSpace: 'srgb', components: [0, 0, 0] };
const plain = { duration: 1000, delay: 0, timingFunction: [0, 0, 1, 1], cost: 'light', reduced: 'none' };
const row = (name: string, ...values: unknown[]) => ({ keyframes: values.map((v, i) => ({ offset: i / (values.length - 1), [name]: v })) });
/** The sample pack, with these animations beside its own. */
const pack = (more: Record<string, object> = {}, change: (doc: any) => void = () => {}) => built('spec/samples/full', {}, (doc) => { for (const [id, a] of Object.entries(more)) doc.animations[A(id)] = { ...plain, ...a }; change(doc); });
const yes = (b: Built): Answer => ({ pack: b.doc.hash, animations: true });
function start(trust?: Trust, more: Partial<Options> = {}) { const page = new FakePage(); return { page, r: new WebReceiver({ page, profile: iceRom(), trustOf: () => trust, ...more }) }; }
async function used(b: Built, trust: Trust | undefined = 'trusted', answer?: Answer, more: Partial<Options> = {}) { const s = start(trust, more); assert.equal((await s.r.load(b.source, { answer })).outcome, 'applied'); return s; }
const card = () => ({ name: 'card' });
const runs = (page: FakePage) => page.moving.filter((m) => m.on).length;
const asked = (r: WebReceiver) => r.state().waiting.find((w) => w.for === 'animations');

test('nothing plays by itself: the app starts each animation, on an element of its own', async () => {
  const { page, r } = await used(pack()), e = card();
  page.pass(5000); r.setContexts({}); page.watched!(); assert.equal(page.moving.length, 0);
  assert.deepEqual(r.play(e, CARD)!.ids, [RISE]);
  assert.deepEqual(page.moving.map(({ element, frames, timing }) => ({ element, frames, timing })), [{ element: e, timing: { duration: 220, delay: 0, iterations: 1, direction: 'normal', fill: 'both' }, frames: [
    { offset: 0, easing: 'cubic-bezier(0.2, 0, 0, 1)', opacity: 0, translate: '0px 8px' }, { offset: 1, easing: 'cubic-bezier(0.2, 0, 0, 1)', opacity: 1, translate: '0px 0px' }] }]);
  assert.deepEqual(r.play(card(), { id: FADE })!.ids, [FADE]);
  for (const what of [{ hook: 'list.appear' }, SCREEN, { id: A('no') }, null, {}, 'card.appear', { hook: 7 }, { id: 'constructor' }, { id: 'none' }]) assert.equal(r.play(card(), what as any), null, JSON.stringify(what));
  assert.equal(start().r.play(card(), CARD), null, 'without a pack');
});

test("each member of a keyframe is written as CSS has it, and a stop's own easing counts before the animation's", async () => {
  const b = pack({ all: { duration: 400, delay: 40, iterations: 2, direction: 'alternate', fill: 'backwards', keyframes: [
    { offset: 1, translateX: { value: 2, unit: 'rem' }, scale: 1.5, rotate: -90, brightness: 1.2, color: { colorSpace: 'oklch', components: [0, 0, 0] } },
    { offset: 0, easing: [0.1, 0, 1, 1], blur: { value: 3, unit: 'px' }, saturate: 0, backgroundColor: white, borderColor: { ...black, alpha: 0.5 }, outlineColor: white }] } });
  const { page, r } = await used(b); r.play(card(), { id: A('all') });
  assert.deepEqual(page.moving[0].timing, { duration: 400, delay: 40, iterations: 2, direction: 'alternate', fill: 'backwards' });
  assert.deepEqual(page.moving[0].frames, [
    { offset: 0, easing: 'cubic-bezier(0.1, 0, 1, 1)', transformOrigin: '50% 50%', filter: 'blur(3px) brightness(1) saturate(0)', backgroundColor: 'rgb(255 255 255)', borderColor: 'rgb(0 0 0 / 0.5)', outlineColor: 'rgb(255 255 255)' },
    { offset: 1, easing: 'cubic-bezier(0, 0, 1, 1)', transformOrigin: '50% 50%', translate: '2rem 0px', rotate: '-90deg', scale: '1.5', filter: 'blur(0px) brightness(1.2) saturate(1)', color: 'rgb(0 0 0)' }], 'in order, and a part of `translate` or `filter` that is missing is at rest');
  const dp = await used(pack({ dp: { keyframes: [{ offset: 0, translateX: { value: 8, unit: 'dp' } }, { offset: 1 }] } }));
  assert.equal(dp.r.play(card(), { id: A('dp') }), null, 'CSS has no such length'); assert.equal(dp.page.moving.length, 0);
});

test("a stranger's animations wait for a yes of their own, and stop when it is taken back", async () => {
  const b = pack(), { page, r } = await used(b, 'untrusted'), need = asked(r)!;
  assert.deepEqual(need.animations!.map((a) => a.id), [RISE, FADE, PULSE], 'the app is handed the question, with the counts');
  const no: Answer[] = [{ pack: b.doc.hash }, { pack: b.doc.hash, 'style-sheet': true, motion: true }, { pack: `sha256:${'0'.repeat(64)}`, animations: true }, { pack: b.doc.hash, animations: 'yes' as any }];
  for (const a of no) { r.answer(a); assert.equal(r.play(card(), CARD), null, JSON.stringify(a)); } assert.equal(page.moving.length, 0);
  r.answer(yes(b)); const pulse = r.play(card(), FOCUS)!; assert.deepEqual([pulse.ids, runs(page)], [[PULSE], 1]); assert.deepEqual(asked(r), need, 'what needs a yes stays the same');
  r.answer({ pack: b.doc.hash, 'style-sheet': true }); assert.equal(runs(page), 0); assert.equal(await pulse.ended, 'stopped');
  for (const trust of ['trusted', 'built-in'] as const) assert.equal(asked((await used(b, trust)).r), undefined);
});

test('the way out, withdrawn trust, another person and another pack stop what plays, at once', async () => {
  const b = pack(); let trust: Trust | undefined;
  for (const [what, stop] of Object.entries<(r: WebReceiver) => unknown>({
    out: (r) => r.sheetsOff(), noted: (r) => r.keepSheetsOff([b.doc.hash]), trust: (r) => { trust = undefined; r.trustChanged(); }, person: (r) => r.newPerson(null, [b.doc.hash]), again: (r) => r.load(b.source), removed: (r) => r.remove(), closed: (r) => r.close(),
  })) {
    trust = 'trusted'; const { page, r } = start(undefined, { trustOf: () => trust }); await r.load(b.source, { answer: yes(b) }); const p = r.play(card(), FOCUS)!; r.play(card(), CARD); assert.equal(runs(page), 2);
    const done = stop(r); if (what !== 'again') assert.equal(runs(page), 0, `${what}, in the same step`); await done; assert.equal(runs(page), 0, what); assert.equal(await p.ended, 'stopped');
  }
  const s = await used(b, 'untrusted', yes(b)); s.r.play(card(), FOCUS); s.r.newPerson(); assert.equal(runs(s.page), 0, "the yes was the other one's");
  const k = await used(b); k.r.play(card(), FOCUS); assert.equal((await k.r.load({ ...b.source, document: async () => new Uint8Array(3) } as any)).outcome, 'refused'); assert.equal(runs(k.page), 1, 'a pack that is refused changes nothing');
});

test('while the note stands nothing plays, whatever is answered, and only the call for it brings it back', async () => {
  const b = pack(), { r } = await used(b, 'untrusted', yes(b)), none = () => [r.play(card(), CARD), r.play(card(), { id: FADE })];
  assert.equal(r.state().off, false); r.sheetsOff(); assert.equal(r.state().off, true); assert.deepEqual(none(), [null, null]);
  r.answer(yes(b)); r.setReducedMotion(true); assert.deepEqual(none(), [null, null]); r.setReducedMotion(false); await r.load(b.source, { answer: yes(b) }); assert.deepEqual(none(), [null, null]);
  r.sheetsAgain(); assert.deepEqual([r.state().off, r.play(card(), CARD)!.ids], [false, [RISE]], 'the yes still holds');
  const early = start('trusted'); early.r.sheetsOff(); await early.r.load(b.source); assert.equal(early.r.play(card(), CARD), null, 'pressed before the pack was there');
});

test('trust that is withdrawn takes the yes with it, also when nobody told the receiver', async () => {
  const b = pack(); let trust: Trust | undefined = 'trusted'; const { r } = start(undefined, { trustOf: () => trust }); await r.load(b.source, { answer: yes(b) });
  assert.ok(r.play(card(), CARD)); trust = undefined; assert.equal(r.play(card(), CARD), null); trust = 'trusted'; r.trustChanged(); assert.ok(r.play(card(), CARD)); trust = undefined; r.trustChanged(); assert.equal(r.play(card(), CARD), null);
  r.answer(yes(b)); assert.ok(r.play(card(), CARD), 'a new yes counts'); const pulse = r.play(card(), FOCUS)!; let over = ''; void pulse.ended.then((x) => { over = x; }); trust = 'trusted'; r.trustChanged(); await null; await null; assert.equal(over, '', 'more trust stops nothing');
});

test('what may not play stops even when the page fails', async () => {
  const b = pack(), { page, r } = await used(b, 'untrusted', yes(b)); r.play(card(), FOCUS);
  page.failAt.show = 1; try { r.answer({ pack: b.doc.hash }); r.sheetsOff(); } catch { /* the page's own fault */ } assert.equal(runs(page), 0);
});

test('reduced motion stops what moves, plays the alternative once and never further, over every yes', async () => {
  const b = pack({ calm: { ...row('opacity', 0.5, 1), reduced: FADE } }), { page, r } = await used(b), fade = r.play(card(), { id: FADE })!;
  r.play(card(), CARD); r.play(card(), FOCUS); assert.equal(runs(page), 3);
  page.system.reduced = true; page.watched!(); assert.equal(runs(page), 0); assert.equal(await fade.ended, 'stopped', 'its own alternative is nothing');
  assert.deepEqual([r.play(card(), CARD)!.ids, r.play(card(), FOCUS), r.play(card(), { id: A('calm') })!.ids], [[FADE], null, [FADE]]);
  page.system.reduced = false; page.watched!(); assert.equal(runs(page), 0, 'the alternative goes when it is no longer the one'); assert.deepEqual(r.play(card(), CARD)!.ids, [RISE]);
  for (const on of [(x: WebReceiver) => x.setReducedMotion(true), (x: WebReceiver) => x.setContexts({ motion: 'reduced' })]) { const s = await used(b, 'untrusted', yes(b)); on(s.r); assert.equal(s.r.play(card(), FOCUS), null); }
  const waits = await used(b, 'untrusted'); waits.r.setReducedMotion(true); assert.equal(waits.r.play(card(), CARD), null, 'an alternative needs the yes too');
});

test("in the app's low-power mode heavy animations give way, and light ones play", async () => {
  const b = pack({ heavy: { cost: 'heavy', reduced: FADE, keyframes: [{ offset: 0, blur: { value: 9, unit: 'px' } }, { offset: 1, blur: { value: 0, unit: 'px' } }] } }), { r } = await used(b);
  assert.deepEqual(r.play(card(), { id: A('heavy') })!.ids, [A('heavy')]); r.setContexts({ motion: 'low' });
  assert.deepEqual([r.play(card(), { id: A('heavy') })!.ids, r.play(card(), CARD)!.ids], [[FADE], [RISE]]);
  const profile = iceRom(); profile.contexts = { ...profile.contexts, motion: { source: 'app', values: { low: { condition: '.low' } } } }; const s = start('trusted', { profile }); await s.r.load(b.source);
  s.page.conditions = ['.low']; s.page.watched!(); assert.deepEqual(s.r.play(card(), { id: A('heavy') })!.ids, [FADE], 'or where the page says so');
});

test('an effect that this receiver cannot draw gives way to its fallback, which waits and is counted like any other', async () => {
  const to = (fallback: string, more: object = {}, all = {}) => pack(all, (doc) => { doc.effects[GLASS].fallback = fallback; Object.assign(doc.effects[GLASS], more); });
  assert.equal((await used(to('none'))).r.play(card(), { id: GLASS }), null);
  const s = await used(to(RISE)); assert.deepEqual(s.r.play(card(), { id: GLASS })!.ids, [RISE]); s.r.setReducedMotion(true); assert.deepEqual(s.r.play(card(), { id: GLASS })!.ids, [FADE], 'a fallback may move, and then gives way itself');
  assert.equal((await used(to(RISE, { parameters: { tint: 'color.nowhere' } }))).r.play(card(), { id: GLASS }), null, 'an effect that lacks a token plays nothing');
  const b = to(RISE), u = await used(b, 'untrusted'); assert.equal(u.r.play(card(), { id: GLASS }), null); u.r.answer(yes(b)); assert.ok(u.r.play(card(), { id: GLASS }));
  assert.equal((await used(to(A('quick'), {}, { quick: { ...row('opacity', 0, 1, 0), duration: 100, iterations: 'infinite' } }))).r.play(card(), { id: GLASS }), null);
});

test('an animation that flashes too fast never plays, and the app hears what was counted', async () => {
  const quick = { ...row('opacity', 0, 1, 0), duration: 200, iterations: 3 }, b = pack({ quick, twice: { ...quick, iterations: 2 }, instead: { ...row('translateX', { value: 0, unit: 'px' }, { value: 9, unit: 'px' }), reduced: A('quick') } });
  for (const trust of ['untrusted', 'trusted', 'built-in'] as const) {
    const { page, r } = await used(b, trust, yes(b)), { counted } = r.state().animations; assert.equal(r.play(card(), { id: A('quick') }), null); assert.equal(page.moving.length, 0);
    assert.deepEqual(counted.map((a) => [a.id, a.flashes, !!a.never]), [[RISE, 1, false], [FADE, 1, false], [PULSE, 0, false], [A('quick'), 4, true], [A('twice'), 3, false], [A('instead'), 0, false]]);
    assert.match(counted[3].never!, /^it can flash 4 times a second, more than 3; nobody can allow that$/); assert.ok(r.play(card(), { id: A('twice') }));
    r.setReducedMotion(true); assert.equal(r.play(card(), { id: A('instead') }), null, 'nor as an alternative');
  }
  assert.equal(asked((await used(b, 'untrusted')).r)!.animations!.some((a) => a.id === A('quick')), false, 'and nobody is asked about it');
});

test('what one hook starts plays together, is counted together, and is all there or not at all', async () => {
  const two = (iterations: number, o = {}) => pack({ a: { trigger: 'screen.enter', duration: 400, ...row('opacity', 0, 1, 0), iterations }, b: { trigger: 'screen.enter', duration: 400, ...row('scale', 0, 1, 0), iterations, ...o } });
  const calm = await used(two(1, { delay: 2000 })); assert.deepEqual(calm.r.play(card(), SCREEN)!.ids, [A('a'), A('b')]); assert.equal(runs(calm.page), 2);
  const { page, r } = await used(two(1)); assert.equal(r.play(card(), SCREEN), null, 'two flashes each'); assert.equal(r.play(card(), { id: A('a') }), null, 'nor one of them by its id, as it is no question below'); assert.equal(runs(page), 0);
  const hook = (x: WebReceiver) => x.state().animations.hooks.find((h) => h.hook === 'screen.enter')!; assert.equal(hook(r).flashes, 4); assert.match(hook(r).never!, /^together they flash 4 times a second, more than 3; nobody can allow that$/); assert.equal(hook(calm.r).never, undefined);
  assert.deepEqual(asked((await used(two(1), 'untrusted')).r)!.animations!.map((a) => a.id), [RISE, FADE, PULSE], 'what never plays from its hook is no question');
  const s = await used(two(1, { delay: 2000 })); s.page.failAt.animate = 2; assert.throws(() => s.r.play(card(), SCREEN)); assert.equal(runs(s.page), 0); assert.ok(s.r.play(card(), SCREEN), 'and it counts as no start');
});

test('while one runs it is not started again, and a held key never makes more than three flashes a second', async () => {
  const pulse = { trigger: 'screen.enter', duration: 300, ...row('opacity', 0, 1, 0) }, b = pack({ pulse, slide: { duration: 50, ...row('translateX', { value: 9, unit: 'px' }, { value: 0, unit: 'px' }) } }), { page, r } = await used(b), e = card();
  const first = r.play(e, SCREEN)!; assert.equal(r.play(e, SCREEN), first, 'the one that runs is given back'); assert.equal(r.play(e, { id: A('pulse') }), null, 'the same animation, asked for in another way'); assert.equal(page.moving.length, 1);
  assert.ok(r.play(card(), SCREEN), 'another element is another matter');
  // a key held down for five seconds: the light turns at 0, 150 and twice at 300 ms after each start
  const at: number[] = [], key = card();
  for (; page.time < 5000; page.time += 10) { const last = page.moving.at(-1)!; if (last.element === key && last.on && page.time - at.at(-1)! >= 300) last.end(); const n = page.moving.length; r.play(key, SCREEN); if (page.moving.length > n) at.push(page.time); }
  const turns = at.flatMap((t) => [t, t + 150, t + 300, t + 300]); assert.ok(at.length > 2);
  for (const t of turns) assert.ok(turns.filter((x) => x >= t && x < t + 1000).length < 8, `more than three flashes in the second from ${t}`);
  let moved = 0; const m = card(); for (let i = 0; i < 20; i++) { if (r.play(m, { id: A('slide') })) moved++; page.moving.at(-1)!.end(); page.time += 50; } assert.equal(moved, 20, 'what only moves starts as often as the app likes');
});

test('stopping and starting again is counted, whatever stops it and whatever starts the next', async () => {
  const pulse = { ...row('opacity', 1, 0, 1), iterations: 'infinite' }, b = pack({ a: { ...pulse, trigger: 'screen.enter' }, b: pulse }), { page, r } = await used(b), e = card();
  let n = 0; for (let i = 0; i < 9; i++) { const p = r.play(e, i % 2 ? { id: A('b') } : SCREEN); if (p) { n++; p.cancel(); p.cancel(); } page.time += 20; } assert.equal(n, 3, 'a pointer that goes in and out');
  page.time += 800; assert.equal(r.play(e, SCREEN), null, 'the first one ended less than a second ago'); page.time += 1000; assert.ok(r.play(e, SCREEN));
  const other = await used(b); for (let i = 0; i < 3; i++) { other.r.play(e, SCREEN); other.r.setReducedMotion(true); other.r.setReducedMotion(false); } assert.equal(other.r.play(e, SCREEN), null, 'a switch that flickers'); assert.equal((await other.r.load(b.source)).outcome, 'applied'); assert.equal(other.r.play(e, SCREEN), null, 'loading it anew forgets none of it');
});

test('a last picture that is held counts for the jump out when it goes, however long it stood', async () => {
  const out = { ...row('opacity', 1, 0), duration: 100, fill: 'forwards' }, twice = { ...row('opacity', 0, 1, 0), duration: 400, iterations: 2 }, b = pack({ out, twice }), { page, r } = await used(b), e = card();
  assert.deepEqual([heldFlashes({ ...plain, ...out }), heldFlashes({ ...plain, ...out, direction: 'reverse' }), heldFlashes({ ...plain, ...out, direction: 'alternate', iterations: 2 }), heldFlashes(b.doc.animations[RISE])], [1, 0, 0, 0]);
  const p = r.play(e, { id: A('out') })!; page.moving.at(-1)!.end(); assert.equal(await p.ended, 'finished'); assert.equal(runs(page), 1, 'it is still there');
  page.time += 9000; assert.equal(r.play(e, { id: A('twice') }), null, 'one that flashes three times over a dark one: four'); assert.ok(r.play(card(), { id: A('twice') }));
  assert.ok(r.play(e, { id: A('out') })); assert.equal(page.moving.filter((m) => m.element === e && m.on).length, 1, 'the new one takes its place'); page.moving.at(-1)!.end(); r.sheetsOff(); assert.equal(page.moving.filter((m) => m.on && m.element === e).length, 0, 'the way out takes the held one too');
  r.sheetsAgain(); assert.equal(r.play(e, { id: A('twice') }), null); page.time += 1000; assert.ok(r.play(e, { id: A('twice') }));
});

test('one that the page cancels, or whose element is gone, is let go', async () => {
  const { page, r } = await used(pack()), e = card(), p = r.play(e, FOCUS)!; page.moving[0].end(false); assert.equal(await p.ended, 'stopped'); assert.ok(r.play(e, FOCUS), 'nothing runs there any more');
  const gone = card(), q = r.play(gone, FOCUS)!; page.away.add(gone); r.play(card(), CARD); assert.equal(await q.ended, 'stopped');
});

const hide = row('opacity', 1, 0), SECOND = { duration: 1000, ...hide };
test('on a marked element, in one or around one, an animation is over within a second and is never held', async () => {
  const b = pack({ held: { ...SECOND, fill: 'forwards' }, both: { ...SECOND, duration: 900, delay: 100, fill: 'both' }, late: { ...SECOND, delay: 1 }, waits: { delay: 1e7, fill: 'backwards', ...row('opacity', 0, 1) }, twice: { ...SECOND, iterations: 2 }, ever: { ...hide, iterations: 'infinite' }, still: { ...row('opacity', 1, 1), iterations: 'infinite' }, turned: { ...row('rotate', 0, 180), fill: 'forwards' } });
  const { page, r } = await used(b), go = (e: object, id: string) => { page.moving.length = 0; return r.play(e, { id: A(id) }) && page.moving[0].timing.fill; }, all = ['held', 'both', 'late', 'waits', 'twice', 'ever', 'still', 'focus-pulse', 'turned'];
  assert.deepEqual(all.map((id) => go(card(), id)), ['forwards', 'both', 'none', 'backwards', 'none', 'none', 'none', 'none', 'forwards'], 'elsewhere they play as they are');
  assert.deepEqual(all.map((id) => { const back = card(); page.holding.add(back); return go(back, id); }), ['none', 'backwards', null, null, null, null, null, null, 'none'], 'a calm one is no exception');
});

test('a marked element that comes later stops what could not have begun on it, in the same step', async () => {
  const b = pack({ held: { ...SECOND, fill: 'forwards' }, short: SECOND, ever: { ...row('rotate', 0, 360), iterations: 'infinite' } }), { page, r } = await used(b);
  for (const [id, stays] of [['held', false], ['ever', false], ['short', true]] as const) {
    const list = card(), p = r.play(list, { id: A(id) })!, m = page.moving.at(-1)!; assert.equal(page.marksChanged !== null, !stays, id);
    page.marksChanged?.(); assert.equal(m.on, true, 'a mark elsewhere'); page.holding.add(list); page.marksChanged?.(); assert.equal(m.on, stays, id); if (!stays) assert.equal(await p.ended, 'stopped'); assert.equal(page.marksChanged, null, 'and then nobody follows the marks');
  }
  const list = card(), p = r.play(list, { id: A('held') })!; page.moving.at(-1)!.end(); assert.equal(await p.ended, 'finished'); assert.ok(page.marksChanged, 'its last picture still stands'); page.holding.add(list); page.marksChanged(); assert.equal(page.moving.at(-1)!.on, false);
  const q = card(); r.play(q, { id: A('held') }); page.moving.at(-1)!.end(false); assert.equal(page.marksChanged, null); r.play(card(), { id: A('ever') }); r.close(); assert.equal(page.marksChanged, null);
});

test('what stays moves and grows only a little, or nobody can allow it', async () => {
  const far = row('translateX', { value: 0, unit: 'px' }, { value: 900, unit: 'px' }), b = pack({ cover: { ...far, fill: 'forwards' }, sweep: { ...far, iterations: 'infinite' }, pass: far, spin: { ...row('rotate', 0, 360), iterations: 'infinite' } });
  const { r } = await used(b, 'built-in'), says = (id: string) => r.state().animations.counted.find((a) => a.id === A(id))!.never;
  assert.deepEqual(['cover', 'sweep', 'pass', 'spin'].map((id) => !!r.play(card(), { id: A(id) })), [false, false, true, true]);
  assert.deepEqual([says('cover'), says('sweep'), says('pass')], ['its last picture stays, and moves 900 px from its place, more than 32; nobody can allow that', "it isn't over within 1 second and moves 900 px from its place, more than 32; nobody can allow that", undefined]);
  assert.deepEqual(asked((await used(b, 'untrusted')).r)!.animations!.map((a) => a.id), [RISE, FADE, PULSE, A('pass'), A('spin')]);
});

test('what plays only in low-power mode is in the question, and plays there after a yes', async () => {
  const thrice = { trigger: 'screen.enter', ...row('opacity', 0, 1, 0), duration: 400, iterations: 2 }, b = pack({ heavy: { ...thrice, cost: 'heavy', reduced: 'none' }, light: thrice }), { page, r } = await used(b, 'untrusted');
  assert.ok(asked(r)!.animations!.some((a) => a.id === A('light'))); assert.ok(!asked(r)!.animations!.some((a) => a.id === A('heavy')));
  r.answer(yes(b)); assert.equal(r.play(card(), { id: A('light') }), null, 'too much beside the heavy one'); r.setContexts({ motion: 'low' }); assert.deepEqual(r.play(card(), { id: A('light') })!.ids, [A('light')]); assert.equal(runs(page), 1);
});

test('a pack with more than 64 animations plays none, and the app hears why', async () => {
  const of = (n: number) => pack(Object.fromEntries(Array.from({ length: n - 3 }, (_, i) => [`n${i}`, row('opacity', 0, 1)]))), { page, r } = await used(of(65), 'untrusted');
  assert.deepEqual([r.play(card(), CARD), r.play(card(), { id: FADE }), page.moving.length, asked(r)], [null, null, 0, undefined]);
  assert.deepEqual([r.state().animations.counted.length, r.state().animations.counted[0]], [65, { id: RISE, never: 'the pack has 65 animations, more than 64, so none of them plays' }]); assert.ok(page.shown.length, 'the rest of it is in use');
  assert.ok((await used(of(64))).r.play(card(), CARD));
});

test('a sheet that breaks a command, and a look that fails, stop what plays too', async () => {
  const b = built('spec/samples/full', { hides: '.back{display:none}' });
  for (const how of ['command', 'unknown'] as const) {
    const told: string[] = [], page = new FakePage(), r = new WebReceiver({ page, profile: iceRom(), trustOf: () => 'trusted', styleSheets: { ...STYLES, off: (n) => { told.push(n.because); } } }); await r.load(b.source); page.pass(5000);
    const p = r.play(card(), FOCUS)!; assert.equal(r.state().sheets.length, 2); if (how === 'command') page.breaks = [{ text: '.back{display:none}', command: 'back' }]; else page.on.look = () => { throw new Error('no look'); };
    page.changed!('change'); page.pass(250); assert.deepEqual([r.state().off, runs(page)], [true, 0], how); assert.equal(await p.ended, 'stopped'); assert.deepEqual(told, [how]);
  }
});

test('the limit on starting again is one for the page, and a held picture that the page took away counts for one second more', async () => {
  const b = pack({ twice: { ...row('opacity', 0, 1, 0), duration: 400, iterations: 2 }, out: { ...row('opacity', 1, 0), duration: 100, fill: 'forwards' } }), one = await used(b), two = await used(b), e = card();
  const p = one.r.play(e, { id: A('twice') })!; assert.equal(two.r.play(e, { id: A('twice') }), null, 'another receiver'); p.cancel(); one.page.time = two.page.time = 1000; assert.ok(two.r.play(e, { id: A('twice') }));
  const { page, r } = one, f = card(); r.play(f, { id: A('out') }); page.moving.at(-1)!.end(); page.time += 9000; assert.equal(r.play(f, { id: A('twice') }), null, 'it stands there'); page.moving.at(-1)!.end(false); page.time += 999; assert.equal(r.play(f, { id: A('twice') }), null); page.time += 1; assert.ok(r.play(f, { id: A('twice') }));
});

test("another person's yes doesn't let go on what the one before started", async () => {
  const b = pack(), { page, r } = await used(b, 'untrusted', yes(b)), p = r.play(card(), FOCUS)!; r.newPerson(yes(b)); assert.equal(runs(page), 0); assert.equal(await p.ended, 'stopped'); assert.ok(r.play(card(), FOCUS));
  const t = await used(b, 'trusted'); t.r.play(card(), FOCUS); t.r.newPerson(); assert.equal(runs(t.page), 0, 'nor in a pack that needs no yes');
});

test('an app plays only what its profile has a place for, and is asked about nothing else', async () => {
  const b = pack(), app = (f: (p: any) => void) => { const profile = iceRom(); f(profile); return profile; };
  const without = await used(b, 'untrusted', yes(b), { profile: app((p) => { delete p.capabilities.animations; }) }); for (const what of [CARD, FOCUS, { id: FADE }, { id: GLASS }]) assert.equal(without.r.play(card(), what), null);
  assert.deepEqual([asked(without.r), without.r.state().animations], [undefined, { counted: [], hooks: [] }], 'without the family none plays (D1)');
  const few = await used(b, 'untrusted', yes(b), { profile: app((p) => { p.animationHooks = ['focus.enter']; }) }); assert.deepEqual([few.r.play(card(), CARD), few.r.play(card(), { id: RISE }), few.r.play(card(), FOCUS)!.ids], [null, null, [PULSE]]); assert.deepEqual(asked(few.r)!.animations!.map((a) => a.id), [FADE, PULSE]);
  const later = await used(pack({}, (doc) => { doc.coverage.families.animations = 2; })); assert.equal(later.r.play(card(), CARD), null, "a version it doesn't know: none plays, no alternative either (R5)"); assert.equal(asked(later.r), undefined);
});
