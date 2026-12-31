#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Checks receiver rule R7's headers for a pack's files in a real browser: the app's own page still gets its picture,
// style sheet and font, a file opened as a page can neither run a script nor load anything, and a style sheet can't be
// run as a script. The same files without the headers do all of it, which shows that the check would see it. The server
// listens on this machine only.
// Not tested alone: `sandbox`. The rest of the policy stops the same script already, and `sandbox` is there for what it
// doesn't cover, such as a form or a popup.
// Usage: npm run browser-test   (needs Chrome or Chromium: $CHROME, or google-chrome or chromium on the PATH)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '..');
const HEADERS = { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox", 'X-Content-Type-Options': 'nosniff' };
const browser = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
if (!browser) { console.error('browser-headers: no Chrome or Chromium found; set CHROME'); process.exit(2); }

const svg = (inner) => `<svg xmlns="http://www.w3.org/2000/svg" width="8" height="8">${inner}</svg>`;
const hostile = (mark) => svg(`<script>fetch('/hit/${mark}-script')</script><image href="/hit/${mark}-image" width="8" height="8"/>`);
const sniff = (mark) => `fetch('/hit/${mark}-sniff')`;
const files = {
  '/pack/a.svg': ['image/svg+xml; charset=utf-8', svg('<style>.a{fill:#00ff00}</style><rect class="a" width="8" height="8"/>')],
  '/pack/a.css': ['text/css; charset=utf-8', '@font-face{font-family:Pack;src:url(a.ttf)}#probe{color:rgb(1, 2, 3);background-image:url(a.svg)}'],
  '/pack/a.ttf': ['font/ttf', fs.readFileSync(path.join(ROOT, 'packs/glacier/assets/fonts/dejavu-sans.ttf'))],
  '/pack/hostile.svg': ['image/svg+xml', hostile('guarded')],
  '/bare/hostile.svg': ['image/svg+xml', hostile('bare')],
  '/pack/script.css': ['text/css; charset=utf-8', sniff('guarded')],
  '/bare/script.css': ['text/css; charset=utf-8', sniff('bare')],
};

/** The policy that R7 gives as an example for the app's own page. */
const PAGE_POLICY = "img-src 'self' data:; font-src 'self'; style-src 'self'";

/** Runs in the page: what of the pack's files arrived. */
async function run() {
  const got = {};
  const image = document.getElementById('picture'), canvas = document.createElement('canvas'), pen = canvas.getContext('2d');
  try { await image.decode(); pen.drawImage(image, 0, 0); got.picture = [...pen.getImageData(4, 4, 1, 1).data].join(); } catch (e) { got.picture = String(e); }
  const inline = new Image();
  inline.src = 'data:image/svg+xml,%3Csvg xmlns=%22http://www.w3.org/2000/svg%22 width=%228%22 height=%228%22/%3E';
  try { await inline.decode(); got.inline = inline.naturalWidth; } catch (e) { got.inline = String(e); }
  got.sheet = getComputedStyle(document.getElementById('probe')).color;
  try { got.font = (await document.fonts.load('16px Pack')).map((f) => f.status).join(); } catch (e) { got.font = String(e); }
  await new Promise((done) => setTimeout(done, 1500)); // for whatever the framed files try
  await fetch('/result', { method: 'POST', body: JSON.stringify(got) });
}
const page = `<!doctype html><meta charset="utf-8"><link rel="stylesheet" href="/pack/a.css"><img id="picture" src="/pack/a.svg"><p id="probe">a</p><iframe src="/pack/hostile.svg"></iframe><iframe src="/bare/hostile.svg"></iframe><script src="/pack/script.css"></script><script src="/bare/script.css"></script><script>addEventListener('load', ${run})</script>`;

const hits = new Set(), dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-'));
let answer;
const result = new Promise((done) => { answer = done; });
const server = http.createServer((req, res) => {
  const url = req.url ?? '';
  if (url === '/result') { let body = ''; req.on('data', (d) => { body += d; }).on('end', () => { res.end(); answer(JSON.parse(body)); }); return; }
  if (url.startsWith('/hit/')) hits.add(url.slice(5));
  const file = url === '/' ? ['text/html', page] : files[url];
  if (!file) { res.writeHead(404).end(); return; }
  hits.add(url);
  res.writeHead(200, { 'Content-Type': file[0], ...(url.startsWith('/pack/') ? HEADERS : url === '/' ? { 'Content-Security-Policy': PAGE_POLICY } : {}) }).end(file[1]);
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const child = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${path.join(dir, 'profile')}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
const got = await Promise.race([result, new Promise((done) => { setTimeout(done, 60000, null); })]);
const gone = new Promise((done) => { child.once('exit', done); });
child.kill();
if (!(await Promise.race([gone.then(() => true), new Promise((done) => { setTimeout(done, 5000, false); })]))) child.kill('SIGKILL');
server.closeAllConnections();
server.close();
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser may still write to its profile; what stays is a temporary folder */ }

const checks = {
  'the page answers': [got !== null, true],
  "the pack's picture is drawn in the page, with its own style": [got?.picture, '0,255,0,255'],
  "the pack's style sheet applies to the page": [got?.sheet, 'rgb(1, 2, 3)'],
  "a data: picture is drawn under the page's own policy": [got?.inline, 8],
  "the pack's font loads": [got?.font, 'loaded'],
  'the guarded file was opened': [hits.has('/pack/hostile.svg'), true],
  'its script did not run': [hits.has('guarded-script'), false],
  'its picture was not asked for': [hits.has('guarded-image'), false],
  'a style sheet does not run as a script': [hits.has('guarded-sniff'), false],
  'without the headers it does': [hits.has('bare-sniff'), true],
  'without the headers the script runs': [hits.has('bare-script'), true],
  'without the headers the picture is asked for': [hits.has('bare-image'), true],
};
const failed = Object.entries(checks).filter(([, [is, want]]) => is !== want);
for (const [what, [is, want]] of failed) console.log(`FAIL ${what}: ${is}, not ${want}`);
console.log(`browser-headers: ${Object.keys(checks).length} checks, ${failed.length} failures`);
process.exit(failed.length ? 1 : 0);
