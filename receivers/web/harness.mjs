#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The web receiver's conformance harness (spec/harness-protocol.md): the receiver itself, over a page without a browser and
// a `fetch` that reads the case's folder. It reads packs as a page does, by address, and so sees no links (`files: false`).
//   node scripts/conformance.mjs --harness "node receivers/web/harness.mjs" --receiver web
// Two things are not the receiver's own: `profile` answers with the compiler's check, which an app runs when it is built
// (the protocol allows that), and lines are read as the reference harness reads them.
import fs from 'node:fs';
import path from 'node:path';
import roles from '../../spec/roles.json' with { type: 'json' };
import { validateProfile } from '../../dist/src/profile.js';
import { hooksOf } from '../../dist/src/animations.js';
import { targetsOf } from '../../dist/src/targets.js';
import { WebReceiver, drawStart, httpSource, SPEC, startKey } from '../../dist/receivers/web/src/index.js';
import { canonicalJson, parseJson, parseJsonBytes } from '../../dist/receivers/web/src/json.js';
import { checkPack } from '../../dist/receivers/web/src/pack.js';
import { startOn } from '../../dist/receivers/web/src/start.js';
import { cssValue, inDefault, targetValues, tokensIn } from '../../dist/receivers/web/src/values.js';
import { lines } from '../../scripts/lines.mjs';

const page = () => ({
  sheet: (text) => ({ text }), empty() {}, font: async () => ({}), dropFont() {}, address: (_, media) => `blob:${media}`, dropAddress() {},
  show() {}, holds: () => false, marks: () => ({ around() {}, end() {} }), now: () => 0, animate: () => ({ cancel() {}, over() {}, gone: () => false }), shows: () => false, reducedMotion: () => false, start: () => null, value: () => '', watch: () => () => {},
});
const profile = { format: 'icetheme-app-profile', spec: '0.2.0', app: 'harness', receiver: 'web', version: '1.0.0', web: { scopes: [':root'] }, roles: {}, capabilities: { 'web-css': 1, fonts: 1, 'image-slots': 1 } };
/** The pack's folder as a server would give it. */
const BASE = 'https://pack.invalid/';
const folder = (compiled) => httpSource(BASE, async (url) => {
  const file = path.join(path.dirname(compiled), decodeURIComponent(new URL(url).pathname.slice(1)));
  try { return new Response(fs.readFileSync(file)); } catch { return new Response(null, { status: 404 }); }
});
const checked = (compiled) => checkPack(folder(compiled), new AbortController().signal);

