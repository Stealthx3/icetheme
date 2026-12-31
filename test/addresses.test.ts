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
import { readXml } from '../src/check/xml.ts';
import { check } from '../src/check/index.ts';
import { loadModel } from '../src/model.ts';
import { declinedFiles } from '../src/sanitize.ts';
import { directorySource, memorySource } from '../src/source.ts';
import { ROOT } from '../src/spec.ts';

const PACK = ['assets/a.png', 'assets/f.woff2'];
const css = (src: string, mode: 'strict' | 'extended' = 'strict') => cssProblems(src, 'extensions/web/pack.css', mode, (p) => PACK.includes(p), ['assets/f.woff2'], { id: 'glacier', taken: new Set() }).map((p) => p.message);
const OUT = 'https://evil.invalid/x', LF = '\n', CR = '\r', FF = '\f', NS = 'xmlns="http://www.w3.org/2000/svg"', XL = 'xmlns:xlink="http://www.w3.org/1999/xlink"';
const DATA = 'data:image/svg+xml,%3Csvg%20xmlns=%22http://www.w3.org/2000/svg%22%3E';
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
  // browsers don't follow CSS Syntax Level 3 to the letter (review of icetheme#36)
  'a unicode range that browsers read as a name': svg(`<rect style="fill:u+aurl(#b/*)'*/);stroke:url(${OUT}#a);--y:'"/>`),
  'a character that browsers count to a name': svg(`<rect style="fill:\u00d7url(#b/*)'*/);stroke:url(${OUT}#a);--y:'"/>`),
  'the same without a comment mark': svg('<rect style="fill:\u00d7url(#b)"/>'),
  'a comment mark in an address without quotes': svg('<rect fill="url(#b/*c)"/>'),
  'a line end written as a reference beside a real one': svg(`<rect style="--x:\\&#10;url(#a/*)&quot;*/&quot;\\${LF}url(#b/*)'*/);fill:url(${OUT}#a);--y:'"/>`),
  'a reference that HTML reads as another character': svg('<text x="1">&#131;</text>'),
  'the prefix svg for something else': svg('', 'xmlns:svg="http://www.w3.org/1999/xhtml"'),
  'an element under the prefix svg': svg('<svg:rect/>', 'xmlns:svg="http://www.w3.org/2000/svg"'),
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
  'a unicode range that browsers read as a name': `a{--x:u+aurl(${DATA}/*%3C/svg%3E)"*/);background:url(${OUT});--y:"}`,
  'a character that browsers count to a name': `a{--x:\u00d7url(${DATA}/*%3C/svg%3E)"*/);background:url(${OUT});--y:"}`,
  'the same characters where they do no harm': 'a{--x:\u00d7}',
  'a unicode range that runs on': 'a{--x:u+a\\62(x)}',
  'a CR that a browser drops from an address': `a{background:url("data:image/svg+xml,<svg ${NS.replaceAll('"', "'")}><!-- -\\d -><script>x()</script>--></svg>")}`,
  'a byte-order mark before @font-face': '\ufeff@font-face{font-family:x;src:local(Arial)}',
  'a block that closes what stands around the sheet': 'a{color:red}}b{color:red}',
  'a block never closed': 'a{color:red',
  'a bracket never closed': 'a{color:rgb(1,2,3}',
  'a bracket that closes nothing': 'a{color:red)}',
  'a string never closed': 'a{color:red}b{content:"x',
  'a comment never closed': 'a{color:red}/* x',
  'an address never closed': 'a{background:url(../../assets/a.png',
  'a backslash at the end': 'a{color:red}\\',
  'the end of an HTML style element': 'a{content:"</STYLE><script src=x>"}',
  // a function that isn't on the list of harmless ones may take an address (second review of icetheme#36)
  'a function of older Firefox': `a{background-image:-moz-image-rect("${OUT}",0,9,9,0)}`,
  'the same with the address in a property': `a{--u:"${OUT}";background-image:-moz-image-rect(var(--u),0,9,9,0)}`,
  'the same inside a harmless function': `a{--x:calc(-moz-image-rect("${OUT}",0,9,9,0))}`,
  'a filter of a picture': `a{background:filter("${OUT}",blur(0))}`,
  'a function nobody knows': `a{background:some-new-image("${OUT}")}`,
  'the same with brackets': `a{background:some-new-image(("${OUT}"))}`,
  'a harmless function inside one that takes addresses': `a{--u:"${OUT}";background:image-set(calc(var(--u)) 1x)}`,
  'a pack file and more than a name after it': 'a{background:url(../../assets/a.png#x/../../y)}',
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
    "Inkscape's plain export": svg('<g color-rendering="auto" enable-background="new" focusable="false"/>', 'xmlns:svg="http://www.w3.org/2000/svg" version="1.1" baseProfile="full"'),
    'a selector of many classes, as Illustrator writes it': svg(`<style>${Array.from({ length: 90 }, (_, i) => `.cls-${i}`).join(',')}{fill:red}</style>`),
    'a declaration and line ends of Windows': `\ufeff<?xml version="1.0" encoding="UTF-8" standalone="no"?>${CR}${LF}${svg('<rect/>')}${CR}${LF}`,
  })) assert.deepEqual(svgProblems(src), [], what);
  for (const src of ['a{background:image-set("../../assets/a.png" type("image/png"), url(../../assets/a.png) type("image/avif") 2x)}', `a{background:url("data:image/svg+xml;utf8,${svg('<rect/>').replaceAll('"', "'")}")}`, 'a{background:url(../../assets/a.png#play)}', '\ufeffa{color:red}', '@font-face{font-family:x;src:url(../../assets/f.woff2);unicode-range:U+0000-00FF,U+4??,u+131}', 'a{content:"\u00d7 \u201c"}/* \u2014 */', '.caf\u00e9{color:red}', 'a{background:url( ../../assets/a.png )}', "a{background:image-set(url('../../assets/a.png') 1x, \"../../assets/a.png\" 2x)}", 'a{color:var(--x);background:linear-gradient(red,blue)}', 'a{content:"https://evil.invalid"}', `a{background:url("data:image/svg+xml,${encodeURIComponent(svg('<rect/>'))}")}`,
    `a{background:url(data:image/svg+xml;base64,${Buffer.from(svg('<rect/>')).toString('base64')})}`, `a::before{content:"\\201c"}${CR}${LF}.b\\:c{color:red}`]) assert.deepEqual(css(src), [], src);
});

