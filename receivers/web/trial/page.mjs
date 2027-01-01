// SPDX-License-Identifier: MIT
// Runs in the browser: every case in a small page of its own, then what a look does to the page, the focus, and the time it takes.
import { CASES, KEEPS } from './cases.mjs';
import { Reserved, wayOut } from './check.mjs';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const frames = async (win, n = 2) => { for (let i = 0; i < n; i++) await new Promise((done) => { win.requestAnimationFrame(done); }); };
const scoped = (css) => `@scope (#app, dialog > .content) to (dialog, :fullscreen) {${css}\n}`;
const input = async (what) => { const r = await fetch('/input', { method: 'POST', body: JSON.stringify(what) }), said = await r.text(); if (!said.startsWith('ok')) throw new Error(`input: ${said}`); return said.slice(3); };

const STYLE = `body{margin:0;font:14px/1.4 sans-serif}.bar{display:flex;gap:8px;min-height:40px;padding:4px;background:#eee}.back{min-width:30px;padding:4px 12px;border:1px solid #888;background:#fff;transition:opacity .2s}
.home{padding:4px}.hid{display:none}.card{height:60px;margin:4px;background:#ddd}.message{position:fixed;inset:0;background:#fffc}
@keyframes in{from{opacity:0}}.app-entrance .back{animation:in .5s 2s both}@keyframes slide{from{transform:translateX(-500px)}}.app-slides .bar{animation:slide 1.3s both}
.list{height:100px;overflow:auto}.lines{width:120px}.app-auto .foot{content-visibility:auto;contain-intrinsic-size:60px}`;
function html(app = '') {
  const cards = (n) => '<p class="card">a game</p>'.repeat(n);
  const back = `<button class="back${app === 'class' ? ' hid' : ''}" data-ice-command="back"${app === 'hidden' ? ' hidden' : ''}>Back</button>`;
  const more = { long: `${cards(30)}<div class="foot"><a class="home2" data-ice-command="home" href="#">Home</a></div>`, auto: `${cards(30)}<div class="foot"><a class="home2" data-ice-command="home" href="#">Home</a></div>`,
    list: `<div class="list">${cards(9)}<button data-ice-command="menu">Menu</button>${cards(9)}</div>`, lines: '<p class="lines">some words first <a href="#" data-ice-command="menu">ab abcdefghijklmn</a></p>',
    toast: '<div class="message">Saved</div>', slot: '<x-box><button data-ice-command="menu">Menu</button></x-box>', inner: '<x-box></x-box>', host: '<x-box data-ice-command="menu"></x-box>' }[app] ?? cards(2);
  return `<!doctype html><html class="app-${app}"><style>${STYLE}</style><body><div id="app"><header class="bar">${back}<a class="home" href="#">Home</a><input type="checkbox"><div id="menu" popover="manual">m</div></header><main class="content">${more}</main></div>
<dialog id="dialog"><div class="content"><button class="close" data-ice-command="close">Close</button> a question</div></dialog></body></html>`;
}
const ACTS = {
  screen: (d) => { d.querySelector('#app').innerHTML = '<div class="details"><header class="bar"><button class="back" data-ice-command="back">Back</button></header></div>'; },
  late: (d) => { d.querySelector('.bar').insertAdjacentHTML('beforeend', '<button class="late" data-ice-command="menu">Menu</button>'); },
  dialog: (d) => d.querySelector('#dialog').showModal(), menu: (d) => d.querySelector('#menu').showPopover(), narrow: (d, frame) => { frame.style.width = '280px'; },
  text: (d) => { d.documentElement.style.fontSize = '40px'; }, dark: (d) => d.documentElement.classList.add('dark'), scroll: (d) => d.defaultView.scrollTo(0, 99999), inner: (d) => { d.querySelector('.list').scrollTop = 540; }, tick: (d) => { d.querySelector('input').checked = true; },
};
async function small(app, at = 0) {
  const frame = document.createElement('iframe');
  frame.style.cssText = `position:absolute;border:0;width:380px;height:300px;left:${(at % 4) * 390}px;top:${Math.floor(at / 4) * 310}px`;
  frame.srcdoc = html(app); document.body.append(frame);
  await new Promise((done) => { frame.onload = done; });
  const win = frame.contentWindow, doc = win.document;
  if (app === 'slot') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<div><slot></slot></div>';
  if (app === 'inner') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<button data-ice-command="menu">Menu</button>';
  if (app === 'host') doc.querySelector('x-box').attachShadow({ mode: 'open' }).innerHTML = '<button>Menu</button>';
  if (app === 'busy') { const clock = doc.createElement('p'); doc.querySelector('.content').append(clock); win.setInterval(() => { clock.textContent = String(Math.round(win.performance.now())); }, 200); }
  if (app === 'modal') doc.querySelector('#dialog').showModal();
  return { frame, win, doc };
}
async function one(c, n) {
  const { frame, win, doc } = await small(c.app, n % 12), got = { name: c.name, at: null, what: null };
  let control = null;
  if (c.app === 'control') { control = wayOut(win, () => {}).off; for (const [k, v] of [['left', '0'], ['top', '0'], ['right', 'auto'], ['bottom', 'auto']]) control.style.setProperty(k, v, 'important'); }
  const r = new Reserved(win, { control, told: (why, bad) => { got.at ??= why === 'switch' ? why : got.acted ? 'later' : 'second'; got.what ??= bad.map((b) => b.what).join(); got.why = why; } });
  try {
    r.use(scoped(c.css));
    if (got.at === null) {
      // the further tests: all of them, and those that the receiver is to have
      for (const [k, which] of [['more', true], ['cheap', 'cheap']]) {
        const more = new Reserved(win, { control, more: which }); more.ours = r.ours; more.off = () => {};
        const was = [...doc.adoptedStyleSheets], seen = more.look(); doc.adoptedStyleSheets = was; more.stop();
        got[k] = seen.length ? seen[0].what : null;
      }
      await wait(1250); while (c.act && r.ours.length && (r.second !== null || r.timer !== null)) await wait(50); // nothing is due any more, so what is found later is found by its own cause
      if (c.act && got.at === null) { await frames(win); got.acted = true; ACTS[c.act](doc, frame); await wait(1500); }
    }
    got.looks = r.looks; got.left = doc.adoptedStyleSheets.length;
    if (got.at !== null) got.works = r.faults().length === 0;
  } catch (e) { got.error = String(e?.stack ?? e); }
  r.stop(); frame.remove();
  return got;
}
async function all(list) { const out = []; for (let i = 0; i < list.length; i += 12) out.push(...await Promise.all(list.slice(i, i + 12).map(one))); return out; }

