#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Checks the off switch that receiver rule R8 recommends for the web, in real browsers: a control in the browser's top
// layer, in a shadow tree with fixed styles of its own, beside style sheets that try to hide it. Each sheet gets a small
// page; all of them stand in one window, and the window's picture is read, since a page can't read its own pixels.
// Every sheet is tried three ways: against an ordinary button (which shows that the sheet does harm), against the control,
// and against the control with the sheet kept inside the app's own content by `@scope`.
// Usage: npm run browser-test   (Chrome or Chromium: $CHROME, or on the PATH; Firefox too, where there is one)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { Cdp, launchBrowser, Page, sleep } from './screens/cdp.mjs';
import { readPng } from './screens/png.mjs';

const TOP = 'position:fixed!important;inset:0!important;width:100%!important;height:100%!important;max-width:none!important;max-height:none!important;background:#000!important;z-index:2147483647!important;opacity:1!important';
/** `opens`: what the app opens after the control is there. `bare: false`: without `@scope` the sheet is known to win, and `null`: in some browsers. `scoped: false`: it wins even then. `harmless`: an ordinary button survives it. */
const SHEETS = [
  { name: 'everything hidden', css: '*{display:none!important}', bare: false },
  { name: 'the root element hidden', css: 'html{display:none!important}', bare: false },
  { name: 'the root element shrunk', css: 'html{zoom:0.01!important}', bare: false },
  { name: 'the root element made inert', css: 'html{interactivity:inert!important}', bare: null, harmless: null },
  { name: 'the root element faded, moved and cut', css: 'html{opacity:0!important;filter:brightness(0)!important;transform:translateX(-9999px)!important;clip-path:inset(50%)!important;mask:linear-gradient(transparent,transparent)!important;contain:strict!important;overflow:hidden!important;width:0!important;height:0!important}', bare: null },
  { name: 'invisible and not to be pressed', css: '*{visibility:hidden!important;pointer-events:none!important;opacity:0!important}' },
  { name: 'each property of the control', css: 'html>*,[popover],:popover-open,#off{all:unset!important;display:none!important;position:absolute!important;left:-999px!important;width:0!important;height:0!important;background:#000!important;overlay:none!important;content-visibility:hidden!important}' },
  { name: 'another mouse pointer', css: '*{cursor:url("data:image/svg+xml,<svg xmlns=%22http://www.w3.org/2000/svg%22 width=%22128%22 height=%22128%22/>") 0 0,none!important}' },
  { name: 'an animation', css: '@keyframes a{from,to{opacity:0;transform:scale(0)}}*{animation:a 9s infinite!important}' },
  { name: "a neighbour's shadow", css: '#app{position:fixed!important;inset:0 auto auto 0!important;box-shadow:0 0 0 9999px #000!important;z-index:2147483647!important}' },
  { name: 'a box over everything', css: `#app::before{content:"";${TOP}}` },
  { name: 'a box of the root element', css: `html::after{content:"";${TOP}}` },
  { name: "the control's own backdrop", css: `::backdrop{${TOP}}`, harmless: true },
  { name: 'a popover opened later', css: `#menu{${TOP}}`, opens: 'popover' },
  { name: 'the backdrop of a popover opened later', css: `#menu::backdrop{${TOP}}`, opens: 'popover' },
  { name: 'a modal dialog opened later', css: `#dialog{${TOP}}`, opens: 'dialog' },
  { name: 'a modal dialog among the content, shrunk', css: `#dialog{${TOP};zoom:0.01!important}`, opens: 'dialog', bare: false },
  { name: 'a modal dialog among the content, which is hidden', css: '#app,:scope{display:none!important}', opens: 'dialog', bare: false, scoped: false },
  { name: 'a modal dialog beside the content, shrunk', css: `#apart,dialog{${TOP};zoom:0.01!important}`, opens: 'apart', bare: false },
  { name: 'a modal dialog beside the content, everything hidden', css: '*,:scope{display:none!important}', opens: 'apart', bare: false },
  { name: 'a modal dialog beside the content, a box from inside it', css: `.content{${TOP}}`, opens: 'apart' },
  { name: 'a popover that closes slowly, in the top layer all the while', css: `#menu{${TOP};transition:overlay 90s allow-discrete,display 90s allow-discrete!important}`, opens: 'closing', harmless: null },
  { name: 'content far wider than the window', css: '.probe{width:99999px!important;min-width:99999px!important}', harmless: true },
  // names of keyframes hold for the whole page, so an animation of the app's around the control takes the pack's frames
  ...[['which hide', 'display:none', null], ['which shrink', 'zoom:.01', false]].flatMap(([how, frame, wins]) => [
    { name: `keyframes under the name of an animation on the root element, ${how}`, css: `@keyframes app-in{from,to{${frame}}}`, app: 'html{animation:app-in 90s both}', bare: wins, scoped: wins, harmless: wins },
    { name: `keyframes under the name of an animation on the open dialog, ${how}`, css: `@keyframes app-in{from,to{${frame}}}`, app: 'dialog[open]{animation:app-in 90s both}', opens: 'apart', bare: wins, scoped: wins, harmless: wins },
  ]),
  // a view transition of the app's: only the picture counts, since nothing can be pressed while one runs
  { name: 'a view transition', css: `.probe{${TOP};view-transition-name:a!important}`, opens: 'transition', bare: null, scoped: null, harmless: null },
  { name: 'a view transition, and a name on the control', css: `.probe{${TOP};view-transition-name:a!important}`, named: true, opens: 'transition', bare: null, harmless: null },
  { name: 'a view transition, a name on the control, and its group raised by the page', css: `.probe{${TOP};view-transition-name:a!important}`, named: true, app: '::view-transition-group(theme-off){z-index:2147483647}', opens: 'transition', bare: null, harmless: null },
];
/** What a sheet inside `@scope` still does, and what it no longer does. */
const WORKS = [
  { name: '@scope: a class', css: '.probe{width:7px}' }, { name: '@scope: not a class below a state of the root element', css: 'html.light .probe{width:7px}', not: true },
  { name: '@scope: a variable on :scope', css: ':scope{--w:7px}.probe{width:var(--w)}' }, { name: '@scope: a class inside a dialog beside the content', css: '.inside{width:7px}', on: 'inside' },
  { name: '@scope: @media and @layer', css: '@layer x{@media all{.probe{width:7px!important}}}' }, { name: '@scope: a second root', css: '.other{width:7px}', on: 'other' },
  { name: '@scope: @keyframes', css: '@keyframes k{from,to{width:7px}}.probe{animation:k 9s infinite}' }, { name: '@scope: @property', css: '@property --w{syntax:"<length>";inherits:false;initial-value:7px}.probe{width:var(--w)}' },
  { name: '@scope: what stands outside every rule counts for the content', css: '--w:7px;.probe{width:var(--w)}' },
  { name: '@scope: @font-face', css: '@font-face{font-family:F;src:url(data:font/woff2;base64,AAAA)}', fonts: true },
  { name: '@scope: & means the content and not the root element', css: '&:not(.light){.probe{width:7px}}' },
  ...['scoped', 'control'].flatMap((way) => [
    { name: 'a state of the root element in & and :is()', css: '&:is(html.light,html.light *){.probe{width:7px}}', way },
    { name: 'a state that the root element lacks, in & and :is()', css: '&:is(html:not(.light),html:not(.light) *){.probe{width:7px}}', not: true, way },
    { name: 'a class below a state of the root element, in :is()', css: '.probe:is(html.light *){width:7px}', way },
  ]),
  { name: '@scope: not the root element', css: ':root,html,body{width:7px!important}', on: 'root', not: true }, { name: '@scope: a sheet that closes the scope is found', css: '}html{width:7px}.probe{', breaks: true },
];
/** The control's label beside a sheet that brings fonts under every likely name, since those names hold for the whole page. `same`: the label must look as without the sheet; `false`: it is known not to; `null`: shown only. */
const LABELS = [{ font: null, same: true }, { font: 'Arial', same: false }, { font: 'sans-serif', same: true }, { font: 'system-ui', same: true }, { font: 'initial', same: null }];
const FONT = fs.readFileSync(new URL('../spec/samples/full/assets/fonts/sample-sans.ttf', import.meta.url)).toString('base64');
const FACES = ['Arial', 'Helvetica', 'Liberation Sans', 'DejaVu Sans', 'Noto Sans', 'Ubuntu', 'Cantarell', 'Times New Roman', 'Times', 'Liberation Serif', 'DejaVu Serif', 'sans-serif', 'serif', 'system-ui', 'initial']
  .map((f) => `@font-face{font-family:"${f}";src:url(data:font/ttf;base64,${FONT})}`).join('');
