#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The web receiver in a real browser, under a page policy as strict as R7 advises (no inline script, no eval): what the
// tests show with a page made for them, here with a real document. The server listens on this machine only.
// Usage: npm run browser-test   (needs Chrome or Chromium: $CHROME, or google-chrome or chromium on the PATH)
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { built } from '../../dist/test/web-page.js';

const DIST = path.join(path.dirname(new URL(import.meta.url).pathname), '../../dist');
const browser = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
if (!browser) { console.error('browser-check: no Chrome or Chromium found; set CHROME'); process.exit(2); }
const POLICY = "default-src 'none'; connect-src 'self' blob:; script-src 'self'; style-src 'self'; img-src 'self' blob: data:; font-src 'self' blob:";

const SPIN = '@keyframes pack-full__turn{to{transform:rotate(360deg)}}.ice-card{animation:pack-full__turn 4s infinite}';
const full = built('spec/samples/full', { moves: SPIN }), glacier = built('packs/glacier'), broken = built('spec/samples/full');
/** A sheet that brings one of the pack's fonts under a name of its own. */
const lettered = built('packs/glacier', { letters: '@font-face{font-family:glacier__own;src:url("../../assets/fonts/dejavu-sans.woff2") format("woff2")}.ice-card{font-family:glacier__own}' });
broken.files.set('assets/brand/logo.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>'));
/** One that hides Back, which the check has to find before anything is drawn. */
const hides = built('spec/samples/full', { hides: '.back{display:none}' });
const packs = { full, glacier, broken, lettered, hides, again: full };

