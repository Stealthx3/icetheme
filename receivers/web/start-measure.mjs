#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// How long a stored pack takes at the start of a page, in Chrome and Firefox, at full speed and slowed down: read, hash,
// check, apply, and the first draw with and without a theme. It measures and never fails for a time. Times depend on the
// machine, so each run also shows how long a fixed piece of work took.
// Slowed down: every process of the browser is stopped for most of each stretch of 15 ms, by signals, so that both browsers
// are slowed alike. Starts browsers and a server on this machine: in CI or a lab guest only.
// Usage: node receivers/web/start-measure.mjs [rounds]
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { built } from '../../dist/test/web-page.js';
import { oneFile } from './one-file.mjs';
import { browsers, launch } from './trial/browsers.mjs';

const ROUNDS = Number(process.argv[2] ?? 31), RUN = 3, STOP = 12;
const HERE = path.dirname(new URL(import.meta.url).pathname), DIST = path.join(HERE, '../../dist'), ROOT = path.join(HERE, '../..');
const plain = { keyframes: Array.from({ length: 11 }, (_, i) => ({ offset: i / 10, opacity: 0.5 + (i % 2) * 0.05 })), duration: 3000, delay: 0, timingFunction: [0.3, 1.4, 0.7, -0.4], iterations: 'infinite', cost: 'light', reduced: 'none' };
const PACKS = {
  'icerom-default': built('packs/icerom-default'), 'icerom-cabinet': built('packs/icerom-cabinet'), 'icerom-contrast-light': built('packs/icerom-contrast-light'), glacier: built('packs/glacier'),
  'made-64-animations': built('packs/icerom-default', {}, (doc) => { doc.animations = Object.fromEntries(Array.from({ length: 64 }, (_, i) => [`motion.animation.a${i}`, plain])); }),
};
const one = oneFile();
const profile = fs.readFileSync(path.join(ROOT, 'profiles/icerom.json'));
const early = 'var b=performance.now(),s=new CSSStyleSheet();s.replaceSync(localStorage.getItem(new URLSearchParams(location.search).get("pack"))||"");document.adoptedStyleSheets=[s];document.documentElement.setAttribute("data-ice-pack","x");window.early=performance.now()-b;';
const html = (mode) => `<!doctype html><html class="r-v2 r-v2-dark${mode === 'whole' || mode === 'one' ? ' waits' : ''}"><head><meta charset="utf-8"><title>a</title><link rel="stylesheet" href="/app.css">${mode === 'early' ? '<script src="/early.js"></script>' : ''}<script type="module" src="/page.js"></script></head><body>${Array.from({ length: 60 }, (_, i) => `<div class="card"><b>Title ${i}</b><p>Some text of this card</p></div>`).join('')}</body></html>`;
const CSS = '.waits body{visibility:hidden}body{margin:0;background:var(--r-color-bg,#222);color:var(--r-color-text,#eee)}.card{display:inline-block;width:200px;margin:8px;padding:8px;background:var(--r-color-surface,#333);border-radius:8px}';
const middle = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)], most = (list) => Math.max(...list);