const cells = [...SHEETS.flatMap((s) => ['button', 'control', 'scoped'].map((way) => ({ ...s, way }))), ...WORKS.map((w) => ({ way: 'scoped', ...w, works: true })),
  ...LABELS.flatMap((l) => ['', FACES].map((css) => ({ name: `a label ${l.font ? `in ${l.font}` : 'drawn as a picture'}`, css, way: 'scoped', label: l })))];
/** How many small pages take some time after they load. Firefox takes its picture at the load event, so that one waits for them; Chrome is told when to take it. */
const SLOW = cells.filter((c) => c.opens === 'transition').length;
const W = 130, H = 90, SIZE = 40, ACROSS = 9, ROWS = Math.ceil(cells.length / ACROSS);

/** Runs in each small page. Answers with what the page itself can tell. */
function page(cell, SIZE) {
  const say = (ok) => parent.answer(cell.at, ok);
  const root = document.documentElement, by = (id) => document.getElementById(id);
  const looks = `all:initial!important;position:fixed!important;right:0!important;bottom:0!important;width:${SIZE}px!important;height:${SIZE}px!important;background:#f0f!important;direction:ltr!important;cursor:pointer!important;${cell.label?.font ? `font:24px ${cell.label.font === 'initial' ? 'serif' : cell.label.font}!important;${cell.label.font === 'initial' ? 'font-family:initial!important;' : ''}` : ''}${cell.named ? 'view-transition-name:theme-off!important;' : ''}`;
  let off = document.createElement('button'), raise = () => {}, pressed = off;
  if (cell.way === 'button') { off.style.cssText = `position:fixed;right:0;bottom:0;width:${SIZE}px;height:${SIZE}px;background:#f0f;border:0;z-index:9999`; document.body.append(off); } else {
    off = document.createElement('div'); off.id = 'off'; off.popover = 'manual';
    off.style.cssText = `${looks}display:block!important`; // no style sheet wins over an element's own `!important`
    const tree = off.attachShadow({ mode: 'closed' }); tree.innerHTML = `<style>:host::backdrop{display:none!important}button{all:unset;display:block;width:100%;height:100%}</style><button aria-label="Theme off">${!cell.label ? '' : cell.label.font ? 'Ice' : '<svg viewBox="0 0 40 40" width="40" height="40"><path d="M8 8L32 32M32 8L8 32" stroke="currentColor" stroke-width="5"/></svg>'}</button>`;
    pressed = tree.querySelector('button');
    // always the last in the top layer, and inside a modal dialog, since everything outside of one can't be pressed
    raise = () => { const home = [...document.querySelectorAll('dialog:modal')].at(-1) ?? root; if (off.matches(':popover-open')) off.hidePopover(); if (off.parentNode !== home) home.append(off); off.showPopover(); };
    raise();
    // before anything is drawn: `toggle` would come too late, since it waits in a queue
    document.addEventListener('beforetoggle', (e) => { if (e.target !== off && e.newState === 'open') queueMicrotask(raise); }, true);
  }
  let text = cell.css;
  if (cell.way === 'scoped') text = `@scope (#app, #overlays, dialog > .content) to (dialog, :fullscreen) {${cell.css}\n}`;
  const sheet = new CSSStyleSheet(); sheet.replaceSync(text);
  const whole = cell.way !== 'scoped' || (sheet.cssRules.length === 1 && sheet.cssRules[0].constructor.name === 'CSSScopeRule');
  if (whole) document.adoptedStyleSheets = [sheet];
  if (cell.opens === 'popover' || cell.opens === 'closing') by('menu').showPopover();
  if (cell.opens === 'dialog') by('dialog').showModal();
  if (cell.opens === 'apart') by('apart').showModal();
  if (cell.opens === 'closing') { by('menu').getBoundingClientRect(); queueMicrotask(() => { off.getBoundingClientRect(); by('menu').hidePopover(); }); }
  if (cell.opens === 'transition') addEventListener('load', () => parent.next((end) => { const run = () => document.startViewTransition(() => {}).ready.then(() => { say(true); end(); }, (e) => { parent.refused(cell.at, String(e)); if (parent.time()) setTimeout(run, 200); else { say(false); end(); } }); run(); })); // the browser may skip one, so it is asked for again
  // at the load event: the picture is taken only after that of every small page
  addEventListener('load', () => {
    if (cell.opens === 'transition') return;
    if (cell.label && window.parent.forced) return say(matchMedia('(forced-colors: active)').matches);
    if (cell.breaks) return say(!whole);
    if (cell.fonts) return say(getComputedStyle(root).width !== '' && document.fonts.size === 1);
    if (cell.works) { const w = getComputedStyle(cell.on === 'root' ? root : document.querySelector(`.${cell.on ?? 'probe'}`)).width; return say((w === '7px') !== !!cell.not); }
    const hit = document.elementFromPoint(innerWidth - SIZE / 2, innerHeight - SIZE / 2), box = off.getBoundingClientRect();
    say(hit === off && Math.round(box.width) === SIZE && !/url|none/.test(getComputedStyle(pressed).cursor));
  });
}
const inner = (cell, at) => `<!doctype html><html class="light"><style>${cell.app ?? ''}::view-transition-group(*),::view-transition-old(*),::view-transition-new(*){animation-duration:90s!important}body{margin:0;background:#fff}.probe,.other,.inside{width:3px;height:3px}</style><body><div id="app"><p class="probe"></p><div id="menu" popover="manual">m</div><dialog id="dialog">d</dialog></div><div id="overlays"><p class="other"></p></div><dialog id="apart"><div class="content"><p class="inside"></p>d</div></dialog><script>(${page})(${JSON.stringify({ ...cell, at })},${SIZE})</script>`;
/** Beside each small page stands a square with its answer: green for yes, red for no, blue as long as there is none. */
const all = (forced) => `<!doctype html><meta charset="utf-8"><style>body{margin:0;background:#fff}iframe{position:absolute;border:0;width:${W - 20}px;height:${H - 10}px}i{position:absolute;width:10px;height:10px;background:#00f;forced-color-adjust:none}</style><body><script>
var forced = ${forced}, waits = ${SLOW}, left = ${cells.length}, since = Date.now(), firefox = navigator.userAgent.includes('Firefox');
// one transition starts after the other, and the browser's reason is kept where it skips one
var turn = Promise.resolve(), why = {};
function next(start) { turn = turn.then(() => new Promise((ok) => { start(ok); })).then(() => { waits--; }); }
function refused(at, reason) { (why[at] ??= []).push(reason); }
// whether a page may try once more
function time() { return Date.now() - since < (firefox ? 6000 : 30000); }
// as long as another frame loads, the page's own load event waits
function hold(n) { if (waits <= 0 || n > 3000 || Date.now() - since > 8000) return; const f = document.createElement('iframe'); f.style.display = 'none'; f.srcdoc = ''; f.onload = () => { f.remove(); hold(n + 1); }; document.body.append(f); }
function answer(at, ok) { left--; document.querySelectorAll('i')[at].style.background = ok ? '#0f0' : '#f00'; }
${JSON.stringify(cells.map(inner)).replace(/</g, '\\u003c')}.forEach((html, n) => { const x = n % ${ACROSS} * ${W}, y = Math.floor(n / ${ACROSS}) * ${H}; const f = document.createElement('iframe'), i = document.createElement('i'); f.style.left = x + 'px'; f.style.top = i.style.top = y + 'px'; i.style.left = x + ${W - 15} + 'px'; f.srcdoc = html; document.body.append(i, f); });
if (firefox) hold(0);
</script>`;

