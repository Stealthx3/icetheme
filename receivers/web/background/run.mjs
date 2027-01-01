#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Does a frame show a wrong picture when a CSS background changes from a pack's moving picture to its still one? Looks at the screen of a browser with a window, on a
// screen that only exists in memory (Xvfb), some thousand times a second. What it is for, and what is decided by it: docs/spec/background-trial.md.
// Starts browsers and a server on this machine, so it is run in CI or in a lab guest. Usage: node receivers/web/background/run.mjs <chrome | chrome-gpu | firefox> [repeats]
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { Worker } from 'node:worker_threads';
import { writePng } from '../../../scripts/screens/png.mjs';
import { withTimeLimit } from '../../../scripts/time-limit.mjs';
import { browsers } from '../trial/browsers.mjs';
import { judge, summed } from './judge.mjs';
import { AGE, CONTROLS, PICTURES, WAYS, cases, run } from './page.mjs';

const [which = 'chrome', times = '8'] = process.argv.slice(2), SIZE = { width: 1200, height: 640 }, COLOUR = [18, 52, 86], all = cases(), wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const svg = (inner) => Buffer.from(`<svg xmlns="http://www.w3.org/2000/svg" width="1160" height="640" viewBox="0 0 1160 640">${inner}</svg>`), full = (fill, inner = '') => `<rect width="1160" height="640" fill="${fill}">${inner}</rect>`;
/** Greens that differ from dot to dot, so that the file is as large as a photo's. */
function photo(width, height) {
  const data = Buffer.alloc(width * height * 4, 255); let s = 1;
  for (let i = 0; i < data.length; i += 4) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; data[i] = (s >>> 16) & 31; data[i + 1] = 160 + ((s >>> 21) & 63); data[i + 2] = (s >>> 27) & 31; }
  return writePng({ width, height, data });
}
const MANY = 9000, FILES = {
  own: svg(full('#fff')), small: svg(full('#0a0')), moving: svg(full('#f00', '<animate attributeName="fill" values="#f00;#00f" calcMode="discrete" dur="0.2s" repeatCount="indefinite"/>')),
  'many shapes': svg(full('#0a0') + Array.from({ length: MANY }, (_, i) => `<circle cx="${(i * 37) % 1160}" cy="${(i * 101) % 640}" r="${20 + (i % 30)}" fill="rgb(0 ${150 + (i % 90)} 0)" opacity=".5"/>`).join('')),
  'large PNG': photo(4096, 2304),
};
const type = (name) => (name.endsWith('PNG') ? 'image/png' : 'image/svg+xml');
const css = `html{background:#fff}body{margin:0}.stage{position:fixed;left:20px;top:20px;width:${SIZE.width}px;height:${SIZE.height}px;background:#f0f;overflow:hidden}.row{display:flex;width:100%;height:100%}
.mark{width:40px;background:#0ff}.mark.after{background:#ff0}.picture{display:block;flex:1;min-width:0;height:100%;background-size:cover;background-position:center;object-fit:cover}
.scroll{height:100%;overflow:auto;scrollbar-width:none}.scroll .space{height:5000px}.layer{will-change:opacity;filter:blur(4px) brightness(.6)}`;
const given = { cases: all, ways: WAYS, pictures: PICTURES, controls: CONTROLS, repeats: Number(times), ages: 3, age: AGE, colour: COLOUR };
const html = `<!doctype html><meta charset="utf-8"><title>a</title><style>${css}</style><body><div class="stage"></div><script type="module">(${run})(${JSON.stringify(given)}).then(() => ({}), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) }));</script>`;

await withTimeLimit(import.meta.url, 40 * 60000);
const found = browsers(), browser = which === 'firefox' ? found.firefox : found.chrome;
if (!browser || spawnSync('which', ['Xvfb']).status !== 0) { console.error(`background trial: ${browser ? 'no Xvfb' : `no ${which}`} here`); process.exit(2); }
const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-background-')), profile = path.join(dir, 'profile'); fs.mkdirSync(profile); let said = '';
const start = (command, args, env = {}) => { const c = spawn(command, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true, env: { ...process.env, ...env } }); for (const s of [c.stdout, c.stderr]) s.on('data', (d) => { said = (said + d).slice(-4000); }); return c; };
const stop = async (c) => { const gone = new Promise((done) => { c.once('exit', done); }); for (const signal of ['SIGTERM', 'SIGKILL']) { try { process.kill(-c.pid, signal); } catch { return; } if (await Promise.race([gone.then(() => true), wait(5000)])) return; } };

const display = `:${90 + (process.pid % 100)}`, xvfb = start('Xvfb', [display, '-screen', '0', '1600x1000x24', '-fbdir', dir, '-nolisten', 'tcp']), file = path.join(dir, 'Xvfb_screen0');
for (let i = 0; i < 100 && !(fs.existsSync(file) && fs.statSync(file).size > 1600 * 1000 * 4); i++) await wait(100);
await wait(300);
const watcher = new Worker(new URL('./watch.mjs', import.meta.url), { workerData: { file } }), waits = new Map(); let asked = 0;
watcher.on('message', ({ id, ok, error }) => { const w = waits.get(id); waits.delete(id); if (error) w.no(new Error(error)); else w.ok(ok); });
watcher.on('error', (e) => { console.error(e); process.exit(1); });
const tell = (does, more = {}) => new Promise((ok, no) => { waits.set(++asked, { ok, no }); watcher.postMessage({ id: asked, does, ...more }); });

