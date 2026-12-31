// SPDX-License-Identifier: MIT
// What an SVG may ask of the person who sees it and of the renderer (policy `motion.maxFlashesPerSecond` and
// `svg.maxDrawn`). The expected results follow from CSS Animations, SMIL and WCAG 2.3.1, worked out by hand.
import test from 'node:test';
import assert from 'node:assert/strict';
import { svgProblems } from '../src/check/svg.ts';
import { cssProblems } from '../src/check/css.ts';
import { drawnElements } from '../src/check/svg-limits.ts';
import { readXml } from '../src/check/xml.ts';
import { growsLinearly } from './helpers.ts';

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
    'a transition over many turns': css('.a{transition:filter 2s}.a:hover{filter:hue-rotate(99turn)}'),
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
    'linear(), which may swing at will': css('.a{animation:b 3s linear(0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1)}'),
    'the same inside a keyframe': css('.a{animation:c 3s}', '@keyframes c{from{animation-timing-function:linear(0,1,0,1,0,1,0,1,0,1);opacity:0}}'),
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

const OWN = '@keyframes pack-glacier__b{50%{opacity:0}}';
/** What the check says of a sheet, where `b` stands for the pack's own name. */
const sheet = (src: string, id = 'glacier', taken = new Set<string>()) => cssProblems(src.replace(/ b\b/g, ' pack-glacier__b'), 'extensions/web/a.css', 'strict', () => false, [], { id, taken }).map((p) => p.message).join('; ');

test('a pack\'s style sheet is held to the same count, and only its own keyframes may run', () => {
  for (const src of ['.a{animation: b .2s infinite}', '.a{animation: b .1s 5}', '@media (min-width:1px){.a{-webkit-animation: b .2s infinite}}', '.a{animation: b .5s cubic-bezier(.5,-9,.5,9) infinite}', '.a{animation: b .5s infinite}.a::before{animation: b .5s .25s infinite}', '.a{animation: b .5s infinite}.b .c{animation: b .5s .25s infinite}', '.a{animation: b .3s 2}.a:after{animation: b .3s .5s 2}', '.a{animation: b .3s 2;&::before{animation: b .3s .5s 2}}', '.a{animation: b .5s 99}.b{animation: b .5s 99}', '.a:hover{filter:hue-rotate(99turn)}']) assert.match(sheet(OWN + src), FAST, src);
  for (const src of ['.a{animation: b var(--t) infinite}', '.a{animation: b calc(1s/9) infinite}', '.a{animation:var(--a)}', '.a{transition:opacity var(--t)}', '.a{transition-duration:calc(1s/9)}', '.a{transition:opacity 1s linear(0,1,0,1)}', '.a{animation:spin 3s}', '.a{animation:"spin" 3s}', '.a{animation:PACK-glacier__b 3s}', '.a{animation: b 3s;animation-timeline:--t}', '.a{animation:.1s infinite}', '.a{animation: b 3s,.1s infinite}']) assert.match(sheet(OWN + src), UNKNOWN, src);
  for (const src of ['.a{animation: b 1s infinite;width:calc(1px + var(--w));color:var(--ice-accent)}', '.a{animation:none!important}', '.a{animation:1s ease-in-out both b}', '.a{animation:"pack-glacier__b" 1s}', '.a{transition:opacity .15s cubic-bezier(.3,1.6,.6,1),color .1s}', '.a{animation: b 2s steps(3,end) infinite}', '.a{all:unset;animation:inherit}', '.a{animation: b .3s 2}.b{animation: b .3s 2}.c{animation: b .3s}', '.a{animation: b .5s infinite}@media print{.a{animation: b .4s infinite}}', '.a{animation: b 2s infinite}.b{animation: b 2s infinite}.c{animation: b 2s infinite}.d{animation: b 2s infinite}', '.a:hover{transform:rotate(180deg)}']) assert.equal(sheet(OWN + src), '', src);
});

test('the sheets of a pack meet on one page, so what repeats in them adds up', () => {
  const pack = { id: 'glacier', taken: new Set<string>() }, one = (n: string) => cssProblems(`@keyframes pack-glacier__${n}{50%{opacity:0}}.${n}{animation:pack-glacier__${n} .5s infinite}`, 'a.css', 'strict', () => false, [], pack).map((p) => p.message).join();
  assert.equal(one('a'), '');
  assert.match(one('c'), FAST);
  assert.equal(cssProblems('.x{color:red}', 'a.css', 'strict', () => false, [], pack).length, 0, 'a sheet without animations stays');
});