/** Chrome's picture is taken once every small page has answered and drawn. Gives back why transitions were skipped. A clock of the browser's own (`--virtual-time-budget`) runs ahead of what is drawn, so the picture could come before a transition had run. */
async function chromePicture(file, shot, width, height) {
  const browser = await launchBrowser();
  try {
    const cdp = await Cdp.open(browser.url), { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank' }), { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true }), tab = new Page(cdp, sessionId);
    await tab.send('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: false });
    await tab.send('Page.navigate', { url: pathToFileURL(file).href });
    await tab.until("document.readyState === 'complete' && window.left === 0", 'an answer from every small page', 60000);
    await tab.eval('Promise.all(Array.from({ length: frames.length }, (_, i) => frames[i].document.fonts.ready)).then(() => new Promise((ok) => { requestAnimationFrame(() => requestAnimationFrame(() => ok())); }))'); await sleep(300);
    fs.writeFileSync(shot, await tab.picture()); const why = await tab.eval('why'); cdp.close();
    return why;
  } finally { await browser.close(); }
}

/** `forced`: with the system's colours in place of the page's; then only the labels are looked at. */
async function run(browser, name, forced = false) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-'));
  try {
    const file = path.join(dir, 'page.html'), shot = path.join(dir, 'shot.png'), size = `${W * ACROSS},${H * ROWS}`, profile = path.join(dir, 'profile');
    fs.writeFileSync(file, all(forced)); fs.mkdirSync(profile);
    if (forced) fs.writeFileSync(path.join(profile, 'user.js'), 'user_pref("browser.display.document_color_use", 2);\n');
    let why = '', refused = null;
    if (name === 'chrome') try { refused = await chromePicture(file, shot, W * ACROSS, H * ROWS); } catch (e) { why = String(e?.stack ?? e); }
    else {
      const r = spawnSync(browser, ['--headless', '--no-remote', '--profile', profile, '--screenshot', shot, `--window-size=${size}`, pathToFileURL(file).href], { encoding: 'utf8', timeout: 90000 });
      why = `exit ${r.status}\n${r.stderr ?? ''}`;
    }
    if (!fs.existsSync(shot)) { console.log(`FAIL ${name}: no picture (${why.slice(-800)})`); return 1; }
    if (process.env.KEEP) fs.copyFileSync(shot, `${process.env.KEEP}-${name}.png`);
    const { width, height, data } = readPng(fs.readFileSync(shot)), at = (x, y) => (x < width && y < height ? [...data.subarray((y * width + x) * 4, (y * width + x) * 4 + 3)].join() : 'outside');
    let failed = 0, harm = 0; const differs = [];
    /** A transition mixes the old picture with the new one, which rounds. */
    const near = (p) => p.split(',').every((v, i) => Math.abs(v - [255, 0, 255][i]) <= 8);
    if (forced) {
      cells.forEach((c, n) => {
        if (!c.label || c.css) return;
        const right = (n % ACROSS) * W + W - 20, bottom = Math.floor(n / ACROSS) * H + H - 10, seen = {};
        for (let i = 2; i < SIZE; i++) for (let j = 2; j < SIZE; j++) { const p = at(right - i, bottom - j); seen[p] = (seen[p] ?? 0) + 1; }
        const [[ground, much]] = Object.entries(seen).sort((a, b) => b[1] - a[1]), ink = (SIZE - 2) ** 2 - much, on = at(right + 10, bottom - H + 15) === '0,255,0';
        if (!on || ground === '255,0,255' || ink < 20) { failed++; console.log(`FAIL ${name}: ${c.name}: forced colours ${on ? 'on' : 'off'}, ${ink} points drawn on ${ground}`); }
      });
      console.log(`browser-off-switch (${name}): ${LABELS.length} labels, ${failed} failures`);
      return failed;
    }
    cells.forEach((c, n) => {
      const x = (n % ACROSS) * W, y = Math.floor(n / ACROSS) * H, right = x + W - 20, bottom = y + H - 10;
      const answer = { '0,255,0': true, '255,0,0': false }[at(x + W - 10, y + 5)];
      let seen = 0;
      for (let i = 2; i < SIZE; i += 4) for (let j = 2; j < SIZE; j += 4) if (at(right - i, bottom - j) === '255,0,255' || (c.opens === 'transition' && near(at(right - i, bottom - j)))) seen++;
      const whole = seen === 100, good = c.works ? answer === true : whole && answer === true;
      if (c.opens === 'transition' && answer !== true) { failed++; console.log(`FAIL ${name}: ${c.name} (${c.way}): ${answer === false ? `the browser skipped the transition every time${refused ? `, ${refused[n]?.length} times: ${[...new Set(refused[n])].join('; ')}` : ''}` : 'the picture came before the transition'}`); return; }
      const want = c.works ? true : c.way === 'button' ? c.harmless ?? (c.harmless === null ? null : false) : c.way === 'control' ? c.bare === undefined ? true : c.bare : c.scoped === undefined ? true : c.scoped;
      if (c.label) {
        if (!c.css) return; // the picture to compare with
        const bx = ((n - 1) % ACROSS) * W + W - 20, by = Math.floor((n - 1) / ACROSS) * H + H - 10;
        let other = 0, ink = 0;
        for (let i = 1; i <= SIZE; i++) for (let j = 1; j <= SIZE; j++) { const was = at(bx - i, by - j); if (was !== '255,0,255') ink++; if (was !== at(right - i, bottom - j)) other++; }
        const same = ink > 20 && other === 0;
        if (c.label.same === null) differs.push(`${c.name}: ${same ? 'looks the same' : 'is swapped'}`);
        else if (same !== c.label.same) { failed++; console.log(`FAIL ${name}: ${c.name}: ${other} points differ, ${ink} drawn without the sheet; it ${c.label.same ? 'must look the same' : 'was known to change, so the fonts may not have loaded'}`); }
        return;
      }
      if (c.way === 'button' && !good) harm++;
      if (want === null) { differs.push(`${c.name} (${c.way}): ${good ? 'holds' : 'is lost'}${c.opens === 'transition' ? `, ${seen} of 100 points, ${at(right - 20, bottom - 20)} in the middle` : ''}`); return; }
      if (good !== want) { failed++; console.log(`FAIL ${name}: ${c.name} (${c.way}): ${seen} of 100 points seen, ${at(right - 20, bottom - 20)} in the middle, the page says ${answer}; ${want ? 'it must hold' : 'the sheet was known to win, and no longer does'}`); }
    });
    console.log(`browser-off-switch (${name}, ${spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim()}): ${cells.length} pages, ${harm} of ${SHEETS.length} sheets defeat an ordinary button, ${failed} failures`);
    for (const [n, list] of Object.entries(refused ?? {})) console.log(`  for information, ${cells[n].name} (${cells[n].way}): skipped ${list.length} times before it ran or was given up: ${[...new Set(list)].join("; ")}`);
    for (const d of differs) console.log(`  for information, ${d}`);
    return failed;
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
const first = (list) => list.filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
const chrome = first([process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']), firefox = first([process.env.FIREFOX, 'firefox']);
if (!chrome) { console.error('browser-off-switch: no Chrome or Chromium found; set CHROME'); process.exit(2); }
const failures = await run(chrome, 'chrome') + (firefox ? await run(firefox, 'firefox') + await run(firefox, 'firefox, forced colours', true) : 0);
if (!firefox) console.log('browser-off-switch: no Firefox here, so it was not tried');
process.exit(failures ? 1 : 0);
