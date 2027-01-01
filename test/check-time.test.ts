// SPDX-License-Identifier: MIT
// What a stranger's file can cost the checker: every step has to stay linear, or one file of a megabyte keeps a page, or
// the compiler, busy for minutes. Each text here makes a pattern that tries every place again take many seconds.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { sortCss } from '../src/check/css.ts';
import { movesByItself, svgProblems } from '../src/check/svg.ts';
import { looksEmpty, stillDrawing } from '../src/still.ts';

const N = 150_000, many = (s: string) => s.repeat(Math.floor(N / s.length)), svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9">${inner}</svg>`;
const style = (css: string, rest = '<rect class="a" width="4" height="4"/>') => svg(`<style>@keyframes a{50%{opacity:.5}}${css}</style>${rest}`);
const time = (f: () => unknown) => { const from = performance.now(); f(); return performance.now() - from; };
const quick = (what: string, f: () => unknown) => assert.ok(time(f) < 2000, `${what} takes too long`);

test('a drawing of any form is checked in a moment', () => {
  const drawings: Record<string, string> = {
    'a long comment': style(`/*${many('a ')}*/`), 'a long selector': style(`${many('a ')}{fill:red}`), 'braces': style(many('{}')), 'a long value': style(`.a{opacity:${many('0')}x}`),
    'zeros in an attribute': svg(`<rect opacity="${many('0')}x" width="${many('0')}!"/>`), 'zeros in `style`': svg(`<rect style="opacity:${many('0')}x"/>`), 'spaces in an attribute': svg(`<rect opacity="0${many(' ')}x"/>`),
    'a time of many digits': style(`.a{animation:a ${many('0')}}`), 'an angle of many digits': style(`@keyframes b{50%{transform:${many('0')}}}.a{animation:b 4s}`), 'an angle in brackets': style(`@keyframes b{50%{transform:rotate(${many('0')}x)}}.a{animation:b 4s}`),
    'a clock of many digits': svg(`<rect><animate attributeName="x" values="0;1" dur="${many('0')}x"/></rect>`), 'values of many digits': svg(`<rect><animate attributeName="x" values="${many('0')}x;1" keyTimes="0;${many(' ')}x" dur="4s"/></rect>`),
    'points of many digits': svg(`<path d="${many('0')}x"/>`), 'an address with spaces': svg(`<use href="#a${many(' ')}x"/>`), 'an address in CSS with spaces': style(`.a{fill:url("#a${many(' ')}x")}`),
  };
  for (const [what, src] of Object.entries(drawings)) {
    quick(`${what}: the check`, () => svgProblems(src)); quick(`${what}: whether it moves`, () => movesByItself(src));
    quick(`${what}: without its animations`, () => stillDrawing(src)); quick(`${what}: whether anything is seen`, () => looksEmpty(src));
  }
});

test('and so is a style sheet', () => {
  const sheets: Record<string, string> = {
    'a long comment': `/*${many('a ')}*/`, 'a number in a variable': `.a{--x:${many('0')}}`, 'a time': `.a{transition:opacity ${many('0')}x}`, 'an animation': `.a{animation:a ${many('0')}x}`,
    'an address with spaces': `.a{background:url("a${many(' ')}x")}`, 'an address of names': `.a{background:url("${many('a/')}!")}`, 'a drawing in an address': `.a{background:url("data:image/svg+xml,${many(' ')}x")}`,
    'a colour': `@keyframes pack-a__a{50%{color:rgb(${many('0')}x)}}.a{animation:pack-a__a 4s infinite}`, 'a stop': `@keyframes pack-a__a{${many('0')}x{opacity:0}}.a{animation:pack-a__a 4s infinite}`,
  };
  for (const [what, css] of Object.entries(sheets)) quick(what, () => sortCss(css, 'extensions/web/a.css', 'strict', () => true, [], () => false));
});
