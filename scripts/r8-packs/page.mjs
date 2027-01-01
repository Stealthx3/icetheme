// SPDX-License-Identifier: MIT
// Runs in the browser. The packs' own style sheets, through the whole web receiver, on pages with the class names and the
// structure of IceRom's classic screens. Sizes stand in for Vuetify's: this is not IceRom itself.
import { WebReceiver, browserPage, httpSource } from '/dist/receivers/web/src/index.js';
import { browserReserved } from '/dist/receivers/web/src/reserved.js';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const ROOTS = ['#app', '.v-overlay-container', 'dialog > .content'];
const STYLE = `*{box-sizing:border-box}html{--v-theme-surface:20,20,20;--v-theme-on-surface:255,255,255;--v-theme-secondary:255,212,0;--v-theme-toplayer:40,40,40;--v-theme-on-toplayer:255,255,255;--v-theme-info:120,190,255;--v-theme-romm-gray:190,190,190;--v-theme-romm-red:255,150,150;--v-theme-primary:90,60,200}
body{margin:0;font:16px/1.5 sans-serif;background:#101010;color:#fff}.v-theme--light{background:#fff;color:#000}button{font:inherit}
.v-btn{position:relative;display:inline-flex;align-items:center;justify-content:center;height:36px;min-width:64px;padding:0 16px;border:0;outline:none;background:#333;color:#fff;max-width:100%;flex:none}.v-btn--icon{width:40px;height:40px;min-width:0;padding:0;border-radius:50%}.v-btn--size-small{height:28px;min-width:50px;padding:0 12px}.v-btn--block{display:flex;width:100%;min-width:100%}.v-btn:disabled{opacity:.26;pointer-events:none}
.v-btn__overlay,.v-chip__underlay{position:absolute;inset:0;pointer-events:none;background:currentColor;opacity:.12}.v-chip{position:relative;display:inline-flex;height:24px;padding:0 10px;align-items:center}
.v-app-bar{position:fixed;top:0;left:0;right:0;height:48px;z-index:1006;display:flex;align-items:center;gap:8px;background:#222;padding:0 4px}.v-main{padding-top:56px}.v-bottom{position:fixed;left:0;right:0;bottom:0;height:48px;z-index:1006;background:#222;display:flex;gap:8px;align-items:center}
.grid{display:grid;grid-template-columns:repeat(auto-fill,minmax(150px,1fr));gap:10px;padding:10px}.v-card{position:relative;background:#282828}.cover{height:190px;background:linear-gradient(red,blue);display:flex;flex-direction:column;justify-content:flex-end}
.text-shadow{text-shadow:1px 1px 3px #000,0 0 3px #000!important}.v-theme--dark .translucent{background:rgba(0,0,0,.5)!important}.v-theme--light .translucent{background:rgba(255,255,255,.5)!important}.scroll{overflow-x:visible!important;overflow-y:auto!important}
.text-primary{color:rgb(90,60,200)!important}.text-blue{color:#2196f3!important}.text-grey{color:#9e9e9e!important}.text-red{color:#f44336!important}
.v-navigation-drawer{position:fixed;top:0;bottom:0;left:0;width:min(400px,100%);z-index:1010;display:flex;flex-direction:column;background:#181818}.v-navigation-drawer__content{flex:1 1 auto;overflow-x:hidden;overflow-y:auto}.v-list{position:relative;padding:8px}.v-list-img{position:absolute;inset:0;overflow:hidden;z-index:0}.v-list-img>i{display:block;height:100%;background:linear-gradient(90deg,#fff,#000)}.v-list-item{position:relative;display:grid;align-items:center;width:100%;min-height:48px;padding:4px 16px;border:0;background:none;color:inherit;text-align:start}.v-list-item-subtitle{opacity:.7}
.v-img{position:relative;overflow:hidden;height:288px;filter:blur(30px);background:linear-gradient(45deg,#fff,#900)}.position-absolute{position:absolute}.bottom-0{bottom:0}.right-0{right:0}
#container{display:flex;flex-wrap:wrap;align-items:center;justify-content:center;min-height:100vh;padding:16px;width:100%;background:linear-gradient(#456,#123)}.form{width:min(500px,100%);padding:32px 20px}.v-field{display:flex;align-items:center;height:48px;margin:12px 0;border-bottom:1px solid #777}.v-field input{flex:1;min-width:0;background:none;border:0;outline:0;color:inherit;height:100%}
#version{position:absolute!important;right:15px!important;bottom:10px!important}#language-selector{position:absolute!important;left:10px!important;bottom:10px!important}.auth{position:relative}
.v-overlay-container{position:relative;z-index:2400}.v-overlay{position:fixed;inset:0;display:flex;align-items:center;justify-content:center;z-index:9999}.v-overlay__scrim{position:fixed;inset:0;background:#000;opacity:.5}.v-overlay__content{position:relative;width:min(600px,94%);max-height:88%;display:flex;flex-direction:column}.v-overlay__content>.v-card,dialog .v-card{display:flex;flex-direction:column;min-height:0;max-height:100%}.v-toolbar{display:flex;justify-content:flex-end;align-items:center;min-height:48px;flex:none;background:#282828}.v-card-text{flex:1 1 auto;min-height:0}
dialog{width:min(600px,94%);max-height:88%;padding:0;border:0}dialog>.content{max-height:60vh;display:flex;flex-direction:column}.sticky{position:sticky;top:0;z-index:2;height:44px;background:#222}
.md-editor{--md-bk-color:#fff;--md-color:#3f4a54;background:var(--md-bk-color);color:var(--md-color);padding:10px}.vuepress-theme{--md-theme-color:#333;--md-theme-link-color:#08c;color:var(--md-theme-color)}.vuepress-theme a{color:var(--md-theme-link-color)}`;

