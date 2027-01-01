#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The start of a page (R9) in Chrome and, where there is one, Firefox, under a strict page policy: that a pack's values are
// there from the first frame, both from the browser's storage and from a file of the app's server, that no frame shows
// anything else while the check runs, and that a failed check takes all of it away. Each visit is a page of its own.
// Starts browsers and a server on this machine, so it is run in CI or in a lab guest. Usage: node receivers/web/start-check.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { startFile } from '../../dist/receivers/web/src/host.js';
import { built } from '../../dist/test/web-page.js';
import { withTimeLimit } from '../../scripts/time-limit.mjs';
import { browsers, launch } from './trial/browsers.mjs';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '../..'), DIST = path.join(ROOT, 'dist');
const POLICY = "default-src 'none'; connect-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self' blob:";
const PACKS = { good: built('packs/icerom-default'), other: built('packs/icerom-contrast-light'), spoilt: built('packs/icerom-default') };
PACKS.spoilt.files.delete([...PACKS.spoilt.files.keys()][0]); // the same hash, and a file is gone
const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'profiles/icerom.json'), 'utf8')), LIST = '--r-font-family-sans', hash = (p) => PACKS[p].doc.hash;
for (const list of Object.values(profile.roles)) for (const t of list) if (typeof t === 'object') delete t.ownFonts; // so that only the page knows them
const file = await startFile(PACKS.good.source, { profile, build: '1' });

