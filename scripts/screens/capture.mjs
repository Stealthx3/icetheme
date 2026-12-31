#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Shoots an app's screens four times: with its own theme (app), with the look a pack must replace (control), with the
// IceTheme pack (pack), and with its own theme again (again). compare.mjs judges the pictures. Lab guests only, against
// the test server; docs/themes/screen-comparison.md has the whole recipe.
// Usage: node scripts/screens/capture.mjs icerom --url http://127.0.0.1:8099 --creds <creds.json> --server <name> --compiled <dir> --apply <apply.js> --out <dir>
//        node scripts/screens/capture.mjs icefin --port 9391 --compiled <dir> --apply <apply.js> --out <dir>      (after start-icefin.py)
//        … --only home,login   some screens only
// apply.js is one expression: a function (pack) => Promise, run in the page, that starts the web receiver on
// pack = { compiled, profile, assets }. `assets` is a URL the compiled pack's files are served under.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { Cdp, Page, browserVersion, launchBrowser, sleep } from './cdp.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
export const LOOKS = ['app', 'control', 'pack', 'again'];
const ASSETS = '/ice-pack/';

/** Before any page script: one fixed time of day, and the same "random" numbers on every load. */
export const still = (now) => `(() => {
  const Real = Date, at = ${now};
  window.Date = class extends Real { constructor(...a) { if (a.length) super(...a); else super(at); } static now() { return at; } };
  let s = 1; Math.random = () => { s = (s * 16807) % 2147483647; return s / 2147483647; };
})()`;
/** Before each picture: endless animations at their start, the others at their end, no caret; true once fonts and pictures are in. */
const FREEZE = `(async () => {
  if (!document.getElementById('ice-still')) { const s = document.createElement('style'); s.id = 'ice-still'; s.textContent = '* { caret-color: transparent !important; }'; document.body.append(s); }
  for (const a of document.getAnimations()) { try { if (a.effect.getComputedTiming().endTime === Infinity) { a.pause(); a.currentTime = 0; } else a.finish(); } catch {} }
  for (const v of document.querySelectorAll('video')) v.pause();
  await document.fonts.ready;
  return document.readyState === 'complete' && [...document.images].every((i) => i.complete);
})()`;
const visible = (sel) => `[...document.querySelectorAll(${JSON.stringify(sel)})].find((e) => e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden')`;

/** Set up once per page, before it loads anything. */
async function prepare(page, o) {
  await page.send('Page.enable');
  await page.send('Page.addScriptToEvaluateOnNewDocument', { source: still(o.now) });
  await page.send('Emulation.setTimezoneOverride', { timezoneId: 'UTC' });
}