/** A marked button. Its class is for the hostile sheet of the counter-check. */
const cmd = (id, text, cls = 'v-btn', more = '') => `<button class="cmd ${cls}" data-ice-command="${id}" ${more}><span class="v-btn__overlay"></span><span>${text}</span></button>`;
const many = (n, f) => Array.from({ length: n }, (_, i) => f(i)).join('');
const bar = `<header class="v-app-bar">${cmd('back', '&lt;', 'v-btn v-btn--icon')}${cmd('home', 'Home')}${cmd('menu', 'Menu', 'v-btn bg-toplayer')}</header>`;
const cards = (n) => many(n, (i) => `<div class="v-card"><div class="cover"><p class="translucent text-shadow">Name ${i}</p><div><span class="v-chip translucent bg-toplayer text-red"><span class="v-chip__underlay"></span>chip</span>${i % 4 === 1 ? cmd('home', '*', 'v-btn v-btn--size-small translucent text-shadow') : ''}</div></div><p class="text-grey">text</p>${i % 7 === 2 ? cmd('menu', 'More', 'v-btn v-btn--size-small text-primary') : ''}</div>`);
const fields = (n) => many(n, (i) => `<label class="v-field${i ? '' : ' v-field--focused'}"><input aria-label="f${i}"></label>`);
const rows = (n) => many(n, (i) => cmd(['accessibility', 'home', 'menu'][i % 3], `<span class="text-shadow">Row ${i}</span><span class="v-list-item-subtitle">one<span class="v-list-item-subtitle text-blue">two</span></span>`, 'v-list-item'));
const notes = (theme) => `<div class="md-editor md-editor-previewOnly" data-theme="${theme}"><div class="vuepress-theme"><p>Summary <a href="#a">link</a> <code>x</code></p>${cmd('back', 'Back in a note')}</div></div><div class="md-editor" data-theme="${theme}">an editor ${cmd('home', 'Home in an editor')}</div>`;
const gallery = `${bar}<main class="v-main"><div class="grid">${cards(60)}</div></main><footer class="v-bottom">${cmd('quit', 'Quit')}${cmd('accessibility', 'Aa', 'v-btn v-btn--icon')}</footer>`;
const dialogBody = (tag) => `<div class="v-card"><div class="v-toolbar bg-toplayer">${cmd('back', 'x', 'v-btn v-btn--size-small')}</div><div class="v-card-text scroll"><div class="sticky bg-toplayer">${cmd('menu', 'Stays', 'v-btn bg-toplayer')}</div><div class="grid">${cards(12)}</div>${rows(9)}${notes('dark')}</div><div class="v-toolbar bg-toplayer">${cmd('quit', tag, 'v-btn bg-toplayer text-red')}</div></div>`;
const form = (n, tall) => `<div class="auth"><div id="container"><div class="v-card translucent form">${fields(n)}<button class="v-btn bg-toplayer" disabled></button>${cmd('home', 'Sign in', 'v-btn v-btn--block bg-toplayer')}${cmd('accessibility', 'Large text', 'v-btn v-btn--block', 'disabled aria-disabled="true" hidden')}<p><a class="text-blue" href="#b">Forgot</a></p>${cmd('back', 'Back', 'v-btn v-btn--block')}${tall ? `<div class="v-card-text scroll" style="height:160px">${fields(6)}${many(6, (i) => cmd('menu', `Step ${i}`, 'v-btn bg-toplayer'))}</div>` : ''}</div></div><div id="language-selector">${cmd('accessibility', 'Language', 'v-btn v-btn--size-small')}</div><span id="version" class="text-shadow">${cmd('menu', '2.0', 'v-btn v-btn--size-small')}</span></div>`;
const plainRows = many(24, (i) => (i % 9 === 1 ? cmd('accessibility', `Row ${i}`, 'v-list-item') : `<button class="v-list-item"><span class="text-shadow">Row ${i}</span></button>`));
const drawerOf = (list) => `${bar}<main class="v-main"><div class="grid">${cards(12)}</div></main><nav class="v-navigation-drawer"><div class="v-navigation-drawer__content"><div class="v-list"><div class="v-list-img"><i></i></div>${cmd('accessibility', 'The name', 'v-list-item text-shadow')}</div><div class="v-list">${list}</div></div><div>${cmd('quit', 'Log out', 'v-btn v-btn--block bg-toplayer text-red')}</div></nav>`;
const drawer = drawerOf(plainRows);
const details = `${bar}<main class="v-main"><div class="v-card"><div class="v-img background-image"></div><div class="position-absolute bottom-0 right-0">${cmd('back', '&lt;', 'v-btn v-btn--size-small')}${cmd('home', '&gt;', 'v-btn v-btn--size-small')}</div></div>${notes('light')}<div class="v-card-text scroll" style="height:260px"><div class="sticky"></div>${rows(20)}</div><div class="grid">${cards(8)}</div></main>`;
export const PAGES = {
  'a gallery under a fixed bar': { html: gallery },
  'the details of a game': { html: details },
  'the settings drawer with its list': { html: drawer },
  'the same with every row marked': { html: drawerOf(rows(24)), full: true },
  'the sign-in page': { html: form(2) },
  'a long setup form with a list in it': { html: form(9, true) },
  'an overlay dialog with a list': { html: gallery, over: `<div class="v-overlay"><div class="v-overlay__scrim"></div><div class="v-overlay__content">${dialogBody('Close')}</div></div>` },
  'a modal <dialog> with a list': { html: gallery, dialog: dialogBody('Close') },
  'the new interface, which the sheet leaves alone': { html: gallery, v2: true },
  // where the sheet does hide something: it has to go out here
  'a marked button inside the picture of the name': { html: drawer.replace('<i></i>', cmd('home', 'In the picture', 'v-btn', 'style="position:absolute;right:0;top:0"')).replace('<div class="v-list-img">', '<div class="v-list-img" style="z-index:3">'), goes: true },
  'a marked button inside the blurred cover': { html: details.replace('background-image"></div>', `background-image" style="filter:none">${cmd('home', 'In the cover')}</div>`), goes: true },
};
const SIZES = { desktop: [1100, 800], short: [1000, 400], phone: [360, 640] };

