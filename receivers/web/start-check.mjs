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
import { startKey } from '../../dist/receivers/web/src/key.js';
import { built } from '../../dist/test/web-page.js';
import { withTimeLimit } from '../../scripts/time-limit.mjs';
import { browsers, launch } from './trial/browsers.mjs';
import { tabsOf } from './trial/input.mjs';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '../..'), DIST = path.join(ROOT, 'dist');
const POLICY = "default-src 'none'; connect-src 'self'; frame-src 'self'; script-src 'self'; style-src 'self'; img-src 'self' blob:; font-src 'self' blob:";
const PACKS = { good: built('packs/icerom-default'), other: built('packs/icerom-contrast-light'), spoilt: built('packs/icerom-default') };
PACKS.spoilt.files.delete([...PACKS.spoilt.files.keys()][0]); // the same hash, and a file is gone
const profile = JSON.parse(fs.readFileSync(path.join(ROOT, 'profiles/icerom.json'), 'utf8')), LIST = '--r-font-family-sans', hash = (p) => PACKS[p]?.doc.hash ?? null;
for (const list of Object.values(profile.roles)) for (const t of list) if (typeof t === 'object') delete t.ownFonts; // so that only the page knows them
const KEYS = Object.fromEntries(['1', '2'].map((build) => [build, startKey(profile, build)]));
const file = await startFile(PACKS.good.source, { profile, build: '1' });