test('a string in a function that takes no address is no address', () => {
  for (const src of ['a{content:counter(x,"a") counters(x,". ") attr(data-x,"none")}', 'a{list-style:symbols(cyclic "*" "+")}', 'a{clip-path:path("M0 0h9v9z");offset-path:PATH("M0 0h9")}', '@font-face{font-family:x;src:url(../../assets/f.woff2) format("woff2") tech(variations)}', 'a:lang("en"):not([data-x="y"]):is(.b,[title="c"]){color:red}', '@supports selector(:is([a="b"])){a{color:red}}', '@container style(--x:"y"){a{color:red}}', 'a{color:var(--c,"x");width:calc(1px + var(--w));background:linear-gradient(rgb(var(--r)),color-mix(in srgb,var(--a),red));transform:translateX(var(--x));filter:blur(var(--b))}', 'a{background:-webkit-linear-gradient(top,red,blue)}']) assert.deepEqual(css(src), [], src);
});

test('an attribute without a bracket, a backslash or a colon is no CSS to read', () => {
  for (const body of ['<text font-family="O\'Reilly">a</text>', '<text font-family="D\u2019Nealian">a</text>', '<text aria-label="a) b\u00d7c: (\'" id="a(b" class="b:c">a</text>', '<rect><animate attributeName="fill" values="O\'Reilly;url(#a)"/></rect>']) assert.deepEqual(svgProblems(svg(body)), [], body);
  assert.ok(svgProblems(svg('<text font-family="O\'Reilly:">a</text>')).length);
});

test('a refusal says what to write instead', () => {
  const inline = (body: string) => css(`a{background:url("data:image/svg+xml;utf8,${svg(body).replaceAll('"', "'")}")}`).join('; ');
  assert.match(inline('<style>a{fill:red}</style>'), /%3C\/style/);
  assert.match(inline("<stop offset='50%'/>"), /%25/);
});

test('every SVG in the packs and good samples passes', () => {
  const svgs = (dir: string) => fs.readdirSync(path.join(ROOT, dir), { recursive: true }).map(String).filter((f) => f.endsWith('.svg') && !/hostile/.test(f)).map((f) => path.join(ROOT, dir, f));
  const all = [...svgs('packs'), ...svgs('spec/samples')];
  assert.ok(all.length > 40);
  for (const f of all) assert.deepEqual(svgProblems(fs.readFileSync(f, 'utf8')), [], f);
});

test('an attribute is read as XML has it and as HTML has it', () => {
  const [{ attributes }] = readXml(`<a b="x&#10;${LF}\t&#9;y" c="z"/>`, [], 9);
  assert.deepEqual(attributes, [['b', `x${LF}  \ty`, `x${LF}${LF}\t\ty`], ['c', 'z', 'z']], 'XML makes spaces of the line end and the tab, but not of the references');
  for (const n of [128, 131, 159]) assert.throws(() => readXml(`<a b="&#${n};"/>`, [], 9), /which HTML reads as another character/);
  assert.equal(readXml('<a b="&#160;"/>', [], 9)[0].attributes[0][1], '\u00a0');
});

