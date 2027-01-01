#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The web receiver's own look at reserved commands (R8), its timing and its control, in Chrome and, where there is one,
// Firefox: what it finds, what it doesn't, what a look leaves behind, whether the control keeps the focus, and how long it takes. The expectations stand in
// `cases.mjs` and below, so that a browser that changes its mind is noticed. Times are shown and never checked.
// Starts browsers and a server on this machine, so it is run in CI or in a lab guest. Usage: node receivers/web/trial/run.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { readPng } from '../../../scripts/screens/png.mjs';
import { withTimeLimit } from '../../../scripts/time-limit.mjs';
import { CASES, KEEPS } from './cases.mjs';
import { missingFrames } from './frames.mjs';

const HERE = path.dirname(new URL(import.meta.url).pathname), FILES = ['page.mjs', 'cases.mjs'], DIST = path.join(HERE, '../../../dist/receivers/web/src');
const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const first = (list) => list.filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);

/** Sends commands over a browser's own debugging line, and waits for the answers. */
async function line(url) {
  const ws = new WebSocket(url), waits = new Map(); let n = 0;
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), w = waits.get(m.id); if (!w) return; waits.delete(m.id); if (m.error) w.no(new Error(JSON.stringify(m.error) + (m.message ?? ''))); else w.ok(m.result); };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error(`no line to ${url}`)); });
  return { send: (method, params = {}) => new Promise((ok, no) => { waits.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); }), close: () => ws.close() };
}
/** What is drawn there: most of the colours around a point, as the control has a ground and a label. */
function colour(shot, [x, y]) { const { width, height, data } = readPng(Buffer.from(shot, 'base64')); if (x >= width || y >= height) return `outside ${width} x ${height}`; const seen = {}; for (let i = -12; i <= 12; i += 3) for (let j = -9; j <= 9; j += 3) { const p = ((y + j) * width + x + i) * 4, c = [...data.subarray(p, p + 3)].join(); seen[c] = (seen[c] ?? 0) + 1; } return Object.entries(seen).sort((a, b) => b[1] - a[1])[0][0]; }
/** Real presses and keys, which a page can't make for itself. */
async function chromeInput(profile) {
  const file = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await wait(100);
  const port = fs.readFileSync(file, 'utf8').split('\n')[0], page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'), l = await line(page.webSocketDebuggerUrl);
  return { close: l.close, async act({ x, y, key, colour: at }) {
    if (at) return colour((await l.send('Page.captureScreenshot', { format: 'png' })).data, at);
    if (key) { const k = { key, code: key, windowsVirtualKeyCode: key === 'Enter' ? 13 : 27 }; await l.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(key === 'Enter' ? { text: '\r' } : {}) }); await l.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }); return; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await l.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  } };
}
async function firefoxInput(profile, said) {
  let at; for (let i = 0; i < 200 && !(at = /ws:\/\/[\w.:[\]]+/.exec(said())?.[0]); i++) await wait(100);
  if (!at) throw new Error(`no debugging line: ${said().slice(-500)}`);
  const l = await line(`${at}/session`); await l.send('session.new', { capabilities: {} });
  const { contexts } = await l.send('browsingContext.getTree'), context = contexts.find((c) => c.url.startsWith('http://127.0.0.1'))?.context;
  return { close: l.close, async act({ x, y, key, colour: at }) {
    if (at) return colour((await l.send('browsingContext.captureScreenshot', { context })).data, at);
    const value = { Enter: '\uE007', Escape: '\uE00C' }[key];
    await l.send('input.performActions', { context, actions: [key ? { type: 'key', id: 'k', actions: [{ type: 'keyDown', value }, { type: 'keyUp', value }] } : { type: 'pointer', id: 'm', actions: [{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] });
  } };
}

async function trial(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-')), profile = path.join(dir, 'profile'); fs.mkdirSync(profile);
  let answer, input = null, child, text = '';
  const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    const url = req.url ?? '', send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store', 'Cross-Origin-Opener-Policy': 'same-origin', 'Cross-Origin-Embedder-Policy': 'require-corp' }).end(body);
    const body = (f) => { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => f(JSON.parse(b))); };
    if (url === '/result') body((b) => { res.end(); answer(b); });
    else if (url === '/input') body((b) => { (input ??= name === 'chrome' ? chromeInput(profile) : firefoxInput(profile, () => text)).then((i) => i.act(b)).then((said) => send('text/plain', `ok ${said ?? ''}`), (e) => send('text/plain', String(e))); });
    else if (url === '/') send('text/html', '<!doctype html><meta charset="utf-8"><title>trial</title><style>body{margin:0}</style><body><script type="module" src="/page.mjs"></script>');
    else if (FILES.includes(url.slice(1))) send('text/javascript', fs.readFileSync(path.join(HERE, url.slice(1))));
    else if (/^\/dist\/receivers\/web\/src\/(page|reserved)\.js$/.test(url)) send('text/javascript', fs.readFileSync(path.join(DIST, path.basename(url))));
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const page = `http://127.0.0.1:${server.address().port}/`;
  if (name === 'firefox') fs.writeFileSync(path.join(profile, 'user.js'), ['"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"toolkit.telemetry.reportingpolicy.firstRun", false', '"browser.aboutwelcome.enabled", false', '"app.normandy.enabled", false', '"app.update.enabled", false', '"privacy.reduceTimerPrecision", false', '"dom.disable_open_during_load", false'].map((p) => `user_pref(${p});\n`).join(''));
  const args = name === 'firefox' ? ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port=0', '--width', '1600', '--height', '1000', page]
    : ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', '--remote-allow-origins=*', '--window-size=1600,1000', '--force-device-scale-factor=1', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${profile}`, page];
  child = spawn(browser, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true }); for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d; });
  const gone = new Promise((done) => { child.once('exit', done); });
  const got = await Promise.race([result, wait(210000).then(() => ({ error: 'the page never answered' }))]);
  try { (await input)?.close(); } catch { /* it never opened */ }
  const end = (signal) => { try { process.kill(-child.pid, signal); } catch { /* gone already */ } };
  end('SIGTERM'); if (!(await Promise.race([gone.then(() => true), wait(5000).then(() => false)]))) end('SIGKILL');
  server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }
  return report(name, spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim(), got, text);
}