const from = { build: '1', person: 'a', pack: 'good', scheme: 'dark', does: 'load' };
/** One after the other, in one browser with one storage. `early`: what the early script draws from; `root`: the server writes the attributes and no script runs early. */
const VISITS = {
  first: { ...from }, same: { ...from, early: 'stored' }, 'in light': { ...from, early: 'stored', scheme: 'light' }, 'light, checked first': { ...from, scheme: 'light' },
  spoilt: { ...from, early: 'stored', pack: 'spoilt' }, 'after that': { ...from, early: 'stored', does: 'nothing' },
  'stored again': { ...from }, 'another pack': { ...from, early: 'stored', pack: 'other', known: true }, 'stored once more': { ...from },
  'another version': { ...from, early: 'stored', build: '2' }, 'another person': { ...from, early: 'stored', build: '2', person: 'b', does: 'remove' }, 'after them': { ...from, early: 'stored', build: '2', does: 'nothing' },
  server: { ...from, early: 'file' }, 'server, no early script': { ...from, early: 'file', root: true }, 'server, spoilt': { ...from, early: 'file', pack: 'spoilt' }, 'server, another version': { ...from, early: 'file', build: '2' }, 'server, another text': { ...from, early: 'file', text: 'other' },
  // the file comes from a second origin: with leave to read it, without, and without but with its hash, which a browser then can't compare
  'far': { ...from, early: 'file', far: 'open' }, 'far, unread': { ...from, early: 'file', far: 'closed' }, 'far, not compared': { ...from, early: 'file', far: 'blocked' },
  'for a cut': { ...from }, 'server down': { ...from, early: 'stored', pack: 'down' }, 'no answer': { ...from, early: 'stored', pack: 'never', limit: 400 }, 'there again': { ...from, early: 'stored' },
  'two tabs, changed': { ...from, early: 'stored', does: 'tabs', other: 'other' }, 'after the change': { ...from, early: 'stored', does: 'nothing' },
  'for apart': { ...from }, 'two tabs apart, changed': { ...from, early: 'stored', does: 'tabs', other: 'other', apart: true }, 'after the change apart': { ...from, early: 'stored', does: 'nothing' },
  'for apart again': { ...from }, 'two tabs apart, taken away': { ...from, early: 'stored', does: 'tabs', apart: true }, 'after that apart': { ...from, early: 'stored', does: 'nothing' },
  'slow answer': { ...from, pack: 'late' }, 'slow answer again': { ...from, early: 'stored', pack: 'late', limit: 400 }, 'no receiver': { ...from, early: 'stored', does: 'without', limit: 400 }, 'no receiver, server': { ...from, early: 'file', does: 'without', limit: 400 },
  // the app draws something of its own from the colours it is handed, here while the page goes on
  colours: { ...from, early: 'stored', does: 'colours' },
  'for two tabs': { ...from }, 'two tabs, taken away': { ...from, early: 'stored', does: 'tabs' }, 'after that too': { ...from, early: 'stored', does: 'nothing' }, 'storage blocked': { ...from, does: 'blocked' },
};
const names = Object.keys(VISITS), escape = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/** Runs in the page's head and holds up the first draw: looks at every frame from the first on. */
function watch() {
  const seen = window.seen = { frames: [], places: [], labels: [], ahead: [], shade: [], own: [], early: null }, look = () => {
    const body = document.body, at = body?.lastElementChild;
    if (at) {
      const colour = getComputedStyle(body).backgroundColor, place = [...document.querySelectorAll('.card, h1')].map((e) => { const r = e.getBoundingClientRect(); return [r.x, r.y, r.width, r.height].map((n) => Math.round(n * 10) / 10).join(); }).join(' ');
      if (seen.frames.at(-1) !== colour) seen.frames.push(colour);
      const label = getComputedStyle(document.querySelector('.card b')).borderTopColor; if (seen.labels.at(-1) !== label) seen.labels.push(label);
      const ahead = getComputedStyle(document.querySelector('.card p i')).color; if (seen.ahead.at(-1) !== ahead) seen.ahead.push(ahead);
      const inside = document.querySelector('.shade')?.shadowRoot?.querySelector('i'), shade = inside && getComputedStyle(inside).color; if (inside && seen.shade.at(-1) !== shade) seen.shade.push(shade);
      const own = [document.querySelector('.own'), body].map((e) => getComputedStyle(e).backgroundColor).join(' on '); if (seen.own.at(-1) !== own) seen.own.push(own);
      if (seen.places.at(-1) !== place) seen.places.push(place);
    }
    requestAnimationFrame(look);
  };
  requestAnimationFrame(look);
}
/** The app's own early script, with what `start.ts` holds before it. */
function begin() {
  const { visit, hash: pack } = JSON.parse(document.querySelector('meta[name=visit]').content);
  window.seen.early = drawStart(document, { key: KEYS[visit.build], person: visit.person, ...(visit.early === 'stored' ? { stored: () => localStorage.getItem('start') } : {}), ...(visit.known ? { pack } : {}), ...(visit.limit ? { limit: visit.limit } : {}) }); // eslint-disable-line no-undef
}
/** Runs as a module, and waits a while before it checks, so that many frames are drawn until then. */
async function run() {
  const { visit } = JSON.parse(document.querySelector('meta[name=visit]').content), seen = window.seen, got = { early: seen.early }, root = document.documentElement;
  const frames = async (n) => { for (let i = 0; i < n; i++) await new Promise((done) => { requestAnimationFrame(done); }); }, attributes = () => root.getAttributeNames().filter((n) => n.startsWith('data-ice-')).sort().map((n) => `${n}=${root.getAttribute(n)}`).join(' ');
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
  if (visit.does === 'without') { got.before = attributes(); await wait(900); await frames(2); return { ...got, after: attributes(), frames: seen.frames }; }
  const { WebReceiver, browserPage, httpSource } = await import('/dist/receivers/web/src/index.js'), profile = await (await fetch('/profile.json')).json();
  await frames(12); got.before = attributes();
  let late; const over = new Promise((done) => { late = () => { got.late = attributes(); done({ outcome: 'late' }); }; }), paint = (now) => { document.querySelector('.own').style.backgroundColor = now ? now.page['--r-color-bg'] ?? 'rgb(1, 2, 3)' : ''; }, receiver = new WebReceiver({ page: browserPage(document), profile, colors: (now) => { got.told = (got.told ?? 0) + 1; paint(now); }, start: { build: visit.build, late, person: () => visit.person, kept: () => localStorage.getItem('start'), keep: (text) => { if (text === null) localStorage.removeItem('start'); else localStorage.setItem('start', text); } } });
  paint(receiver.colors()); if (!visit.early) await frames(2);
  if (visit.does === 'load') { const loading = receiver.load(httpSource(new URL(`/pack/${visit.pack}/`, location.href).href)); got.outcome = (await (visit.pack === 'never' ? Promise.race([loading, over]) : loading)).outcome; } else if (visit.does === 'remove') receiver.remove();
  if (visit.does === 'colours') {
    await receiver.load(httpSource(new URL(`/pack/${visit.pack}/`, location.href).href)); await frames(4);
    const ctx = document.createElement('canvas').getContext('2d'), { page, pins } = receiver.colors(), all = [page, ...pins.map((p) => p.colors)].flatMap(Object.values);
    got.unread = all.filter((c) => { ctx.fillStyle = '#010203'; ctx.fillStyle = c; return ctx.fillStyle === '#010203'; }); got.some = all.length > 100;
    root.classList.replace('r-v2-dark', 'r-v2-light'); receiver.setReducedMotion(true); await frames(4); receiver.setReducedMotion(false); await frames(4); receiver.remove(); await frames(4);
    return { ...got, own: seen.own };
  }
  const stored = () => JSON.parse(localStorage.getItem('start') ?? '{}').pack ?? null;
  if (visit.does === 'tabs') { // a second page of the app chooses again while this one still checks; no frames here, since one of the two may be hidden
    let go; const gate = new Promise((done) => { go = done; }), from = httpSource(new URL('/pack/good/', location.href).href), loading = receiver.load({ document: async (...a) => { await gate; return from.document(...a); }, file: from.file });
    if (visit.apart) { // a tab that the browser opened by itself, and that this page can't reach: it may be another process
      const line = new BroadcastChannel('tabs'), ask = (text) => new Promise((done, no) => { line.onmessage = ({ data }) => { if (data.said) done(data.said); }; setTimeout(no, 20000, new Error('the second tab never answered')); if (text) line.postMessage({ act: text }); });
      const here = ask(); const { id } = await (await fetch('/open', { method: 'POST' })).json(); await here; got.second = await ask(visit.other ?? 'remove');
      go(); got.outcome = (await loading).outcome; receiver.setReducedMotion(true); receiver.setReducedMotion(false); got.kept = stored(); await fetch('/shut', { method: 'POST', body: id }); return got;
    }
    const second = window.open('/tab'); for (let i = 0; i < 200 && !second?.app; i++) await wait(50);
    if (!second?.app) throw new Error('the second page never came');
    got.second = visit.other ? (await second.app.load(second.source(visit.other))).outcome : second.app.remove() ?? 'removed';
    go(); got.outcome = (await loading).outcome; receiver.setReducedMotion(true); receiver.setReducedMotion(false); got.kept = stored(); second.close(); return got;
  }
  if (visit.does === 'blocked') { // a page that may not use its storage
    const f = document.createElement('iframe'), said = new Promise((done) => { addEventListener('message', (m) => done(m.data)); }); f.sandbox = 'allow-scripts'; f.src = '/blocked'; document.body.append(f); return { said: await Promise.race([said, wait(10000).then(() => 'never answered')]) };
  }
  await frames(6);
  return { ...got, after: attributes(), frames: seen.frames, labels: seen.labels, own: seen.own, ahead: seen.ahead, shade: seen.shade, places: seen.places.length, list: getComputedStyle(root).getPropertyValue('--r-font-family-sans').trim(), slow: getComputedStyle(root).getPropertyValue('--r-motion-slow').trim(), kept: stored() !== null, link: !!document.querySelector('link[data-ice-start]') };
}
const early = `${fs.readFileSync(path.join(DIST, 'receivers/web/src/start.js'), 'utf8').replace(/^export (?=const|function)/gm, '').replace(/^export \{\};?$/gm, '')}`;
const fixed = {
  '/app.css': ['text/css', `:root{--r-color-bg:rgb(1 2 3);${LIST}:"App Sans", sans-serif;--r-motion-slow:77ms}body{margin:0;background:var(--r-color-bg);font:16px/1.5 var(${LIST})}h1{font-size:var(--r-font-size-3xl,40px)}.card b{border-top:1px solid var(--r-color-bg);transition:border-color .3s linear}.card p{color:var(--r-color-bg)}.shade::part(text){color:var(--r-color-bg)}.card p,.card p i,.shade::part(text){transition:color 2s linear -1s}.card{display:inline-block;width:200px;margin:8px;padding:8px;border-radius:var(--r-radius-card,1px)}`],
  '/watch.js': ['text/javascript', `(${watch})();`], '/early.js': ['text/javascript', `(() => {\nconst KEYS = ${JSON.stringify(KEYS)};\n${early}\n(${begin})();\n})();`], '/profile.json': ['application/json', JSON.stringify(profile)],
  '/blocked': ['text/html', `<!doctype html><html class="r-v2 r-v2-dark"><head><meta name="visit" content="${escape(JSON.stringify({ visit: { ...from, early: 'stored' } }))}"><link rel="stylesheet" href="/app.css"><script src="/watch.js"></script><script src="/early.js"></script><script src="/tell.js"></script></head><body>a</body></html>`],
  '/tell.js': ['text/javascript', `let storage = 'open'; try { localStorage.length; } catch (e) { storage = e.name; } parent.postMessage([storage, window.seen.early, document.documentElement.getAttributeNames()], '*');`],
  '/tab': ['text/html', '<!doctype html><html class="r-v2 r-v2-dark"><head><title>b</title><link rel="stylesheet" href="/app.css"><script type="module" src="/tab.js"></script></head><body>b</body></html>'],
  '/tab.js': ['text/javascript', `import { WebReceiver, browserPage, httpSource } from '/dist/receivers/web/src/index.js'; const profile = await (await fetch('/profile.json')).json(); window.source = (p) => httpSource(new URL('/pack/' + p + '/', location.href).href); window.app = new WebReceiver({ page: browserPage(document), profile, start: { build: '1', person: () => 'a', kept: () => localStorage.getItem('start'), keep: (text) => { if (text === null) localStorage.removeItem('start'); else localStorage.setItem('start', text); } } });
const line = new BroadcastChannel('tabs'); if (!opener) { line.onmessage = async ({ data: { act } }) => { if (act) line.postMessage({ said: act === 'remove' ? window.app.remove() ?? 'removed' : (await window.app.load(window.source(act))).outcome }); }; line.postMessage({ said: 'here' }); }`],
  '/run.js': ['text/javascript', `(${run})().then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) })).then((r) => r.json()).then(({ next }) => { if (next) location.replace(next); });`],
};
function html(visit, far) {
  const given = { ...file.link }; if (visit.far === 'open') given.crossorigin = 'anonymous'; if (visit.far === 'closed') delete given.integrity;
  const link = visit.early === 'file' ? `<link rel="stylesheet" href="${visit.far ? far : ''}/start/${file.name}${visit.text ? '?other' : ''}"${Object.entries(given).map(([n, v]) => ` ${n}="${escape(v)}"`).join('')}>` : '', on = visit.root ? Object.entries(file.root()).map(([n, v]) => ` ${n}="${escape(v)}"`).join('') : '';
  return `<!doctype html><html class="r-v2 r-v2-${visit.scheme}"${on}><head><meta charset="utf-8"><title>a</title><meta name="visit" content="${escape(JSON.stringify({ visit, hash: hash(visit.pack) }))}"><link rel="stylesheet" href="/app.css">${link}<script src="/watch.js"></script>${visit.early && !visit.root ? '<script src="/early.js"></script>' : ''}<script type="module" src="/run.js"></script></head><body><h1>A page</h1><s class="own"></s><div class="shade"><template shadowrootmode="open"><i part="text">In a shadow tree</i></template></div>${Array.from({ length: 30 }, (_, i) => `<div class="card"><b>Title ${i}</b><p>Some <i>text</i> of this card</p></div>`).join('')}</body></html>`;
}

