// SPDX-License-Identifier: MIT
// What an SVG and extension CSS may contain (policy `svg` and `css`, receiver rule R7). Each hostile input here is one
// a browser reads as an address, a script or an element of another kind, however it is written; most of them passed
// the patterns this check used before it read SVG and CSS the way browsers do (review of icetheme#32).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { cssProblems } from '../src/check/css.ts';
import { svgProblems } from '../src/check/svg.ts';
import { ROOT } from '../src/spec.ts';

const PACK = ['assets/a.png', 'assets/f.woff2'];
const css = (src: string, mode: 'strict' | 'extended' = 'strict') => cssProblems(src, 'extensions/web/pack.css', mode, (p) => PACK.includes(p), ['assets/f.woff2']).map((p) => p.message);
const OUT = 'https://evil.invalid/x', LF = '\n', CR = '\r', FF = '\f', NS = 'xmlns="http://www.w3.org/2000/svg"', XL = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const svg = (body: string, more = '') => `<svg ${NS} viewBox="0 0 9 9"${more ? ` ${more}` : ''}>${body}</svg>`;

const HOSTILE_SVG: Record<string, string> = {
  'an escape ended by CR LF': svg(`<rect fill="\\75${CR}${LF}rl(${OUT}#a)"/>`),
  'the same in a style sheet': svg(`<style>a{fill:\\75${CR}${LF}rl(${OUT})}</style>`),
  'a comment inside url': svg(`<style>a{fill:ur<!-- -->l(${OUT})}</style>`),
  'CDATA inside url': svg(`<style>a{fill:ur<![CDATA[l(${OUT})}]]></style>`),
  'a comment inside @import': svg(`<style>@im<!-- -->port "${OUT}";</style>`),
  'an href that starts in another attribute': svg(`<image data-a="href='#" href="${OUT}" data-b="'"/>`),
  'an href with a CSS escape': svg('<use href="\\\\23.evil.invalid/p.svg#a"/>'),
  'an animated href under another prefix': svg(`<rect><set attributeName="x:href" to="${OUT}"/></rect>`, 'xmlns:x="http://www.w3.org/1999/xlink"'),
  'image-set in a style': svg('', `style="background:image-set('${OUT}' 1x)"`),
  'src() in a style': svg('', `style="background:src('${OUT}')"`),
  'an HTML image': svg(`<h:img xmlns:h="http://www.w3.org/1999/xhtml" src="${OUT}"/>`),
  'an HTML refresh': svg(`<h:meta xmlns:h="http://www.w3.org/1999/xhtml" http-equiv="refresh" content="0;url=${OUT}"/>`),
  'an entity only HTML knows': svg(`<style>&commat;import "${OUT}"</style>`),
  'the same for a backslash': svg(`<style>a{fill:&bsol;75rl(${OUT})}</style>`),
  'an image': svg(`<image href="${OUT}"/>`),
  'a link': svg(`<a href="${OUT}"><rect/></a>`),
  'a filter image': svg(`<filter id="f"><feImage href="${OUT}"/></filter>`),
  'an animated fill': svg(`<rect><animate attributeName="fill" values="red;url(${OUT}#a)"/></rect>`),
  'an animated style': svg(`<rect><set attributeName="style" to="fill:url(${OUT}#a)"/></rect>`),
  'an address between two quotes of an animation': svg(`<rect><animate attributeName="fill" values="';url(${OUT}#a);'"/></rect>`),
  'a string that only HTML ends at the line end': svg(`<rect style="--x:'${LF};fill:url(${OUT}#a)'"/>`),
  'a form value behind a semicolon in brackets': svg('<style>input[value]:not(:is({;})){fill:red}</style>'),
  'a comment only XML ends late': svg('<!--><script>x()</script>-->'),
  'a control character': svg('<rect id="a\u0001"/>'),
  'an event attribute': svg('<rect onclick="x()"/>'),
  'an attribute that carries an address': svg(`<rect src="${OUT}"/>`),
  'xml:base': svg('<use href="#a"/>', `xml:base="${OUT}"`),
  'another default namespace': `<svg xmlns="http://www.w3.org/1999/xhtml"><rect/></svg>`,
  'a style sheet instruction': `<?xml-stylesheet href="${OUT}"?>${svg('')}`,
  'an entity': `<!DOCTYPE svg [<!ENTITY x "${OUT}">]>${svg('<rect/>')}`,
  'another encoding': `<?xml version="1.0" encoding="utf-7"?>${svg('')}`,
  'an imported sheet by escape': svg(`<style>@\\69mport "${OUT}";</style>`),
  'a font face': svg(`<style>@font-face{font-family:x;src:url(${OUT})}</style>`),
  'a comment HTML ends early': svg(`<!--><script>x()</script><!-- -->`),
  'a style that hides a reserved command': svg('<style>[data-ice-command]{display:none}</style>'),
  'a style that reads a form': svg('<style>input[value^=a]{fill:red}</style>'),
  'elements inside a title': svg('<title><rect/></title>'),
  'no quotes': svg(`<use href=${OUT}/>`),
  'an attribute twice': svg(`<use href="#a" href="${OUT}"/>`),
  'an unclosed element': `<svg ${NS}><rect>`,
  'two roots': `${svg('')}${svg('')}`,
  'a script': svg('<script>x()</script>'),
  'a script in other letters': svg('<SCRIPT>x()</SCRIPT>'),
};
test('an SVG with an address, a script or anything unlisted is refused, however it is written', () => {
  assert.deepEqual(Object.entries(HOSTILE_SVG).filter(([, src]) => !svgProblems(src).length).map(([what]) => what), []);
});

