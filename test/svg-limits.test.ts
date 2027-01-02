// SPDX-License-Identifier: MIT
// What an SVG may ask of the person who sees it and of the renderer (policy `motion.maxFlashesPerSecond` and
// `svg.maxDrawn`). The expected results follow from CSS Animations, SMIL and WCAG 2.3.1, worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { lookAt, movesIn, svgProblems, type Drawings } from '../src/check/svg.ts';
import { declinedFiles, sortFiles, type SortedFiles } from '../src/sanitize.ts';
import type { Trust } from '../src/spec.ts';
import { sortCss } from '../src/check/css.ts';
import { drawnElements } from '../src/check/svg-limits.ts';
import { readXml } from '../src/check/xml.ts';
import { growsLinearly, parses } from './helpers.ts';

const svg = (inner: string) => `<svg xmlns="http://www.w3.org/2000/svg">${inner}</svg>`;
const BLINK = '@keyframes b{50%{opacity:0}}';
const css = (rules: string, frames = BLINK) => svg(`<style>${frames}${rules}</style><rect class="a"/>`);
const smil = (...animations: string[]) => svg(`<rect id="r">${animations.join('')}</rect>`);
const says = (src: string) => svgProblems(src).join('; ');
/** One quick blink in every .4 s. */
const blip = (n: number, more: string) => `<animate attributeName="${['opacity', 'visibility', 'x', 'y', 'width', 'height', 'fill-opacity'][n]}" calcMode="discrete" values="1;0${';1'.repeat(12)}" dur=".4s" ${more}/>`;
const nest = (n: number, one: (i: number, inner: string) => string, inner = '<rect/>'): string => (n ? one(n - 1, nest(n - 1, one, inner)) : inner);
const FAST = /^an animation that can flash (?:\d+|12 or more) times a second, more than 3$/, UNKNOWN = /^an animation whose speed can't be worked out: /;

