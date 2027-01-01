#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Runs the whole comparison on two small stand-in apps, one per driver, in a real browser with made-up packs: one that
// matches, one a single shade off, one that applies nothing, and a screen that never holds still; then what single themes
// need: a loud control, corrections ahead of the app, a patched copy, and a panel opened by an action. Proves the tools
// before a lab visit; needs no guest, no app and no receiver.
// Usage: npm run screens-test, in CI or a lab guest, not on a workstation   (needs Chrome or Chromium: $CHROME, or on the PATH)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { applier, capture } from './capture.mjs';
import { Cdp, Page, launchBrowser } from './cdp.mjs';
import { compare } from './compare.mjs';

const work = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-selftest-')), rule = { tolerance: 2, control: 0.01 };
const body = `<div class="r-v2 v-theme--dark"><h1></h1><p id="clock"></p><p id="dice"></p><p style="color: rgb(var(--v-theme-on-background, 90,90,90))">classic text</p><button>Go</button><i></i></div>
<style>body { margin: 0 } .r-v2 { min-height: 100vh; background: var(--r-color-bg, var(--icefin-color-background)); color: var(--r-color-fg, var(--icefin-color-text)); font: 20px sans-serif }
  i { display: block; width: 90px; height: 90px; background: var(--r-color-brand-primary, var(--icefin-color-accent)); animation: spin 1s linear infinite } @keyframes spin { to { transform: rotate(360deg) } } button:focus { outline: 5px solid red }</style>
<script>document.querySelector('h1').textContent = location.pathname + location.hash; clock.textContent = Date.now(); dice.textContent = Math.random();
  addEventListener('hashchange', () => { document.querySelector('h1').textContent = location.hash; });</script>`;
const css = (bg, fg, accent, p) => `:root{${p}bg:${bg};${p}fg:${fg};${p}brand-primary:${accent}}`;
let sawPassword = false;
const server = http.createServer((q, r) => {
  const u = new URL(q.url, 'http://x'), json = (d, code = 200) => { r.writeHead(code, { 'Content-Type': 'application/json' }); r.end(JSON.stringify(d)); };
  if (u.pathname === '/api/login') { sawPassword = q.headers.authorization === `Basic ${Buffer.from('lab:made-up').toString('base64')}`; return json({}, sawPassword ? 200 : 401); }
  if (u.pathname === '/api/platforms') return json([{ id: 7, name: 'B', rom_count: 1 }, { id: 3, name: 'A', rom_count: 0 }]);
  if (u.pathname === '/api/roms') return json({ items: [{ id: 9, name: 'Test Cart' }] });
  r.writeHead(200, { 'Content-Type': 'text/html' });
  if (u.pathname === '/icefin') {
    return r.end(`<!doctype html><html><head></head><body class="page"><script>
      let theme = 'plaza'; const sheet = ':root{--icefin-color-background:#ececec;--icefin-color-text:#222222;--icefin-color-accent:#34bdf2;--icefin-motion-pace:120ms;--icefin-shape-cardRadius:1vh}', el = document.createElement('style');
      el.id = 'icefin-theme-tokens'; el.textContent = sheet; document.head.append(el);
      new MutationObserver(() => { if (document.head.lastElementChild !== el) document.head.append(el); }).observe(document.head, { childList: true }); // as IceFin's engine: last in <head>
      window.icefinTokenEngine = { current: () => sheet }; window.icefinTheme = { active: () => ({ id: theme }), handleAction: (a) => { setTimeout(() => { const p = document.createElement('div'); p.className = 'panel'; p.innerHTML = '<div class="row">Play</div><div class="row">Sort and filter…</div>'; p.lastChild.onclick = () => { p.innerHTML = '<div class="sec">Sort</div>'; }; document.body.append(p); }, 300); return a === 'menu'; } };
      window.api = { theme: { select: (t, p, s, done) => { theme = t; document.documentElement.setAttribute('data-icefin-scheme', s || 'light'); done(true); } } };
      window.ApiClient = { getCurrentUserId: () => 'u', serverId: () => 's', getUserViews: async () => ({ Items: [] }), getItems: async () => ({ Items: [{ Id: 'm' }] }) };</script>${body}</body></html>`);
  }
  const themed = /^(signal|contrast-dark)$/.test(u.searchParams.get('romm-theme'));
  r.end(`<!doctype html><html class="r-v2-dark"><head><meta name="theme-color" content="#0d1117"><style>${themed ? css('#0d1117', '#f2f2f2', '#0072b2', '--r-color-') : css('#07070f', '#ffffff', '#8b74e8', '--r-color-')}</style></head><body>${u.pathname === '/restless' ? '<b></b><script>let n = 0; if (!matchMedia("(prefers-reduced-motion: reduce)").matches) setInterval(() => { document.querySelector("b").textContent = n++; }, 20)</script>' : ''}${body}</body></html>`);
});
await new Promise((ok) => server.listen(0, '127.0.0.1', ok));
const url = `http://127.0.0.1:${server.address().port}`;

