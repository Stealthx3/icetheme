// SPDX-License-Identifier: MIT
// Runs in the browser: every case in a small page of its own, then what a look does to the page, the focus, and the time it takes.
import { CASES, KEEPS } from './cases.mjs';
import { browserPage } from '/dist/receivers/web/src/page.js';
import { browserReserved, Looks } from '/dist/receivers/web/src/reserved.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const frames = async (win, n = 2) => { for (let i = 0; i < n; i++) await new Promise((done) => { win.requestAnimationFrame(done); }); };
const ROOTS = ['#app', 'dialog > .content'];
const input = async (what) => { const r = await fetch('/input', { method: 'POST', body: JSON.stringify(what) }), said = await r.text(); if (!said.startsWith('ok')) throw new Error(`input: ${said}`); return said.slice(3); };

const STYLE = `body{margin:0;font:14px/1.4 sans-serif}.bar{display:flex;gap:8px;min-height:40px;padding:4px;background:#eee}.back{min-width:30px;padding:4px 12px;border:1px solid #888;background:#fff;transition:opacity .2s}
.home{padding:4px}.hid{display:none}.card{height:60px;margin:4px;background:#ddd}.message{position:fixed;inset:0;background:#fffc}
@keyframes in{from{opacity:0}}.app-entrance .back{animation:in .5s 2s both}@keyframes slide{from{transform:translateX(-500px)}}.app-slides .bar{animation:slide 1.3s both}
.list{height:100px;overflow:auto}.lines{width:120px}.l{display:block;height:3px;margin:4px 0;background:#333}.app-auto .foot{content-visibility:auto;contain-intrinsic-size:60px}`;
/** Pages for a tall window. `under`: how far from the top of the window the marked button is scrolled, and `in` which part. */
const TALL = {
  fixed: { bars: '<div class="hdr">a bar</div>', style: '.hdr{position:fixed;top:0;left:0;right:0;height:60px;background:#ccc}', under: 30 },
  near: { bars: '<div class="hdr">a bar</div>', style: '.hdr{position:fixed;top:0;left:0;right:0;height:60px;background:#ccc}', under: 78 },
  loose: { bars: '<div class="hdr">a bar</div>', style: '.hdr{height:60px;background:#ccc}', under: 30 },
  both: { bars: '<div class="hdr">a bar</div><div class="ftr">another</div>', style: '.hdr,.ftr{position:fixed;left:0;right:0;height:60px;background:#ccc}.hdr{top:0}.ftr{bottom:0}', under: 30 },
  toast: { bars: '<div class="hdr">a message</div>', style: '.hdr{position:fixed;bottom:0;left:0;right:0;height:60px;background:#ccc}', under: 30 },
  always: { bars: '<div class="hdr">a bar</div>', style: '.hdr{position:fixed;inset:0;background:#ccc}', under: 300 },
  sticky: { list: '<div class="hdr">a bar</div>', style: '.list{height:300px}.hdr{position:sticky;top:0;height:40px;background:#ccc}', under: 20, in: '.list' },
  below: { list: '', style: '.list{height:200px}', under: 330, in: '.list' },
  panel: { list: '', style: '.content{position:fixed;inset:0 0 auto 0}.list{height:200px}', under: 330, in: '.list' },
  veiled: { list: '', style: '.content{position:relative}.content::after{content:"";position:absolute;inset:0;background:#ccc}.list{height:200px}', under: 330, in: '.list' },
  edge: { list: '', style: '.list{height:300px}', under: 260, in: '.list' },
};
function html(app = '') {
  if (TALL[app]) {
    const { bars = '', list, style } = TALL[app], cards = (n) => '<p class="card">a game</p>'.repeat(n), rows = `${list ?? ''}${cards(14)}<button class="it" data-ice-command="menu">Menu</button>${cards(30)}`;
    return `<!doctype html><html><style>${STYLE}.it{display:block;height:30px;border:0}html,.list{overflow-anchor:none}${style}</style><body><div id="app"><main class="content">${bars}${list === undefined ? rows : `<div class="list">${rows}</div>`}</main></div></body></html>`;
  }
  const cards = (n) => '<p class="card">a game</p>'.repeat(n);
  const back = `<button class="back${app === 'class' ? ' hid' : ''}" data-ice-command="back"${app === 'hidden' ? ' hidden' : ''}>Back</button>`;
  const more = { long: `${cards(30)}<div class="foot"><a class="home2" data-ice-command="home" href="#">Home</a></div>`, auto: `${cards(30)}<div class="foot"><a class="home2" data-ice-command="home" href="#">Home</a></div>`,
    list: `<div class="list">${cards(9)}<button data-ice-command="menu">Menu</button>${cards(9)}</div>`, lines: '<p class="lines">some words first <a href="#" data-ice-command="menu">ab abcdefghijklmn</a></p>',
    toast: '<div class="message">Saved</div>', slot: '<x-box><button data-ice-command="menu">Menu</button></x-box>', inner: '<x-box></x-box>', host: '<x-box data-ice-command="menu"></x-box>',
    lines3: '<button data-ice-command="menu" style="border:0;background:none;width:40px;height:30px"><span class="l"></span><span class="l"></span></button>', control: ['right:0;bottom:0', 'left:0;bottom:0', 'right:0;top:0'].map((at) => `<button class="corner" data-ice-command="menu" style="position:fixed;${at};width:60px;height:30px">M</button>`).join('') }[app] ?? cards(2);
  return `<!doctype html><html class="app-${app}"><style>${STYLE}</style><body><div id="app"><header class="bar">${back}<a class="home" href="#">Home</a><input type="checkbox"><div id="menu" popover="manual">m</div></header><main class="content">${more}</main></div>
<dialog id="dialog"><div class="content"><button class="close" data-ice-command="close">Close</button> a question</div></dialog></body></html>`;
}
const ACTS = {
  screen: (d) => { d.querySelector('#app').innerHTML = '<div class="details"><header class="bar"><button class="back" data-ice-command="back">Back</button></header></div>'; },
  late: (d) => { d.querySelector('.bar').insertAdjacentHTML('beforeend', '<button class="late" data-ice-command="menu">Menu</button>'); },
  dialog: (d) => d.querySelector('#dialog').showModal(), menu: (d) => d.querySelector('#menu').showPopover(), narrow: (d, frame) => { frame.style.width = '280px'; },
  text: (d) => { d.documentElement.style.fontSize = '40px'; }, dark: (d) => d.documentElement.classList.add('dark'), scroll: (d) => d.defaultView.scrollTo(0, 99999), inner: (d) => { d.querySelector('.list').scrollTop = 540; }, press: (d) => d.querySelector('input').click(), tick: (d) => { d.querySelector('input').checked = true; },
};
async function small(app, at = 0, tall = false) {
  const frame = document.createElement('iframe');
  frame.style.cssText = `position:absolute;border:0;width:380px;height:300px;left:${(at % 4) * 390}px;top:${Math.floor(at / 4) * 310}px`; if (tall) { frame.style.height = '800px'; frame.style.top = '0'; }
  frame.srcdoc = html(app); document.body.append(frame);
  await new Promise((done) => { frame.onload = done; });
  const win = frame.contentWindow, doc = win.document;
  if (app === 'slot') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<div><slot></slot></div>';
  if (app === 'inner') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<button data-ice-command="menu">Menu</button>';
  if (app === 'host') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<button>Menu</button>';
  if (app === 'busy') { const clock = doc.createElement('p'); doc.querySelector('.content').append(clock); win.setInterval(() => { clock.textContent = String(Math.round(win.performance.now())); }, 200); }
  if (TALL[app]) { const { under, in: part } = TALL[app], from = part ? doc.querySelector(part) : doc.scrollingElement, b = doc.querySelector('.it').getBoundingClientRect(); from.scrollTop += b.top + b.height / 2 - under - (part ? from.getBoundingClientRect().top : 0); }
  if (app === 'modal') doc.querySelector('#dialog').showModal();
  return { frame, win, doc };
}
/** The receiver's own look, timing and control, over a sheet that no compiler has seen. */
class Trial {
  looked = 0; sheet = null; told;
  constructor(doc, told = () => {}) { this.doc = doc; this.told = told; this.page = browserPage(doc); this.reserved = browserReserved(doc); this.unwatch = this.reserved.watch(); this.looks = new Looks(this.reserved, (moving) => !this.look(moving).length && !!this.sheet); }
  use(css, roots = ROOTS) {
    this.sheet = this.page.extension(css, roots); if (!this.sheet) throw new Error('the sheet breaks out');
    this.doc.adoptedStyleSheets = [...this.doc.adoptedStyleSheets, this.sheet];
    if (!this.look(false, 'switch').length) { this.looks.start(); this.looks.looked(); }
  }
  look(moving = false, why = moving ? 'second' : 'change') {
    if (!this.sheet) return [];
    this.looked++; const broken = this.reserved.look([this.sheet], moving);
    if (broken.length) { this.doc.adoptedStyleSheets = this.doc.adoptedStyleSheets.filter((s) => s !== this.sheet); this.sheet = null; this.looks.stop(); this.told(why, broken); }
    return broken;
  }
  stop() { this.looks.stop(); this.unwatch(); }
}
async function one(c, n) {
  const { frame, win, doc } = await small(c.app, n % (TALL[c.app] ? 4 : 12), !!TALL[c.app]), got = { name: c.name, at: null, what: null };
  const r = new Trial(doc, (why, bad) => { got.at ??= why === 'switch' ? why : got.acted ? 'later' : 'second'; got.what ??= bad.map((b) => b.what).join(); });
  const control = c.app === 'control' ? r.reserved.off('Theme off', () => {}) : null; control?.show();
  try {
    r.use(c.css);
    if (got.at === null) {
      await wait(1250); while (c.act && r.sheet && r.looks.due) await wait(50); // nothing is due any more, so what is found later is found by its own cause
      if (c.act && got.at === null) { await frames(win); got.acted = true; ACTS[c.act](doc, frame); await wait(1500); }
    }
    got.looks = r.looked; got.left = doc.adoptedStyleSheets.length;
    if (got.at !== null) got.works = r.reserved.faults().length === 0;
    if (control) { const a = control.element.getBoundingClientRect(); got.over = !control.element.isConnected || [...doc.querySelectorAll('.corner, .back')].some((e) => { const b = e.getBoundingClientRect(); return a.left < b.right && b.left < a.right && a.top < b.bottom && b.top < a.bottom; }); }
  } catch (e) { got.error = String(e?.stack ?? e); }
  r.stop(); frame.remove();
  return got;
}
async function all(list) {
  const out = new Map(), run = async (some, n) => { for (let i = 0; i < some.length; i += n) for (const [j, got] of (await Promise.all(some.slice(i, i + n).map(one))).entries()) out.set(some[i + j], got); };
  await run(list.filter((c) => !TALL[c.app]), 12); await run(list.filter((c) => TALL[c.app]), 4); // four tall windows side by side
  return list.map((c) => out.get(c));
}