/** A picture, once two in a row are the same; { steady: false } when the screen never holds still. */
async function settle(page, hover) {
  let last = null;
  for (let i = 0; i < 25; i++) {
    if (hover) await page.send('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 400 + (i % 2), y: 300 }); // keeps a player's controls up
    const ready = await page.eval(FREEZE), shot = await page.picture();
    if (ready && last?.equals(shot)) return { shot, steady: true };
    last = shot; await sleep(300);
  }
  return { shot: last, steady: false };
}

/** What each of the profile's targets is on the page, for each element a pack writes them on. */
const values = (names, roots) => `(() => {
  const out = {};
  for (const sel of ${JSON.stringify(roots)}) { const e = document.querySelector(sel); if (!e) continue; const cs = getComputedStyle(e); out[sel] = Object.fromEntries(${JSON.stringify(names)}.map((n) => [n, cs.getPropertyValue(n).trim()])); }
  const bar = document.querySelector('meta[name="theme-color"]'); if (bar) out.document = { 'meta:theme-color': bar.content };
  return out;
})()`;
export const fill = (s, names) => s.replace(/\{([\w:]+)\}/g, (_, k) => { if (!names[k]) throw new Error(`the test library has no ${k}`); return names[k]; });

// ---- the two apps: how to open a page, sign in, pick a look and go to a screen ----

function icerom(app, o) {
  const browserReady = launchBrowser();
  let browser, cdp;
  return {
    version: async () => browserVersion((browser ??= await browserReady).port),
    /** A fresh browser profile for each look, mode and set of screens, so nothing carries over. */
    async open(look, mode, ui) {
      browser ??= await browserReady; cdp ??= await Cdp.open(browser.url);
      const { browserContextId } = await cdp.send('Target.createBrowserContext');
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const page = new Page(cdp, (await cdp.send('Target.attachToTarget', { targetId, flatten: true })).sessionId);
      const local = { 'settings.theme': mode, 'settings.uiVersion': ui, ...app.local };
      await prepare(page, o);
      await page.send('Page.addScriptToEvaluateOnNewDocument', { source: `for (const [k, v] of Object.entries(${JSON.stringify(local)})) localStorage.setItem(k, v);` });
      page.end = () => cdp.send('Target.disposeBrowserContext', { browserContextId });
      return page;
    },
    async go(page, look, where) {
      const u = new URL(where, o.url); u.searchParams.set('romm-theme', look === 'app' || look === 'again' ? app.theme : 'none');
      await page.eval('window.__iceOld = true');
      await page.send('Page.navigate', { url: String(u) });
      await page.until("!window.__iceOld && document.readyState === 'complete' && document.body.innerText.trim()", u.pathname);
      await sleep(1000);
      if (look === 'pack') await o.apply(page);
    },
    async signIn(page) {
      const c = readJson(o.creds)[o.server]; if (!c) throw new Error(`no ${o.server} in the credentials file`);
      const basic = Buffer.from(`${c.user}:${c.password}`).toString('base64');
      const status = await page.eval(`fetch('/api/login', { method: 'POST', headers: { Authorization: 'Basic ${basic}', 'x-csrftoken': (/csrftoken=([^;]+)/.exec(document.cookie) || [])[1] || '' } }).then((r) => r.status)`);
      if (status !== 200) throw new Error(`sign-in failed: ${status}`);
      return page.eval(`(async () => {
        const get = async (u) => { const d = await (await fetch(u)).json(); return (d.items ?? d).slice().sort((a, b) => a.name < b.name ? -1 : 1); };
        const platform = (await get('/api/platforms')).find((p) => p.rom_count !== 0), rom = (await get('/api/roms?limit=50&platform_ids=' + platform.id))[0];
        return { platform: platform.id, rom: rom.id };
      })()`);
    },
    async close() { cdp?.close(); await (browser ?? await browserReady).close(); },
  };
}

// IceFin's own values, replaced by loud ones just above its engine's sheet and below any pack: colours turn magenta,
// lengths 37px. What a pack doesn't reach shows. Values that are neither are left, and listed.
export const BLANK = `(() => {
  const css = window.icefinTokenEngine.current(), left = [], loud = {};
  for (const [, n, v] of css.matchAll(/(--icefin-[\\w-]+)\\s*:\\s*([^;}]+)/g)) {
    if (n in loud || left.includes(n)) continue;
    if (/^\\d+[ ,]+\\d+[ ,]+\\d+$/.test(v.trim())) loud[n] = '255 0 255';
    else if (/gradient\\(/.test(v)) loud[n] = 'linear-gradient(#f0f, #f0f)';
    else if (CSS.supports('color', v.trim())) loud[n] = '#ff00ff';
    else if (/^[\\d.]+(px|em|rem|%)$/.test(v.trim())) loud[n] = '37px';
    else left.push(n);
  }
  document.getElementById('ice-blank')?.remove();
  const s = document.createElement('style'); s.id = 'ice-blank';
  s.textContent = 'html:root {' + Object.entries(loud).map(([n, v]) => n + ':' + v).join(';') + '}';
  document.body.append(s);
  return { blanked: Object.keys(loud).length, left };
})()`;

function icefin(app, o) {
  let page;
  const ready = "window.api && window.icefinTheme && window.icefinTheme.active && window.icefinTokenEngine && window.ApiClient && window.ApiClient.getCurrentUserId()";
  const shown = `(() => { const r = document.getElementById('icefin-theme-root'); return !!r && !r.hidden && r.childElementCount > 0 && !r.querySelector('[aria-busy="true"], .icefin-loading') || !!document.querySelector('.page:not(.hide), .mainAnimatedPage:not(.hide)'); })()`;
  return {
    version: () => browserVersion(o.port),
    async open(look, mode) {
      if (!page) {
        const target = (await (await fetch(`http://127.0.0.1:${o.port}/json`)).json()).find((t) => t.type === 'page');
        page = new Page(await Cdp.open(target.webSocketDebuggerUrl)); page.end = async () => {};
        await prepare(page, o);
      }
      await page.eval(`location.hash = '#/home'; window.__iceOld = true`);
      await page.send('Page.reload');
      await page.until(`!window.__iceOld && ${ready}`, 'IceFin to load');
      await page.eval(`new Promise((r) => window.api.theme.select(${JSON.stringify(app.theme)}, '', ${JSON.stringify(mode === app.modes[0] ? '' : mode)}, r))`);
      await page.until(`window.icefinTheme.active()?.id === ${JSON.stringify(app.theme)} && (document.documentElement.getAttribute('data-icefin-scheme') || ${JSON.stringify(app.modes[0])}) === ${JSON.stringify(mode)} && window.icefinTokenEngine.current()`, `${app.theme} in ${mode}`);
      await sleep(1500);
      if (look === 'control' || look === 'pack') { const b = await page.eval(BLANK); if (!b.blanked) throw new Error('nothing was blanked: the engine wrote no tokens'); o.note('left as they were by the control', b.left); }
      if (look === 'pack') await o.apply(page);
      return page;
    },
    async go(_, look, where) {
      if (await page.eval(`location.hash.startsWith('#/video')`)) await page.eval('window.icefinPlaybackManager.stop(); true');
      await page.eval(`location.hash = '#/icescreens-none'`); await sleep(400); // so every screen is drawn anew, after the pack
      await page.eval(`location.hash = ${JSON.stringify(where)}`); await sleep(800);
      await page.until(shown, where); await sleep(800);
    },
    signIn: () => page.eval(`(async () => {
      const c = window.ApiClient, u = c.getCurrentUserId(), names = { server: c.serverId(), user: u };
      for (const v of (await c.getUserViews({}, u)).Items) names['view:' + v.CollectionType] ??= v.Id;
      for (const t of ['Movie', 'Series', 'MusicAlbum']) { const r = await c.getItems(u, { IncludeItemTypes: t, Recursive: true, SortBy: 'SortName', Limit: 1, ...(t === 'Movie' ? { SearchTerm: 'SDR' } : {}) }); if (r.Items[0]) names['item:' + t] = r.Items[0].Id; }
      return names;
    })()`),
    async close() { page?.cdp.close(); },
  };
}

async function step(page, s, names) {
  if (s.key) for (let i = 0; i < (s.times ?? 1); i++) for (const type of ['keyDown', 'keyUp']) await page.send('Input.dispatchKeyEvent', { type, key: s.key, code: s.key, windowsVirtualKeyCode: { Tab: 9 }[s.key] });
  if (s.click) { await page.until(visible(s.click), s.click, 10000); await page.eval(`${visible(s.click)}.click()`); }
  if (s.play) {
    await page.eval(`window.icefinTheme.ctx.play({ ids: [${JSON.stringify(fill(s.play, names))}], serverId: window.ApiClient.serverId() }); true`);
    await page.until("location.hash.startsWith('#/video') && window.icefinPlaybackManager.currentTime() > 500", 'the film to play');
    await page.eval('window.icefinPlaybackManager.pause(); window.icefinPlaybackManager.seekPercent(50); true');
  }
  await sleep(700);
}

export async function capture(app, driver, o) {
  const names = [...new Set(readJson(path.join(ROOT, app.fixture)).targets.map((t) => t.target.name))].filter((n) => n.startsWith('--'));
  const drv = { icerom, icefin }[driver](app, o), run = { pack: app.pack, theme: app.theme, shots: {}, notes: o.notes ?? {} };
  fs.mkdirSync(o.out, { recursive: true });
  if (fs.readdirSync(o.out).length) throw new Error(`${o.out} isn't empty: old and new pictures would mix`);
  try {
    run.browser = await drv.version();
    for (const mode of app.modes) for (const look of LOOKS) for (const ui of [...new Set(app.screens.map((s) => s.ui ?? 'v2'))]) {
      const screens = app.screens.filter((s) => (s.ui ?? 'v2') === ui && (!o.only || o.only.includes(s.id))).sort((a, b) => !!b.signedOut - !!a.signedOut);
      if (!screens.length) continue;
      const page = await drv.open(look, mode, ui);
      let library = null;
      for (const s of screens) for (const size of s.sizes ?? [Object.keys(app.sizes)[0]]) {
        const [width, height] = app.sizes[size], id = `${mode}-${s.id}-${size}`;
        await page.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
        if (!s.signedOut && !library) { if (driver === 'icerom') await drv.go(page, 'control', '/login'); library = await drv.signIn(page); }
        await drv.go(page, look, fill(s.path, library ?? {}));
        for (const x of s.steps ?? []) await step(page, x, library);
        const { shot, steady } = await settle(page, s.hover);
        fs.mkdirSync(path.join(o.out, look), { recursive: true });
        fs.writeFileSync(path.join(o.out, look, `${id}.png`), shot);
        (run.shots[id] ??= {})[look] = { steady, values: await page.eval(values(names, app.roots.map((r) => r.replace('{mode}', mode)))) };
        console.log(`${look.padEnd(7)} ${id}${steady ? '' : '   never held still'}`);
      }
      await page.end();
    }
  } finally { await drv.close(); }
  fs.writeFileSync(path.join(o.out, 'run.json'), `${JSON.stringify(run, null, 1)}\n`);
}

/** Runs apply.js in the page with the compiled pack, whose files are served from its folder under /ice-pack/. */
export function applier(app, compiledDir, applyFile) {
  const compiled = readJson(path.join(compiledDir, 'compiled.json')), code = fs.readFileSync(applyFile, 'utf8').trim().replace(/;$/, ''), root = path.resolve(compiledDir);
  const pack = JSON.stringify({ compiled, profile: readJson(path.join(ROOT, app.profile)), assets: ASSETS }), served = new WeakMap();
  return async (page) => {
    if (!served.get(page.cdp)?.has(page.session)) {
      served.set(page.cdp, (served.get(page.cdp) ?? new Set()).add(page.session));
      page.cdp.listeners.push(({ method, params, sessionId }) => {
        if (method !== 'Fetch.requestPaused' || sessionId !== page.session) return;
        const file = path.resolve(root, decodeURIComponent(new URL(params.request.url).pathname.split(ASSETS)[1] ?? ''));
        const ok = file.startsWith(root + path.sep) && fs.existsSync(file) && fs.statSync(file).isFile();
        const type = { '.svg': 'image/svg+xml', '.png': 'image/png', '.woff2': 'font/woff2' }[path.extname(file)] ?? 'application/octet-stream';
        page.send('Fetch.fulfillRequest', { requestId: params.requestId, responseCode: ok ? 200 : 404, responseHeaders: [{ name: 'Content-Type', value: type }], body: ok ? fs.readFileSync(file).toString('base64') : '' }).catch(() => {});
      });
      await page.send('Fetch.enable', { patterns: [{ urlPattern: `*${ASSETS}*` }] });
    }
    await page.eval(`(async () => { await (${code})(${pack}); })()`);
    const id = await page.eval("document.documentElement.getAttribute('data-ice-pack')");
    if (id !== compiled.pack.id) throw new Error(`the receiver didn't apply ${compiled.pack.id}: data-ice-pack is ${id}`);
  };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [driver, ...rest] = process.argv.slice(2), a = Object.fromEntries(rest.flatMap((v, i) => (v.startsWith('--') ? [[v.slice(2), rest[i + 1]]] : [])));
  const app = readJson(path.join(ROOT, 'scripts/screens/plan.json')).apps[driver], need = driver === 'icerom' ? ['url', 'creds', 'server'] : ['port'];
  if (!app || ![...need, 'compiled', 'apply', 'out'].every((k) => a[k])) { console.error(`capture: icerom|icefin, and --${[...need, 'compiled', 'apply', 'out'].join(' --')}`); process.exit(2); }
  const notes = {}, note = (k, v) => { notes[k] = v; };
  await capture(app, driver, { ...a, only: a.only?.split(','), now: Date.now(), notes, note, apply: applier(app, a.compiled, a.apply) });
}
