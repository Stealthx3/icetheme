#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// A pack's own animations in the web receiver, in Chrome and, where there is one, Firefox: that the browser draws what was
// counted, what stops at once, and that a held key makes no strobe by the browser's own clock. The conformance suite has
// no clock and sees no screen. Starts browsers and a server on this machine, so it is run in CI or in a lab guest.
// Usage: node receivers/web/motion-check.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { built } from '../../dist/test/web-page.js';
import { withTimeLimit } from '../../scripts/time-limit.mjs';
import { browsers, launch } from './trial/browsers.mjs';

const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), '../../dist');
const POLICY = "default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self' blob:";
const plain = { duration: 200, delay: 0, timingFunction: [0, 0, 1, 1], iterations: 1, cost: 'light', reduced: 'none' }, grey = (v, alpha = 1) => ({ colorSpace: 'srgb', components: [v, v, v], alpha });
const row = (name, ...values) => ({ ...plain, keyframes: values.map((v, i) => ({ offset: i / (values.length - 1), [name]: v })) });
/** Each is drawn by the browser moment by moment, and its changes are counted there. The number is worked out by hand. */
const COUNTED = {
  'a fade in': [1, row('opacity', 0, 1)], 'a fade out': [1, row('opacity', 1, 0)], 'two passes': [3, { ...row('opacity', 0, 1, 0), iterations: 2 }], 'three passes': [4, { ...row('opacity', 0, 1, 0), iterations: 3 }],
  'three passes after a delay that shows the first picture': [3, { ...row('opacity', 0, 1, 0), iterations: 3, delay: 900, fill: 'backwards' }], 'there and back in two passes': [2, { ...row('opacity', 1, 0), iterations: 10, direction: 'alternate' }], 'without an end': [5, { ...row('opacity', 1, 0), iterations: 'infinite' }],
  'an easing that swings beyond its ends, with turns exactly a second apart': [7, { ...row('opacity', 0.3, 0.7), iterations: 'infinite', direction: 'alternate', timingFunction: [0.3, 4, 0.7, -3] }],
  'the same a little slower, with no turn near the end of the second': [7, { ...row('opacity', 0.3, 0.7), duration: 210, iterations: 'infinite', direction: 'alternate', timingFunction: [0.3, 4, 0.7, -3] }], 'a size': [2, row('scale', 0, 1, 0)], 'a size that hardly changes': [0, { ...row('scale', 1, 0.95, 1), iterations: 'infinite' }],
  'black and white': [5, { ...row('backgroundColor', grey(0), grey(1), grey(0)), iterations: 'infinite' }], 'black and white in another colour space': [5, { ...row('backgroundColor', ...[0, 1, 0].map((l) => ({ colorSpace: 'oklch', components: [l, 0, 0] }))), iterations: 'infinite' }], 'a white that comes and goes': [2, row('backgroundColor', grey(1, 0), grey(1), grey(1, 0), grey(1), grey(1, 0))],
  'movement': [0, { ...row('rotate', 0, 180, 0), iterations: 'infinite' }],
};
const id = (k) => `motion.animation.${k}`;
const pack = built('spec/samples/full', {}, (doc) => { Object.assign(doc.animations, { [id('pulse')]: { ...row('opacity', 0, 1, 0), trigger: 'screen.enter' }, [id('dark')]: { ...row('opacity', 1, 0), fill: 'forwards' }, [id('round')]: { ...row('rotate', 0, 180), duration: 500 }, [id('ever')]: { ...row('opacity', 0.2, 0.2), iterations: 'infinite' } }); });