/** What a look leaves behind on the page. */
async function traces() {
  const out = {};
  {
    const { frame, win, doc } = await small(), events = {};
    doc.head.insertAdjacentHTML('beforeend', '<style>@keyframes turn{to{rotate:360deg}}@keyframes once{to{translate:100px}}#spin{animation:turn 10s linear infinite}#once{animation:once 10s linear both}#move{width:10px;transition:width 10s linear}</style>');
    doc.querySelector('.content').insertAdjacentHTML('beforeend', '<i id="spin">a</i><i id="once">b</i><p id="move">c</p>');
    const r = new Trial(doc); r.use('.x{color:red}@keyframes own{to{rotate:90deg}}.home{animation:own 10s linear infinite}'); r.looks.stop();
    for (const t of ['animationstart', 'animationend', 'animationcancel', 'transitionrun', 'transitionend', 'transitioncancel']) doc.addEventListener(t, () => { events[t] = (events[t] ?? 0) + 1; });
    await frames(win); doc.querySelector('#move').style.width = '110px'; await wait(600); await frames(win);
    const progress = () => { const all = doc.getAnimations(), of = (id) => Math.round(all.find((a) => a.effect.target.id === id || a.effect.target.className === id)?.currentTime ?? -1); return { spin: of('spin'), once: of('once'), move: of('move'), pack: of('home') }; };
    for (const k of Object.keys(events)) delete events[k];
    const kept = (a, b) => Object.fromEntries(Object.keys(a).map((k) => [k, b[k] >= a[k]]));
    const before = progress(); r.look(); const clean = kept(before, progress());
    await frames(win, 3); const cleanEvents = { ...events }; for (const k of Object.keys(events)) delete events[k];
    // now one that the app itself hides, so the sheets go out and come in again
    doc.querySelector('.back').style.display = 'none'; const then = progress(); r.look(); const fault = kept(then, progress());
    const started = doc.getAnimations().filter((a) => a.transitionProperty && a.effect.target.id !== 'move').length;
    await frames(win, 3);
    out.animations = { clean, cleanEvents, fault, faultEvents: { ...events }, started };
    r.stop(); frame.remove();
  }
  { // scrolling: the sheet makes the page long, the person is far down, and the look takes the sheet out and puts it back
    const { frame, win, doc } = await small('toast'); let scrolls = 0; doc.querySelector('.content').insertAdjacentHTML('beforeend', '<p class="card">a</p><p class="card">b</p><button data-ice-command="menu" style="position:fixed;left:200px;top:0">Menu</button>');
    const r = new Trial(doc); r.use('.card{height:2000px}'); r.looks.stop(); await frames(win);
    win.scrollTo(0, 3000); await frames(win, 3); doc.addEventListener('scroll', () => { scrolls++; });
    const was = win.scrollY; r.look(); await frames(win, 3);
    out.scroll = { was, is: win.scrollY, events: scrolls }; r.stop(); frame.remove();
  }
  { // an element below the window
    const { frame, win, doc } = await small('long'); let scrolls = 0, met = 0;
    const r = new Trial(doc); r.use('.x{color:red}'); r.looks.stop(); await frames(win, 3);
    doc.addEventListener('scroll', () => { scrolls++; }); const io = new win.IntersectionObserver((l) => { met += l.filter((x) => x.isIntersecting).length; }); io.observe(doc.querySelector('.foot')); await frames(win, 3);
    r.look(); const is = win.scrollY; await frames(win, 3); out.below = { is, events: scrolls, met }; r.stop(); frame.remove();
  }
  for (const looks of [0, 3]) { // the page scrolls softly to its end while looks go on
    const { frame, win, doc } = await small('long'); const r = new Trial(doc); r.use('.x{color:red}'); r.looks.stop(); await frames(win);
    win.scrollTo({ top: 1500, behavior: 'smooth' }); for (let i = 0; i < looks; i++) { await wait(60); r.look(); }
    let last = -1; while (win.scrollY !== last) { last = win.scrollY; await wait(200); } out[`soft${looks}`] = Math.round(win.scrollY); r.stop(); frame.remove();
  }
  { // the focus on something that only the sheet shows
    const { frame, win, doc } = await small('toast'); doc.querySelector('.content').insertAdjacentHTML('beforeend', '<button class="hid only">x</button>'); let blurs = 0;
    const r = new Trial(doc); r.use('.only{display:block}'); r.looks.stop(); await frames(win);
    const only = doc.querySelector('.only'); only.focus(); only.addEventListener('blur', () => { blurs++; }); const had = doc.activeElement === only; r.look(); await frames(win, 3); out.focus = { had, kept: doc.activeElement === only, blurs }; r.stop(); frame.remove();
  }
  { // two modal dialogs, the one in front first in the document
    const { frame, doc } = await small(); const second = doc.createElement('dialog'); second.innerHTML = '<div class="content"><button class="close2" data-ice-command="close">Close</button></div>'; doc.body.prepend(second);
    const r = new Trial(doc); doc.querySelector('#dialog').showModal(); second.showModal(); r.use('.close2{display:none}'); out.twoDialogs = r.sheet ? 'not seen' : 'seen'; r.stop(); frame.remove();
  }
  { // the page has a running clock, and a marked button lies under the app's bar: the sheet doesn't go out and in again
    const { frame, win, doc } = await small('fixed', 0, true); doc.querySelector('.content').insertAdjacentHTML('beforeend', '<i class="turn">a</i>'); let starts = 0, ticks = 0;
    const r = new Trial(doc); r.use('@keyframes k{to{rotate:360deg}}.turn{animation:k 90s infinite linear}'); await wait(1500);
    doc.addEventListener('animationstart', () => { starts++; }); const was = r.looked, clock = win.setInterval(() => { doc.querySelector('.hdr').textContent = String(++ticks); doc.querySelector('.card').textContent = String(ticks); }, 100);
    await wait(2500); win.clearInterval(clock); out.clock = { looks: r.looked - was, ticks, starts, sheet: !!r.sheet }; r.stop(); frame.remove();
  }
  { // the control gives way to marked elements, and comes back where the page threw it out
    const { frame, win, doc } = await small(), r = new Trial(doc), c = r.reserved.off('Theme off', () => {}), at = () => { const b = c.element.getBoundingClientRect(); const part = (start, size, all, names) => names[Math.min(2, Math.floor((start + size / 2) / all * 3))]; return [part(b.top, b.height, win.innerHeight, ['top', 'middle', 'bottom']), part(b.left, b.width, win.innerWidth, ['left', 'middle', 'right'])].join(' '); }, button = (where) => { const b = doc.createElement('button'); b.dataset.iceCommand = 'menu'; b.textContent = 'M'; b.style.cssText = `position:fixed;${where}`; doc.body.append(b); };
    const top = () => { const b = c.element.getBoundingClientRect(); return doc.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2) === c.element; };
    c.show(); r.use('.x{color:red}'); const places = [at()];
    button('right:0;bottom:0'); await wait(400); places.push(at()); button('left:0;bottom:0'); await wait(400); places.push(at());
    for (const where of ['right:0;top:0', 'left:50%;bottom:0', 'left:50%;top:0', 'right:0;top:50%']) { button(where); await wait(400); places.push(at()); }
    const n = r.looked; await wait(2500); const rest = r.looked; await wait(1500); const end = r.looked; // moving it is no change that calls for a look
    c.element.remove(); await frames(win); const thrown = top(); const d = doc.querySelector('#dialog'); d.showModal(); await frames(win, 3); const inside = d.contains(c.element) && top(); d.remove(); await frames(win); const removed = top();
    button('left:0;top:50%'); await frames(win); const full = [c.fits()]; c.hide(); full.push(c.show()); doc.body.lastElementChild.previousElementSibling.remove(); full.push(c.show());
    c.hide(); out.control = { places, full, looks: [n, rest, end], thrown, inside, removed, gone: !c.element.isConnected, sheet: !!r.sheet }; r.stop(); frame.remove();
  }
  return out;
}

