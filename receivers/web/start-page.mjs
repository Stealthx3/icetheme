// SPDX-License-Identifier: MIT
// What a page does at its start, for `start-measure.mjs`: one way a visit, since a browser runs code slowly the first time.
// Each part is timed by itself with the receiver's own code, so the sum leaves out what `load()` does between the parts.

const { mode, pack, id } = Object.fromEntries(new URLSearchParams(location.search)), root = document.documentElement, t = {};
/** A fixed piece of work, which says how fast this browser is allowed to run just now. */
const work = () => { const from = performance.now(); let x = 1; for (let i = 0; i < 6e6; i++) x = (x * 48271) % 2147483647; return performance.now() - from + (x < 0 ? 1 : 0); };
const part = async (name, f) => { const from = performance.now(), out = await f(); t[name] = performance.now() - from; return out; };
const asked = (r) => new Promise((ok, no) => { r.onsuccess = () => ok(r.result); r.onerror = () => no(r.error); });
const store = async () => { const r = indexedDB.open('packs', 1); r.onupgradeneeded = () => r.result.createObjectStore('packs'); return asked(r); };
/** One record for each pack, so that one look brings all of it. */
const stored = async (name) => { const db = await store(), all = await asked(db.transaction('packs').objectStore('packs').get(name)); db.close(); return all; };
/** When something of the page was drawn first, by the browser's own clock, counted from the start of the visit. */
const drawn = () => new Promise((done) => { const see = () => { const e = performance.getEntriesByName('first-contentful-paint')[0]; if (e) done(e.startTime); else requestAnimationFrame(see); }; see(); });
const code = async (file = '/dist/receivers/web/src/index.js') => { const from = performance.now(), m = await import(file); t.code = performance.now() - from; return m; };
const profile = async () => (await fetch('/profile.json')).json();
const values = (doc, profile, { valueSheet }) => valueSheet(doc, profile, { id: 'web', platformSettings: { 'reduced-motion': '(prefers-reduced-motion: reduce)', contrast: '(prefers-contrast: more), (forced-colors: active)' } }, { registered: {}, without: () => '' });

const MODES = {
  /** Puts every pack into the browser's storage, and its variables beside it, where they can be read before the first draw. */
  async seed() {
    const db = await store(), app = await profile(), v = await import('/dist/receivers/web/src/values.js');
    for (const name of pack.split(',')) {
      const bytes = async (path) => new Uint8Array(await (await fetch(`/packs/${name}/${path}`)).arrayBuffer()), document_ = await bytes('compiled.json'), files = {};
      for (const path of await (await fetch(`/packs/${name}/`)).json()) files[path] = await bytes(path);
      const s = db.transaction('packs', 'readwrite'); s.objectStore('packs').put({ document: document_, files }, name); await new Promise((ok, no) => { s.oncomplete = ok; s.onerror = s.onabort = () => no(s.error); });
      localStorage.setItem(name, values(JSON.parse(new TextDecoder().decode(document_)), app, v));
    }
    db.close();
  },
  async before() { await MODES.svgs((svg, src) => { svg.svgProblems(src); svg.movesByItself(src); }); },
  async after() { await MODES.svgs((svg, src) => { svg.lookAt(src); }); },
  async svgs(f) { const svg = await import('/dist/src/check/svg.js'), s = await stored(pack); await part('svg', () => { for (const [p, b] of Object.entries(s.files)) if (p.endsWith('.svg')) f(svg, svg.utf8Text(b)); }); await drawn(); },
  /** No theme at all. */
  async plain() { t.drawn = await drawn(); },
  /** The variables alone, from what was written down when the pack was checked last. `start-early.js` has put them in before the page had a body. */
  async early() { t.early = window.early; t.drawn = await drawn(); t.shown = getComputedStyle(root).getPropertyValue('--r-color-bg') !== ''; },
  /** The receiver as it is, with the page hidden until the pack is there. */
  async whole(file) {
    const { WebReceiver, browserPage, MissingFile } = await code(file), app = await profile(), receiver = new WebReceiver({ page: browserPage(document), profile: app });
    await part('load', async () => { const s = await stored(pack), r = await receiver.load({ document: async () => s.document, async file(p) { if (!s.files[p]) throw new MissingFile(p); return s.files[p]; } }); if (r.outcome !== 'applied') throw new Error(JSON.stringify(r)); });
    t.since = performance.now(); root.classList.remove('waits'); t.drawn = await drawn();
  },
  /** The same, with the receiver's code in one file, as an app's build would have it. */
  async one() { await MODES.whole('/one.js'); },
  /** Each part by itself. */
  async parts() {
    await code();
    const at = (p) => import(`/dist/${p}.js`), [json, schema, sha, pack_, v, sanitize, anim, compiled, svg] = await Promise.all(['receivers/web/src/json', 'receivers/web/src/schema', 'receivers/web/src/sha256', 'receivers/web/src/pack', 'receivers/web/src/values', 'src/sanitize', 'src/animations', 'src/compiled', 'src/check/svg'].map(at)), app = await profile();
    const s = await part('read', () => stored(pack)), files = new Map(Object.entries(s.files)), all = [...files];
    const doc = await part('json', () => json.parseJsonBytes(s.document));
    await part('schema', () => { const p = schema.schemaProblem('compiled-pack', doc); if (p) throw new Error(p); });
    const text = await part('canonical', () => { const { hash, ...rest } = doc; return new TextEncoder().encode(json.canonicalJson(rest)); });
    await part('hash document', async () => { if (`${await sha.hashOf(text)}` !== doc.hash) throw new Error('another hash'); });
    await part('hash files', async () => { for (const [, b] of all) await sha.hashOf(b); });
    await part('hash all, without HTTPS', () => { for (const b of [text, ...all.map(([, b]) => b)]) sha.sha256(b); }); // the browser's own SHA-256 is there with HTTPS only
    const seen = new Map(pack_.entriesOf(doc).map((e) => [e.path, e])); t.files = seen.size;
    await part('svg', () => { for (const [p, b] of all) if (p.endsWith('.svg')) { const src = svg.utf8Text(b); if (svg.lookAt(src).problems.length) throw new Error(p); } });
    await part('sort files, svg again', () => sanitize.sortFiles(doc, (p) => files.get(p), 'untrusted'));
    await part('size of pictures', () => { for (const { asset } of compiled.assetsOf(doc)) { const m = compiled.mediaOf(asset); if (m?.startsWith('image/') && m !== 'image/svg+xml') v.sizeProblem(m, files.get(asset.path)); } });
    await part('flashes', () => anim.sortAnimations(doc, 'untrusted'));
    const css = await part('write variables', () => values(doc, app, v)); t.css = css.length;
    await part('apply', () => { const sheet = new CSSStyleSheet(); sheet.replaceSync(css); document.adoptedStyleSheets = [sheet]; root.setAttribute('data-ice-pack', 'x'); getComputedStyle(root).getPropertyValue('--r-color-bg'); document.body.getBoundingClientRect(); });
    const pictures = all.filter(([p]) => /\.(svg|png|webp)$/.test(p)); t.pictures = pictures.length;
    await part('decode pictures', () => Promise.all(pictures.map(async ([p, b]) => { const i = new Image(); i.src = URL.createObjectURL(new Blob([b], { type: p.endsWith('.svg') ? 'image/svg+xml' : 'image/png' })); await i.decode(); })));
  },
};
let error; try { await MODES[mode](); t.work = work(); } catch (e) { error = String(e?.stack ?? e); }
const { next } = await (await fetch('/result', { method: 'POST', body: JSON.stringify({ id, t, error }) })).json();
if (next) location.replace(next);