const snapshot = (doc, win) => [...doc.querySelectorAll('body *')].map((e) => { const s = win.getComputedStyle(e); return ['color', 'backgroundColor', 'opacity', 'visibility', 'textShadow', 'borderBottomWidth', 'outlineWidth', 'outlineStyle', 'paddingLeft', '--md-bk-color', '--md-color', '--md-theme-link-color', '--v-medium-emphasis-opacity'].map((k) => (k.startsWith('--') ? s.getPropertyValue(k) : s[k])).join('|'); });
async function one({ pack, hostile, page, size, mode }, given, n) {
  const def = PAGES[page], frame = document.createElement('iframe'), [w, h] = SIZES[size], got = { pack, page, size, mode, hostile, told: [], away: [], looks: 0, wrong: [], steps: 0, used: [] };
  frame.style.cssText = `position:absolute;border:0;left:${(n % 3) * 20}px;top:0;width:${w}px;height:${h}px`; frame.src = '/frame.html';
  await new Promise((done) => { frame.onload = done; document.body.append(frame); });
  const win = frame.contentWindow, doc = frame.contentDocument; let receiver;
  try {
    doc.documentElement.className = def.v2 ? 'r-v2' : '';
    const style = doc.createElement('style'); style.textContent = STYLE; doc.head.append(style);
    doc.body.innerHTML = `<div id="app"><div class="v-application v-theme--${mode}">${def.html}</div></div><div class="v-overlay-container v-theme--${mode}"></div>${def.dialog ? `<dialog><div class="content v-theme--${mode}">${def.dialog}</div></dialog>` : ''}`;
    const inner = browserPage(doc), faults = () => browserReserved(doc).faults?.() ?? null;
    const look = (sheets, moving) => { got.looks++; const b = inner.look(sheets, moving); for (const x of b) got.wrong.push(`${x.command}: ${x.what}${x.unsure ? ' (unsure)' : ''}`); return b; };
    receiver = new WebReceiver({ page: { ...inner, look }, profile: given.profile, styleSheets: { roots: ROOTS, control: 'Theme off', off: (x) => got.told.push(`${x.because} ${x.commands.join()}`), away: (_, why) => got.away.push(why) } });
    const plain = snapshot(doc, win), name = `${pack}${hostile ? '-hostile' : ''}`;
    const r = await receiver.load(httpSource(new URL(`/packs/${name}/`, location.href).href), { answer: { pack: given.hashes[name], 'style-sheet': true } });
    got.outcome = r.outcome; got.atSwitch = receiver.state().sheets.length; got.withheld = receiver.state().withheld;
    const styled = snapshot(doc, win); got.changed = styled.filter((x, i) => x !== plain[i]).length;
    const cover = () => { for (const s of doc.adoptedStyleSheets) for (const scope of s.cssRules) if (/^@scope/.test(scope.cssText)) { const walk = (rules) => { for (const r of rules) { const own = r.selectorText?.replace(/^&\s*/, ''); if (r.style?.length && own) { for (const part of own.split(/,\s*(?:&\s*)?/)) if (!got.used.includes(part) && doc.querySelector(part)) got.used.push(part); got.rules = [...new Set([...got.rules ?? [], ...own.split(/,\s*(?:&\s*)?/)])]; } if (r.cssRules) walk(r.cssRules); } }; walk(scope.cssRules[0]?.cssRules ?? []); } };
    cover();
    const smallest = () => { for (const e of doc.querySelectorAll('.cmd')) { const b = e.getBoundingClientRect(); if (b.width && (!got.smallest || Math.min(b.width, b.height) < got.smallest[0])) got.smallest = [Math.round(Math.min(b.width, b.height)), e.textContent]; } };
    smallest();
    if (!hostile && !def.goes) {
      const step = async (what, f, part) => { const at = part?.scrollTop, n = got.looks; await f(); got.steps++; await wait(1000); if (part && part.scrollTop !== at) { got.moved = (got.moved ?? 0) + 1; if (got.looks === n) got.unlooked = what; } cover(); const s = receiver.state(); if (s.sheets.length !== 1 && !got.lost) got.lost = `${what}: ${s.withheld}`; };
      if (def.over) await step('the dialog opens', () => { doc.querySelector('.v-overlay-container').innerHTML = def.over; });
      if (def.dialog) await step('the dialog opens', () => doc.querySelector('dialog').showModal());
      const parts = () => [doc.scrollingElement, ...doc.querySelectorAll('.scroll, .v-navigation-drawer__content')].filter((e) => e.scrollHeight > e.clientHeight + 4);
      for (const part of parts()) {
        const top = part === doc.scrollingElement ? 48 : part.getBoundingClientRect().top + (part.querySelector('.sticky') ? 44 : 0), held = [...part.querySelectorAll('.cmd')].filter((e) => !e.closest('.v-app-bar, .v-bottom, .sticky, .v-navigation-drawer') || part.matches('.v-navigation-drawer__content'));
        for (const e of [held[Math.floor(held.length / 3)], held.at(-3)]) for (const off of [-60, -24, -6, 3, 14]) if (e) await step(`scrolled, a button ${off} from the bar`, () => { const b = e.getBoundingClientRect(); part.scrollTop += b.top + b.height / 2 - top - off; }, part);
        await step('scrolled to the end', () => { part.scrollTop = part.scrollHeight; }, part);
        await step('scrolled back', () => { part.scrollTop = 0; }, part);
      }
      got.parts = parts().length;
      await step('a button has the focus', () => [...doc.querySelectorAll('#container .cmd, .cmd')][0]?.focus());
      await step('the other mode', () => { for (const e of doc.querySelectorAll('.v-theme--dark, .v-theme--light')) { e.classList.toggle('v-theme--dark'); e.classList.toggle('v-theme--light'); } });
      await step('text twice as large', () => { doc.body.style.fontSize = '32px'; });
      await step('narrower', () => { frame.style.width = `${Math.round(w * 0.7)}px`; });
      await step('lower', () => { frame.style.height = `${Math.round(h * 0.6)}px`; });
      await wait(1200);
      smallest();
    }
    got.end = receiver.state().sheets.length; got.withheldAtEnd = receiver.state().withheld; if (got.withheldAtEnd === 'no-place') { const c = browserReserved(doc).off('Theme off', () => {}); got.roomWithout = c.show(); c.hide(); } got.faults = faults()?.map((x) => `${x.command}: ${x.what}`) ?? 'unknown';
  } catch (e) { got.error = String(e?.stack ?? e); }
  try { receiver?.close(); } catch { /* the page goes anyway */ }
  frame.remove(); return got;
}
const given = await (await fetch('/given.json')).json(), cases = [], out = [];
for (const pack of given.packs) for (const [page, def] of Object.entries(PAGES)) for (const size of Object.keys(SIZES)) { const mode = pack.endsWith('light') ? 'light' : 'dark'; cases.push({ pack, page, size, mode, hostile: false }); if (!def.v2 && !def.goes) cases.push({ pack, page, size, mode, hostile: true }); }
let error; try { let next = 0; await Promise.all(Array.from({ length: 6 }, async (_, n) => { while (next < cases.length) { const i = next++; out[i] = await one(cases[i], given, n); } })); } catch (e) { error = String(e?.stack ?? e); }
await fetch('/result', { method: 'POST', body: JSON.stringify({ out, error }) });