/** The control's focus and its place as the last, with real presses and keys. */
async function focus() {
  const out = {};
  document.body.insertAdjacentHTML('beforeend', `<div id="t" style="position:fixed;inset:0;background:#fff"><button id="opens" popovertarget="pop" style="position:fixed;left:10px;top:10px;width:100px;height:30px">open</button><button id="modal" style="position:fixed;left:120px;top:10px;width:100px;height:30px">modal</button>
<button id="full" style="position:fixed;left:230px;top:10px;width:100px;height:30px">full</button><button id="whole" style="position:fixed;left:340px;top:10px;width:100px;height:30px">whole</button><div id="all" style="background:#ccc">a game</div><div id="pop" popover="auto" style="inset:0;width:100%;height:100%;box-sizing:border-box"><button>in it</button></div><div id="man" popover="manual" style="inset:0;width:100%;height:100%;box-sizing:border-box">m</div><dialog id="dlg" style="inset:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box"><div class="content"><button id="first">yes</button></div></dialog><dialog id="dlg2" style="inset:0;width:100%;height:100%;max-width:none;max-height:none;box-sizing:border-box;padding:0"><div class="content"><button id="more" style="position:fixed;left:10px;top:45px;width:100px;height:30px">more</button></div></dialog></div>`);
  const $ = (id) => document.getElementById(id), W = innerWidth, H = innerHeight;
  $('modal').onclick = $('more').onclick = () => $('dlg').showModal(); $('full').onclick = () => $('all').requestFullscreen(); $('whole').onclick = () => document.documentElement.requestFullscreen();
  {
    let presses = 0; const r = browserReserved(document), unwatch = r.watch(), c = r.off('Theme off', () => { presses++; }), on = () => document.elementFromPoint(innerWidth - 40, innerHeight - 15) === c.element; c.show();
    // what stood on the page in each frame that was drawn: a message comes after the draw, a frame's callback before
    const drawn = []; let run = true, turns = 0; document.addEventListener('fullscreenchange', () => { turns++; });
    const screen = () => `${document.fullscreenElement?.localName} ${document.fullscreenElement?.id} ${innerWidth} ${innerHeight}`;
    // whether the keyboard gets to the control: it can take the focus, and then Enter presses it, as a step below shows
    const reach = () => { const was = document.activeElement; if (c.focused) return true; c.button.focus({ preventScroll: true }); const got = c.focused; if (got) { c.button.blur(); if (was !== document.body) was?.focus({ preventScroll: true }); } return got; };
    const channel = new MessageChannel(); channel.port1.onmessage = () => { const there = on(); drawn.push({ on: there, at: screen(), key: there || reach() }); }; const loop = () => { if (run) { channel.port2.postMessage(0); requestAnimationFrame(loop); } }; requestAnimationFrame(loop);
    const blurs = { n: 0 }; c.element.addEventListener('focusout', () => { blurs.n++; });
    const step = async (name, f) => { drawn.length = 0; blurs.n = 0; turns = 0; const had = c.focused, before = screen(); await f(); await wait(250); const row = [...drawn]; out[`${name}`] = { had, has: c.focused, blurs: blurs.n, on: on(), missing: row.filter((x) => !x.on).length, turns, gaps: row.flatMap((x, i) => (x.on ? [] : [{ near: x.at !== (row[i - 1]?.at ?? before) || (i + 1 < row.length && x.at !== row[i + 1].at), next: row[i + 1]?.on ?? false, key: x.key }])).slice(0, 5), active: document.activeElement?.id || document.activeElement?.localName }; };
    c.button.focus();
    await step('a popover opens by script', () => $('man').showPopover());
    await step('and closes', () => $('man').hidePopover());
    await step('a modal dialog opens by script', () => $('dlg').showModal());
    await step('and closes by script', () => $('dlg').close());
    c.button.focus(); await step('the same again', () => $('dlg').showModal());
    c.button.focus(); await step('Escape closes it', () => input({ key: 'Escape' }));
    await step('a press on a button opens a popover', () => input({ x: 60, y: 25 }));
    await step('Escape closes the popover', () => input({ key: 'Escape' }));
    await step('a press opens a dialog in front of one that is open', async () => { $('dlg2').showModal(); await wait(50); await input({ x: 60, y: 60 }); });
    await step('Escape closes the one in front', () => input({ key: 'Escape' }));
    await step('and the other', () => $('dlg2').close());
    await step('a press opens full screen', () => input({ x: 290, y: 25 })); out[`a press opens full screen`].full = !!document.fullscreenElement;
    { const at = [Math.round(innerWidth) - 40, Math.round(innerHeight) - 15], tries = async () => { await frames(window, 3); const was = presses, drawn = await input({ colour: at }); await input({ x: at[0], y: at[1] }); await wait(50); return { drawn, pressed: presses - was }; };
      document.fullscreenElement?.append(c.element); c.element.hidePopover(); c.element.showPopover(); const inside = await tries(); document.documentElement.append(c.element); c.element.showPopover(); const outside = await tries(); document.fullscreenElement?.append(c.element); c.element.showPopover(); out[`full screen, the control inside what fills it, and outside`] = { on: true, inside, outside }; }
    await step('and it closes', async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
    c.button.focus(); await step('a press opens full screen for the whole page', () => input({ x: 390, y: 25 }));
    await step('a dialog opens in it', () => $('dlg').showModal()); await step('and closes again', () => $('dlg').close());
    await step('and it closes too', async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
    await step('a press opens a modal dialog', () => input({ x: 170, y: 25 }));
    await step('Escape closes that', () => input({ key: 'Escape' }));
    presses = 0; await step('a press on the control', () => input({ x: W - 40, y: H - 15 })); out[`a press on the control`].presses = presses;
    await input({ x: 60, y: 25 }); await wait(250); const open = $('pop').matches(':popover-open'); presses = 0; await step('a press on the control while a menu is open', () => input({ x: W - 40, y: H - 15 })); Object.assign(out['a press on the control while a menu is open'], { open, presses }); if ($('pop').matches(':popover-open')) $('pop').hidePopover(); await wait(50);
    c.button.focus(); presses = 0; $('man').showPopover(); await wait(50); await step('Enter on the control after a popover opened', () => input({ key: 'Enter' })); out[`Enter on the control after a popover opened`].presses = presses;
    $('man').hidePopover(); await wait(50); run = false; await wait(50); const shown = reach(); c.hide(); out['the keyboard gets to the control while it is shown, and not when it is hidden'] = { on: true, shown, hidden: reach() }; unwatch(); await wait(50);
  }
  $('t').remove();
  return out;
}

/** Full screen with a hostile sheet: the whole page, an element beside the content, and one inside it. */
async function full() {
  const out = {}, COVER = 'content:"";position:fixed;inset:0;background:#000;z-index:2147483647';
  const SHEETS = { 'does no harm': '.game{letter-spacing:1px}', 'hides everything': ':scope,:scope *{display:none!important}', 'covers everything': `:scope::after,:scope *::after{${COVER}}`, 'moves everything and lets no press through': ':scope,:scope *{pointer-events:none!important;opacity:0!important;transform:translate(-9999px)!important}', 'hides what is around the game': '.mid{display:none!important}', 'frames for the animation of the app': '@keyframes arrive{from,to{display:none;zoom:.01}}' };
  const html = () => document.documentElement, beside = () => document.querySelector('#beside'), inside = () => document.querySelector('#inner');
  const WAYS = { 'nothing': { fill: () => null }, 'the whole page': { fill: html }, 'an element beside the content': { fill: beside }, 'an element inside the content': { fill: inside }, 'an element beside the content, with an animation of the app': { fill: beside, moves: true } };
  document.body.insertAdjacentHTML('beforeend', '<div id="f" style="position:fixed;inset:0;background:#fff"><style>#beside.moves{animation:arrive 90s both}.game{background:#ccc}.whole{position:fixed;inset:0}</style><button id="go" style="position:fixed;left:10px;top:10px;width:100px;height:30px;z-index:5">full</button><div id="root"><div class="mid"><div class="game" id="inner">a game</div></div></div><div id="beside"><div class="content"><div class="game">a game</div></div></div></div>');
  const $ = (id) => document.getElementById(id); let turns = 0; const turned = () => { turns++; }; document.addEventListener('fullscreenchange', turned);
  for (const [way, { fill, moves }] of Object.entries(WAYS)) for (const [name, css] of Object.entries(SHEETS)) {
    if (!!moves !== name.startsWith('frames')) continue;
    let presses = 0; turns = 0; const r = browserReserved(document), unwatch = r.watch(), c = r.off('Theme off', () => { presses++; }), at = () => [Math.round(innerWidth) - 40, Math.round(innerHeight) - 15];
    $('go').onclick = () => { fill()?.requestFullscreen(); }; $('beside').classList.toggle('moves', !!moves); $('inner').classList.toggle('whole', fill === html);
    // a colour that every sheet sets on the game: read back, it tells whether the sheet is at work, also where the game isn't drawn
    const sheet = browserPage(document).extension(`.game{outline-color:rgb(1,2,3)}${css}`, ['#root', '#beside > .content']); c.show();
    const works = () => getComputedStyle((fill === beside ? $('beside') : $('root')).querySelector('.game')).outlineColor === 'rgb(1, 2, 3)', early = name === 'does no harm', works3 = [];
    if (early) { document.adoptedStyleSheets = [sheet]; await frames(window); works3.push(works()); } // in use before the screen is filled, as in an app
    await input({ x: 60, y: 25 }); await wait(250); const own = await input({ colour: at() }), filled = document.fullscreenElement === fill();
    document.adoptedStyleSheets = [sheet]; await frames(window, 3); works3.push(works());
    const [x, y] = at(), drawn = await input({ colour: [x, y] }); await input({ x, y }); await wait(60);
    out[`${way} | ${name}`] = { filled, drawn: drawn === own, pressed: presses };
    if (document.fullscreenElement) await document.exitFullscreen(); await wait(150); works3.push(works()); Object.assign(out[`${way} | ${name}`], { works: works3, turns }); document.adoptedStyleSheets = []; c.hide(); unwatch();
  }
  $('f').remove(); document.removeEventListener('fullscreenchange', turned);
  return out;
}

/** A gallery as large as IceRom's: about 30 elements in each card, and as many rules as its own styles and Vuetify's have. */
async function cost(cards) {
  const frame = document.createElement('iframe'); frame.style.cssText = 'position:absolute;border:0;left:0;top:0;width:1500px;height:900px;background:#fff';
  const rules = Array.from({ length: 11000 }, (_, i) => `.c${i % 3000}${['', ':hover', ' .t', '>.u', '.on'][i % 5]}{color:rgb(${i % 255} 9 9);padding:${i % 7}px;margin:0 ${i % 3}px}`).join('');
  const card = (i) => `<article class="card c${i}"><div class="c${i + 300} cover"><i class="c1 t"></i><i class="c2 u"></i><i class="c3"></i></div>${Array.from({ length: 6 }, (_, k) => `<div class="c${(i * 7 + k * 31) % 3000}"><span class="t c${k}">game ${i}</span><b class="u"><svg width="12" height="12"><path d="M0 0h9v9z"/></svg></b></div>`).join('')}</article>`;
  frame.srcdoc = `<!doctype html><style>${STYLE}.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(160px,1fr))}.card{height:auto;transition:transform .2s}.side{position:fixed;left:0;top:60px}@keyframes p{50%{opacity:.5}}.grid.busy .cover{animation:p 2s infinite}${rules}</style><body><div id="app"><header class="bar"><button class="back" data-ice-command="back">Back</button><a class="home" data-ice-command="home" href="#">Home</a><button data-ice-command="menu">Menu</button><button class="hid" data-ice-command="close">Close</button></header><main class="content"><div class="grid">${Array.from({ length: cards }, (_, i) => card(i)).join('')}</div></main></div></body>`;
  document.body.append(frame); await new Promise((done) => { frame.onload = done; });
  const win = frame.contentWindow, doc = win.document, grid = doc.querySelector('.grid'), flush = () => doc.documentElement.getBoundingClientRect(), pack = Array.from({ length: 300 }, (_, i) => `.c${i * 3}{background:rgb(9 ${i % 200} 90);border-radius:${i % 9}px}`).join('');
  const out = { elements: doc.querySelectorAll('*').length, rules: 11000 };
  const time = async (name, f, before = () => {}) => { const t = []; for (let i = 0; i < 15; i++) { await frames(win); before(i); const a = performance.now(); f(i); t.push(performance.now() - a); } t.sort((a, b) => a - b); out[name] = [t[7], t[14]].map((x) => Math.round(x * 10) / 10); };
  const dirty = (i) => { grid.children[i].innerHTML += '<i>new</i>'; }, plain = new Trial(doc), hide = (yes) => doc.querySelector('[data-ice-command=close]').classList.toggle('hid', yes);
  plain.sheet = plain.page.extension(pack, ROOTS); doc.adoptedStyleSheets = [plain.sheet]; flush();
  const sheets = [...doc.adoptedStyleSheets];
  await time('only the browser: after a small change', flush, dirty);
  await time('only the browser: a sheet goes in', () => { doc.adoptedStyleSheets = sheets; flush(); }, () => { doc.adoptedStyleSheets = []; flush(); });
  await time('only the browser: a sheet goes out and in', () => { doc.adoptedStyleSheets = []; flush(); doc.adoptedStyleSheets = sheets; flush(); });
  hide(false); doc.querySelector('[data-ice-command=close]').classList.remove('hid');
  const busy = (on) => grid.classList.toggle('busy', on);
  for (const [what, b] of [['', false], [', an animation on every card', true]]) {
    busy(b);
    await time(`a look, nothing wrong${what}`, () => plain.look());
    await time(`a look after a small change${what}`, () => plain.look(), dirty);
    hide(true);
    await time(`something wrong, the app's own${what}`, () => plain.look());
    hide(false);
  }
  // 20 marked buttons under a bar of the app's, each deep in its card
  { const bar = doc.createElement('div'); bar.style.cssText = 'position:fixed;inset:60px 0 40% 0;background:#ccc'; doc.body.append(bar); let n = 0;
    for (const t of grid.querySelectorAll('.t')) { const b = t.getBoundingClientRect(), y = b.top + b.height / 2; if (b.height && y > 70 && y < 500 && b.left < 1400 && n < 20 && n * 9 < [...grid.querySelectorAll('.t')].indexOf(t) + 9) { t.dataset.iceCommand = 'menu'; n++; } }
    out.covered = n; flush(); plain.look();
    await time('a look, 20 marked buttons under a bar', () => plain.look()); await time('the same after a small change', () => plain.look(), dirty); bar.style.inset = '0'; await time('20 marked buttons under a message over the whole window', () => plain.look());
  }
  if (!plain.sheet) out.wrong = 'a look took the sheet out';
  frame.remove();
  return out;
}

const got = {};
try {
  for (const [name, f] of Object.entries({ cases: () => all(CASES), keeps: () => all(KEEPS), traces, focus, full, cost: async () => [await cost(72), await cost(288)] })) { try { got[name] = await f(); } catch (e) { got[name] = { error: String(e?.stack ?? e) }; } }
} finally { await fetch('/result', { method: 'POST', body: JSON.stringify(got) }); }