/** Runs in the page, as a module. */
async function run() {
  const { WebReceiver, browserPage, httpSource } = await import('/dist/receivers/web/src/index.js');
  const { profile, hash, letters, hidden } = await (await fetch('/given.json')).json(), got = {}, root = document.documentElement, card = document.querySelector('.ice-card'), brand = document.querySelector('.ice-brand');
  const own = new CSSStyleSheet(); own.replaceSync(':root{--r-color-canvas-bg:app}'); document.adoptedStyleSheets = [own];
  const told = [], receiver = new WebReceiver({ page: browserPage(document), profile, styleSheets: { roots: ['#app'], control: 'Theme off', off: (n) => { told.push([n.because, n.commands.join()]); } } }), from = (name) => httpSource(new URL(`/packs/${name}/`, location.href).href);
  const value = () => getComputedStyle(root).getPropertyValue('--r-color-canvas-bg').trim(), moving = () => getComputedStyle(card).animationName;
  const yes = { pack: hash, 'style-sheet': true, motion: true };
  const back = document.querySelector('.back'), control = () => { const e = root.lastElementChild; if (e === document.body) return null; const b = e.getBoundingClientRect(), s = getComputedStyle(e); return [b.height >= 44 && b.width >= 44 && Math.round(b.right) === root.clientWidth && Math.round(b.bottom) === innerHeight, document.elementFromPoint(b.left + 9, b.top + 9) === e, s.borderTopWidth]; };
  const page = browserPage(document), says = (f) => { try { return f(); } catch { return 'throws'; } };
  got.roots = [['#app'], ['#app', 'html'], ['body'], ['*'], ['div'], ['[popover]'], [], ['#app', ' '], ['#app{}'], ['a b >']].map((roots) => says(() => page.contains(roots)));
  got.limits = ['.a{color:red}', '', '@media all{.a{color:red}}', '.a{color:red}} body{display:none}', '} body{display:none} @scope (body) {'].map((text) => says(() => page.extension(text, ['#app']) !== null));
  got.before = value(); got.noControl = control();
  got.without = [(await receiver.load(from('full'))).outcome, moving(), getComputedStyle(brand).backgroundImage];
  got.drawn = value() !== 'app' && value() !== ''; got.own = document.adoptedStyleSheets[0] === own;
  receiver.answer(yes); got.yes = [moving(), document.adoptedStyleSheets.length]; got.control = control();
  const address = /^url\("(blob:[^"]+)"\)$/.exec(getComputedStyle(brand).backgroundImage)?.[1], image = new Image();
  image.src = address ?? ''; try { await image.decode(); got.picture = image.naturalWidth > 0; } catch (e) { got.picture = String(e); }
  got.fetched = await fetch(address).then((r) => r.ok, () => false);
  receiver.setReducedMotion(true); got.still = moving(); receiver.setReducedMotion(false); got.moves = moving();
  receiver.answer({ pack: hash }); got.no = [moving(), getComputedStyle(brand).backgroundImage, document.adoptedStyleSheets.length];
  got.revoked = await fetch(address).then(() => 'still there', () => 'gone');
  receiver.answer(yes); receiver.setFullScreen(true); got.full = [moving(), control()]; receiver.setFullScreen(false); got.fullOver = moving();
  receiver.sheetsOff(); got.off = [moving(), control(), value() !== 'app']; receiver.answer(yes); got.stillOff = [moving(), receiver.state().withheld]; receiver.sheetsAgain(); got.again = moving();
  let drawn = 0; const frame = () => { if (!back.checkVisibility()) drawn++; if (drawn >= 0) requestAnimationFrame(frame); }; requestAnimationFrame(frame);
  await receiver.load(from('hides'), { answer: { pack: hidden, 'style-sheet': true } }); got.hides = [back.checkVisibility(), receiver.state().sheets.length, receiver.state().withheld, control()];
  await new Promise((done) => setTimeout(done, 50)); got.hiddenFrames = drawn; drawn = -1; got.told = told.splice(0);
  await receiver.load(from('again'), { answer: yes }); document.querySelector('#tick').click(); await new Promise((done) => setTimeout(done, 1600)); got.later = [moving(), receiver.state().withheld];
  const was = value(); got.broken = [(await receiver.load(from('broken'))).refusals?.[0].rule, value() === was, root.getAttribute('data-ice-pack')?.split('@')[0]];
  got.letters = (await receiver.load(from('lettered'), { answer: { pack: letters, 'style-sheet': true } })).outcome;
  try { got.letter = (await document.fonts.load('16px glacier__own')).map((f) => f.status); } catch (e) { got.letter = String(e); }
  const dark = (await receiver.load(from('glacier'))).outcome; got.glacier = [dark, value() !== was, root.getAttribute('data-ice-context-scheme')];
  const night = value(); root.classList.replace('r-v2-dark', 'r-v2-light'); got.light = value() !== night; await new Promise((done) => setTimeout(done, 50)); got.attribute = root.getAttribute('data-ice-context-scheme');
  got.fonts = [...document.fonts].every((f) => f.status === 'loaded' && /^"?ice-glacier-/.test(f.family)) && document.fonts.size > 0;
  got.sans = /ice-glacier-/.test(getComputedStyle(root).getPropertyValue('--r-font-family-sans'));
  receiver.remove(); got.after = [value(), document.fonts.size, document.adoptedStyleSheets.length, root.getAttributeNames().filter((n) => n.startsWith('data-ice'))];
  return got;
}
const script = `(${run})().then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) }));`;
const page = '<!doctype html><html class="r-v2 r-v2-dark"><meta charset="utf-8"><title>a</title><div id="app"><button class="back" data-ice-command="back">Back</button><input id="tick" type="checkbox"><p class="ice-card">a</p><p class="ice-brand">b</p></div><script type="module" src="/run.js"></script></html>';
const fixed = { '/': ['text/html', page], '/run.js': ['text/javascript', script], '/given.json': ['application/json', JSON.stringify({ profile: JSON.parse(fs.readFileSync(path.join(DIST, '../spec/examples/app-profile.icerom.json'), 'utf8')), hash: full.doc.hash, letters: lettered.doc.hash, hidden: hides.doc.hash })] };