test('a curve that may swing at will stands nowhere in a style sheet, since the app may take it from a variable', () => {
  for (const src of [':root{--ease:linear(0,1,0,1)}', ':root{--ease:LINE\\41r(0,1)}', '.a{--x:foo(linear(0,1))}']) assert.match(sheet(src), /linear\(\)/, src);
  assert.equal(sheet(':root{--ease:cubic-bezier(.3,1.6,.6,1);--g:linear-gradient(red,blue);--e:linear}'), '');
});

test('a property that could speed up an animation of the app stands only in `animation`', () => {
  for (const one of ['name: b', 'duration:.1s', 'iteration-count:infinite', 'direction:normal', 'delay:.1s', 'timing-function:cubic-bezier(.5,-9,.5,9)', 'timing-function:ease', 'range:entry', 'timeline:auto', 'something-new:1']) for (const prefix of ['', '-webkit-']) assert.match(sheet(`${OWN}.a{${prefix}animation-${one}}`), /^an animation whose speed can't be worked out: animation-[a-z-]+ on its own/, prefix + one);
  for (const one of ['animation-play-state:paused', 'animation-fill-mode:both', 'animation-composition:add', 'transition-duration:.1s', 'transition-delay:.1s', 'transition-property:color', 'transition-timing-function:ease', 'transition-behavior:allow-discrete', 'all:revert']) assert.equal(sheet(`.a{${one}}`), '', one);
  assert.equal(sheet('@keyframes pack-glacier__c{from{animation-timing-function:ease-in;opacity:0}}'), '', 'in a keyframe it eases the pack\'s own animation');
  assert.match(sheet('@keyframes pack-glacier__c{from{animation-duration:.1s;opacity:0}}'), /on its own/);
});

test('the names of keyframes in a style sheet start with the pack\'s own prefix', () => {
  const NAME = /^@keyframes [^ ]+: a name of the pack's own starts with `pack-/;
  for (const name of ['spin', 'pack-glacier', 'pack-glacier_x', 'Pack-glacier__x', 'pack-GLACIER__x', 'pack-glacier-two__x', 'ice-glacier__x', '"spin"', '\\73pin']) assert.match(sheet(`@keyframes ${name}{50%{opacity:0}}`), NAME, name);
  for (const name of ['pack-glacier__x', '"pack-glacier__x"', 'p\\61 ck-glacier__x', 'pack-glacier__']) assert.equal(sheet(`@keyframes ${name}{50%{opacity:0}}`), '', name);
  assert.equal(sheet('@keyframes pack-org_example_3d__x{50%{opacity:0}}', 'org.example.3d'), '');
  assert.match(sheet('@keyframes pack-org\\.example\\.3d__x{50%{opacity:0}}', 'org.example.3d'), NAME);
  assert.equal(sheet('@keyframes pack-3d__x{50%{opacity:0}}', '3d'), '', 'no digit stands at the start');
});

test('keyframes of one name count with the worst of them, and a second sheet may not have them again', () => {
  const calm = '@keyframes pack-glacier__b{to{opacity:0}}', dense = `@keyframes pack-glacier__b{${[1, 2, 3, 4, 5].map((n) => `${n * 10}%{opacity:0}${n * 10 + 5}%{opacity:1}`).join('')}}`, use = '.a{animation: b 1s infinite}';
  assert.equal(sheet(calm + calm + use), '');
  for (const src of [calm + dense + use, dense + calm + use, `${calm}@media print{${dense}}${use}`]) assert.match(sheet(src), FAST, src);
  const taken = new Set<string>();
  assert.equal(sheet(calm + use, 'glacier', taken), '');
  assert.match(sheet(dense, 'glacier', taken), /^@keyframes pack-glacier__b: another sheet of the pack has that name/);
  assert.equal(sheet('@keyframes pack-glacier__c{50%{opacity:0}}', 'glacier', taken), '');
  assert.ok(sheet('@keyframes pack-glacier__d{50%{opacity:0}}@import "x";', 'glacier', taken));
  assert.equal(sheet('@keyframes pack-glacier__d{50%{opacity:0}}', 'glacier', taken), '', 'a declined sheet takes no name');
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
    'values': (n) => smil(`<animate attributeName="x" values="${many(n / 4, (i) => `${i % 10};`)}" dur=".1s" repeatCount="indefinite"/>`),
    'animations of one element': (n) => smil('<set attributeName="x" to="1" dur="1s"/>'.repeat(n / 40)),
    'a chain of references': (n) => svg(many(n / 40, (i) => `<g id="a${i}"><use href="#a${i + 1}"/></g>`)),
  })) growsLinearly(what, 40000, (n) => svgProblems(make(n)));
});