/** A stand-in receiver: sets the values, and checks that it can fetch one of the pack's files. */
const pack = (name, id, sets, inner = '') => {
  const dir = path.join(work, name); fs.mkdirSync(path.join(dir, 'assets'), { recursive: true });
  fs.writeFileSync(path.join(dir, 'compiled.json'), JSON.stringify({ pack: { id } })); fs.writeFileSync(path.join(dir, 'assets/a.svg'), '<svg xmlns="http://www.w3.org/2000/svg"/>');
  fs.writeFileSync(path.join(dir, 'apply.js'), `async (p) => { if (!(await fetch(p.assets + 'assets/a.svg')).ok || (await fetch(p.assets + '..%2Fcreds.json')).ok) throw new Error('the pack is served wrongly');
    document.documentElement.setAttribute('data-ice-pack', p.compiled.pack.id); const s = document.createElement('style'); s.textContent = ${JSON.stringify(`:root[data-ice-pack]{${sets}}:root[data-ice-pack] .r-v2{${inner}}`)}; document.head.append(s); };\n`);
  return dir;
};
fs.writeFileSync(path.join(work, 'creds.json'), JSON.stringify({ stand: { user: 'lab', password: 'made-up' } }));
const romm = (bg) => `--r-color-bg:${bg};--r-color-fg:rgb(242 242 242);--r-color-brand-primary:#0072b2`;
const fin = (extra) => `--icefin-color-background:#ececec;--icefin-color-text:#222222;${extra}`;
const base = { modes: ['dark'], sizes: { small: [500, 400] }, roots: ['html'] };
const icerom = { ...base, pack: 'icerom-signal', theme: 'signal', profile: 'profiles/icerom.json', fixture: 'test/fixtures/icerom-signal-e1ca4a757.json', screens: [{ id: 'login', path: '/login', signedOut: true }, { id: 'game', path: '/rom/{rom}', steps: [{ key: 'Tab' }] }] };
const icefin = { ...base, modes: ['light', 'dark'], pack: 'icefin-plaza', theme: 'plaza', profile: 'profiles/icefin.json', fixture: 'test/fixtures/icefin-plaza-d7d0fb44.json', screens: [{ id: 'movie', path: '#/details?id={item:Movie}' }] };
const stock = { ...icerom, pack: 'icerom-default', theme: 'default', own: 'none', control: 'loud', fixture: 'test/fixtures/icerom-stock-e1ca4a757.json' }, stockValues = '--r-color-bg:#07070f;--r-color-fg:#fff;--r-color-brand-primary:#8b74e8';
const contrast = { ...icerom, pack: 'icerom-contrast-dark', theme: 'contrast-dark', fixture: 'test/fixtures/icerom-contrast-dark-e1ca4a757.json' };
const sort = [{ act: 'menu', wait: '.panel .row' }, { click: '.panel .row', text: 'Sort and filter', wait: '.panel .sec' }], finAll = `${fin('--icefin-color-accent:#34bdf2')};--icefin-shape-cardRadius:4px`;