const ops = {
  hello: () => ({ protocol: 1, receiver: 'web', spec: SPEC, files: false, stills: 'cut' }),
  canonicalize({ json }) { try { return { canonical: canonicalJson(parseJson(json)) }; } catch (e) { return { refused: e.message }; } },
  async load({ compiled, trust }) {
    const r = await new WebReceiver({ page: page(), profile, trustOf: () => trust }).load(folder(compiled));
    return r.outcome === 'applied' ? { outcome: 'accepted', refusals: [] } : { outcome: r.outcome, refusals: r.refusals.map((x) => x.rule), detail: r.refusals.map((x) => x.message) };
  },
  profile({ profile: file }) {
    let problems;
    try { problems = validateProfile(parseJsonBytes(fs.readFileSync(file))); } catch (e) { problems = [{ rule: 'schema', message: e.message }]; }
    return problems.length ? { outcome: 'refused', refusals: [...new Set(problems.map((p) => p.rule))], detail: problems.map((p) => p.message).slice(0, 3) } : { outcome: 'accepted', refusals: [] };
  },
  async lengths({ compiled, profile: file, contexts, pin }) {
    const { doc } = await checked(compiled), app = parseJsonBytes(fs.readFileSync(file)), typeOf = new Map(roles.roles.map((r) => [r.id, r.type]));
    const asked = targetsOf(app).filter((t) => (t.kind === 'appToken' ? app.appTokens[t.path.split('/')[2]].type : t.kind === 'derive' || t.kind === 'alias' ? null : typeOf.get(t.from)) === 'dimension').map((t) => t.name);
    const all = targetValues(doc, app, contexts, { registered: {}, without: () => '' }, app.pins?.[pin]);
    return { lengths: Object.fromEntries(asked.filter((t) => all.has(t)).map((t) => [t, all.get(t)])) };
  },
  async colors({ compiled, contexts, tokens }) {
    const { doc } = await checked(compiled), held = tokensIn(doc, contexts); // no profile comes with the question, so what a variant lacks is the default's
    return { colors: Object.fromEntries(tokens.map((t) => [t, `#${cssValue(held[t] ?? inDefault(doc, t), { name: t, format: 'rgb-channels' }, { registered: {}, without: () => '' }).split(' ').map((n) => Number(n).toString(16).padStart(2, '0')).join('')}`])) };
  },
  async sanitize({ compiled, trust, consent, reducedMotion, lowPower, note }) {
    const receiver = new WebReceiver({ page: page(), profile, trustOf: () => trust });
    receiver.setReducedMotion(reducedMotion === true); if (lowPower === true) receiver.setContexts({ motion: 'low' });
    const r = await receiver.load(folder(compiled), { answer: consent });
    if (r.outcome !== 'applied') return { error: JSON.stringify(r) };
    if (note) receiver.sheetsOff();
    const needs = {};
    for (const { for: need, files } of r.waiting) for (const f of files) (needs[f] ??= []).push(need);
    return { refused: r.declined.map((d) => d.path), consent: needs, used: receiver.usable(), detail: r.declined.map((d) => d.message) };
  },
  async pictures({ compiled, slots, trust, consent, reducedMotion, lowPower, note, marked }) {
    const held = new Map(), elements = slots.map((slot) => [slot, { src: 'own', srcset: null, decoding: null }]); let n = 0;
    const on = { ...page(), holds: () => marked === true, address: (bytes) => { held.set(`blob:${++n}`, bytes); return `blob:${n}`; }, dropAddress: (a) => { held.delete(a); }, picture: (e) => ({ ...e }), putPicture: (e, what) => { Object.assign(e, typeof what === 'string' ? { src: what } : what); }, releasePicture() {},
      keepsPicture: (e, address) => e.src === address, loadPicture: (_, done) => { queueMicrotask(() => done(true)); return () => {}; } };
    const receiver = new WebReceiver({ page: on, profile: { ...profile, slots, capabilities: { ...profile.capabilities, backgrounds: 1 } }, trustOf: () => trust });
    receiver.setReducedMotion(reducedMotion === true); if (lowPower === true) receiver.setContexts({ motion: 'low' });
    for (const [slot, e] of elements) receiver.show(e, slot);
    const r = await receiver.load(folder(compiled), { answer: consent });
    if (r.outcome !== 'applied') return { error: JSON.stringify(r) };
    if (note) receiver.sheetsOff();
    const said = receiver.state().pictures; // the receiver's word for which file it is; what stands there is read from the element
    return { pictures: Object.fromEntries(elements.map(([slot, { src }]) => { const { file, still } = said.find((p) => p.slot === slot), bytes = held.get(src); return [slot, bytes === undefined ? null : { file, ...(still ? { still, text: new TextDecoder().decode(bytes) } : {}) }]; })) };
  },
  /** Visits one after the other: what the one before stored is drawn by the early script, and then the receiver comes. */
  async start({ compiled, next, change, text, contexts = {}, tokens }) {
    const store = { text: null }, names = tokens.map((t) => `--ice-${t.replace(/\./g, '-')}`), modes = Object.entries(parseJsonBytes(fs.readFileSync(compiled)).modifiers ?? {}).filter(([m]) => Object.hasOwn(contexts, m));
    // an app that shows the contexts it chooses by attributes of its own on the root element
    const app = { ...profile, web: { scopes: [':root&'] }, contexts: Object.fromEntries(modes.map(([m, { contexts: all }]) => [m, { source: 'app', values: Object.fromEntries(all.map((c) => [c, { condition: `[data-app-${m}="${c}"]` }])) }])) };
    /** One start of the app. Gives what stands there before the check and after it. */
    const visit = async (from, { build = '1', person = 'a', pack, chosen = {} } = {}) => {
      const attributes = new Map(modes.map(([m, d]) => [`data-app-${m}`, chosen[m] ?? d.default])), holds = (s) => [...s.matchAll(/\[([\w-]+)="([^"]*)"\]/g)].every(([, n, v]) => attributes.get(n) === v); let shown = [];
      const document = { adoptedStyleSheets: [], querySelector: () => null, defaultView: { performance, clearTimeout, setTimeout: (f, ms) => setTimeout(f, ms).unref(), CSSStyleSheet: class { replaceSync(t) { this.text = t; } }, matchMedia: () => ({ matches: false }) },
        documentElement: { matches: holds, getAttributeNames: () => [...attributes.keys()], setAttribute: (n, v) => attributes.set(n, v), removeAttribute: (n) => attributes.delete(n) } };
      // the last rule whose contexts are all on the root element counts, as in a browser: each is at least as specific as the ones before
      const seen = () => {
        const held = {}; let any = false;
        for (const { text: css } of [...document.adoptedStyleSheets, ...shown]) for (const [, selector, body] of css.matchAll(/^(:root[^{}]*) \{\n([^{}]*)\}$/gm)) {
          any = true;
          if (holds(selector)) for (const [, n, v] of body.matchAll(/^(--[\w-]+): (.*);$/gm)) held[n] = v;
        }
        return any ? Object.fromEntries(tokens.map((t, k) => { const c = /^rgb\(([\d.]+) ([\d.]+) ([\d.]+)\)$/.exec(held[names[k]] ?? ''); return [t, c ? `#${c.slice(1).map((n) => Math.round(Number(n)).toString(16).padStart(2, '0')).join('')}` : null]; })) : null;
      };
      drawStart(document, { key: startKey(app, build), person, stored: store.text, ...(pack ? { pack } : {}) });
      const before = seen(), on = { ...page(), start: () => startOn(document), shows: ({ condition }) => !!condition && holds(condition), show: (sheets, set) => { shown = sheets; for (const [n, v] of Object.entries(set)) if (v === null) attributes.delete(n); else attributes.set(n, v); } };
      const receiver = new WebReceiver({ page: on, profile: app, start: { build, person: () => person, keep: (t) => { store.text = t; }, kept: () => store.text } });
      const r = from ? await receiver.load(folder(from)) : (receiver.remove(), null);
      return { before, after: seen(), r };
    };
    const first = await visit(compiled); if (first.r.outcome !== 'applied') return { error: JSON.stringify(first.r) };
    if (change === 'removed') await visit(null);
    if (change === 'refused') await visit(next);
    if (change === 'tampered') { const record = JSON.parse(store.text); for (const b of record.blocks) for (const v of b.values) if (v[0] === names[0]) v[1] = text; store.text = JSON.stringify(record); }
    const { before, after } = await visit(['person', 'removed'].includes(change) ? null : next && change !== 'refused' ? next : compiled, { ...(change === 'version' ? { build: '2' } : {}), ...(change === 'person' ? { person: 'b' } : {}), ...(change === 'pack' ? { pack: parseJsonBytes(fs.readFileSync(next)).hash } : {}), chosen: contexts });
    return { before, after };
  },
  async animations({ compiled, trust, consent, reducedMotion, lowPower, note }) {
    const { doc } = await checked(compiled), hooks = hooksOf(doc), ids = Object.keys(doc.animations ?? {});
    const app = { ...profile, capabilities: { ...profile.capabilities, animations: 1 }, animationHooks: hooks };
    const use = async (answer, still, off) => {
      const receiver = new WebReceiver({ page: page(), profile: app, trustOf: () => trust });
      receiver.setReducedMotion(still); if (lowPower === true) receiver.setContexts({ motion: 'low' });
      const r = await receiver.load(folder(compiled), { answer });
      if (r.outcome !== 'applied') throw new Error(JSON.stringify(r));
      if (off) receiver.sheetsOff();
      return receiver;
    };
    // each on an element of its own, so that none counts as started again
    const played = (receiver) => Object.fromEntries(ids.flatMap((id) => { const p = receiver.play({}, { id }); return p ? [[id, p.ids[0]]] : []; }));
    const receiver = await use(consent, reducedMotion === true, note === true), { counted, hooks: together } = receiver.state().animations;
    return {
      flashes: Object.fromEntries(counted.filter((a) => a.flashes !== undefined).map((a) => [a.id, a.flashes])), refused: counted.filter((a) => a.never).map((a) => a.id), consent: receiver.state().waiting.find((w) => w.for === 'animations')?.animations.map((a) => a.id) ?? [], plays: played(receiver),
      hooks: Object.fromEntries(together.map(({ hook, flashes }) => [hook, { flashes, plays: receiver.play({}, { hook })?.ids ?? [] }])),
    };
  },
};

const reply = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
for await (const line of lines(process.stdin)) {
  if (!line.trim()) continue;
  let req;
  try { req = JSON.parse(line); } catch { reply({ error: 'bad request' }); continue; }
  const { id, op } = req;
  try { reply({ id, ...(Object.hasOwn(ops, op) ? await ops[op](req) : { error: `unknown op ${op}` }) }); } catch (e) { reply({ id, error: String(e?.message ?? e) }); }
}