test('a drawing that can flash more than three times a second is refused', () => {
  for (const [what, src] of Object.entries({
    'the shorthand': css('.a{animation:b .2s infinite}'),
    'in milliseconds, capitals and escapes': css('.a{ANIMATION:200MS \\62  INFINITE}'),
    'a comment inside': css('.a{animation/**/:/**/b .2s infinite}'),
    'the prefixed property': css('.a{-webkit-animation:b .2s infinite}'),
    'four times a second exactly': css('.a{animation:b .25s infinite}'),
    'a style attribute': svg(`<style>${BLINK}</style><rect style="animation:b .2s infinite"/>`),
    'longhands in one rule': css('.a{animation-name:b;animation-duration:.2s;animation-iteration-count:infinite}'),
    'the time from another rule': css('.a{animation:b 5s infinite}rect{animation-duration:.2s}'),
    'the name from another rule': css('.a{animation:.2s infinite}rect{animation-name:b}'),
    'the count from another rule': css('.a{animation:b .2s}rect{animation-iteration-count:20}'),
    'often enough, not for ever': css('.a{animation:b .1s 5}'),
    'many keyframes in a slow cycle': css('.a{animation:c 1s 1}', `@keyframes c{${[10, 30, 50, 70, 90].map((p) => `${p}%{opacity:0}${p + 5}%{opacity:1}`).join('')}}`),
    'bunched at the end, and back again': css('.a{animation:c 10s infinite alternate}', '@keyframes c{0%,97%{opacity:1}98%{opacity:0}98.7%{opacity:1}99.4%{opacity:0}to{opacity:1}}'),
    'a jump at each repeat': css('.a{animation:c .13s infinite}', '@keyframes c{from{opacity:1}to{opacity:0}}'),
    'the worse of two definitions': css('.a{animation:b 1s infinite}', `${BLINK}@media (min-width:1px){@keyframes b{10%,30%,50%,70%{opacity:0}20%,40%,60%,80%{opacity:1}}}`),
    'a curve that overshoots': css('.a{animation:b .5s cubic-bezier(.5,-9,.5,9) infinite}'),
    'two animations on one element': css('.a{animation:b .5s infinite,c .5s .25s infinite}', `${BLINK}@keyframes c{50%{fill:red}}`),
    'the same keyframes again and again, each later': css(`.a{animation:${[0, 0.2, 0.4, 0.6, 0.8].map((d) => `b .1s ${d}s`).join()}}`),
    'a negative delay before the duration': css('.a{animation:-.1s b .1s infinite}'),
    'a prefix nobody uses any more': css('.a{-khtml-animation:b .1s infinite}'),
    'a colour': css('.a{animation:c .2s infinite}', '@keyframes c{50%{fill:#fff}}'),
    'a name that only HTML reads as the one of the keyframes': svg(`<style>${BLINK}</style><rect style='animation:"b\\\n" .2s infinite'/>`),
    'an <animate>': smil('<animate attributeName="opacity" values="0;1;0" dur=".2s" repeatCount="indefinite"/>'),
    'from and to': smil('<animate attributeName="opacity" from="0" to="1" dur="0:00:00.12" repeatCount="indefinite"/>'),
    'repeatDur': smil('<animate attributeName="opacity" values="0;1;0" dur="200ms" repeatDur="1min"/>'),
    'many values': smil(`<animate attributeName="fill" values="${'red;blue;'.repeat(10)}" dur="1"/>`),
    'keyTimes that bunch them': smil('<animate attributeName="opacity" values="0;1;0;1;0;1;0;1;0" keyTimes="0;.01;.02;.03;.04;.05;.06;.07;1" dur="9s"/>'),
    'short ones after each other': smil(...Array.from({ length: 5 }, (_, i) => `<set attributeName="opacity" to="0" begin="${i / 5}s" dur=".1s"/>`)),
    'the same, from elsewhere': svg(`<rect id="r"/>${Array.from({ length: 5 }, (_, i) => `<set href="#r" attributeName="opacity" to="0" begin="${i / 5}s" dur=".1s"/>`).join('')}`),
    'one that repeats long enough to meet the others': smil(...[0, 1, 2, 3, 4, 5, 6].map((i) => blip(i, `begin="${i * 10 + i * 0.057}s" repeatCount="9999"`))),
    'steps whose times depend on what the attribute takes': smil(...Array.from({ length: 8 }, (_, i) => `<animate attributeName="x" additive="sum" calcMode="discrete" values="0;${i % 2 ? -99 : 99}" dur="${4 + 2 * i}s" begin="${58 - 0.95 * i}s"/>`)),
    'CSS and SMIL on one element': css('.a{animation:b .3334s steps(1) infinite}').replace('<rect class="a"/>', '<rect class="a"><animate attributeName="visibility" values="visible;hidden;visible" dur=".3334s" repeatCount="indefinite"/></rect>'),
    'groups in groups': svg(nest(7, (i, x) => `<g>${blip(0, `begin="${i * 0.0571}s" repeatCount="indefinite"`)}${x}</g>`)),
    'groups in groups, in CSS': css('.a{animation:b .5s infinite}.g{animation:b .5s .25s infinite}').replace('<rect class="a"/>', '<g class="g"><g><rect class="a"/></g></g>'),
    'groups in groups by way of <use>': svg(`<style>${BLINK}g{animation:b .5s infinite}</style><g id="x"><rect/></g><g><use href="#x"/></g>`),
    'a shape and its mask': svg(`<style>${BLINK}.a{animation:b .5s infinite}</style><mask id="m"><rect class="a"/></mask><rect class="a" mask="url(#m)"/>`),
    'a shape and its gradient': svg(`<style>${BLINK}.a{animation:b .5s infinite}</style><linearGradient id="m"><stop class="a"/></linearGradient><rect class="a" fill="url(#m)"/>`),
    'the parts of one filter': svg(`<style>${BLINK}.a{animation:b .5s infinite}</style><filter id="m"><feFlood class="a"/><feFlood class="a"/></filter><rect filter="url(#m)"/>`),
    'a colour that goes round and round': css('.a{animation:c 5s linear infinite}', '@keyframes c{to{filter:hue-rotate(36000deg)}}'),
    'the same in other units': css('.a{animation:c 5s linear infinite}', '@keyframes c{to{transform:rotateY(100turn)}}'),
    'the same backwards, from where the element stands': css('.a{filter:hue-rotate(99turn);animation:c 5s linear infinite}', '@keyframes c{to{filter:none}}'),
    'the same from an attribute': css('.a{animation:c 5s linear infinite}', '@keyframes c{to{transform:none}}').replace('class="a"', 'class="a" transform="rotate(36000)"'),
    'the same from a variable': css('.a{--f:hue-rotate(99turn);animation:c 5s linear infinite}', '@keyframes c{to{filter:var(--f)}}'),
    'a small angle with a curve that overshoots by far': css('.a{animation:c 5s cubic-bezier(.5,9999,.5,1) infinite}', '@keyframes c{to{transform:rotate(9deg)}}'),
    'a turn in space, which is edge-on twice': css('.a{animation:c 1s linear infinite alternate}', '@keyframes c{from{transform:rotateY(0deg)}to{transform:rotateY(1080deg)}}'),
    'the same with rotate3d()': css('.a{animation:c 1s linear infinite alternate}', '@keyframes c{from{transform:rotate3d(1,1,0,0deg)}to{transform:rotate3d(1,1,0,1080deg)}}'),
    'the same with `rotate` and an axis': css('.a{animation:c 1s linear infinite alternate}', '@keyframes c{from{rotate:y 0deg}to{rotate:0 1 0 1080deg}}'),
    'one long cycle': css('.a{animation:c 40s}', `@keyframes c{${Array.from({ length: 100 }, (_, i) => `${i}%{opacity:0}${i}.1%{opacity:1}${i}.2%{opacity:0}${i}.3%{opacity:1}`).join('')}}`),
    'a skew': css('.a{animation:c 5s linear infinite}', '@keyframes c{to{transform:skewX(9000deg)}}'),
    'seven half turns a second and the jump back': css('.a{animation:c 1s linear infinite}', '@keyframes c{to{transform:rotate(1260deg)}}'),
    'one that may end sooner, at a time nobody counts': smil(...[0, 1, 2, 3, 4].map((i) => blip(i, `begin="${i * 3}s" ${['end="9s"', 'min="1s"', 'max="9s"', 'repeatDur="9s"', 'end="9s"'][i]}`).replace(/values="[^"]*"/, 'values="1;0;1"'))),
    '<animateTransform> with many turns': smil('<animateTransform attributeName="transform" type="rotate" from="0" to="36000" dur="5s" repeatCount="indefinite"/>'),
    'the same with `by`': smil('<animateTransform attributeName="transform" type="rotate" from="36000" by="36000" dur="5s" repeatCount="indefinite"/>'),
    'a light that circles': svg('<filter id="f"><feDiffuseLighting><feDistantLight><animate attributeName="azimuth" from="0" to="36000" dur="5s"/></feDistantLight></feDiffuseLighting></filter>'),
    'a transform': smil('<animateTransform attributeName="transform" type="scale" values="0;1;0" dur=".2s" repeatCount="indefinite"/>'),
  })) assert.match(says(src), FAST, what);
});

test('a speed that nobody can work out is refused', () => {
  for (const [what, src] of Object.entries({
    'var()': css('.a{--t:.1s;animation:b var(--t) infinite}'),
    'calc()': css('.a{animation:b calc(1s / 9) infinite}'),
    'an escape in the unit': css('.a{animation:b .1\\73  infinite}'),
    'a timeline': css('.a{animation:b;animation-timeline:scroll()}'),
    'a timeline with a name': css('.a{animation:b 3s;animation-timeline:--t}'),
    'a begin list': smil('<set attributeName="opacity" to="0" begin="0s;.2s;.4s;.6s" dur=".1s"/>'),
    'a begin that waits for another': smil('<set id="s" attributeName="opacity" to="0" begin="0;s.end+.1s" dur=".1s"/>'),
    'a dur that is no time': smil('<animate attributeName="opacity" values="0;1" dur="1e-1s" repeatCount="indefinite"/>'),
    'paced values': smil('<animate attributeName="x" values="0;9;0;900" calcMode="paced" dur="5s"/>'),
    'an angle behind calc()': css('.a{animation:c 5s infinite}', '@keyframes c{to{filter:hue-rotate(calc(99 * 1turn))}}'),
    'an angle behind var()': css('.a{--n:99turn;animation:c 5s infinite}', '@keyframes c{to{transform:rotate(var(--n))}}'),
    'an angle from maths alone': css('.a{animation:c 5s infinite}', '@keyframes c{to{rotate:calc(atan(1) * 999)}}'),
    'an angle with an escape in its unit': css('.a{animation:c 5s infinite}', '@keyframes c{to{rotate:99\\74urn}}'),
    'more angles in keyframes than anyone counts': css('.a{animation:c 9s}', `@keyframes c{${Array.from({ length: 101 }, (_, i) => `${i / 2}%`).join()}{${Array.from({ length: 100 }, (_, i) => `--x${i}:1`).join(';')}}}`),
    'keyTimes that match nothing': smil('<animate attributeName="x" values="0;9;0" keyTimes="0;1" dur="5s"/>'),
  })) assert.match(says(src), UNKNOWN, what);
  assert.match(says(smil('<animateMotion path="M0 0h9" dur="1s"/>')), /<animateMotion> not allowed/);
  assert.match(says(svg('<filter id="f"><feTurbulence><animate attributeName="seed" from="0" to="9" dur="5s"/></feTurbulence></filter>')), /^animation that sets seed$/);
});

test('calm animations pass', () => {
  for (const [what, src] of Object.entries({
    'three times a second': css('.a{animation:b .3334s infinite}'),
    'the fastest of our own pictures': css('.a{animation:b .4s steps(2) infinite}'),
    'one quick fade': css('.a{animation:c .1s}', '@keyframes c{from{opacity:0}}'),
    'keyframes nobody uses': css('.a{fill:red}'),
    'a delay shorter than the duration': css('.a{animation:b 5s .1s infinite}'),
    'a long drift with a delay': css('.a{animation:b 24s ease-in-out -.47s infinite alternate-reverse both}'),
    'a hold and a jump': css('.a{animation:c 8s linear infinite}', '@keyframes c{0%{transform:none}40%,to{transform:translate(9px)}}'),
    'a curve that overshoots slowly': css('.a{animation:b 2s cubic-bezier(.3,1.6,.6,1) infinite}'),
    'reduced motion': css('.a{animation:b 2s infinite}@media (prefers-reduced-motion:reduce){.a{animation:none}}'),
    'turning': smil('<animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="1s" repeatCount="indefinite"/>'),
    'eight in a row, a second apart': smil(...Array.from({ length: 8 }, (_, i) => `<set attributeName="opacity" to="0" begin="${i}s" dur=".5s"/>`)),
    'as many as may be: seven swings in a second': smil('<animate attributeName="opacity" values="0;1;0;1;0;1" dur=".9s"/>'),
    'a quick fade there and back': smil('<animate attributeName="opacity" values="0;1;0" dur=".4s"/>'),
    'a turn in keyframes': css('.a{animation:c 1s linear infinite}', '@keyframes c{0%{transform:rotate(0)}25%{transform:rotate(90deg)}50%{transform:rotate(180deg)}75%{transform:rotate(270deg)}to{transform:rotate(360deg)}}'),
    'half a turn in space each second': css('.a{animation:c 1s linear infinite alternate}', '@keyframes c{to{transform:rotateY(180deg)}}'),
    'as many angles in keyframes as anyone counts': css('.a{animation:c 9s}', `@keyframes c{${Array.from({ length: 100 }, (_, i) => `${i / 2}%`).join()}{${Array.from({ length: 100 }, (_, i) => `--x${i}:1`).join(';')}}}`),
    'maths and variables around an angle that stands still': svg('<style>.a{--t:9turn;transform:rotate(var(--t));filter:hue-rotate(calc(1turn / 7))}</style><rect class="a" filter="hue-rotate(calc(1turn / 7))"/>'),
    '`!important`, which makes no axis': css('.a{animation:c 1s linear infinite}', '@keyframes c{from{opacity:1}to{rotate:0deg}}.b{rotate:900deg!important}'),
    'a turn, with the old spelling too': css('.a{animation:c .8s linear infinite}', '@keyframes c{to{-webkit-transform:rotate(1turn);transform:rotate(1turn)}}'),
    'angles that are no turning': css('.a{animation:c 5s infinite;background:conic-gradient(red 90deg,blue 180deg 270deg,red 360deg,blue 9turn);color:hsl(9turn 1% 1%);left:calc(9px * cos(9turn))}', '@keyframes c{to{color:hsl(9turn 1% 1%)}}'),
    'four slow ones inside each other': css('g{animation:b 4s infinite}').replace('<rect class="a"/>', nest(4, (_, x) => `<g>${x}</g>`)),
    'neighbours, which are not counted together': css('rect{animation:b .5s infinite}').replace('<rect class="a"/>', '<rect/>'.repeat(9)),
    'one of several rules wins': css('.a{animation:b .5s infinite}rect{animation:c .5s infinite}.a:hover{animation:b .4s infinite}', `${BLINK}@keyframes c{50%{fill:red}}`),
    'gradients that lead back to each other': svg('<linearGradient id="g" href="#h"/><linearGradient id="h" href="#g"/><rect fill="url(#g)"/>'),
    'one that a script or a link starts': smil('<set attributeName="opacity" to="0" begin="indefinite" dur=".1s"/>'),
  })) assert.equal(says(src), '', what);
});

const drawn = (src: string) => drawnElements(readXml(src, ['style'], 256));
/** Ten steps, each drawing the one before ten times: 10 to the 10th elements in a small file. */
const steps = (def: (id: string, inner: string) => string, use: (id: string) => string, rules = '') => svg(`${rules}<defs>${def('s0', '<rect/>')}${Array.from({ length: 10 }, (_, i) => def(`s${i + 1}`, use(`s${i}`).repeat(10))).join('')}</defs>${use('s10')}`);

test('a reference that multiplies is counted, whichever way it is written', () => {
  let n = 0;
  for (const [what, src] of Object.entries({
    'use': steps((id, x) => `<g id="${id}">${x}</g>`, (id) => `<use href="#${id}"/>`),
    'use with a percent sign': steps((id, x) => `<g id="${id}">${x}</g>`, (id) => `<use href="#%73${id.slice(1)}"/>`),
    'masks': steps((id, x) => `<mask id="${id}">${x}</mask>`, (id) => `<rect mask="url(#${id})"/>`),
    'patterns': steps((id, x) => `<pattern id="${id}">${x}</pattern>`, (id) => `<rect fill="url('#${id}')"/>`),
    'clips in a style attribute': steps((id, x) => `<clipPath id="${id}">${x}</clipPath>`, (id) => `<rect style="clip-path:url(#${id})"/>`),
    'markers': steps((id, x) => `<marker id="${id}">${x}</marker>`, (id) => `<path d="M0 0h1" marker-mid="url(#${id})"/>`),
    'a style sheet': steps((id, x) => `<mask id="${id}">${x}</mask>`, (id) => `<rect class="${id}"/>`, `<style>${Array.from({ length: 11 }, (_, i) => `.s${i}{mask:url(#s${i})}`).join('')}</style>`),
    'a fill that ten inherit': steps((id, x) => `<pattern id="${id}">${x}</pattern>`, (id) => `<g fill="url(#${id})">${'<rect/>'}</g>`),
    'a pattern that takes another\'s content': steps((id, x) => `<pattern id="${id}x">${x}</pattern><pattern id="${id}" href="#${id}x"/>`, (id) => `<rect fill="url(#${id})"/>`),
    'a fill that <set> gives a group': steps((id, x) => `<pattern id="${id}">${x}</pattern>`, (id) => `<g><set attributeName="fill" to="url(#${id})"/><rect/></g>`),
    'a mask from values, for a target elsewhere': steps((id, x) => `<mask id="${id}">${x}</mask>`, (id) => `<rect class="${id}"/>`, '<style>.s10{x:0}</style>').replace(/<rect class="(s\d+)"\/>/g, (_, id) => `<g id="g${id}${n++}"/><animate href="#g${id}${n - 1}" attributeName="mask" values="none;url(#${id})" dur="9s"/>`),
    'a mask that keyframes set': steps((id, x) => `<mask id="${id}">${x}</mask>`, (id) => `<rect class="${id}"/>`, `<style>${Array.from({ length: 11 }, (_, i) => `@keyframes k${i}{to{mask:url(#s${i})}}.s${i}{animation:k${i} 9s}`).join('')}</style>`),
    'a no-break space at the end of a name': steps((id, x) => `<g id="${id}\u00a0">${x}</g>`, (id) => `<use href="#${id}\u00a0"/>`),
    'a percent sign that starts nothing beside one that does': steps((id, x) => `<g id="${id}%zzs">${x}</g>`, (id) => `<use href="#${id}%zz%73"/>`),
    'a percent sign for a byte that is no UTF-8': steps((id, x) => `<g id="${id}\ufffds">${x}</g>`, (id) => `<use href="#${id}%ff%73"/>`),
    'a class after a carriage return': steps((id, x) => `<mask id="${id}">${x}</mask>`, (id) => `<rect class="x&#13;${id}"/>`, `<style>${Array.from({ length: 11 }, (_, i) => `.s${i}{mask:url(#s${i})}`).join('')}</style>`),
    'a marker at each point': steps((id, x) => `<marker id="${id}">${x.slice(0, x.length / 10)}</marker>`, (id) => `<path d="M0 0${'h1'.repeat(10)}" marker-mid="url(#${id})"/>`),
    'the points from a style sheet': steps((id, x) => `<marker id="${id}">${x.slice(0, x.length / 10)}</marker>`, (id) => `<path style="d:path('M0 0${'h1'.repeat(10)}');marker:url(#${id})"/>`),
    'a marker that takes the pattern of its line': steps((id, x) => `<pattern id="${id}">${x.slice(0, x.length / 10)}</pattern>`, (id) => `<path d="M0 0h1" fill="url(#${id})" marker-end="url(#ten)"/>`, `<marker id="ten">${'<rect fill="context-fill"/>'.repeat(10)}</marker>`),
  })) { assert.match(says(src), /^draws more than 10000 elements once every reference is followed(?:; an animation that can flash (?:5|11) times a second, more than 3)?$/, what); assert.ok(drawn(src) >= 1e10, what); }
  assert.equal(drawn(svg('<pattern id="p"><rect/></pattern><g fill="url(#p)"><rect/><rect/></g>')), 12, 'the pattern (2) for the group and for each of the two inside, the four elements themselves, and the root twice');
});

test('a path in a style sheet stands there as it is, so that its points can be counted', () => {
  for (const d of ['var(--d)', 'inherit', 'path(var(--d))', 'path("M0 0")var(--d)', 'shape(from 0 0,line to 9px 9px)', 'some-new-path(9)']) for (const src of [svg(`<style>.a{--d:path("M0 0h9");d:${d}}</style><path class="a"/>`), svg(`<path style='--d:path("M0 0h9");D:${d}'/>`), svg(`<style>@keyframes k{to{d:${d}}}</style><path/>`)]) assert.match(says(src), /^a path in CSS whose points can't be counted: write it as `path\("…"\)`$/, src);
  for (const d of ['none', 'path("M0 0h9")', 'path(evenodd, "M0 0h9")!important']) assert.equal(says(svg(`<style>.a{d:${d}}</style><path class="a"/>`)), '', d);
});

test('a transition stands in no SVG, since each change of the size of a picture can start it, also where nothing may move', () => {
  for (const one of ['transition:width 9s', 'TRANSITION:all 1s', 'tr\\61nsition-duration:9s', '-webkit-transition:width 9s', '-moz-transition-property:all', 'transition-behavior:allow-discrete']) {
    assert.match(says(svg(`<style>.a{width:50vw;${one}}</style><rect class="a"/>`)), /transition[a-z-]* not allowed/, one);
    assert.match(says(svg(`<rect style="width:50vw;${one}"/>`)), /transition[a-z-]* not allowed/, one);
  }
});

test('a curve that may swing at will stands in no style sheet of an SVG either', () => {
  for (const one of ['animation:b 3s linear(0,1,0,1)', '--e:linear(0,1,0,1)', 'x:0}@keyframes b{50%{animation-timing-function:linear(0,1,0,1)}']) assert.match(says(css(`.a{${one}}`)), /linear\(\) not allowed/, one);
});

test('what goes round without an angle is on no list', () => {
  for (const one of ['offset-distance:36000%', 'offset:circle(9px) 9%', 'OFFSET-DISTANCE:var(--x)']) for (const said of [says(css(`.a{${one}}`)), says(css('.a{fill:red}', `@keyframes c{to{${one}}}`))]) assert.match(said, /^property offset(?:-distance)? not allowed$/, one);
  assert.equal(says(css('.a{offset-path:circle(9px);offset-rotate:auto}', '')), '');
});

test('each reading of an id counts', () => {
  const src = (id: string) => svg(`<g id="${id}">${'<rect/>'.repeat(200)}</g>${'<use href="#a%0Ab"/>'.repeat(60)}`);
  assert.ok(drawn(src('a\nb')) > 12000, 'HTML keeps the line end, XML makes it a space');
  assert.ok(drawn(src('a&#10;b')) > 12000);
  assert.ok(drawn(src('a b')) < 300);
});

test('a chain that doubles thirty times costs no more than its thirty steps', () => {
  const chain = (n: number, style = false) => svg(`${style ? `<style>${Array.from({ length: n }, (_, i) => `.c${i}{mask:url(#c${i})}`).join('')}</style>` : ''}<mask id="c0"><rect/></mask>${Array.from({ length: n }, (_, i) => `<mask id="c${i + 1}">${(style ? `<rect class="c${i}"/>` : `<use href="#c${i}"/>`).repeat(2)}</mask>`).join('')}`);
  for (const style of [false, true]) {
    const before = performance.now();
    assert.ok(drawn(chain(30, style)) > 2 ** 30);
    assert.match(says(chain(30, style)), /more than 10000/);
    assert.ok(performance.now() - before < 1000);
    assert.equal(says(chain(8, style)), '');
  }
});

const MOVING: Record<string, string> = { 'smil.svg': smil('<set attributeName="x" to="1"/>'), 'css.svg': css('.a{fill:red}'), 'still.svg': svg('<title>@keyframes, &lt;set&gt;</title><style>.a{fill:red}</style>'), 'broken.svg': '<svg><set>' };
/** What the check says of a pack's style sheet. */
const sorted = (src: string, mode: 'strict' | 'extended' = 'strict') => sortCss(src, 'a.css', mode, (p) => p in MOVING, [], movesIn((p) => MOVING[p]!));
const sheet = (src: string, mode: 'strict' | 'extended' = 'strict') => sorted(src, mode).problems.map((p) => p.message).join('; ');
/** Why it needs the `motion` answer: '' when it needs none, and when it is refused. */
const waits = (src: string, mode: 'strict' | 'extended' = 'strict') => [...new Set(sorted(src, mode).motion.map((m) => m.reason))].join(' ');

test('what moves in extension CSS needs an answer, at any trust level, and what only ends it needs none', () => {
  const is = (src: string, reasons: string, mode: 'strict' | 'extended') => assert.deepEqual([sheet(src, mode), waits(src, mode)], ['', reasons], src);
  for (const mode of ['strict', 'extended'] as const) {
    for (const name of ['b', '"b"', 'pack-glacier__b']) is(`@keyframes ${name}{50%{opacity:0}}`, 'animation', mode);
    is('@-webkit-keyframes b{50%{opacity:0}}@\\6b eyframes b{}', 'animation', mode);
    assert.match(sheet('@-moz-keyframes b{}', mode), /^@-moz-keyframes not allowed$/);
    for (const one of ['animation:spin 2s', 'animation:var(--a)', 'animation:inherit', 'animation:none,spin 2s', 'animation:revert-layer', 'all:revert-layer', 'animation:none!x', '-webkit-animation:spin 2s', '\\61nimation:spin 2s', 'animation:', 'animation-name:spin', 'animation-duration:.1s', 'animation-direction:normal', 'animation-timeline:auto', 'animation-play-state:running', 'animation-range:entry', 'animation-something-new:none', 'all:inherit', 'all:var(--x)']) {
      for (const src of [`.a{${one}}`, `@media (min-width:1px){.a{color:red;${one}!important}}`, `.a{&:hover{${one}}}`]) is(src, 'animation', mode);
    }
    for (const one of ['animation:none', 'ANIMATION:NONE!important', '-webkit-animation:unset', 'animation:initial', 'animation:revert', 'animation-name:none', 'all:unset', 'all:revert ! important', '--animation:spin 1s', 'will-change:animation']) is(`.a{${one}}`, '', mode);
    for (const one of ['offset-distance:36000%', 'offset:circle(9px) 9%', 'OFFSET-DISTANCE:var(--x)']) is(`.a{${one}}`, 'fast-change', mode);
  }
  assert.equal(waits('@supports (animation-timeline:auto){.animation:hover{color:red}}'), '', 'a question and a class are no declaration');
  // keyframes that can't be read wait as well, and a sheet refused for something else waits for nothing
  assert.equal(waits('@keyframes a{50%{b{opacity:0}}}'), 'animation');
  assert.equal(waits('@import "x";@keyframes a{}'), '');
  assert.match(sorted('.a{animation-duration:.01ms}').motion[0].message, /^animation-duration; to end an animation for reduced motion, write `animation: none`$/);
});

test('a picture that moves makes the sheet that names it wait', () => {
  const data = (src: string) => `data:image/svg+xml,${encodeURIComponent(src)}`;
  for (const one of ['smil.svg', 'css.svg', 'smil.svg#a', data(MOVING['smil.svg']!), data(MOVING['css.svg']!)]) for (const src of [`.a{background:url("${one}")}`, `:root{--x:url("${one}")}`, `.a{background:image-set("${one}" 1x)}`]) assert.deepEqual([sheet(src), waits(src)], ['', 'moving-picture'], src);
  for (const one of ['still.svg', data(MOVING['still.svg']!), 'broken.svg']) assert.deepEqual([sheet(`.a{background:url("${one}")}`), waits(`.a{background:url("${one}")}`)], ['', ''], `${one}: a broken file is declined itself`);
  assert.match(sheet(`.a{background:url("${data(css(`.a{animation:b .1s infinite}`))}")}`), /^data: SVG: /, 'one that fails its own rules refuses the sheet');
});

test('a sheet says whether other rules wait with its animations', () => {
  const mixed = (src: string) => sorted(src).mixed;
  for (const src of ['@keyframes a{50%{opacity:.5}}.a{animation:a 4s;will-change:opacity}', '.a{color:red}', '.a{offset-distance:9%;color:red}']) assert.equal(mixed(src), false, src);
  for (const src of ['@keyframes a{50%{opacity:.5}}.a{animation:a 4s;color:red}', '.b{--x:1}.a{animation:spin 1s}']) assert.equal(mixed(src), true, src);
});

test('what plainly flashes too fast is refused with its number, and what may not waits', () => {
  const frames = (body: string, name = 'k') => `@keyframes ${name}{${body}}`, gone = frames('50%{opacity:0}');
  for (const [src, n] of [
    [`${gone}.a{animation:k .1s infinite}`, 10], [`${gone}.a{animation:.1s infinite 'k'}`, 10], [`${gone}.a{animation-name:k;animation-duration:100ms;animation-iteration-count:99}`, 10],
    [`${gone}.a{color:red;@media (min-width:1px){animation:k .1s infinite}}`, 10], [`${gone}.a{animation:k .1s linear(0,1,0,1) infinite}`, 10], [`${gone}.a{animation:spin 1s,k .1s infinite}`, 10],
    [`${gone}.a{animation:k .1s infinite!important;animation:none}`, 10], [`${gone}.a{animation:k .25s infinite}`, 4], [`${frames('from{opacity:0}to{opacity:1}')}.a{animation:k .125s infinite alternate}`, 4],
    [`${frames('0%{color:#000}to{color:#fff}')}.a{animation:k .25s infinite}`, 4], [`${frames('0%{color:rgb(0 0 0)}50%{color:rgba(255,255,255,1)}to{color:BLACK}')}.a{animation:k .2s infinite}`, 5],
    [`${frames('50%{background:#fff}')}.a{animation:k .2s infinite}`, 5], [`${frames('50%{visibility:hidden}')}.a{animation:k .2s infinite}`, 5], [`${frames('50%{border-top-color:#000}')}.a{border-top-color:#fff;animation:k .2s infinite}`, 5],
    [`${frames('50%{filter:invert(1)}')}.a{animation:k .2s infinite}`, 5], [`${frames('0%{filter:none}50%{filter:opacity(0%)}to{filter:none}')}.a{animation:k .2s infinite}`, 5],
  ] as const) assert.equal(sheet(src), `the animation k flashes ${n} times a second, more than 3; nobody can allow that`, src);
  for (const src of [
    // the five harmless ones of the design's review but one, which stays refused with its number (every 0.25 s, above)
    `${frames('0%{opacity:.97}to{opacity:1}')}.a{animation:k .15s infinite}`, `${frames('50%{opacity:.6}')}.a{animation:k .8s cubic-bezier(.3,1.6,.6,1) infinite}`,
    `${frames('50%{opacity:.6}')}${frames('50%{opacity:.6}', 'j')}.a{animation:k .4s infinite,j .4s infinite}`, `${frames('0%{color:#fff}to{color:white}')}.a{animation:k .2s infinite}`,
    // no change of light, or too seldom
    `${frames('to{transform:rotate(360deg)}')}.a{animation:k .1s infinite}`, `${gone}.a{animation:k .1s}`, `${gone}.a{animation:k .1s 3}`, `${gone}.a{animation:k .34s infinite}`, `${gone}.a{animation:k 0s infinite}`, `${frames('50%{opacity:1}')}.a{animation:k .1s infinite}`,
    `${frames('0%{opacity:1}10%{opacity:.95}20%{opacity:1}30%{opacity:.95}40%{opacity:1}50%{opacity:.95}to{opacity:1}')}.a{animation:k .5s infinite}`,
    // not plainly written
    `${gone}.a{animation:k var(--t) infinite}`, `${gone}.a{animation:k .1s var(--n)}`, `${gone}.a{animation-name:k}.a{animation-duration:.1s}`, `${gone}.a{animation:k calc(.1s) infinite}`, `${gone}.a{animation:k .1s infinite paused}`, `${gone}.a{animation:k .1s infinite;animation-timeline:scroll()}`,
    `${frames('50%{color:#fff}')}.a{animation:k .1s infinite}`, `${frames('50%{opacity:var(--o)}')}.a{animation:k .1s infinite}`, `${frames('50%{opacity:0!important}')}.a{animation:k .1s infinite}`, `${frames('50%{color:var(--c)}to{color:#000}')}.a{color:#fff;animation:k .1s infinite}`,
    `${gone}${frames('50%{opacity:1}')}.a{animation:k .1s infinite}`, `.a{${gone}}.b{animation:k .1s infinite}`, `${gone}.a{animation:K .1s infinite}`, '.a{animation:k .1s infinite}',
  ]) assert.deepEqual([sheet(src), waits(src)], ['', 'animation'], src);
});

test('counting a sheet costs no more than its size', () => {
  const many = (n: number, one: (i: number) => string) => Array.from({ length: n }, (_, i) => one(i)).join('');
  growsLinearly('stops of one animation', 20000, (n) => sheet(`@keyframes k{${many(n / 20, (i) => `${i % 100}%{opacity:${i % 2}}`)}}.a{animation:k 9s infinite}`, 'extended'));
  growsLinearly('animations of one rule', 40000, (n) => sheet(`@keyframes k{50%{opacity:.5}}.a{opacity:.5;animation:${many(n / 20, (i) => `k ${i + 9}s,`)}k 9s}`, 'extended'));
  growsLinearly('declarations of one keyframe', 20000, (n) => sheet(`@keyframes k{50%{${'opacity:.5;'.repeat(n / 20)}}}${'.a{color:red;animation:k 9s}'.repeat(n / 40)}`, 'extended'), 8); // 8 times: the engine's memory makes the large one dearer than its size, which 4 times doesn't leave room for
});

test('the start of a registered property follows the rule for a custom one', () => {
  const made = (turn: string) => waits(`@property --tilt{syntax:"<angle>";inherits:false;initial-value:${turn}}`, 'extended');
  assert.equal(made('360deg'), '');
  assert.equal(made('7200deg'), 'fast-change');
});

test('an SVG that sheets name is read once for the whole pack, and never when it is too large', () => {
  let reads = 0;
  const moves = movesIn((p) => { reads++; return p === 'large.svg' ? `<svg xmlns="http://www.w3.org/2000/svg"><set/>${' '.repeat(1048576)}</svg>` : MOVING[p]!; });
  for (let i = 0; i < 9; i++) for (const p of ['smil.svg', 'still.svg']) assert.equal(sortCss(`.a{background:url(${p})}`, 'a.css', 'strict', () => true, [], moves).motion.length, p === 'smil.svg' ? 1 : 0);
  assert.equal(reads, 2);
  assert.equal(moves('large.svg'), false, 'it is declined itself');
  const files = Object.fromEntries([['css/a.css', 'a{background:url(../x.svg)}'], ['css/b.css', 'b{background:url(../x.svg)}'], ['x.svg', MOVING['still.svg']!]].map(([k, v]) => [k, Buffer.from(v)]));
  let read = 0;
  const doc = { slots: { logo: { path: 'x.svg', media: 'image/svg+xml' } }, extensions: { web: [{ path: 'css/a.css', media: 'text/css' }, { path: 'css/b.css', media: 'text/css' }] } };
  assert.deepEqual(declinedFiles(doc, (p) => { if (p === 'x.svg') read++; return files[p]; }, 'untrusted'), []);
  assert.equal(read, 1, 'once for itself and both sheets');
});

test('each drawing is read once, and for another trust level not at all', async () => {
  const files: Record<string, Buffer> = { 'css/a.css': Buffer.from(`a{background:url(../smil.svg)}b{background:url("data:image/svg+xml,${encodeURIComponent(MOVING['still.svg']!)}")}`), 'bad.svg': Buffer.from([0xff]), 'refused.svg': Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script/><set/></svg>') };
  for (const p of ['smil.svg', 'still.svg']) files[p] = Buffer.from(MOVING[p]!);
  const svgs = Object.keys(files).filter((p) => p.endsWith('.svg')), doc = { slots: Object.fromEntries(svgs.map((path, i) => [`app.icerom.s${i}`, { path, media: 'image/svg+xml' }])), extensions: { web: [{ path: 'css/a.css', media: 'text/css' }] } };
  const known: Drawings = new Map(), sort = async (trust: Trust, drawings?: Drawings) => { let got!: SortedFiles; const n = await parses(() => { got = sortFiles(doc, (p) => files[p], trust, undefined, drawings); }); return { n, got }; };
  const first = await sort('untrusted', known), second = await sort('trusted', known);
  assert.deepEqual([first.n, second.n], [4, 1], 'three files and the one in the sheet; then the one in the sheet');
  assert.deepEqual(second.got, (await sort('trusted')).got, 'and the answers are the same as without what was known');
  assert.deepEqual(first.got.declined.map((d) => [d.path, d.rule]), [['bad.svg', 'sanitize-svg'], ['refused.svg', 'sanitize-svg']]); assert.deepEqual([...first.got.moving], ['smil.svg']);
  assert.deepEqual(lookAt(files['refused.svg'].toString()), { problems: svgProblems(files['refused.svg'].toString()), moving: true });
});

test('a transition of up to a second needs no answer, unless it turns further than once or swings a curve at will', () => {
  for (const one of ['transition:opacity .15s cubic-bezier(.34,1.56,.64,1),color .1s', 'transition:opacity var(--ice-motion-fast) var(--ease)', 'transition-duration:var(--t)', 'transition-timing-function:var(--ease)', '--stops:red 0deg 120deg,blue 120deg 240deg,green 240deg 360deg', '--angle:360deg!important', 'transition-duration:.1s', 'transition-delay:.1s', 'transition-property:color', 'transition-timing-function:steps(3,end)', 'transition-behavior:allow-discrete', 'transform:rotate(360deg)', 'transform:rotateX(180deg) rotateY(-180deg)', 'transform:rotate(var(--tilt))', 'transform:rotate(calc(360deg / 7))', 'filter:hue-rotate(var(--hue))', '--tilt:-3deg', 'background:conic-gradient(red 9turn,blue)', '--g:linear-gradient(9turn,red,blue)', '--ease:cubic-bezier(.3,1.6,.6,1)', '--e:linear']) assert.equal(sheet(`.a{${one}}`) + waits(`.a{${one}}`), '', one);
  for (const one of ['transform:rotate(361deg)', 'rotate:-1.1turn', 'transform:rotate(200deg) rotate(200deg)', 'filter:hue-rotate(99turn)', '--tilt:720deg', '--turn:rotate(200deg) rotate(200deg)', '-webkit-transform:rotate(401grad)', 'transform:rotate(calc(99 * 2turn))', 'transform:rotate(99\\74urn)', 'transform:rotate(7rad)']) assert.deepEqual([sheet(`.a:hover{${one}}`), waits(`.a:hover{${one}}`)], ['', 'fast-change'], one);
  for (const src of ['.a{transition:opacity 1s linear(0,1,0,1)}', ':root{--ease:linear(0,1,0,1)}', ':root{--ease:LINE\\41r(0,1)}', '.a{--x:foo(linear(0,1))}']) assert.deepEqual([sheet(src), waits(src)], ['', 'fast-change'], src);
});

test('a style sheet counts for what the last part of its selector names', () => {
  for (const rule of ['.a:hover{mask:url(#m)}', '.a:nth-child(2){clip-path:url(#m)}', 'g.a:not(rect){mask:url(#m)}', '.a>.c,#x{mask:url(#m)}', '.a{&amp;:hover{mask:url(#m)}}', '[id] .a{mask:url(#m)}', '@keyframes k{to{mask:url(#m)}}.a{animation:k 9s}', '@media (min-width:1px){.a:is(rect){mask:url(#m)}}']) assert.equal(says(svg(`<style>${rule}</style><mask id="m"><rect/></mask><g id="x" class="a"/>`)), '', rule);
  for (const rule of ['.a rect{mask:url(#m)}', '.a,rect:hover{mask:url(#m)}', ':hover{mask:url(#m)}', '.a *{mask:url(#m)}', '.a :is(rect){mask:url(#m)}', '*|rect{mask:url(#m)}', '@keyframes k{to{mask:url(#m)}}rect{animation:k 9s}']) assert.equal(says(svg(`<style>${rule}</style><mask id="m"><rect/></mask><g class="a"/>`)), 'a reference that leads back to itself', rule);
});

test('a reference back to itself is refused', () => {
  for (const src of ['<g id="a"><use href="#a"/></g>', '<mask id="a"><rect mask="url(#b)"/></mask><mask id="b"><rect mask="url(#a)"/></mask>', '<style>.c{fill:url(#a)}</style><pattern id="a"><rect class="c"/></pattern>', '<pattern id="a" href="#b"/><pattern id="b" href="#a"/>', '<pattern id="a"><g><set attributeName="fill" to="url(#a)"/></g></pattern>', '<style>:root *{fill:url(#a)}</style><pattern id="a"><rect/></pattern>']) assert.equal(says(svg(src)), 'a reference that leads back to itself', src);
});

test('what drawings use passes, up to the limit', () => {
  const sprite = (n: number) => svg(`<g id="a">${'<rect/>'.repeat(98)}</g>${'<use href="#a"/>'.repeat(n)}`);
  assert.equal(drawn(sprite(99)), 1 + 99 + 99 * 100);
  assert.equal(says(sprite(99)), '');
  assert.match(says(sprite(100)), /more than 10000/);
  assert.equal(drawn(svg('<marker id="m"><path/><path/></marker><path d="M0 0h1v1z" marker-mid="url(#m)"/><line marker="url(#m)"/><polyline points="0 0 1 1 2 2" marker-end="url(#m)"/>')), 7 + 5 * 3 + 2 * 3 + 3, 'at each number and z of a path, at both ends of a line, and once');
  assert.equal(says(svg('<style>.c{clip-path:url(#c)}.d{fill:url(#g)}</style><clipPath id="c"><use href="#p"/></clipPath><path id="p"/><linearGradient id="g" href="#h"/><linearGradient id="h"/><g class="c"><rect class="d"/></g>')), '', 'a clip of a used shape, and gradients');
});

test('a file as large as the policy allows is read to the end', () => {
  const fill = (piece: string) => piece.repeat(Math.floor(1000000 / piece.length));
  for (const src of [css(`.a{animation:${fill('b 9s,')}b 9s}`), css(`.a{animation-duration:${fill('9s,')}9s;animation-name:b}`), css('', `@keyframes c{50%{x:${fill('1 ')}}}`), css('.a{animation:b 9s}', fill('@keyframes b{50%{x:1}}')), css(`.a{animation:${fill('b 9s steps(2),')}b 9s}`), css(`${fill('.b,')}.a{mask:url(#m)}`), css(`.a{mask:${fill('url(#m),')}none}`), svg(`<g class="${fill('a ')}"/>`), smil(`<animate attributeName="x" values="${fill('0;1;')}" dur="9s"/>`), smil(`<animate attributeName="x" values="${fill('0;1;')}" dur="99999h"/>`), svg(`<style>${fill('{')}</style>`), svg(`<style>${fill('.a{')}</style>`)]) {
    assert.ok(Buffer.byteLength(src) > 990000 && Buffer.byteLength(src) < 1048576);
    svgProblems(src);
  }
});

test('both limits take time that grows with the file and not with its square', () => {
  const many = (n: number, one: (i: number) => string) => Array.from({ length: n }, (_, i) => one(i)).join('');
  // the shapes that no other limit ends early at 16 times the size, or at 8
  const FURTHER: Record<string, number> = { 'one name for many keyframes': 16, 'functions in one value': 16, 'groups in groups that all move': 16, 'markers on one line': 16, values: 16, 'animations of one element': 16, 'a chain of references': 16, 'properties of many keyframes': 8 };
  for (const [what, make] of Object.entries<(n: number) => string>({
    'style rules that all meet all elements': (n) => svg(`<style>${many(n / 40, () => '.a{mask:url(#m)}')}</style><mask id="m"/>${'<g class="a"/>'.repeat(n / 40)}`),
    'uses of one large keyframes': (n) => css('.a{animation:c 9s}'.repeat(n / 60), `@keyframes c{${many(n / 60, (i) => `${(i * 6000) / n}%{x:${i}}`)}}`),
    'one name for many keyframes': (n) => css('.a{animation:b 9s}', '@keyframes b{50%{x:1}}'.repeat(n / 25)),
    'functions in one value': (n) => css(`.a{animation:${'b 9s steps(2),'.repeat(n / 15)}b 9s}`),
    'a long selector over many addresses': (n) => svg(`<style>${many(n / 10, (i) => `.a${i},`)}.a{${'mask:url(#m);'.repeat(n / 20)}}</style><mask id="m"/>${'<g class="a"/>'.repeat(n / 40)}`),
    'nested rules under a long selector': (n) => svg(`<style>${many(n / 20, (i) => `.a${i},`)}.a{${'&amp;:hover{mask:url(#m);animation:b 9s}'.repeat(n / 80)}}</style><mask id="m"/>`),
    'groups in groups that all move': (n) => svg(`<style>${BLINK}g{animation:b 99s infinite}</style>${many(n / 40, (i) => `<g id="a${i}"><use href="#a${i + 1}"/></g>`)}`),
    'properties of many keyframes': (n) => css('.a{animation:c 9s}', `@keyframes c{${many(n / 40, (i) => `${(i * 4000) / n}%{--x${i}:${i % 9}turn}`)}}`),
    'markers on one line': (n) => svg(`<marker id="m"/><path d="${'M0 0'.repeat(n / 8)}" marker-mid="url(#m)"/>`),
    'one block for many keyframes': (n) => css('.a{animation:c 9s}', `@keyframes c{${many(n / 100, (i) => `${(i * 9000) / n}%,`)}99%{${many(n / 100, (i) => `--x${i}:1deg;`)}}}`),
    'values': (n) => smil(`<animate attributeName="x" values="${many(n / 4, (i) => `${i % 10};`)}" dur=".1s" repeatCount="indefinite"/>`),
    'animations of one element': (n) => smil('<set attributeName="x" to="1" dur="1s"/>'.repeat(n / 40)),
    'a chain of references': (n) => svg(many(n / 40, (i) => `<g id="a${i}"><use href="#a${i + 1}"/></g>`)),
  })) growsLinearly(what, 40000, (n) => svgProblems(make(n)), FURTHER[what]);
  growsLinearly('addresses of one picture', 40000, (n) => sortCss(`.a{background:${'url(a.svg),'.repeat(n / 20)}none}`, 'a.css', 'strict', () => true, [], movesIn(() => svg('<rect/>'.repeat(n / 20)))));
});