const asked = [], dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-'));
let answer;
const result = new Promise((done) => { answer = done; });
const server = http.createServer((req, res) => {
  const url = req.url ?? '', send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Content-Security-Policy': POLICY, 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' }).end(body);
  if (url === '/result') { let body = ''; req.on('data', (d) => { body += d; }).on('end', () => { res.end(); answer(JSON.parse(body)); }); return; }
  if (fixed[url]) { send(...fixed[url]); return; }
  const [, name, file] = /^\/packs\/([a-z]+)\/(.+)$/.exec(url) ?? [], bytes = name && (file === 'compiled.json' ? packs[name]?.source.compiled : packs[name]?.files.get(file));
  if (bytes) { asked.push(url); send('application/octet-stream', bytes); return; }
  const code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
  if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) { send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1]))); return; }
  res.writeHead(404).end();
});
await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
const child = spawn(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--remote-debugging-port=0', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${path.join(dir, 'profile')}`, `http://127.0.0.1:${server.address().port}/`], { stdio: 'ignore' });
const { got, error } = await Promise.race([result, new Promise((done) => { setTimeout(done, 60000, { error: 'the page never answered' }); })]);
const gone = new Promise((done) => { child.once('exit', done); });
child.kill();
if (!(await Promise.race([gone.then(() => true), new Promise((done) => { setTimeout(done, 5000, false); })]))) child.kill('SIGKILL');
server.closeAllConnections();
server.close();
try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* the browser may still write to its profile; what stays is a temporary folder */ }

const checks = {
  'the page ran to its end': [error, undefined],
  "without a pack the app's own value shows": [got?.before, 'app'],
  'content roots that take in the page or the control are refused, and what is no selector throws': [got?.roots, [true, false, false, false, false, false, false, 'throws', 'throws', 'throws']],
  'a sheet whose text breaks out of the content is refused': [got?.limits, [true, true, true, false, false]],
  'without an answer the pack is applied without its style sheets': [got?.without, ['applied', 'none', 'none']],
  "the pack's values show": [got?.drawn, true],
  "the app's own style sheet stays, before the pack's": [got?.own, true],
  'with a yes both sheets are in use': [got?.yes, ['pack-full__turn', 4]],
  'without a sheet there is no control': [got?.noControl, null],
  'with one it stands in its corner, under a policy that allows no inline style': [got?.control, [true, true, '1px']],
  'while the app fills the screen both are gone, and then they are back': [[got?.full, got?.fullOver], [['none', null], 'pack-full__turn']],
  "the way out takes out the sheets and leaves the pack's values": [got?.off, ['none', null, true]],
  'a yes does not bring them back, and the call for it does': [[got?.stillOff, got?.again], [['none', 'note'], 'pack-full__turn']],
  'a sheet that hides Back is gone before anything is drawn': [[got?.hides, got?.hiddenFrames], [[true, 0, 'note', null], 0]],
  'and the app hears of each': [got?.told, [['way-out', ''], ['command', 'back']]],
  'a page that changes keeps a sheet that does no harm': [got?.later, ['pack-full__turn', null]],
  'a picture that a sheet names is drawn from the checked bytes': [got?.picture, true],
  'reduced motion stops what moves at once': [got?.still, 'none'],
  'and lets it go on': [got?.moves, 'pack-full__turn'],
  'an answer that is taken back takes the sheets out at once': [got?.no, ['none', 'none', 2]],
  "the picture's address is gone with them": [[got?.fetched, got?.revoked], [true, 'gone']],
  'a pack with a changed file changes nothing': [got?.broken, ['integrity', true, full.doc.pack.id]],
  'a font that a sheet brings is loaded from the checked bytes': [[got?.letters, got?.letter], ['applied', ['loaded']]],
  'another pack takes its place': [got?.glacier, ['applied', true, 'dark']],
  "the page's own switch to light shows at once": [got?.light, true],
  'and the root element names it': [got?.attribute, 'light'],
  "the pack's fonts are loaded under names of the receiver's": [[got?.fonts, got?.sans], [true, true]],
  'taken away, nothing of it is left': [got?.after, ['app', 0, 1, []]],
  'no file was fetched twice': [asked.length, new Set(asked).size],
};
const failed = Object.entries(checks).filter(([, [is, want]]) => JSON.stringify(is) !== JSON.stringify(want));
for (const [what, [is, want]] of failed) console.log(`FAIL ${what}: ${JSON.stringify(is)}, not ${JSON.stringify(want)}`);
console.log(`browser-check of the web receiver: ${Object.keys(checks).length} checks, ${failed.length} failures`);
process.exit(failed.length ? 1 : 0);