const tries = all.map(() => []), rates = []; let lines, answer; const result = new Promise((done) => { answer = done; });
const does = {
  async find() {
    const box = await tell('find', { colour: COLOUR });
    if (box?.width !== SIZE.width || box.height !== SIZE.height) throw new Error(`the stage isn't whole on the screen: ${JSON.stringify(box)}`);
    lines = [0.1, 0.3, 0.5, 0.7, 0.9].map((p) => ({ y: box.y + Math.round(p * SIZE.height), mark: box.x + 20, points: Array.from({ length: 12 }, (_, i) => box.x + 80 + i * 97) }));
  },
  from: () => tell('from', { lines }),
  async to({ index, want }) { const seen = await tell('to'); rates.push(seen.count / ((seen.end - seen.rows[0][0].at) / 1000)); tries[index].push(judge(seen, want)); },
  async result(b) { answer(b); },
};
const server = http.createServer((req, res) => {
  const url = decodeURIComponent(req.url ?? ''), send = (media, body, cache = 'no-store') => res.writeHead(200, { 'Content-Type': media, 'Cache-Control': cache }).end(body);
  if (req.method === 'POST') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { does[url.slice(1)](JSON.parse(b)).then(() => send('application/json', '{}'), (e) => res.writeHead(500).end(String(e))); }); return; }
  const name = /^\/picture\/(.+)$/.exec(url)?.[1], slow = /^\/slow\/(not|kept)\//.exec(url)?.[1];
  if (url === '/') send('text/html', html); else if (FILES[name]) send(type(name), FILES[name]);
  else if (slow) setTimeout(() => send('image/svg+xml', FILES.small, slow === 'kept' ? 'max-age=3600' : 'no-store'), 500);
  else res.writeHead(404).end();
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const page = `http://127.0.0.1:${server.address().port}/`;
if (which === 'firefox') fs.writeFileSync(path.join(profile, 'user.js'), ['"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"toolkit.telemetry.reportingpolicy.firstRun", false', '"browser.aboutwelcome.enabled", false', '"app.normandy.enabled", false', '"app.update.enabled", false', '"termsofuse.bypassNotification", true'].map((p) => `user_pref(${p});\n`).join(''));
const args = which === 'firefox' ? ['--no-remote', '--profile', profile, '--width', '1600', '--height', '1000', page]
  : [...(which === 'chrome-gpu' ? ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--ignore-gpu-blocklist', '--enable-gpu-rasterization'] : ['--disable-gpu']), '--no-first-run', '--test-type', '--disable-background-networking', '--ozone-platform=x11', '--window-position=0,0', '--window-size=1600,1000', '--force-device-scale-factor=1', '--force-color-profile=srgb', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${profile}`, `--app=${page}`];
const child = start(browser, args, { DISPLAY: display, MOZ_ENABLE_WAYLAND: '0', GDK_BACKEND: 'x11' });
const { error } = await Promise.race([result, wait(38 * 60000).then(() => ({ error: 'the page never ended' }))]);
await stop(child); watcher.postMessage({ does: 'end' }); server.closeAllConnections(); server.close(); await stop(xvfb);
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }

const version = spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim(), sums = tries.map(summed), say = (s) => `${s.right} of ${s.tries} right${s.blind ? `, ${s.blind} not seen well enough` : ''}${Object.entries(s.wrong).map(([k, v]) => `; ${k} ${v.times} times, up to ${v.longest} ms`).join('')}`;
rates.sort((a, b) => a - b);
console.log(`# ${which}: ${version}; ${Math.round(rates[0] ?? 0)} to ${Math.round(rates.at(-1) ?? 0)} looks a second`);
const of = (f) => summed(tries.filter((_, i) => !all[i].control && f(all[i])).flat());
all.forEach((c, i) => { if (c.control) console.log(`control (${c.control}): ${say(sums[i])}`); });
console.log('\n## By way\n');
for (const way of Object.keys(WAYS)) { console.log(`${way}: ${say(of((c) => c.way === way && !c.old))}`); if (WAYS[way].held) console.log(`${way}, ready for ${AGE / 1000} seconds: ${say(of((c) => c.way === way && c.old))}`); }
console.log('\n## What was not always right\n');
all.forEach((c, i) => { if (!c.control && sums[i].right < sums[i].tries) console.log(`${c.way} | ${c.picture}${c.old ? ', ready for long' : ''} | ${c.place}: ${say(sums[i])}`); });
// a control that isn't seen nearly each time says that the trial is blind, whatever else it found
const blind = Object.keys(CONTROLS).filter((control) => { if (!CONTROLS[control].counts) return false; const i = all.findIndex((c) => c.control === control), kind = control.startsWith('nothing') ? 'nothing' : 'the old one'; return (sums[i].wrong[kind]?.times ?? 0) < 0.9 * sums[i].tries || !sums[i].tries; });
if (error) console.log(`FAIL ${error}\n${said.slice(-1500)}`);
for (const c of blind) console.log(`FAIL the trial doesn't see ${c}, so it says nothing`);
process.exit(error || blind.length ? 1 : 0);