const from = { build: '1', person: 'a', pack: 'good', scheme: 'dark', does: 'load' };
/** One after the other, in one browser with one storage. `early`: what the early script draws from; `root`: the server writes the attributes and no script runs early. */
const VISITS = {
  first: { ...from }, same: { ...from, early: 'stored' }, 'in light': { ...from, early: 'stored', scheme: 'light' }, 'light, checked first': { ...from, scheme: 'light' },
  spoilt: { ...from, early: 'stored', pack: 'spoilt' }, 'after that': { ...from, early: 'stored', does: 'nothing' },
  'stored again': { ...from }, 'another pack': { ...from, early: 'stored', pack: 'other', known: true }, 'stored once more': { ...from },
  'another version': { ...from, early: 'stored', build: '2' }, 'another person': { ...from, early: 'stored', build: '2', person: 'b', does: 'remove' }, 'after them': { ...from, early: 'stored', build: '2', does: 'nothing' },
  server: { ...from, early: 'file' }, 'server, no early script': { ...from, early: 'file', root: true }, 'server, spoilt': { ...from, early: 'file', pack: 'spoilt' }, 'server, another version': { ...from, early: 'file', build: '2' },
};
const names = Object.keys(VISITS), escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Runs in the page's head and holds up the first draw: looks at every frame from the first on. */
function watch() {
  const seen = window.seen = { frames: [], places: [], early: null }, look = () => {
    const body = document.body, at = body?.lastElementChild;
    if (at) {
      const colour = getComputedStyle(body).backgroundColor, place = [...document.querySelectorAll('.card, h1')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(); }).join(' ');
      if (seen.frames.at(-1) !== colour) seen.frames.push(colour);
      if (seen.places.at(-1) !== place) seen.places.push(place);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
/** The app's own early script, with what `start.ts` holds before it. */
function begin() {
  const { visit, hash: pack } = JSON.parse(document.querySelector('meta[name=visit]').content);
  window.seen.early = drawStart(document, { build: visit.build, person: visit.person, ...(visit.early === 'stored' ? { stored: () => localStorage.getItem('start') } : {}), ...(visit.known ? { pack } : {}) }); // eslint-disable-line no-undef
}
/** Runs as a module, and waits a while before it checks, so that many frames are drawn until then. */
async function run() {
  const { visit } = JSON.parse(document.querySelector('meta[name=visit]').content), seen = window.seen, got = { early: seen.early }, root = document.documentElement;
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((done) => { requestAnimationFrame(done); }); }, attributes = () => root.getAttributeNames().filter((n) => n.startsWith('data-ice-')).sort().map((n) => `${n}=${root.getAttribute(n)}`).join(' ');
  const { WebReceiver, browserPage, httpSource } = await import('/dist/receivers/web/src/index.js'), profile = await (await fetch('/profile.json')).json();
  await frames(12); got.before = attributes();
  const receiver = new WebReceiver({ page: browserPage(document), profile, start: { build: visit.build, person: () => visit.person, kept: () => localStorage.getItem('start'), keep: (text) => { if (text === null) localStorage.removeItem('start'); else localStorage.setItem('start', text); } } });
  if (visit.does === 'load') got.outcome = (await receiver.load(httpSource(new URL(`/pack/${visit.pack}/`, location.href).href))).outcome; else if (visit.does === 'remove') receiver.remove();
  await frames(6);
  return { ...got, after: attributes(), frames: seen.frames, places: seen.places.length, list: getComputedStyle(root).getPropertyValue('--r-font-family-sans').trim(), slow: getComputedStyle(root).getPropertyValue('--r-motion-slow').trim(), kept: localStorage.getItem('start') !== null, link: !!document.querySelector('link[data-ice-start]') };
}
const early = `${fs.readFileSync(path.join(DIST, 'receivers/web/src/start.js'), 'utf8').replace(/^export (?=const|function)/gm, '').replace(/^export \{\};?$/gm, '')}`;
const fixed = {
  '/app.css': ['text/css', `:root{--r-color-bg:rgb(1 2 3);${LIST}:"App Sans", sans-serif;--r-motion-slow:77ms}body{margin:0;background:var(--r-color-bg);font:16px/1.5 var(${LIST})}h1{font-size:var(--r-font-size-3xl,40px)}.card{display:inline-block;width:200px;margin:8px;padding:8px;border-radius:var(--r-radius-card,1px)}`],
  '/watch.js': ['text/javascript', `(${watch})();`], '/early.js': ['text/javascript', `(() => {\n${early}\n(${begin})();\n})();`], '/profile.json': ['application/json', JSON.stringify(profile)],
  '/run.js': ['text/javascript', `(${run})().then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) })).then((r) => r.json()).then(({ next }) => { if (next) location.replace(next); });`],
};
function html(visit) {
  const link = visit.early === 'file' ? `<link rel="stylesheet" href="/start/${file.name}"${Object.entries(file.link).map(([n, v]) => ` ${n}="${escape(v)}"`).join('')}>` : '', on = visit.root ? Object.entries(file.root()).map(([n, v]) => ` ${n}="${escape(v)}"`).join('') : '';
  return `<!doctype html><html class="r-v2 r-v2-${visit.scheme}"${on}><head><meta charset="utf-8"><title>a</title><meta name="visit" content="${escape(JSON.stringify({ visit, hash: hash(visit.pack) }))}"><link rel="stylesheet" href="/app.css">${link}<script src="/watch.js"></script>${visit.early && !visit.root ? '<script src="/early.js"></script>' : ''}<script type="module" src="/run.js"></script></head><body><h1>A page</h1>${Array.from({ length: 30 }, (_, i) => `<div class="card"><b>Title ${i}</b><p>Some text of this card</p></div>`).join('')}</body></html>`;
}

async function check(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-begin-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  const got = {}; let at = 0, answer; const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x').pathname, send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(body);
    if (url === '/result') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { const r = JSON.parse(b); got[names[at]] = r.got; at++; const more = !r.error && at < names.length; send('application/json', JSON.stringify({ next: more ? `/visit/${at}` : null })); if (!more) answer(r.error && `${names[at - 1]}: ${r.error}`); }); return; }
    const visit = /^\/visit\/(\d+)$/.exec(url)?.[1]; if (visit !== undefined && names[visit]) { send('text/html', html(VISITS[names[visit]])); return; }
    if (fixed[url]) { send(...fixed[url]); return; }
    if (url === `/start/${file.name}`) { send('text/css', file.css); return; }
    const [, pack, rel] = /^\/pack\/(\w+)\/(.+)$/.exec(url) ?? [], bytes = PACKS[pack] && (rel === 'compiled.json' ? PACKS[pack].source.compiled : PACKS[pack].files.get(rel)), code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
    if (bytes) send('application/octet-stream', bytes);
    else if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1])));
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const child = launch(browser, name, own, `http://127.0.0.1:${server.address().port}/visit/0`);
  const error = await Promise.race([result, new Promise((done) => { setTimeout(done, 110000, 'the page never answered'); })]);
  await child.close(); server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }

  const v = (n) => got[n] ?? {}, OWN = 'rgb(1, 2, 3)', dark = v('first').frames?.at(-1), light = v('light, checked first').frames?.at(-1), other = v('another pack').frames?.at(-1), has = (n) => [v(n).early, v(n).outcome, v(n).frames], pack = v('first').after;
  const checks = {
    'every visit ran to its end': [error || undefined, undefined],
    'without early values the own look comes first, and then the pack': [[has('first'), new Set([OWN, dark, light, other]).size], [[null, 'applied', [OWN, dark]], 4]],
    'from storage the pack is there from the first frame on': [has('same'), [true, 'applied', [dark]]],
    'nothing moves when the check is through': [v('same').places, 1],
    'the attributes are the same before and after the check': [[v('same').before, v('same').after], [pack, pack]],
    'the scheme is that of this start': [has('in light'), [true, 'applied', [light]]],
    'durations come with the check': [[v('same').slow, v('same').slow !== '77ms'], [v('first').slow, true]],
    "the app's own font list is the same as without early values": [[v('same').list, v('server').list, /App Sans/.test(v('first').list)], [v('first').list, v('first').list, true]],
    'a failed check takes all of it away in one step': [[has('spoilt'), v('spoilt').after, v('spoilt').kept, v('spoilt').slow], [[true, 'refused', [dark, OWN]], '', false, '77ms']],
    'and the next start has nothing': [[v('after that').early, v('after that').frames, v('after that').before], [false, [OWN], '']],
    'another pack that the app knows of starts without': [has('another pack'), [false, 'applied', [OWN, other]]],
    'another version starts without': [has('another version'), [false, 'applied', [OWN, dark]]],
    'another person sees nothing of it, and it is forgotten': [[v('another person').early, v('another person').frames, v('another person').kept, v('after them').early], [false, [OWN], false, false]],
    "from the app's server the pack is there from the first frame on, and the link goes after the check": [[has('server'), v('server').before, v('server').link], [[true, 'applied', [dark]], pack, false]],
    'the same without an early script, when the server writes the attributes': [[has('server, no early script'), v('server, no early script').after], [[null, 'applied', [dark]], pack]],
    "a server's values go in one step when the check fails": [[has('server, spoilt'), v('server, spoilt').after, v('server, spoilt').link], [[true, 'refused', [dark, OWN]], '', false]],
    "a server's values of another version are never drawn": [[has('server, another version'), v('server, another version').link], [[false, 'applied', [OWN, dark]], false]],
  };
  const failed = Object.entries(checks).filter(([, [is, want]]) => JSON.stringify(is) !== JSON.stringify(want));
  for (const [what, [is, want]] of failed) console.log(`FAIL ${name}, ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
  if (error) console.log(child.said().slice(-800));
  console.log(`the start of a page in ${child.version}: ${names.length} visits, ${Object.keys(checks).length} checks, ${failed.length} failures`);
  return failed.length;
}

await withTimeLimit(import.meta.url, 300000);
const { chrome, firefox } = browsers();
if (!chrome) { console.error('start-check: no Chrome or Chromium found; set CHROME'); process.exit(2); }
let failures = await check(chrome, 'chrome');
if (firefox) failures += await check(firefox, 'firefox'); else console.log('start-check: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
