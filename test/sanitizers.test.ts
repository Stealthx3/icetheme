// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cssProblems } from '../src/check/css.ts';
import { svgProblems } from '../src/check/svg.ts';

const css = (src: string, mode: 'strict' | 'extended' = 'strict') => cssProblems(src, 'extensions/web/pack.css', mode, (p) => p === 'assets/a.png' || p === 'assets/f.woff2', ['assets/f.woff2']).map((p) => `${p.rule}: ${p.message}`);
const BS = String.fromCodePoint(92);

test('CSS escapes and comments do not hide forbidden at-rules', () => {
  assert.ok(css(`@${BS}69mport "x.css";`).some((m) => m.includes('@import')));
  assert.ok(css('@im/**/port "x.css";').length > 0);
});

test('CSS url() only to the pack\'s own files', () => {
  assert.deepEqual(css('.a { background: url("../../assets/a.png"); }'), []);
  assert.equal(css('.a { background: url(//evil.invalid/x.png); }').length, 1);
  assert.equal(css('.a { background: image-set("https://evil.invalid/x.png" 1x); }').length, 1);
  assert.equal(css('.a { background: url("data:image/svg+xml,%3Csvg%20onload%3D%22x()%22%3E%3C/svg%3E"); }').length, 1);
});

test('CSS fonts, properties, selectors and @property by trust', () => {
  assert.deepEqual(css('@font-face { font-family: X; src: url("../../assets/f.woff2"); }'), []);
  assert.equal(css('@font-face { font-family: X; src: local("Arial"); }').length, 1);
  assert.ok(css('.a { -moz-binding: url(x.xml#b); }').some((m) => m.includes('-moz-binding')));
  assert.ok(css('input[type="password"] { color: red; }').some((m) => m.includes('form values')));
  assert.ok(css('@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }').some((m) => m.includes('@property')));
  assert.deepEqual(css('@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }', 'extended'), []);
  assert.ok(css('[data-ice-command] { opacity: 0; }').some((m) => m.startsWith('reserved')));
  assert.deepEqual(css('@keyframes k { from { opacity: 0; } 50% { opacity: .5; } to { opacity: 1; } }'), []);
});

test('SVG: namespaced scripts, encoded URLs, entities', () => {
  assert.ok(svgProblems('<svg><svg:script>x</svg:script></svg>').length > 0);
  assert.ok(svgProblems('<svg><a href="jav&#x61;script:alert(1)"/></svg>').length > 0);
  assert.ok(svgProblems('<!DOCTYPE svg [<!ENTITY x "y">]><svg/>').length > 0);
  assert.ok(svgProblems('<svg><style>@import url(x.css);</style></svg>').length > 0);
  assert.deepEqual(svgProblems('<svg viewBox="0 0 10 10"><defs><linearGradient id="g"/></defs><rect fill="url(#g)" width="10" height="10"/><use href="#g"/></svg>'), []);
});