test('a picture is what its type says, and a file that is no UTF-8 is declined by the checker too', () => {
  const doc = (media: string) => ({ pack: { id: 'glacier' }, slots: { 'app.icerom.a': { path: 'a', media } } }), bytes = (...b: (number | string)[]) => Buffer.concat(b.map((x) => (typeof x === 'string' ? Buffer.from(x, 'latin1') : Buffer.from([x]))));
  const declined = (media: string, data: Buffer) => declinedFiles(doc(media), () => data, 'untrusted').map((f) => f.rule);
  const pictures = { 'image/png': bytes(0x89, 'PNG\r\n', 0x1a, '\n'), 'image/jpeg': bytes(0xff, 0xd8, 0xff, 0xe0), 'image/webp': bytes('RIFF', 1, 0, 0, 0, 'WEBP') };
  for (const media of Object.keys(pictures)) for (const [kind, data] of Object.entries({ ...pictures, svg: Buffer.from(svg('<rect/>')), nothing: Buffer.alloc(0) })) assert.deepEqual(declined(media, data), kind === media ? [] : ['schema'], `${kind} as ${media}`);
  assert.deepEqual(declined('image/svg+xml', pictures['image/png']), ['sanitize-svg']);

  // a picture that moves by itself flashes as often as it likes (R7)
  const chunk = (name: string, data: Buffer) => { const n = Buffer.alloc(4); n.writeUInt32BE(data.length); return Buffer.concat([n, Buffer.from(name), data, Buffer.alloc(4)]); }, png = (...names: string[]) => Buffer.concat([pictures['image/png'], ...names.map((n) => chunk(n, Buffer.alloc(13)))]);
  assert.deepEqual(declined('image/png', png('IHDR', 'gAMA', 'acTL', 'IDAT')), ['schema']);
  assert.deepEqual(declined('image/png', png('IHDR', 'IDAT', 'acTL')), [], 'after the picture it means nothing');
  assert.deepEqual(declined('image/png', Buffer.concat([pictures['image/png'], chunk('IHDR', Buffer.alloc(13)), chunk('tEXt', Buffer.from('xx acTL')), chunk('IDAT', Buffer.alloc(9))])), [], 'nor inside a text');
  const riff = (name: string, ...data: number[]) => Buffer.concat([Buffer.from(name), Buffer.from([data.length, 0, 0, 0]), Buffer.from(data), Buffer.alloc(data.length % 2)]), webp = (...parts: Buffer[]) => Buffer.concat([pictures['image/webp'], ...parts]);
  assert.deepEqual(declined('image/webp', webp(riff('VP8X', 2, 0, 0, 0))), ['schema'], 'the flag');
  assert.deepEqual(declined('image/webp', webp(riff('VP8X', 0x3c, 0, 0, 0), riff('ICCP', 1, 2, 3), riff('ANIM', 0))), ['schema'], 'a chunk after one of an odd length');
  assert.deepEqual(declined('image/webp', webp(riff('VP8X', 0x3c, 0, 0, 0), riff('VP8L', ...Buffer.from('ANIMANMF')))), [], 'every other flag, and the letters inside the picture');
  // without `media` a file is what its name says
  const unnamed = (path: string, data: Buffer) => declinedFiles({ pack: { id: 'glacier' }, slots: { 'app.icerom.a': { path } } }, () => data, 'untrusted').map((f) => f.rule);
  assert.deepEqual([unnamed('a.svg', Buffer.from(svg('<script/>'))), unnamed('a.png', png('acTL')), unnamed('a.svg', Buffer.from(svg('<rect/>'))), unnamed('a.txt', Buffer.alloc(0))], [['sanitize-svg'], ['schema'], [], []]);
  // and extension CSS shows only files that were checked as pictures
  for (const [name, ok] of Object.entries({ 'x.gif': false, 'x.avif': false, 'x.txt': false, x: false, 'x.png': true, 'x.svg': true })) assert.equal(cssProblems(`a{background:url(${name})}`, 'a.css', 'strict', () => true, [], { id: 'glacier', taken: new Set() }).length, ok ? 0 : 1, name);

  const files = (more: Record<string, Buffer>) => { const s = directorySource(path.join(ROOT, 'spec/samples/minimal')); return { ...Object.fromEntries(s.files.map((f) => [f.rel, s.read(f.rel)])), ...more }; };
  const rules = (more: Record<string, Buffer>) => check(loadModel(memorySource(files(more))), { state: 'draft', trust: 'untrusted', audio: false }).filter((f) => f.severity === 'error').map((f) => f.rule);
  assert.deepEqual(rules({}), []);
  assert.deepEqual(rules({ 'assets/x.svg': Buffer.concat([Buffer.from(svg('<rect id="')), bytes(0xe9), Buffer.from('"/>')]) }), ['sanitize-svg']);
  const theme = JSON.parse(files({})['theme.json'].toString());
  assert.deepEqual(rules({ 'extensions/web/a.css': bytes('a{content:"', 0xe9, '"}'), 'theme.json': Buffer.from(JSON.stringify({ ...theme, extensions: { web: ['extensions/web/a.css'] } })) }), ['sanitize-css']);
  assert.deepEqual(rules({ 'assets/x.png': Buffer.from(svg('<rect/>')), 'theme.json': Buffer.from(JSON.stringify({ ...theme, slots: { 'cover.missing': ['assets/x.png'] } })) }), ['schema']);
});