function report(name, version, got, text) {
  let failed = 0; const fail = (what) => { failed++; console.log(`FAIL ${name}: ${what}`); };
  console.log(`\n== reserved commands, ${version}`);
  if (got.error) { fail(got.error); console.log(text.slice(-800)); return failed; }
  for (const [k, v] of Object.entries(got)) if (v?.error) { fail(`${k}: ${v.error}`); got[k] = []; }
  CASES.forEach((c, i) => {
    const g = got.cases[i]; if (!g) return;
    const want = c.at && typeof c.at === 'object' ? c.at[name] : c.at;
    console.log(`  ${(g.at ?? 'never').padEnd(7)}${g.what ?? ''} | ${c.name}`);
    if (g.error) fail(`${c.name}: ${g.error}`); else if (g.at !== want) fail(`${c.name}: found ${g.at}, not ${want}`);
    if (g.at !== null && (!g.works || g.left)) fail(`${c.name}: afterwards it ${g.works ? 'works' : "doesn't work"}, ${g.left} sheets`);
  });
  KEEPS.forEach((c, i) => { const g = got.keeps[i]; if (!g) return; console.log(`  ${g.at === null ? 'stays  ' : `OUT ${g.at}: ${g.what} `}| ${c.name} (${g.looks} looks)`); if (g.error) fail(`${c.name}: ${g.error}`); else if (g.at !== null) fail(`${c.name}: the sheet went, ${g.at}, ${g.what}`); else if (c.app === 'control' && g.over) fail(`${c.name}: it stands on one, or is gone`); });
  for (const part of ['traces', 'focus']) for (const [k, v] of Object.entries(got[part])) console.log(`  ${part}, ${k}: ${JSON.stringify(v)}`);
  const t = got.traces, f = Object.entries(got.focus), at = Object.fromEntries(f);
  if (Object.values(t.animations?.clean ?? { no: false }).includes(false) || Object.keys(t.animations?.cleanEvents ?? {}).length) fail('a look that finds nothing disturbed an animation');
  if (t.scroll?.is !== t.scroll?.was || t.below?.is !== 0 || t.below?.events || t.soft3 !== t.soft0) fail('a look scrolled the page, stopped it, or left the page scrolled to another place');
  if (t.twoDialogs !== 'seen') fail('of two modal dialogs the wrong one was looked at');
  if (!t.clock?.sheet || t.clock.looks < 5 || t.clock.starts) fail(`a clock on the page makes the sheets go out and in: ${JSON.stringify(t.clock)}`);
  const c = t.control ?? {}; if (c.places?.join() !== 'bottom right,bottom left,top right,bottom middle,top middle,middle right,middle left' || !c.sheet) fail(`the way out doesn't give way to marked elements: ${c.places}`);
  if (c.full?.join() !== 'false,false,true') fail(`with a marked element in every place the way out still stands: ${c.full}`);
  if (c.looks?.[1] !== c.looks?.[2]) fail('the way out calls for looks by itself'); if (!c.thrown || !c.inside || !c.removed || !c.gone) fail(`the way out doesn't come back when the page throws it out: ${JSON.stringify(c)}`);
  // once in, once out: no sheet changes full screen by itself. Else no missing frame passes, since it would be a flicker
  const turned = Object.entries(got.full).filter(([k, v]) => v.turns !== (k.startsWith('nothing |') ? 0 : 2)); for (const [k, v] of turned) fail(`full screen changed ${v.turns} times: ${k}`);
  const { faults, notes } = missingFrames(name, version, got.focus, !turned.length && Object.keys(got.full).length > 0); faults.forEach(fail); for (const n of notes) console.log(n);
  const keys = at['the keyboard gets to the control while it is shown, and not when it is hidden']; if (!keys?.shown || keys.hidden) fail(`the keyboard and the way out: ${JSON.stringify(keys)}`);
  for (const k of ['a popover opens by script', 'and closes', 'and closes by script', 'Escape closes it']) if (!at[k]?.has) fail(`the way out lost the focus: ${k}`);
  for (const k of ['a press on the control', 'Enter on the control after a popover opened', 'a press on the control while a menu is open']) if (at[k]?.presses !== 1) fail(`${k}: ${at[k]?.presses} presses`);
  if (!at['a press on the control while a menu is open']?.open) fail('the menu beside the control never opened');
  for (const [k, v] of Object.entries(got.full)) {
    console.log(`  what fills the screen, ${k}: ${JSON.stringify(v)}`); const held = v.drawn && v.pressed === 1;
    if (!v.filled) fail(`full screen wasn't tried: ${k}`); else if (/^(nothing|the whole page|an element beside the content) \|/.test(k) && !held) fail(`full screen, the way out is gone: ${k}`);
    if (v.works?.includes(false) && !k.startsWith('an element inside the content |')) fail(`full screen, the sheet isn't at work: ${k}`);
  }
  for (const k of ['an element inside the content | hides everything', 'an element beside the content, with an animation of the app | frames for the animation of the app']) { const v = got.full[k]; if (v?.drawn && v.pressed === 1) fail(`full screen, the way out holds where R8 warns: ${k}`); }
  for (const c of got.cost ?? []) { console.log(`  time with ${c.elements} elements and ${c.rules} rules, in ms (middle of 15, longest):`); for (const [k, v] of Object.entries(c)) if (Array.isArray(v)) console.log(`    ${String(v[0]).padStart(6)} ${String(v[1]).padStart(6)}  ${k}`); if (c.wrong) fail(c.wrong); }
  console.log(`reserved commands (${name}): ${CASES.length + KEEPS.length} cases, ${failed} failures`);
  return failed;
}

await withTimeLimit(import.meta.url, 300000);
const chrome = first([process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']), firefox = first([process.env.FIREFOX, 'firefox']);
if (!chrome) { console.error('reserved commands: no Chrome or Chromium found; set CHROME'); process.exit(2); }
let failures = await trial(chrome, 'chrome');
if (firefox) failures += await trial(firefox, 'firefox'); else console.log('reserved commands: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