const cases = [
  ['IceRom, a pack that matches', 'icerom', icerom, pack('same', 'icerom-signal', romm('#0d1117')), 'same', 0],
  ['IceRom, one colour three steps off', 'icerom', icerom, pack('off', 'icerom-signal', romm('#101117')), 'different', 1],
  ['IceRom, a pack that draws nothing', 'icerom', icerom, pack('none', 'icerom-signal', ''), 'different', 3],
  ['IceRom, a screen that never holds still', 'icerom', { ...icerom, screens: [{ id: 'restless', path: '/restless', signedOut: true }] }, pack('moving', 'icerom-signal', romm('#0d1117')), 'unsteady', 0],
  ['IceRom, the same screen with reduced motion', 'icerom', { ...icerom, screens: [{ id: 'restless', path: '/restless', signedOut: true, reduced: true }] }, pack('calm', 'icerom-signal', romm('#0d1117')), 'same', 0],
  ['IceRom, its own look, a pack that matches', 'icerom', stock, pack('stock', 'icerom-default', stockValues, `${stockValues};--v-theme-on-background:90,90,90`), 'same', 0],
  ['IceRom, its own look, a pack that draws nothing', 'icerom', stock, pack('stock-none', 'icerom-default', ''), 'different', 0],
  ['IceRom, a pack with corrections ahead of the app', 'icerom', contrast, pack('ahead', 'icerom-contrast-dark', romm('#0d1117'), '--v-theme-on-background:255,255,255'), 'same', 0],
  ['IceFin, a pack that matches', 'icefin', icefin, pack('fin', 'icefin-plaza', finAll), 'same', 0],
  ['IceFin, a pack that misses a colour', 'icefin', icefin, pack('miss', 'icefin-plaza', `${fin('')};--icefin-shape-cardRadius:4px`), 'different', 1],
  ['IceFin, a panel behind two steps', 'icefin', { ...icefin, modes: ['light'], screens: [{ id: 'sort', path: '#/movies', steps: sort, wait: 'h1' }] }, pack('panel', 'icefin-plaza', finAll), 'same', 0],
  ['IceFin, a copy without the theme\'s patch', 'icefin', { ...icefin, theme: 'arcade', pack: 'icefin-arcade', fixture: 'test/fixtures/icefin-arcade-d7d0fb44.json', patch: 'patches/icefin-player/arcade-named-colours.patch' }, pack('unpatched', 'icefin-arcade', finAll), /doesn't know 35 of arcade's colours/, 0],
];
let failed = 0;
const log = console.log; const own = await launchBrowser();
try {
  const cdp = await Cdp.open(own.url), { targetInfos } = await cdp.send('Target.getTargets');
  const page = new Page(cdp, (await cdp.send('Target.attachToTarget', { targetId: targetInfos.find((t) => t.type === 'page').targetId, flatten: true })).sessionId);
  await page.send('Page.navigate', { url: `${url}/icefin` }); await page.until("window.icefinTokenEngine", 'the stand-in IceFin'); cdp.close();
  for (const [i, [name, driver, app, dir, want, values]] of cases.entries()) {
    const out = path.join(work, `out-${i}`), notes = {};
    console.log = () => {};
    let got, wrong, err;
    try {
      await capture(app, driver, { url, creds: path.join(work, 'creds.json'), server: 'stand', port: own.port, out, now: Date.UTC(2026, 5, 14, 12), notes, note: (k, v) => { notes[k] = v; }, apply: applier(app, dir, path.join(dir, 'apply.js')) });
      const r = compare(app, out, rule); got = [...new Set(r.rows.map((x) => x.verdict))].join(); wrong = Math.max(...r.rows.map((x) => x.values.length));
      if (r.pass !== (want === 'same')) err = `pass is ${r.pass}: ${got}, ${wrong} value(s) different`;
      if (!/Drawn by \S*Chrome\/\d/.test(r.md)) err = 'the report doesn\'t name the browser';
    } catch (e) { err = e.message; } finally { console.log = log; }
    const ok = want instanceof RegExp ? want.test(err ?? '') : !err && got === want && wrong === values; failed += !ok;
    console.log(`${ok ? 'ok  ' : 'FAIL'} ${name}: ${err ?? `${got}, ${wrong} value(s) different`}`);
  }
  if (!sawPassword) { failed++; console.log('FAIL the sign-in never reached the server'); }
} finally { await own.close(); server.close(); fs.rmSync(work, { recursive: true, force: true }); }
console.log(failed ? `${failed} failed` : 'screens-test: all cases as expected'); process.exit(failed ? 1 : 0);
