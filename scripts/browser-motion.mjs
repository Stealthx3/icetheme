#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Loads style sheets in a real browser and looks at which animations start (receiver rule R7):
// - a sheet that the check lets through without the `motion` answer starts none, over every sheet of the conformance suite;
// - what the count of plainly too fast animations takes for granted: `@keyframes` inside a style rule mean nothing, those
//   inside `@media` do, and so does a name and a time written apart; `!important` in a keyframe is left out;
// - so a sheet that IceRom puts inside `:root[data-romm-theme="…"] { … }` can play the app's animations, not its own.
// Usage: npm run browser-test
import fs from 'node:fs';
import path from 'node:path';
import { sortFiles } from '../dist/src/sanitize.js';
import { checkInBrowser } from './browser-page.mjs';

const OWN = '@keyframes own{50%{opacity:0}}', WRAP = (css) => `:root[data-romm-theme="x"]{${css}}`;
const cases = [
  { name: 'keyframes of the sheet', css: `${OWN}.a{animation:own 9s infinite}`, plays: ['own'] },
  { name: 'keyframes inside @media', css: `@media (min-width:1px){${OWN}.a{animation:own 9s infinite}}`, plays: ['own'] },
  { name: 'a name and a time apart', css: `${OWN}.a{animation-name:own;animation-duration:9s}`, plays: ['own'] },
  { name: 'keyframes with a prefix', css: '@-webkit-keyframes own{50%{opacity:0}}.a{-webkit-animation:own 9s infinite}', plays: ['own'] },
  { name: "the app's own animation", css: '.a{animation:app 9s infinite}', plays: ['app'] },
  { name: 'keyframes inside a style rule', css: `.b{${OWN}}.a{animation:own 9s infinite}`, plays: [] },
  { name: "a whole sheet inside IceRom's wrapper", css: WRAP(`${OWN}.a{animation:own 9s infinite}`), plays: [] },
  { name: "the app's animation inside IceRom's wrapper", css: WRAP('.a{animation:app 9s infinite}'), plays: ['app'] },
  { name: 'half way', css: `${OWN}.a{animation:own 8s linear infinite}`, plays: ['own'], halfway: '0' },
  { name: 'half way, with !important in the keyframe', css: '@keyframes own{50%{opacity:0!important}}.a{animation:own 8s linear infinite}', plays: ['own'], halfway: '1' },
];
const SUITE = path.join(path.dirname(new URL(import.meta.url).pathname), '../spec/conformance/sanitize');
let fine = 0;
for (const id of fs.readdirSync(SUITE)) {
  const dir = path.join(SUITE, id), sorted = sortFiles(JSON.parse(fs.readFileSync(path.join(dir, 'compiled.json'), 'utf8')), (f) => fs.readFileSync(path.join(dir, f)), 'trusted');
  for (const f of sorted.checked) if (f.endsWith('.css') && !sorted.needs.has(f) && !sorted.declined.some((d) => d.path === f)) { fine++; cases.push({ name: `${id}/${f}`, css: fs.readFileSync(path.join(dir, f), 'utf8'), plays: [] }); }
}
if (fine < 5) throw new Error(`only ${fine} fine style sheets in the suite`);

/** Runs in the browser: one frame per sheet, with elements of the classes the sheets name and two animations of the app's. */
function run(list) {
  const failed = [];
  for (const c of list) {
    const frame = document.body.appendChild(document.createElement('iframe')), doc = frame.contentDocument;
    doc.documentElement.dataset.rommTheme = 'x';
    doc.head.appendChild(doc.createElement('style')).textContent = '@keyframes app{50%{opacity:0}}@keyframes spin{to{rotate:360deg}}@keyframes a{50%{opacity:0}}';
    doc.head.appendChild(doc.createElement('style')).textContent = c.css;
    for (const name of ['a', 'b', 'c', 'd', 'e', 'card']) doc.body.appendChild(doc.createElement('p')).className = name;
    const playing = doc.getAnimations().filter((x) => x.animationName), plays = [...new Set(playing.map((x) => x.animationName))].sort().join();
    if (plays !== c.plays.join()) failed.push(`${c.name}: plays ${plays || 'nothing'}, not ${c.plays.join() || 'nothing'}`);
    else if (c.halfway) {
      playing[0].pause(); playing[0].currentTime = 4000;
      const got = frame.contentWindow.getComputedStyle(doc.querySelector('.a')).opacity;
      if (got !== c.halfway) failed.push(`${c.name}: the opacity is ${got}, not ${c.halfway}`);
    }
    frame.remove();
  }
  return { cases: list.length, failed };
}
checkInBrowser('browser-motion', run, cases);