/** Runs in the page, as a module. */
async function run() {
  const { WebReceiver, browserPage, httpSource } = await import('/dist/receivers/web/src/index.js'), { framesOf, timingOf } = await import('/dist/receivers/web/src/animations.js'), { flashesOf } = await import('/dist/src/flashes.js');
  const { profile, hash, counted } = await (await fetch('/given.json')).json(), got = { counts: {} }, page = browserPage(document), app = document.querySelector('#app'), back = document.querySelector('.back');
  const box = () => { const e = document.createElement('p'); e.textContent = 'a'; app.append(e); return e; }, wait = (ms) => new Promise((done) => { setTimeout(done, ms); }), frame = () => new Promise((done) => { requestAnimationFrame(done); }), live = (e) => e.getAnimations().length;
  /** When a row of values turns, each way at least `step`. `cut`: the row stops in the middle of a movement, so its last value is no turn. */
  const turns = (values, step, cut = false) => { const out = []; let [, from] = values[0], top = values[0], way = 0; for (const p of values) { const up = p[1] - top[1]; if (!way) { if (Math.abs(p[1] - from) >= step) { way = Math.sign(p[1] - from); top = p; } } else if (up * way >= 0) { if (up) top = p; } else if (Math.abs(up) >= step) { out.push(top[0]); way = -way; top = p; } } if (way && !cut) out.push(top[0]); return out; };
  const worst = (times) => Math.max(0, ...times.map((t) => times.filter((x) => x >= t && x < t + 999).length)), linear = (v) => (v <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4);
  const light = (e) => { const s = getComputedStyle(e), [r, , , a = 1] = (s.backgroundColor.match(/[\d.]+/g) ?? [0, 0, 0, 0]).map(Number), k = s.scale === 'none' ? 1 : Number(s.scale.split(' ')[0]); return { opacity: Number(s.opacity), size: Math.min(1, k * k), onBlack: linear((r / 255) * a), onWhite: linear((r / 255) * a + 1 - a) }; };
  for (const [name, a] of Object.entries(counted)) {
    const e = box(), rows = [[-1, light(e)]], of = page.animate(e, framesOf(a), timingOf(a, false)), [drawn] = e.getAnimations(), last = Math.min(2600, a.delay + a.duration * (a.iterations === 'infinite' ? Infinity : a.iterations)); drawn.pause();
    for (let t = 0; t < last; t += 5) { drawn.currentTime = t; rows.push([t, light(e)]); } of.cancel(); if (last < 2600) rows.push([last, light(e)]); e.remove();
    got.counts[name] = [Math.floor(Math.max(...['opacity', 'size', 'onBlack', 'onWhite'].map((k) => worst(turns(rows.map(([t, l]) => [t, l[k]]), k === 'size' ? 0.25 : 0.1, last === 2600)))) / 2), flashesOf([a])];
  }
  const receiver = new WebReceiver({ page, profile }), source = () => httpSource(new URL('/pack/', location.href).href), yes = { pack: hash, animations: true }, CARD = { hook: 'card.appear' }, PULSE = { hook: 'screen.enter' }, EVER = { id: 'motion.animation.ever' }, ROUND = { id: 'motion.animation.round' };
  got.loaded = (await receiver.load(source())).outcome;
  { const e = box(); got.stranger = [receiver.play(e, CARD), live(e), receiver.state().waiting.some((w) => w.for === 'animations')]; }
  receiver.answer(yes);
  {
    { // it grows and turns about its centre, whatever the page says; small, or standing upright it would give the page a scrollbar, which moves everything
      const e = box(), at = () => { const r = e.getBoundingClientRect(); return [r.x + r.width / 2, r.y + r.height / 2]; }, was = (Object.assign(e.style, { width: '60px', height: '20px' }), at()), wide = document.documentElement.clientWidth; e.style.transformOrigin = '900px 0'; const p = receiver.play(e, ROUND); for (const a of e.getAnimations()) { a.pause(); a.currentTime = 250; }
      const now = at(), off = Math.hypot(now[0] - was[0], now[1] - was[1]); got.round = [getComputedStyle(e).rotate, off < 0.1 ? 'in its place' : `${off} px away, from ${was} to ${now}`, getComputedStyle(e).transformOrigin, document.documentElement.clientWidth === wide]; p.cancel(); e.remove();
    }
    const e = box(); e.style.transform = 'scale(2)'; const rise = receiver.play(e, CARD); for (const a of e.getAnimations()) a.pause(); const s = getComputedStyle(e);
    got.rises = [rise.ids.length, live(e), s.opacity, s.translate, s.transform]; for (const a of e.getAnimations()) a.play(); got.risen = [await rise.ended, s.opacity];
  }
  // each way to stop: nothing of it is left in the same step, nor in the next frame
  got.stops = {};
  for (const [what, stop, again] of [['the way out', () => receiver.sheetsOff(), () => receiver.sheetsAgain()], ['an answer that is taken back', () => receiver.answer({ pack: hash }), () => receiver.answer(yes)], ['reduced motion', () => receiver.setReducedMotion(true), () => receiver.setReducedMotion(false)], ['another person', () => receiver.newPerson(), () => receiver.answer(yes)]]) {
    const e = box(), p = receiver.play(e, EVER); await frame(); const s = getComputedStyle(e), was = s.opacity; stop(); const now = [live(e), s.opacity]; await frame(); got.stops[what] = [was, ...now, live(e), s.opacity, await p.ended, receiver.play(box(), EVER)]; again();
  }
  receiver.sheetsOff(); receiver.answer(yes); await receiver.load(source(), { answer: yes }); got.noted = [receiver.state().off, receiver.play(box(), EVER)]; receiver.sheetsAgain(); got.lifted = receiver.play(box(), EVER) !== null;
  { const e = box(), p = receiver.play(e, { id: 'motion.animation.dark' }); await p.ended; await frame(); const s = getComputedStyle(e), held = s.opacity; receiver.sheetsOff(); got.held = [held, s.opacity]; receiver.sheetsAgain(); }
  { const e = box(), p = receiver.play(e, EVER); for (const a of e.getAnimations()) a.cancel(); got.cancelled = [await Promise.race([p.ended, wait(2000)]), receiver.play(e, EVER) !== null]; }
  // a key that is held for four seconds, by the clock of the page, beside the same without the limit
  const hold = async (begin) => { const e = box(), seen = [], from = performance.now(); let n = 0; while (performance.now() - from < 4000) { if (begin(e)) n++; seen.push([performance.now(), light(e).opacity]); await wait(4); } e.remove(); return [n, Math.floor(worst(turns(seen, 0.1)) / 2)]; };
  let was = null; got.key = await hold((e) => { const p = receiver.play(e, PULSE), fresh = p !== null && p !== was; was = p ?? was; return fresh; });
  got.strobe = await hold((e) => !live(e) && page.animate(e, [{ opacity: 0 }, { opacity: 1 }, { opacity: 0 }], { duration: 200, delay: 0, iterations: 1, direction: 'normal', fill: 'none' }));
  // what is marked, in a slot and in a shadow tree too, and a mark that comes later: gone before the next draw
  {
    const host = document.createElement('div'); host.attachShadow({ mode: 'open' }).innerHTML = '<section><slot></slot></section>'; app.append(host); const section = host.shadowRoot.querySelector('section'), label = document.createElement('span'); back.append(label);
    const free = receiver.play(section, EVER); got.around = [free !== null]; const own = document.createElement('button'); own.dataset.iceCommand = 'menu'; host.append(own); await Promise.resolve(); got.around.push(live(section), receiver.play(section, EVER));
    got.marked = [app, back, label].map((e) => receiver.play(e, EVER)); host.remove(); label.remove(); got.late = [];
    for (const come of [(e) => { e.innerHTML = '<i><button data-ice-command="menu">Menu</button></i>'; }, (e) => { e.dataset.iceCommand = 'menu'; }, (e) => { back.append(e); }]) { const e = box(), p = receiver.play(e, EVER); await frame(); const was = getComputedStyle(e).opacity; come(e); await frame(); got.late.push([was, live(e), getComputedStyle(e).opacity, await p.ended]); e.remove(); }
    const e = box(), p = receiver.play(e, EVER); box().dataset.iceCommand = 'menu'; await frame(); got.beside = live(e); p.cancel();
  }
  receiver.play(back, CARD); got.onBack = back.getAnimations().map((a) => a.effect.getTiming().fill); receiver.remove(); got.after = document.getAnimations().length;
  return got;
}
const script = `(${run})().then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) }));`;
const html = '<!doctype html><html class="r-v2 r-v2-dark"><meta charset="utf-8"><title>a</title><div id="app"><button class="back" data-ice-command="back">Back</button></div><script type="module" src="/run.js"></script></html>';
const profile = JSON.parse(fs.readFileSync(path.join(DIST, '../spec/examples/app-profile.icerom.json'), 'utf8'));
const fixed = { '/': ['text/html', html], '/run.js': ['text/javascript', script], '/given.json': ['application/json', JSON.stringify({ profile, hash: pack.doc.hash, counted: Object.fromEntries(Object.entries(COUNTED).map(([k, [, a]]) => [k, a])) })] };