async function check(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-begin-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  const got = {}; let at = 0, answer, tabs = null, child = null; const result = new Promise((done) => { answer = done; });
  const second = http.createServer((req, res) => { res.writeHead(200, { 'Content-Type': 'text/css', 'X-Content-Type-Options': 'nosniff', ...(req.headers.origin ? { 'Access-Control-Allow-Origin': req.headers.origin } : {}) }).end(file.css); });
  await new Promise((done) => { second.listen(0, '127.0.0.1', done); }); const far = `http://127.0.0.1:${second.address().port}`, policy = POLICY.replace("style-src 'self'", `style-src 'self' ${far}`);
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x').pathname, send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': policy, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(body);
    if (url === '/result') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { const r = JSON.parse(b); got[names[at]] = r.got; at++; const more = !r.error && at < names.length; send('application/json', JSON.stringify({ next: more ? `/visit/${at}` : null })); if (!more) answer(r.error && `${names[at - 1]}: ${r.error}`); }); return; }
    if (url === '/open' || url === '/shut') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { (tabs ??= tabsOf(name, own, () => child.said())).then((t) => (url === '/open' ? t.open(`http://${req.headers.host}/tab`) : t.close(b))).then((id) => send('application/json', JSON.stringify({ id: id ?? null })), (e) => { console.log(String(e)); res.writeHead(500).end(); }); }); return; }
    const visit = /^\/visit\/(\d+)$/.exec(url)?.[1]; if (visit !== undefined && names[visit]) { send('text/html', html(VISITS[names[visit]], far)); return; }
    if (fixed[url]) { send(...fixed[url]); return; }
    if (url === `/start/${file.name}`) { send('text/css', req.url.endsWith('?other') ? file.css.replaceAll('--r-color-bg: rgb(', '--r-color-bg: rgb(9 ') : file.css); return; }
    if (url.startsWith('/pack/never/')) return;
    if (url.startsWith('/pack/down/')) { res.writeHead(503).end(); return; }
    if (url === '/pack/late/compiled.json') { setTimeout(() => send('application/octet-stream', PACKS.good.source.compiled), 1200); return; }
    const [, given, rel] = /^\/pack\/(\w+)\/(.+)$/.exec(url) ?? [], pack = given === 'late' ? 'good' : given, bytes = PACKS[pack] && (rel === 'compiled.json' ? PACKS[pack].source.compiled : PACKS[pack].files.get(rel)), code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
    if (bytes) send('application/octet-stream', bytes);
    else if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1])));
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  child = launch(browser, name, own, `http://127.0.0.1:${server.address().port}/visit/0`);
  const error = await Promise.race([result, new Promise((done) => { setTimeout(done, 140000, 'the page never answered'); })]);
  try { (await tabs)?.end(); } catch { /* it never opened */ }
  await child.close(); for (const s of [server, second]) { s.closeAllConnections(); s.close(); }
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }

  const v = (n) => got[n] ?? {}, OWN = 'rgb(1, 2, 3)', dark = v('first').frames?.at(-1), light = v('light, checked first').frames?.at(-1), other = v('another pack').frames?.at(-1), has = (n) => [v(n).early, v(n).outcome, v(n).frames], pack = v('first').after;
  const none = 'rgba(0, 0, 0, 0)', on = (...list) => list.map(([a, b = a]) => `${a} on ${b}`);
  const checks = {
    'every visit ran to its end': [error || undefined, undefined],
    'without early values the own look comes first, and then the pack': [[has('first'), new Set([OWN, dark, light, other]).size], [[null, 'applied', [OWN, dark]], 4]],
    'from storage the pack is there from the first frame on': [has('same'), [true, 'applied', [dark]]],
    'nothing moves when the check is through, and no transition is seen, nor one that begins halfway on an element in another one': [['same', 'server', 'server, no early script'].map((n) => [v(n).places, v(n).labels, v(n).ahead]), Array(3).fill([1, [dark], [dark]])],
    'what the app draws from the colours it is handed changes in the same frame as the page, once': [['first', 'same', 'server', 'spoilt'].map((n) => [v(n).own, v(n).told]), [[on([none, OWN], [OWN], [dark]), 1], ...Array(2).fill([on([none, dark], [dark]), 1]), [on([none, dark], [OWN]), 1]]],
    'and with the scheme and when the pack goes, in colours that a canvas takes': [[v('colours').own, v('colours').told, v('colours').unread, v('colours').some], [on([none, dark], [dark], [light], [OWN]), 3, [], true]],
    'the attributes are the same before and after the check': [[v('same').before, v('same').after], [pack, pack]],
    'the scheme is that of this start': [has('in light'), [true, 'applied', [light]]],
    'durations come with the check': [[v('same').slow, v('same').slow !== '77ms'], [v('first').slow, true]],
    "the app's own font list is the same as without early values": [[v('same').list, v('server').list, /App Sans/.test(v('first').list)], [v('first').list, v('first').list, true]],
    'nor one in a shadow tree': [['same', 'server', 'server, no early script'].map((n) => v(n).shade), Array(3).fill([dark])],
    'a failed check takes all of it away in one step': [[has('spoilt'), v('spoilt').after, v('spoilt').kept, v('spoilt').slow], [[true, 'refused', [dark, OWN]], '', false, '77ms']],
    'and the next start has nothing': [[v('after that').early, v('after that').frames, v('after that').before], [false, [OWN], '']],
    'another pack that the app knows of starts without': [has('another pack'), [false, 'applied', [OWN, other]]],
    'another version starts without': [has('another version'), [false, 'applied', [OWN, dark]]],
    'another person sees nothing of it, and it is forgotten': [[v('another person').early, v('another person').frames, v('another person').kept, v('after them').early], [false, [OWN], false, false]],
    "from the app's server the pack is there from the first frame on, and the link goes after the check": [[has('server'), v('server').before, v('server').link], [[true, 'applied', [dark]], pack, false]],
    'the same without an early script, when the server writes the attributes': [[has('server, no early script'), v('server, no early script').after], [[null, 'applied', [dark]], pack]],
    "a server's values go in one step when the check fails": [[has('server, spoilt'), v('server, spoilt').after, v('server, spoilt').link], [[true, 'refused', [dark, OWN]], '', false]],
    'a file from another origin is the same, where the page may read it': [[has('far'), v('far').after, v('far').link, v('far').ahead, v('far').shade], [[true, 'applied', [dark]], pack, false, [dark], [dark]]],
    'where it may not, the pack still takes its place in one step, and only a transition in a shadow tree may be seen': [[has('far, unread'), v('far, unread').after, v('far, unread').link, v('far, unread').ahead, v('far, unread').list], [[true, 'applied', [dark]], pack, false, [dark], v('server').list]],
    'with its hash, but without leave to read it, the browser refuses it': [has('far, not compared'), [true, 'applied', [OWN, dark]]],
    "a server's file with another text is refused by the browser": [has('server, another text'), [true, 'applied', [OWN, dark]]],
    'without the server the early values go, and the next start has them again': [[has('server down'), v('server down').after, v('server down').kept], [[true, 'refused', [dark, OWN]], '', true]],
    'so they do when no answer comes in time, and the app is told': [[has('no answer'), v('no answer').late, v('no answer').after, v('no answer').kept, has('there again')], [[true, 'late', [dark, OWN]], '', '', true, [true, 'applied', [dark]]]],
    'a pack that takes longer comes all the same, at each start': [[has('slow answer'), has('slow answer again'), v('slow answer again').late, v('slow answer again').after], [[null, 'applied', [OWN, dark]], [true, 'applied', [dark, OWN, dark]], '', pack]],
    'they go by themselves where the receiver never comes': [['no receiver', 'no receiver, server'].map((n) => [v(n).early, v(n).before, v(n).frames, v(n).after]), Array(2).fill([true, pack, [dark, OWN], ''])],
    'the same with two tabs that the browser opened apart': [['two tabs apart, changed', 'after the change apart', 'two tabs apart, taken away', 'after that apart'].map((n) => [v(n).early, v(n).second, v(n).outcome, v(n).kept, v(n).frames]), [[true, 'applied', 'applied', null, undefined], [false, undefined, undefined, false, [OWN]], [true, 'removed', 'applied', null, undefined], [false, undefined, undefined, false, [OWN]]]],
    'two pages: the other one changes the pack during the check, and nothing of the old one is drawn next': [[v('two tabs, changed'), v('after the change').early, v('after the change').frames], [{ early: true, before: pack, second: 'applied', told: 1, outcome: 'applied', kept: null }, false, [OWN]]],
    'two pages: the other one takes the pack away during the check, and nothing of it is drawn next': [[v('two tabs, taken away'), v('after that too').early, v('after that too').frames], [{ early: true, before: pack, second: 'removed', told: 1, outcome: 'applied', kept: null }, false, [OWN]]],
    'a page that may not use its storage starts without': [v('storage blocked').said, ['SecurityError', false, ['class']]],
    "a server's values of another version are never drawn": [[has('server, another version'), v('server, another version').link], [[false, 'applied', [OWN, dark]], false]],
  };
  const failed = Object.entries(checks).filter(([, [is, want]]) => JSON.stringify(is) !== JSON.stringify(want));
  for (const [what, [is, want]] of failed) console.log(`FAIL ${name}, ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
  if (error) console.log(child.said().slice(-800));
  console.log(`the start of a page in ${child.version}: ${names.length} visits, ${Object.keys(checks).length} checks, ${failed.length} failures`);
  return failed.length;
}

await withTimeLimit(import.meta.url, 360000);
const { chrome, firefox } = browsers();
if (!chrome) { console.error('start-check: no Chrome or Chromium found; set CHROME'); process.exit(2); }
let failures = await check(chrome, 'chrome');
if (firefox) failures += await check(firefox, 'firefox'); else console.log('start-check: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