async function measure(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-start-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  // every way once in each round, so that a busy moment of the machine falls on all of them
  const visits = [{ mode: 'seed', pack: Object.keys(PACKS).join() }];
  for (const slow of [false, true]) for (let r = 0; r < ROUNDS; r++) { visits.push({ mode: 'plain', pack: '', slow }); for (const pack of ['icerom-cabinet', 'icerom-contrast-light']) for (const mode of r % 2 ? ['before', 'after'] : ['after', 'before']) visits.push({ mode, pack, slow }); }
  const address = (i) => { const { mode, pack } = visits[i]; return `/?mode=${mode}&pack=${pack}&id=${i}`; }, got = [];
  let child, slow = false, stopped = false, done; const finished = new Promise((ok) => { done = ok; });
  const signal = (s) => { try { process.kill(-child.pid, s); } catch { /* gone */ } };
  const beat = () => { if (stopped) { signal('SIGCONT'); stopped = false; if (slow) setTimeout(beat, RUN); else beating = false; } else if (slow) { signal('SIGSTOP'); stopped = true; setTimeout(beat, STOP); } else beating = false; }; let beating = false;
  const server = http.createServer((req, res) => {
    const url = new URL(req.url, 'http://x'), p = url.pathname, send = (type, body, cache = 'max-age=3600') => res.writeHead(200, { 'Content-Type': type, 'Cache-Control': cache }).end(body);
    if (p === '/result') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { const r = JSON.parse(b), i = Number(r.id); got[i] = r; const next = visits[i + 1]; slow = !!next?.slow; if (slow && !beating) { beating = true; beat(); } send('application/json', JSON.stringify({ next: next ? address(i + 1) : null }), 'no-store'); if (!next || r.error) done(r.error); }); return; }
    if (p === '/') { send('text/html', html(url.searchParams.get('mode')), 'no-store'); return; }
    const plainFile = { '/one.js': ['text/javascript', one.text], '/page.js': ['text/javascript', fs.readFileSync(path.join(HERE, 'start-page.mjs'))], '/early.js': ['text/javascript', early], '/app.css': ['text/css', CSS], '/profile.json': ['application/json', profile] }[p]; if (plainFile) { send(...plainFile); return; }
    const [, pack, file] = /^\/packs\/([\w-]+)\/(.*)$/.exec(p) ?? [];
    if (pack && PACKS[pack]) { const b = PACKS[pack], body = file === '' ? JSON.stringify([...b.files.keys()]) : file === 'compiled.json' ? b.source.compiled : b.files.get(file); if (body) { send('application/octet-stream', body); return; } }
    const code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(p)?.[1];
    if (code && !code.includes('..') && fs.existsSync(path.join(DIST, code))) send(code.endsWith('.js') ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code))); else res.writeHead(404).end();
  });
  await new Promise((ok) => { server.listen(0, '127.0.0.1', ok); });
  const page = `http://127.0.0.1:${server.address().port}${address(0)}`;
  child = launch(browser, name, own, page);
  const error = await Promise.race([finished, new Promise((ok) => { setTimeout(ok, 600000, 'the time is up'); })]);
  slow = false; signal('SIGCONT'); await child.close(); server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }
  console.log(`\n== the start of a page, ${child.version}${error ? `: ${error}, after ${got.length} of ${visits.length} visits` : ''}`);
  const of = (mode, pack, isSlow) => got.filter((g, i) => g && !g.error && visits[i].mode === mode && visits[i].pack === pack && !!visits[i].slow === isSlow).map((g) => g.t), works = (isSlow) => middle(got.filter((g, i) => g && i && !!visits[i].slow === isSlow).map((g) => g.t.work ?? Infinity));
  console.log(`  slowed down ${(works(true) / works(false)).toFixed(1)} times, by a fixed piece of work: ${works(false).toFixed(0)} ms and ${works(true).toFixed(0)} ms. Milliseconds, the middle of ${ROUNDS} and the most; the second pair is slowed down`);
  const line = (what, lists) => console.log(`  ${what.padEnd(34)}${lists.map((l) => (l.length ? `${middle(l).toFixed(1).padStart(8)} (${most(l).toFixed(0)})` : 'none').padEnd(18)).join('')}`);
  line('first draw, no theme', [false, true].map((s) => of('plain', '', s).map((x) => x.drawn)));
  for (const pack of ['icerom-cabinet', 'icerom-contrast-light']) for (const mode of ['before', 'after']) line(`${pack}, ${mode}`, [false, true].map((s) => of(mode, pack, s).map((x) => x.svg)));
  for (const pack of []) {
    const b = PACKS[pack], sizes = [...b.files.values()].reduce((n, x) => n + x.length, 0), first = of('parts', pack, false)[0] ?? {};
    console.log(`  -- ${pack}: document ${b.source.compiled.length} bytes, ${b.files.size} files with ${sizes}, ${first.pictures} pictures, ${first.css} characters of variables`);
    for (const k of Object.keys(first).filter((x) => !['work', 'files', 'pictures', 'css'].includes(x))) line(k, [false, true].map((s) => of('parts', pack, s).map((x) => x[k])));
    for (const [what, mode, k] of [['whole load() from storage', 'whole', 'load'], ['first draw after load()', 'whole', 'drawn'], ['the code as one file', 'one', 'code'], ['load() with that', 'one', 'load'], ['first draw after that', 'one', 'drawn'], ['variables from storage', 'early', 'early'], ['first draw with those variables', 'early', 'drawn']]) line(what, [false, true].map((s) => of(mode, pack, s).map((x) => x[k])));
  }
  return error ? 1 : 0;
}

const { chrome, firefox } = browsers();
if (!chrome || !firefox) { console.error(`start-measure: no ${chrome ? 'Firefox' : 'Chrome'} found`); process.exit(2); }
console.log(`${os.cpus()[0].model}, ${os.cpus().length} processors; the receiver as one file: ${one.count} modules, ${one.text.length} characters`);
process.exit(await measure(chrome, 'chrome') + await measure(firefox, 'firefox') ? 1 : 0);