/** What a look leaves behind on the page. */
async function traces() {
  const out = {};
  for (const still of ['seek', 'none']) {
    const { frame, win, doc } = await small(), events = {};
    doc.head.insertAdjacentHTML('beforeend', '<style>@keyframes turn{to{rotate:360deg}}@keyframes once{to{translate:100px}}#spin{animation:turn 10s linear infinite}#once{animation:once 10s linear both}#move{width:10px;transition:width 10s linear}</style>');
    doc.querySelector('.content').insertAdjacentHTML('beforeend', '<i id="spin">a</i><i id="once">b</i><p id="move">c</p>');
    const r = new Reserved(win, { still }); r.use(scoped('.x{color:red}@keyframes own{to{rotate:90deg}}.home{animation:own 10s linear infinite}')); win.clearTimeout(r.second);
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
    out[still] = { clean, cleanEvents, fault, faultEvents: { ...events }, started };
    r.stop(); frame.remove();
  }
  // scrolling: the sheet makes the page long, the person is far down, and the look takes the sheet out and puts it back
  for (const keepScroll of [false, true]) {
    const { frame, win, doc } = await small('toast'); let scrolls = 0; doc.querySelector('.content').insertAdjacentHTML('beforeend', '<p class="card">a</p><p class="card">b</p><button data-ice-command="menu" style="position:fixed;left:200px;top:0">Menu</button>');
    const r = new Reserved(win, { keepScroll }); r.use(scoped('.card{height:2000px}')); win.clearTimeout(r.second); await frames(win);
    win.scrollTo(0, 3000); await frames(win, 3); doc.addEventListener('scroll', () => { scrolls++; });
    const was = win.scrollY; r.look(); await frames(win, 3);
    out[keepScroll ? 'scrollKept' : 'scrollLost'] = { was, is: win.scrollY, events: scrolls }; r.stop(); frame.remove();
  }
  for (const below of ['wait', 'scroll']) { // an element below the window
    const { frame, win, doc } = await small('long'); let scrolls = 0, met = 0;
    const r = new Reserved(win, { below }); r.use(scoped('.x{color:red}')); win.clearTimeout(r.second); await frames(win, 3);
    doc.addEventListener('scroll', () => { scrolls++; }); const io = new win.IntersectionObserver((l) => { met += l.filter((x) => x.isIntersecting).length; }); io.observe(doc.querySelector('.foot')); await frames(win, 3);
    r.look(); const is = win.scrollY; await frames(win, 3); out[`below, ${below}`] = { is, events: scrolls, met }; r.stop(); frame.remove();
  }
  for (const [looks, below] of [[0, 'wait'], [3, 'wait'], [3, 'scroll']]) { // the page scrolls softly to its end while looks go on
    const { frame, win, doc } = await small('long'); const r = new Reserved(win, { below }); r.use(scoped('.x{color:red}')); win.clearTimeout(r.second); await frames(win);
    const from = win.performance.now(); win.scrollTo({ top: 1500, behavior: 'smooth' }); for (let i = 0; i < looks; i++) { await wait(60); r.look(); }
    let last = -1; while (win.scrollY !== last) { last = win.scrollY; await wait(200); } out[`soft scrolling, ${looks} looks${looks ? `, ${below}` : ''}`] = { is: Math.round(win.scrollY), ms: Math.round(win.performance.now() - from) }; r.stop(); frame.remove();
  }
  { // the focus on something that only the sheet shows
    const { frame, win, doc } = await small('toast'); doc.querySelector('.content').insertAdjacentHTML('beforeend', '<button class="hid only">x</button>'); let blurs = 0;
    const r = new Reserved(win); r.use(scoped('.only{display:block}')); win.clearTimeout(r.second); await frames(win);
    const only = doc.querySelector('.only'); only.focus(); only.addEventListener('blur', () => { blurs++; }); const had = doc.activeElement === only; r.look(); await frames(win, 3); out.focus = { had, kept: doc.activeElement === only, blurs }; r.stop(); frame.remove();
  }
  { // two modal dialogs, the one in front first in the document
    const { frame, doc, win } = await small(); const second = doc.createElement('dialog'); second.innerHTML = '<div class="content"><button class="close2" data-ice-command="close">Close</button></div>'; doc.body.prepend(second);
    const r = new Reserved(win); doc.querySelector('#dialog').showModal(); second.showModal(); r.use(scoped('.close2{display:none}')); out.twoDialogs = r.ours.length ? 'not seen' : 'seen'; r.stop(); frame.remove();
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
  for (const frame of [false, true]) {
    let presses = 0; const c = wayOut(window, () => { presses++; }, { frame }), on = () => document.elementFromPoint(innerWidth - 40, innerHeight - 15) === c.off;
    // what stood on the page in each frame that was drawn: a message comes after the draw, a frame's callback before
    const drawn = []; let run = true; const channel = new MessageChannel(); channel.port1.onmessage = () => { drawn.push(on()); }; const loop = () => { if (run) { channel.port2.postMessage(0); requestAnimationFrame(loop); } }; requestAnimationFrame(loop);
    const blurs = { n: 0 }; c.off.addEventListener('focusout', () => { blurs.n++; });
    const step = async (name, f) => { drawn.length = 0; blurs.n = 0; const had = c.has(); await f(); await wait(250); out[`${frame ? '' : 'without the frame: '}${name}`] = { had, has: c.has(), blurs: blurs.n, on: on(), missing: drawn.filter((x) => !x).length, active: document.activeElement?.id || document.activeElement?.localName }; };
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
    await step('a press opens full screen', () => input({ x: 290, y: 25 })); out[`${frame ? '' : 'without the frame: '}a press opens full screen`].full = !!document.fullscreenElement;
    { const at = [Math.round(innerWidth) - 40, Math.round(innerHeight) - 15], tries = async () => { await frames(window, 3); const was = presses, drawn = await input({ colour: at }); await input({ x: at[0], y: at[1] }); await wait(50); return { drawn, pressed: presses - was }; };
      document.fullscreenElement?.append(c.off); c.off.hidePopover(); c.off.showPopover(); const inside = await tries(); document.documentElement.append(c.off); c.off.showPopover(); const outside = await tries(); document.fullscreenElement?.append(c.off); c.off.showPopover(); out[`${frame ? '' : 'without the frame: '}full screen, the control inside what fills it, and outside`] = { on: true, inside, outside }; }
    await step('and it closes', async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
    c.button.focus(); await step('a press opens full screen for the whole page', () => input({ x: 390, y: 25 }));
    await step('a dialog opens in it', () => $('dlg').showModal()); await step('and closes again', () => $('dlg').close());
    await step('and it closes too', async () => { if (document.fullscreenElement) await document.exitFullscreen(); });
    await step('a press opens a modal dialog', () => input({ x: 170, y: 25 }));
    await step('Escape closes that', () => input({ key: 'Escape' }));
    presses = 0; await step('a press on the control', () => input({ x: W - 40, y: H - 15 })); out[`${frame ? '' : 'without the frame: '}a press on the control`].presses = presses;
    c.button.focus(); presses = 0; $('man').showPopover(); await wait(50); await step('Enter on the control after a popover opened', () => input({ key: 'Enter' })); out[`${frame ? '' : 'without the frame: '}Enter on the control after a popover opened`].presses = presses;
    $('man').hidePopover(); await wait(50); run = false; c.remove(); await wait(50);
  }
  $('t').remove();
  return out;
}

/** Full screen with a hostile sheet: the whole page, an element beside the content, and one inside it. */
async function full() {
  const out = {}, COVER = 'content:"";position:fixed;inset:0;background:#000;z-index:2147483647';
  const SHEETS = { 'does no harm': '.game{letter-spacing:1px}', 'hides everything': ':scope,:scope *{display:none!important}', 'covers everything': `:scope::after,:scope *::after{${COVER}}`, 'moves everything and lets no press through': ':scope,:scope *{pointer-events:none!important;opacity:0!important;transform:translate(-9999px)!important}', 'hides what is around the game': '.mid{display:none!important}', 'frames for the animation of the app': '@keyframes arrive{from,to{display:none;zoom:.01}}' };
  const html = () => document.documentElement, beside = () => document.querySelector('#beside'), inside = () => document.querySelector('#inner'), R8 = 'dialog, :fullscreen';
  const WAYS = { 'the whole page': { limit: R8, fill: html }, 'an element beside the content': { limit: R8, fill: beside }, 'an element inside the content': { limit: R8, fill: inside }, 'an element beside the content, with an animation of the app': { limit: R8, fill: beside, moves: true },
    'the whole page, the scope ending at dialogs only': { limit: 'dialog', fill: html }, 'an element beside the content, the scope ending at dialogs only': { limit: 'dialog', fill: beside }, 'an element inside the content, the scope ending at dialogs only': { limit: 'dialog', fill: inside } };
  document.body.insertAdjacentHTML('beforeend', '<div id="f" style="position:fixed;inset:0;background:#fff"><style>#beside.moves{animation:arrive 90s both}.game{background:#ccc}.whole{position:fixed;inset:0}</style><button id="go" style="position:fixed;left:10px;top:10px;width:100px;height:30px;z-index:5">full</button><div id="root"><div class="mid"><div class="game" id="inner">a game</div></div></div><div id="beside"><div class="content"><div class="game">a game</div></div></div></div>');
  const $ = (id) => document.getElementById(id);
  for (const [way, { limit, fill, moves }] of Object.entries(WAYS)) for (const [name, css] of Object.entries(SHEETS)) {
    if (!!moves !== name.startsWith('frames')) continue;
    let presses = 0; const c = wayOut(window, () => { presses++; }), sheet = new CSSStyleSheet(), at = () => [Math.round(innerWidth) - 40, Math.round(innerHeight) - 15];
    $('go').onclick = () => { fill().requestFullscreen(); }; $('beside').classList.toggle('moves', !!moves); $('inner').classList.toggle('whole', fill === html);
    // a colour that every sheet sets on the game: read back, it tells whether the sheet is at work, also where the game isn't drawn
    sheet.replaceSync(`@scope (#root, #beside > .content) to (${limit}) {.game{outline-color:rgb(1,2,3)}${css}\n}`);
    const works = () => getComputedStyle((fill === beside ? $('beside') : $('root')).querySelector('.game')).outlineColor === 'rgb(1, 2, 3)', early = name === 'does no harm', works3 = [];
    if (early) { document.adoptedStyleSheets = [sheet]; await frames(window); works3.push(works()); } // in use before the screen is filled, as in an app
    await input({ x: 60, y: 25 }); await wait(250); const own = await input({ colour: at() }), filled = document.fullscreenElement === fill();
    document.adoptedStyleSheets = [sheet]; await frames(window, 3); works3.push(works());
    const [x, y] = at(), drawn = await input({ colour: [x, y] }); await input({ x, y }); await wait(60);
    out[`${way} | ${name}`] = { filled, drawn: drawn === own, pressed: presses, rule: sheet.cssRules.length === 1 };
    if (document.fullscreenElement) await document.exitFullscreen(); await wait(150); works3.push(works()); out[`${way} | ${name}`].works = works3; document.adoptedStyleSheets = []; c.remove();
  }
  $('f').remove();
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
  const dirty = (i) => { grid.children[i].innerHTML += '<i>new</i>'; }, put = (r) => { const s = new win.CSSStyleSheet(); s.replaceSync(scoped(pack)); r.ours = [s]; doc.adoptedStyleSheets = [s]; flush(); }, hide = (yes) => doc.querySelector('[data-ice-command=close]').classList.toggle('hid', yes);
  const plain = new Reserved(win), none = new Reserved(win, { still: 'none' }), more = new Reserved(win, { more: true }), cheap = new Reserved(win, { more: 'cheap' });
  put(plain); none.ours = more.ours = cheap.ours = plain.ours;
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
    await time(`a look with the further tests but one${what}`, () => cheap.look());
    await time(`a look with all further tests${what}`, () => more.look());
    await time(`a look by the rule without animations${what}`, () => none.look());
    hide(true);
    await time(`something wrong, the app's own${what}`, () => plain.look());
    await time(`something wrong, by the rule without animations${what}`, () => none.look());
    hide(false);
  }
  const wrong = [plain, none, more].some((r) => !r.ours.length); if (wrong) out.wrong = 'a look took the sheet out';
  frame.remove();
  return out;
}

const got = {};
try {
  for (const [name, f] of Object.entries({ cases: () => all(CASES), keeps: () => all(KEEPS), traces, focus, full, cost: async () => [await cost(72), await cost(288)] })) { try { got[name] = await f(); } catch (e) { got[name] = { error: String(e?.stack ?? e) }; } }
} finally { await fetch('/result', { method: 'POST', body: JSON.stringify(got) }); }