const HOSTILE_CSS: Record<string, string> = {
  'a comment mark inside url()': `a{background:url(../../assets/a.png/*)}b{background:url(${OUT})}/**/)}`,
  'a string ended by CR': `a{--x:"${CR}}b{background:url(${OUT})}c{--y:"}`,
  'a string ended by a form feed': `a{--x:"${FF}}b{background:url(${OUT})}c{--y:"}`,
  'an escaped CR LF in a string': `a{content:"\\${CR}${LF}";background:url(${OUT});--y:""}`,
  'an address in a custom property': `a{--u:"${OUT}";background:image-set(var(--u) 1x)}`,
  'the same through src()': `a{--u:"${OUT}";background:src(var(--u))}`,
  'escaped brackets in a name': `a{background:image-set(var(--\\)\\),"${OUT}") 1x)}`,
  'backslashes for slashes': 'a{background:url("\\\\\\\\evil.invalid/../../../assets/a.png")}',
  'a line feed inside the scheme': 'a{background:url("ht\\a tps://evil.invalid/../../../../assets/a.png")}',
  'an escaped quote that ends nothing': `a{background:image-set(\\""${OUT}" 1x)}`,
  'a form value behind a forgiving selector': 'input[value^=a]:not(:is(})){color:red}',
  'a form value behind a semicolon in brackets': 'input[value]:not(:is(;)){color:red}',
  'the same behind a block': 'input[value]:not(:is({;})){color:red}',
  'a reserved command behind a comment mark': '<!-- @media x;[data-ice-command]{opacity:0}',
  'a doubled slash': 'a{background:url(../..//assets/a.png)}',
  'an address through inherit()': 'a{background:src(inherit(--u))}',
  'an address behind a unicode range': `a{background:u+1url(${OUT})}`,
  'a comment mark there': `a{--a:u+1url(/*)}b{background:url(${OUT})}/**/)}`,
  'an address after a space that CSS knows no more': `a{background:\u2003url(${OUT})}`,
  'a data: SVG in another charset': 'a{background:url("data:image/svg+xml;charset=utf-7,<svg/>")}',
  'a data: SVG whose base64 is escaped': `a{background:url("data:image/svg+xml;base64,${Buffer.from(svg('')).toString('base64')}%41%41")}`,
  'an open url()': `a{background:url(${OUT}`,
  'a bad url()': `a{background:url(../../assets/a.png "x")}`,
  'a vendor image set': `a{background:-webkit-image-set("${OUT}" 1x)}`,
};
test('extension CSS with an outside address is refused, however it is written', () => {
  assert.deepEqual(Object.entries(HOSTILE_CSS).filter(([, src]) => !css(src).length).map(([what]) => what), []);
});

test('what drawings and style sheets need passes', () => {
  for (const [what, src] of Object.entries({
    'gradients, patterns, masks and clips': svg(`<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1" gradientUnits="userSpaceOnUse"><stop offset="0" stop-color="#fff" stop-opacity=".5"/></linearGradient><pattern id="p" width="2" height="2" patternUnits="userSpaceOnUse"><circle r="1"/></pattern><mask id="m"><rect fill="url(#g)"/></mask><clipPath id="c"><path d="M0 0h9v9z"/></clipPath></defs><g mask="url( '#m' )" clip-path="url(#c)" style="fill:url(#p)"><use href="#a"/><use xlink:href="#a"/></g>`, XL),
    'filters': svg('<filter id="f" x="-10%" y="-10%" width="120%" height="120%"><feGaussianBlur in="SourceAlpha" stdDeviation="2" result="b"/><feOffset dx="1" dy="1"/><feMerge><feMergeNode in="b"/><feMergeNode in="SourceGraphic"/></feMerge></filter><rect filter="url(#f)"/>'),
    'animation, both ways': svg('<style>.a{animation:d 3s infinite}@keyframes d{to{transform:translateX(3px)}}@media (prefers-reduced-motion:reduce){.a{animation:none}}</style><rect class="a"><animate attributeName="opacity" values="0;1" dur="2s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1s"/></rect>'),
    'CDATA and a comment beside the rules': svg('<!-- a drawing --><style><![CDATA[ .a > .b { fill: red } ]]></style>'),
    'text': svg('<title>A &amp; B</title><desc>It&#8217;s a drawing</desc><text x="1" y="2" font-family="\'My Font\', serif" text-anchor="middle">a<tspan dx="1">b</tspan></text>', 'role="img" aria-label="A"'),
    'a declaration and line ends of Windows': `\ufeff<?xml version="1.0" encoding="UTF-8" standalone="no"?>${CR}${LF}${svg('<rect/>')}${CR}${LF}`,
  })) assert.deepEqual(svgProblems(src), [], what);
  for (const src of ['a{background:url( ../../assets/a.png )}', "a{background:image-set(url('../../assets/a.png') 1x, \"../../assets/a.png\" 2x)}", 'a{color:var(--x);background:linear-gradient(red,blue)}', 'a{content:"https://evil.invalid"}', `a{background:url("data:image/svg+xml,${encodeURIComponent(svg('<rect/>'))}")}`,
    `a{background:url(data:image/svg+xml;base64,${Buffer.from(svg('<rect/>')).toString('base64')})}`, `a::before{content:"\\201c"}${CR}${LF}.b\\:c{color:red}`]) assert.deepEqual(css(src), [], src);
});

test('every SVG in the packs and good samples passes', () => {
  const svgs = (dir: string) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map(String).filter((f) => f.endsWith('.svg') && !/hostile/.test(f)).map((f) => path.join(ROOT, dir, f));
  const all = [...svgs('packs'), ...svgs('spec/samples')];
  assert.ok(all.length > 40);
  for (const f of all) assert.deepEqual(svgProblems(fs.readFileSync(f, 'utf8')), [], f);
});
