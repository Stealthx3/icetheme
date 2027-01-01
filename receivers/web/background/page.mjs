// SPDX-License-Identifier: MIT
// The trial's page: changes one picture after the other, each time beside a mark that changes in the same step. It sees nothing itself; `watch.mjs` looks at the screen.
// It is sent to the browser as text, so it uses nothing from outside itself but what `given` holds.

/** The ways to change a picture, and what has to be true before. `held` is an `Image` that the page keeps, as the web receiver does for an <img>. */
export const WAYS = {
  'background, not loaded before': { on: 'background' },
  'background, loaded and held': { on: 'background', held: true },
  'background, decoded and held': { on: 'background', held: true, decoded: true },
  'background, the next one under it': { on: 'background', held: true, under: true },
  '<img>, loaded and held': { on: 'img', held: true },
  '<img>, decoded and held': { on: 'img', held: true, decoded: true },
};
/** What comes in the place of the picture that moves. `from`: where its bytes are; `wait`: how long a change is watched. */
export const PICTURES = {
  small: { from: 'blob', wait: 250 }, 'many shapes': { from: 'blob', wait: 900 }, 'large PNG': { from: 'blob', wait: 900 },
  'slow server': { from: 'server', wait: 300 }, 'slow server, no-store': { from: 'server', wait: 800 },
  'one that moves, for the own one': { from: 'blob', wait: 250, start: true },
};
export const PLACES = ['in view', 'scrolled into view in the same step', 'scrolled into view later', 'shown in the same step', 'on a blurred layer'];
/** Made wrong on purpose, for one frame. If these aren't seen, nothing that the trial says counts. */
export const CONTROLS = ['the old one for one frame', 'nothing for one frame'];

/** Every kind of try. */
export function cases() {
  const all = CONTROLS.map((control) => ({ way: 'background, loaded and held', picture: 'small', place: 'in view', control }));
  for (const way of Object.keys(WAYS)) for (const [picture, { from, start }] of Object.entries(PICTURES)) for (const place of PLACES) {
    if (!WAYS[way].held && place !== 'in view') continue; // this one is known to fail, and only shows how
    if (start && (place !== 'in view' || !WAYS[way].held)) continue;
    if (from === 'server' && !PLACES.slice(0, 2).includes(place)) continue;
    all.push({ way, picture, place });
  }
  return all;
}

/** Runs in the page. `given`: `cases`, `ways`, `pictures`, `repeats`, and the stage's `size` and `colour`. */
export async function run(given) {
  const wait = (ms) => new Promise((done) => { setTimeout(done, ms); }), frame = () => new Promise((done) => { requestAnimationFrame(done); });
  const ask = async (what, body = {}) => { const r = await fetch(`/${what}`, { method: 'POST', body: JSON.stringify(body) }); if (!r.ok) throw new Error(await r.text()); return r.json(); };
  const bytes = {}; for (const name of ['own', 'moving', 'small', 'many shapes', 'large PNG']) bytes[name] = await (await fetch(`/picture/${encodeURIComponent(name)}`)).blob();
  const stage = document.querySelector('.stage'); let number = 0;
  stage.style.background = `rgb(${given.colour})`; await wait(1500); await ask('find'); stage.style.background = '';
  for (let n = 0; n < given.repeats; n++) for (const [index, one] of given.cases.entries()) {
    const way = given.ways[one.way], picture = given.pictures[one.picture], addresses = [], images = [];
    const blob = (name) => { const a = URL.createObjectURL(bytes[name]); addresses.push(a); return a; };
    const load = async (address, decoded) => { const i = new Image(); images.push(i); await new Promise((ok, no) => { i.onload = ok; i.onerror = () => no(new Error(`${one.picture} didn't load`)); i.src = address; }); if (decoded) await i.decode(); };
    const first = blob(picture.start ? 'own' : 'moving'), next = picture.start ? blob('moving') : picture.from === 'blob' ? blob(one.picture) : `/slow/${one.picture.includes('no-store') ? 'not' : 'kept'}/${++number}.svg`;
    await load(first, true);
    const row = document.createElement('div'), mark = document.createElement('i'), e = document.createElement(way.on === 'img' ? 'img' : 'b'); row.className = 'row'; mark.className = 'mark'; e.className = 'picture'; row.append(mark, e);
    const show = (address) => { if (way.on === 'img') e.setAttribute('src', address); else e.style.backgroundImage = address && `url("${address}")`; };
    let appear = () => {};
    if (one.place.startsWith('scrolled')) { const s = document.createElement('div'), space = document.createElement('div'); s.className = 'scroll'; space.className = 'space'; s.append(space, row); stage.append(s); appear = () => { s.scrollTop = 1e6; }; }
    else stage.append(row);
    if (one.place.startsWith('shown')) { row.style.display = 'none'; appear = () => { row.style.display = ''; }; }
    if (one.place.includes('blurred')) row.classList.add('layer');
    show(first);
    if (way.under) { e.style.backgroundImage = `url("${first}"), url("${next}")`; e.style.backgroundSize = 'cover, 0 0'; }
    if (way.held) await load(next, way.decoded);
    await wait(150); await ask('from'); await wait(40); await frame();
    // one step: the picture, the mark, and where it has to, the place
    const change = () => { if (way.under) e.style.backgroundSize = ''; show(next); };
    if (one.control) { if (one.control.startsWith('nothing')) show(''); mark.classList.add('after'); await frame(); change(); }
    else { change(); mark.classList.add('after'); if (one.place.endsWith('later')) await wait(300); appear(); }
    await wait(picture.wait + (way.held ? 0 : 700));
    await ask('to', { index, want: picture.start ? 'moving' : 'still' });
    stage.replaceChildren(); for (const a of addresses) URL.revokeObjectURL(a); await frame();
  }
}