async function check(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-motion-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  let answer; const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    const url = req.url ?? '', send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(body);
    if (url === '/result') { let body = ''; req.on('data', (d) => { body += d; }).on('end', () => { res.end(); answer(JSON.parse(body)); }); return; }
    if (fixed[url]) { send(...fixed[url]); return; }
    const file = /^\/pack\/(.+)$/.exec(url)?.[1], bytes = file && (file === 'compiled.json' ? pack.source.compiled : pack.files.get(file)), code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
    if (bytes) send('application/octet-stream', bytes);
    else if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1])));
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const child = launch(browser, name, own, `http://127.0.0.1:${server.address().port}/`);
  const { got, error } = await Promise.race([result, new Promise((done) => { setTimeout(done, 90000, { error: 'the page never answered' }); })]);
  await child.close(); server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }

  const stopped = (left) => ['0.2', 0, '1', 0, '1', 'stopped', left];
  const checks = {
    'the page ran to its end': [error, undefined], 'the pack is used': [got?.loaded, 'applied'],
    ...Object.fromEntries(Object.entries(COUNTED).map(([k, [n]]) => [`what the browser draws flashes as often as it was counted: ${k}`, [got?.counts[k], [n, n]]])),
    "a stranger's animation doesn't play without a yes": [got?.stranger, [null, 0, true]],
    'what turns does so about its centre, wherever the page has put `transform-origin`': [got?.round, ['90deg', 'in its place', '30px 10px', true]],
    "with a yes it plays where the app asks, and the app's own transform stays": [got?.rises, [1, 1, '0', '0px 8px', 'matrix(2, 0, 0, 2, 0, 0)']],
    'it ends where the pack says': [got?.risen, ['finished', '1']],
    ...Object.fromEntries(['the way out', 'an answer that is taken back', 'reduced motion', 'another person'].map((k) => [`${k} stops it in the same step, and nothing starts again`, [got?.stops[k], stopped(null)]])),
    'while the note stands nothing plays, whatever is answered or loaded': [got?.noted, [true, null]], 'and then it does': [got?.lifted, true],
    'a last picture that is held goes with the way out': [got?.held, ['0', '1']],
    'one that the page cancels is let go': [got?.cancelled, ['stopped', true]],
    'a held key starts it again, and never makes more than three flashes a second': [[got?.key[0] > 2, got?.key[1] <= 3], [true, true]],
    'and without the limit it would': [got?.strobe[1] > 3, true],
    'nothing that stays plays around a marked button, on it or in it': [got?.marked, [null, null, null]],
    'a marked button that comes into a slot of what is animated stops it': [got?.around, [true, 0, null]],
    'one that comes into it, a mark it gets itself, and its move into a marked button stop it before the next draw': [got?.late, Array(3).fill(['0.2', 0, '1', 'stopped'])], 'one beside it changes nothing': [got?.beside, 1],
    'on a marked button the last picture is not held, and it all goes with the pack': [[got?.onBack, got?.after], [['backwards'], 0]],
  };
  const failed = Object.entries(checks).filter(([, [is, want]]) => JSON.stringify(is) !== JSON.stringify(want));
  for (const [what, [is, want]] of failed) console.log(`FAIL ${name}, ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
  if (error) console.log(child.said().slice(-800));
  console.log(`a pack's animations in ${child.version}: ${Object.keys(checks).length} checks, ${failed.length} failures; a held key: ${got?.key[0]} starts, ${got?.key[1]} flashes in the worst second, and ${got?.strobe[1]} without the limit`);
  return failed.length;
}

await withTimeLimit(import.meta.url, 240000);
const { chrome, firefox } = browsers();
if (!chrome) { console.error('motion-check: no Chrome or Chromium found; set CHROME'); process.exit(2); }
let failures = await check(chrome, 'chrome');
if (firefox) failures += await check(firefox, 'firefox'); else console.log('motion-check: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
