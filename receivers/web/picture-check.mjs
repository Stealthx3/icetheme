#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// A pack's pictures in the app's own <img> elements, in Chrome and, where there is one, Firefox: that one which may not
// move stands still on the screen, that it moves after a yes, and what becomes of its address. The screen is looked at from
// outside, since a page can't see what an <img> draws. Starts browsers and a server on this machine, so it is run in CI or
// in a lab guest. Usage: node receivers/web/picture-check.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { addFile, built } from '../../dist/test/web-page.js';
import { withTimeLimit } from '../../scripts/time-limit.mjs';
import { browsers, launch } from './trial/browsers.mjs';
import { inputOf } from './trial/input.mjs';

const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), '../../dist');
const policy = (images) => `default-src 'none'; connect-src 'self' blob:; script-src 'self'; style-src 'self'; frame-src 'self'; img-src ${images}`;
// each is green as it is drawn; the animations make it red and blue
const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="60" height="60" viewBox="0 0 60 60">${inner}</svg>`, square = (inner) => `<rect width="60" height="60" fill="#0a0">${inner}</rect>`;
const PICTURES = {
  'background.signin': svg(square('<animate attributeName="fill" values="#f00;#00f" calcMode="discrete" dur="2s" repeatCount="indefinite"/>')),
  'brand.logo': svg(`<style>@keyframes turns{0%,49.9%{fill:#f00}50%,100%{fill:#00f}}rect{animation:turns 2s step-end infinite}</style>${square('')}`),
  // red for three seconds, and blue from then on: that says how long it has been going
  'cover.missing': [svg(square('<set attributeName="fill" to="#f00"/><set attributeName="fill" to="#00f" begin="3s"/>')), svg(`<style>@keyframes later{0%{fill:#f00}100%{fill:#00f}}rect{animation:later 3s step-end forwards}</style>${square('')}`)],
};
const pack = built('spec/samples/full', {}, (doc, files) => {
  doc.slots = {}; doc.animations = {}; doc.effects = {}; doc.actions = []; doc.extensions = {};
  for (const [slot, v] of Object.entries(PICTURES)) { const list = []; [v].flat().forEach((text, i) => addFile(files, list, `assets/${slot}-${i}.svg`, Buffer.from(text), { media: 'image/svg+xml' })); doc.slots[slot] = Array.isArray(v) ? list : list[0]; }
});

/** Runs in the page, as a module. */
async function run() {
  const { WebReceiver, browserPage, httpSource } = await import('/dist/receivers/web/src/index.js'), { profile, hash } = await (await fetch('/given.json')).json(), got = {}, yes = { pack: hash, animations: true }, no = { pack: hash };
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); }), frame = () => new Promise((done) => { requestAnimationFrame(() => requestAnimationFrame(done)); });
  const receiver = new WebReceiver({ page: browserPage(document), profile }), source = () => httpSource(new URL('/pack/', location.href).href);
  const strict = location.pathname === '/strict', all = [], NAMES = { '0,170,0': 'green', '255,0,0': 'red', '0,0,255': 'blue', '204,204,204': 'own' };
  /** An <img> with the app's own grey picture, in a place of its own. */
  const image = async (to = document.body, own = '/own.svg') => { const e = new Image(), x = 100 + (all.length % 7) * 80, y = 100 + Math.floor(all.length / 7) * 80; e.src = own; Object.assign(e.style, { position: 'fixed', top: `${y}px`, left: `${x}px`, width: '60px', height: '60px' }); e.at = [x + 30, y + 30]; all.push(e); to?.append(e); if (own === '/own.svg') await e.decode(); return e; };
  const see = async (...list) => { await frame(); const said = await (await fetch('/input', { method: 'POST', body: JSON.stringify({ colours: list.map((e) => e.at) }) })).text(); return said.startsWith('ok ') ? said.slice(3).split(' ').map((c) => NAMES[c] ?? c) : [said]; };
  /** All that is seen of each in two and a half seconds. */
  const watchFor = async (ms, ...list) => { const seen = list.map(() => new Set()), from = performance.now(); while (performance.now() - from < ms) { (await see(...list)).forEach((c, i) => seen[i].add(c)); await wait(150); } return seen.map((s) => [...s].sort().join()); };
  const watch = (...list) => watchFor(2500, ...list);
  const shown = (e) => e.complete && e.naturalWidth === 60 && e.currentSrc === e.src, until = async (f) => { for (let i = 0; i < 200 && !f(); i++) await wait(10); return f(); };
  const smil = await image(), css = await image(), back = document.querySelector('.back'), marked = await image(back), one = await image(), two = await image();
  one.decoding = 'async'; const decoding = (...list) => list.map((e) => e.getAttribute('decoding')); got.decoding = [decoding(smil, one)];
  receiver.show(smil, 'background.signin'); receiver.show(css, 'brand.logo'); receiver.show(marked, 'brand.logo'); receiver.show(one, 'cover.missing', 0); receiver.show(two, 'cover.missing', 1);
  got.loaded = (await receiver.load(source())).outcome;
  if (strict) { await wait(300); got.src = all.map((e) => new URL(e.src).pathname); got.files = receiver.state().pictures.map((p) => p.file); return got; }
  got.decoding.push(decoding(smil, one)); got.inOneStep = [smil, css, marked, one, two].map(shown);
  got.stranger = await watch(smil, css, marked, one, two);
  const quiet = smil.src; receiver.answer(yes); got.answered = await until(() => smil.src !== quiet && shown(one) && shown(two) && !receiver.state().pictures[0].still); got.fresh = await see(one, two);
  got.yes = await watch(smil, css, marked); await wait(1200); got.old = await see(one, two);
  const was = one.src; for (let i = 0; i < 5; i++) { receiver.show(one, 'cover.missing', 0); receiver.show(two, 'cover.missing', 1); receiver.answer(yes); } got.again = [one.src === was, ...await see(one, two)];
  // the same address in a second element: does it have a clock of its own?
  const other = await image(), another = await image(); receiver.show(other, 'cover.missing', 0); receiver.show(another, 'cover.missing', 1); await until(() => shown(other) && shown(another)); got.shared = [other.src === one.src, ...await see(other, another)];
  const moving = smil.src; got.fetched = await fetch(moving).then((r) => r.ok, () => false);
  got.stops = {};
  for (const [what, stop, again] of [['a no', () => receiver.answer(no), () => receiver.answer(yes)], ['reduced motion', () => receiver.setReducedMotion(true), () => receiver.setReducedMotion(false)], ['low-power mode', () => receiver.setContexts({ motion: 'low' }), () => receiver.setContexts({})], ['the way out', () => receiver.sheetsOff(), () => receiver.sheetsAgain()]]) {
    stop(); const now = [smil, css, one, two].map(shown); got.stops[what] = [now.every(Boolean), ...await watch(smil, css)]; again(); await until(() => !receiver.state().pictures[0].still); got.stops[what].push(...await see(one, two));
  }
  got.freed = await fetch(moving).then(() => 'still there', () => 'gone');
  back.append(css); await Promise.resolve(); got.moved = [shown(css), ...await watch(css)];
  smil.src = '/own.svg'; await smil.decode(); receiver.setReducedMotion(true); receiver.setReducedMotion(false); await wait(300); got.mine = [new URL(smil.src).pathname, receiver.state().pictures.length]; got.decoding.push(decoding(smil));
  // the app's own picture takes four seconds to come, or to fail: what moved has to end all the same, and at once
  const late = [await image(document.body, '/slow.svg?1'), await image(document.body, '/dead.svg?1'), await image(document.body, '/slow.svg?2'), await image(document.body, '/dead.svg?2')]; for (const e of late) receiver.show(e, 'background.signin');
  got.late = [await until(() => late.every(shown)), await watch(...late)];
  receiver.show(late[0], null); receiver.show(late[1], null); got.late.push(await watchFor(1500, late[0], late[1]));
  // a marked element with a shadow tree, which a page hears nothing from
  const tree = (mark) => { const e = document.createElement('div'); if (mark) e.dataset.iceCommand = 'menu'; document.body.append(e); return e.attachShadow({ mode: 'open' }); }, plain = tree(false), menu = tree(true);
  const inside = await image(plain); receiver.show(inside, 'background.signin'); got.tree = [await until(() => shown(inside)), (await watch(inside))[0]];
  const loose = await image(null); receiver.show(loose, 'background.signin'); await until(() => shown(loose)); menu.append(inside, loose); await Promise.resolve(); got.tree.push(...await watch(inside, loose));
  // no check, but worth knowing: does a transition inside an <img> run when its size changes?
  const wide = new Image(); wide.src = '/wide.svg'; Object.assign(wide.style, { position: 'fixed', top: '400px', left: '100px', width: '60px', height: '60px' }); wide.at = [145, 430]; document.body.append(wide); await wide.decode(); await see(wide); wide.style.width = '120px'; got.wide = (await see(wide))[0];
  const last = [one.src, two.src]; receiver.remove(); got.decoding.push(decoding(one, two)); got.late.push(await watchFor(1500, late[2], late[3])); got.after = [all.slice(0, 7).map((e) => new URL(e.src).pathname), await Promise.all(last.map((a) => fetch(a).then(() => 'still there', () => 'gone')))]; await wait(200); got.ownAgain = await see(one, two);
  const f = document.createElement('iframe'), said = new Promise((done) => { addEventListener('message', (m) => done(m.data)); }); f.src = '/strict'; document.body.append(f); got.strict = await Promise.race([said, wait(10000).then(() => 'never answered')]);
  return got;
}
const script = `(${run})().then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => (parent !== window ? parent.postMessage(body, '*') : fetch('/result', { method: 'POST', body: JSON.stringify(body) })));`;
const html = '<!doctype html><html class="r-v2 r-v2-dark"><meta charset="utf-8"><title>a</title><body><button class="back" data-ice-command="back">Back</button><script type="module" src="/run.js"></script></html>';
const profile = { ...JSON.parse(fs.readFileSync(path.join(DIST, '../spec/examples/app-profile.icerom.json'), 'utf8')) };
const fixed = { '/': ['text/html', html], '/strict': ['text/html', html], '/run.js': ['text/javascript', script], '/own.svg': ['image/svg+xml', svg('<rect width="60" height="60" fill="#ccc"/>')], '/wide.svg': ['image/svg+xml', '<svg xmlns="http://www.w3.org/2000/svg"><style>rect{fill:#0a0;height:60px;width:50vw;transition:width 9s linear}</style><rect/></svg>'], '/given.json': ['application/json', JSON.stringify({ profile, hash: pack.doc.hash })] };

async function check(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-picture-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  let answer, input = null, child; const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    const url = req.url ?? '', send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': policy(url === '/strict' ? "'self'" : "'self' blob:"), 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(body);
    const body = (f) => { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => f(JSON.parse(b))); };
    if (url === '/result') { body((b) => { res.end(); answer(b); }); return; }
    if (url === '/input') { body((b) => { (input ??= inputOf(name, own, () => child.said())).then((i) => i.act(b)).then((said) => send('text/plain', `ok ${said}`), (e) => send('text/plain', String(e))); }); return; }
    if (/^\/(?:slow|dead)\./.test(url)) { setTimeout(() => { if (url.startsWith('/slow')) send(...fixed['/own.svg']); else res.writeHead(404).end(); }, 4000); return; }
    if (fixed[url]) { send(...fixed[url]); return; }
    const file = /^\/pack\/(.+)$/.exec(url)?.[1], bytes = file && (file === 'compiled.json' ? pack.source.compiled : pack.files.get(file)), code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
    if (bytes) send('application/octet-stream', bytes);
    else if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1])));
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  child = launch(browser, name, own, `http://127.0.0.1:${server.address().port}/`);
  const { got, error } = await Promise.race([result, new Promise((done) => { setTimeout(done, 110000, { error: 'the page never answered' }); })]);
  try { (await input)?.close(); } catch { /* it never opened */ }
  await child.close(); server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }

  const five = Array(5).fill(true), stops = [true, 'green', 'green', 'red', 'red'];
  const checks = {
    'the page ran to its end': [error, undefined], 'the pack is used': [got?.loaded, 'applied'],
    'the pictures are there in the same step as the pack': [got?.inOneStep, five],
    "a picture of the pack is decoded with the draw that shows it, and the app's own wish comes back": [got?.decoding, [[null, 'async'], ['sync', 'sync'], [null], ['async', null]]],
    "a stranger's pictures stand still, drawn without their animations": [got?.stranger, Array(5).fill('green')],
    'after a yes they move, and on a marked button they do not': [[got?.answered, got?.yes], [true, ['blue,red', 'blue,red', 'green']]],
    'they begin at their beginning and go on': [[got?.fresh, got?.old], [['red', 'red'], ['blue', 'blue']]],
    'asking again and again changes no address and starts nothing anew': [got?.again, [true, 'blue', 'blue']],
    ...Object.fromEntries(['a no', 'reduced motion', 'low-power mode', 'the way out'].map((k) => [`${k} stops them in the same step, and later they begin anew`, [got?.stops[k], stops]])),
    'an address that is no longer shown is given back': [[got?.fetched, got?.freed], [true, 'gone']],
    'a picture that is moved into a marked button stops': [got?.moved, [true, 'green']],
    'a picture that the app puts there itself stays': [got?.mine, ['/own.svg', 6]],
    "it ends at once too where the app's own one is slow or gone": [got?.late, [true, Array(4).fill('blue,red'), ['green', 'green'], ['green', 'green']]],
    'in the shadow tree of a marked element it stands still, wherever it was before': [got?.tree, [true, 'blue,red', 'green', 'green']],
    "without the pack the app's own are back, and no address is left": [[got?.after, got?.ownAgain], [[Array(7).fill('/own.svg'), ['gone', 'gone']], ['own', 'own']]],
    "where the page's policy forbids blob: the app's own stay, and the pack is used all the same": [got?.strict, { got: { decoding: [[null, 'async']], loaded: 'applied', src: Array(5).fill('/own.svg'), files: Array(5).fill(null) } }],
  };
  const failed = Object.entries(checks).filter(([, [is, want]]) => JSON.stringify(is) !== JSON.stringify(want));
  for (const [what, [is, want]] of failed) console.log(`FAIL ${name}, ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
  if (error) console.log(child.said().slice(-800));
  console.log(`a pack's pictures in ${child.version}: ${Object.keys(checks).length} checks, ${failed.length} failures; a second element with the same address, after the first has turned blue: by <set> ${got?.shared?.[1]}, by CSS ${got?.shared?.[2]} (blue: they share a clock); a transition inside an <img> when its size changes: ${got?.wide === 'green' ? 'not seen' : 'runs'}`);
  return failed.length;
}

await withTimeLimit(import.meta.url, 300000);
const { chrome, firefox } = browsers();
if (!chrome) { console.error('picture-check: no Chrome or Chromium found; set CHROME'); process.exit(2); }
let failures = await check(chrome, 'chrome');
if (firefox) failures += await check(firefox, 'firefox'); else console.log('picture-check: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
