// SPDX-License-Identifier: MIT
// The schema and rule points settled before spec 0.2 is frozen: media by extension, roles by type, option and layout
// values from the vocabulary, a target that takes no relative length, and what may select a context on a page.
import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { sample } from './helpers.ts';
import { verifyCompiled, fitReport } from '../src/fit.ts';
import { MEDIA, compile } from '../src/compile.ts';
import { packHash } from '../src/hash.ts';
import { directorySource } from '../src/source.ts';
import { validateProfile } from '../src/profile.ts';
import { ROOT, roles, vocabulary } from '../src/spec.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const full = sample(() => {}).compile().compiled;
const refused = (fn: (d: any) => void) => { const d = structuredClone(full); fn(d); d.hash = packHash(d); return verifyCompiled(d).map((p) => `${p.rule}: ${p.message}`).join('\n'); };
const errors = (s: ReturnType<typeof sample>) => s.check().filter((f) => f.severity === 'error').map((f) => f.message).join('\n');
const profile = read('spec/examples/app-profile.icerom.json');
const said = (p: any) => validateProfile(p).map((x) => x.message).join('\n');

test('media is the type the file\'s extension means', () => {
  const file = (ext: string, media?: string) => ({ path: `assets/x.${ext}`, hash: `sha256:${'0'.repeat(64)}`, bytes: 1, ...(media ? { media } : {}) });
  const slot = (id: string, ext: string, media?: string) => refused((d) => { d.slots = { [id]: file(ext, media) }; });
  for (const ext of ['svg', 'png', 'webp', 'jpg', 'jpeg', 'ogg', 'opus', 'mp3', 'wav']) {
    assert.equal(slot('app.icerom.x', ext, MEDIA[ext]), '', ext);
    assert.equal(slot('app.icerom.x', ext), '', `${ext} without media`);
    for (const other of ['png', 'svg', 'ogg', 'wav'].filter((o) => o !== ext)) assert.match(slot('app.icerom.x', ext, MEDIA[other]), /^schema/, `${ext} as ${MEDIA[other]}`);
  }
  // the same general kind isn't enough: an SVG can carry what a PNG can't
  assert.match(slot('brand.logo', 'png', 'image/svg+xml'), /^schema/);
  assert.match(refused((d) => { d.fonts[0].files.web.media = 'font/otf'; }), /^schema/);
  assert.equal(refused((d) => { d.extensions = { web: [{ ...file('css', 'text/css'), path: 'extensions/web/x.css' }] }; }), '');
  assert.match(refused((d) => { d.extensions = { web: [{ ...file('css', 'text/x-qml'), path: 'extensions/web/x.css' }] }; }), /^schema/);
});

test('a shared role has its own type, in every variant, overlay and receiver', () => {
  const px = { type: 'dimension', value: { value: 1, unit: 'px' } }, wrong = (type: string) => (type === 'number' ? px : { type: 'number', value: 1 });
  for (const r of roles.roles) {
    assert.match(refused((d) => { d.variants.default[r.id] = wrong(r.type); }), /^schema/, r.id);
    assert.match(refused((d) => { d.overlays.qml ??= {}; d.overlays.qml.default = { ...d.overlays.qml.default, [r.id]: wrong(r.type) }; }), /^schema/, `${r.id} in an overlay`);
  }
  assert.equal(refused((d) => { d.variants.default['color.mine'] = wrong('color'); }), '', 'a name of the pack\'s own');
  assert.match(errors(sample(() => {}, {}, (t) => { t.radius = { ...t.radius, medium: { $type: 'number', $value: -5 } }; })), /radius\.medium is a dimension role, not a number/);
  const tokens = read('packs/glacier/tokens/receiver.compose.tokens.json');
  tokens.radius = { ...tokens.radius, medium: { $type: 'number', $value: 4 } };
  assert.match(errors(sample(() => {}, { 'tokens/receiver.compose.tokens.json': JSON.stringify(tokens) }, undefined, 'packs/glacier')), /radius\.medium is a dimension role/, 'for one receiver only');
});

test('shared options and layouts take the vocabulary\'s values, the app\'s own a plain name', () => {
  const free = ['x"><script>', 'a b', "a'", 'a;b', '', 'a'.repeat(65), '-a'], plain = ['a', 'A1', 'a.b_c-d', 'a'.repeat(64), 3, true];
  const option = (k: string, v: unknown) => refused((d) => { d.options = { [k]: v }; }), layout = (l: any) => refused((d) => { d.layout = l; });
  for (const o of vocabulary.componentOptions) {
    for (const v of o.values) assert.equal(option(o.id, v), '', `${o.id} ${v}`);
    for (const v of ['other', 1, true, ...free]) assert.match(option(o.id, v), /^schema/, `${o.id} ${v}`);
  }
  assert.match(option('card.colour', 'a'), /^schema/, 'an option the vocabulary lacks');
  for (const v of plain) assert.equal(option('app.icerom.x', v), '', String(v));
  for (const v of free) assert.match(option('app.icerom.x', v), /^schema/, v);
  for (const l of [{ preset: 'shelf', parameters: { 'rows.visible': 6, hero: true } }, { preset: 'grid', parameters: { columns: 'auto' } }, { preset: 'detail' }, { preset: 'app.icefin.layout.plaza', parameters: { rows: 'wide', n: 40 } }]) assert.equal(layout(l), '', JSON.stringify(l));
  for (const l of [{ preset: 'other' }, { preset: 'shelf', parameters: { 'rows.visible': 7 } }, { preset: 'shelf', parameters: { hero: 'yes' } }, { preset: 'shelf', parameters: { columns: 'auto' } }, { preset: 'grid', parameters: { columns: '7' } },
    { preset: 'app.icefin.layout.plaza', parameters: { rows: free[0] } }, { preset: 'app.icefin.layout.plaza', parameters: { 'x"': 1 } }, { preset: 'shelf', byApp: { icerom: { preset: 'grid', parameters: { columns: free[0] } } } }]) assert.match(layout(l), /^schema/, JSON.stringify(l));
  // the values a preference offers the user reach the same places
  const offers = (controls: any) => refused((d) => { d.preferences = [{ id: 'x', label: 'X', controls }]; });
  assert.equal(offers({ option: 'density', values: ['compact', 'normal'] }), '');
  assert.equal(offers({ option: 'app.icerom.x', values: ['a.b'] }), '');
  for (const c of [{ option: 'density', values: ['tiny'] }, { option: 'app.icerom.x', values: [free[0]] }, { option: 'other', values: ['a'] }]) assert.match(offers(c), /^schema/, JSON.stringify(c));
  // the checker says so in a source pack
  assert.match(errors(sample((m) => { m.options['app.icerom.x'] = free[0]; })), /must match pattern/);
  assert.match(errors(sample((m) => { m.preferences = [{ id: 'd', label: 'D', controls: { option: 'density', values: ['tiny'] } }]; })), /tiny is not a value of density/);
});

test('a target that takes font families may name the app\'s own list (R5)', () => {
  const own = { ownFonts: ['Inter', 'sans-serif'] }, on = (role: string, t: any) => said({ ...profile, roles: { ...profile.roles, [role]: [t] }, pins: [], fixedPairs: [], keepAppValues: {} });
  for (const [role, part] of [['font.body'], ['type.body', 'fontFamily'], ['type.body']]) assert.equal(on(role, { name: '--r-test', ...own, ...(part ? { part } : {}) }), '', `${role} ${part}`);
  for (const [role, part] of [['color.scrim'], ['radius.medium'], ['type.body', 'fontSize']]) assert.match(on(role, { name: '--r-test', ...own, ...(part ? { part } : {}) }), /ownFonts goes with font families/, `${role} ${part}`);
  assert.match(on('font.body', { name: '--r-test', ownFonts: [] }), /schema|fewer/);
  assert.match(said({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', capabilities: { typography: 1 }, roles: { 'font.body': [{ name: 'a.font', ...own }] } }), /ownFonts is web only/);
});

test('a target can say that it takes no relative length', () => {
  const [role, name] = ['radius.medium', '--r-test-radius'];
  const target = (t: any, more: any = {}) => ({ ...profile, roles: { ...profile.roles, [role]: [t] }, pins: [], fixedPairs: [], keepAppValues: {}, ...more });
  assert.equal(said(target({ name, relative: false })), '');
  assert.match(said(target({ name, relative: true })), /must be equal to constant/);
  assert.match(said({ ...profile, roles: { ...profile.roles, 'color.scrim': [{ name, relative: false }] } }), /relative goes with a whole dimension/);
  assert.match(said({ format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0', receiver: 'compose', capabilities: { color: 1 }, roles: { [role]: [{ name: 'a.radius', relative: false }] } }), /relative is web only/);
  const half = { $type: 'dimension', $value: { value: 8, unit: 'px' }, $extensions: { 'org.icesuite.relative': { value: 50, unit: '%' } } };
  const pack = sample(() => {}, {}, (t) => { t.radius = { ...t.radius, medium: half }; }).compile().compiled;
  const shape = (doc: any, p: any) => fitReport(doc, read('spec/examples/receiver.web.json'), { profile: p, trust: 'trusted' }).items.find((i: any) => i.kind === 'role-group' && i.id === roles.roles.find((r) => r.id === role)!.group);
  const flagged = shape(pack, target({ name, relative: false })), open = shape(pack, target(name));
  assert.equal(flagged.status, 'adapted');
  assert.ok(flagged.missing.includes(role) && !(open.missing ?? []).includes(role), JSON.stringify([flagged, open]));
  assert.match(flagged.why, /--r-test-radius takes no em or % lengths/);
  // an app token a pin draws in a flagged target loses its relative length there too
  const own = 'app.icerom.test.radius', withPin = target({ name, relative: false }, { appTokens: [...profile.appTokens, { path: own, type: 'dimension', targets: [], meaning: 'test' }], pins: [{ screen: 'login', selector: '.x', contexts: { scheme: 'dark' }, targets: [name], values: { [name]: own }, why: 'test' }] });
  const pinned = sample(() => {}, {}, (t) => { ((t.app ??= {}).icerom ??= {}).test = { radius: half }; }).compile().compiled;
  assert.equal(said(withPin), '');
  assert.deepEqual(fitReport(pinned, read('spec/examples/receiver.web.json'), { profile: withPin, trust: 'trusted' }).items.find((i: any) => i.kind === 'app-namespace')?.missing, [own]);
  assert.ok(!(shape(full, target({ name, relative: false })).missing ?? []).includes(role), 'nothing is lost without a relative length');
});

test('a context is selected by classes, ids, attributes and five media features only', () => {
  const condition = (c: string) => said({ ...profile, contexts: { ...profile.contexts, scheme: { source: 'app', values: { dark: { condition: '.d' }, light: { condition: c } } } } });
  for (const ok of ['.a', '#a.b', '[data-x="light"]', '.a[b]', '.--a']) assert.equal(condition(ok), '', ok);
  for (const bad of [':hover', '.a:foo', ':root', '.1a', '..a', '.a .b', '[1]', '.a:']) assert.match(condition(bad), /must match pattern/, bad);
  const media = (q: string) => said({ ...profile, contexts: { ...profile.contexts, preset: { source: 'app', values: { 'high-contrast': { media: q } } } } });
  for (const f of ['prefers-contrast: more', 'forced-colors: active', 'prefers-color-scheme: dark', 'prefers-reduced-motion: reduce', 'prefers-reduced-transparency: reduce']) assert.equal(media(`(${f})`), '', f);
  for (const bad of ['(hover: hover)', '(min-width: 1px)', 'print']) assert.match(media(bad), /must match|must be array/, bad);
  // a scope is part of every selector, so one bad scope would lose every block
  const scope = (t: string) => said({ ...profile, web: { scopes: [':root[data-ice-pack]&', t] } });
  for (const ok of [':root& .a', ':root& main > .t--{scheme}', ':root[data-ice-pack]& #app.x', ':root& [data-t="{scheme}"]', ':root& .{scheme}']) assert.equal(scope(ok), '', ok);
  for (const bad of [':root& .1a', ':root& ..a', ':root&:foo', ':root& .a:hover', ':root& >', ':root& .a[', ':root& > > .a']) assert.match(scope(bad), /must match/, bad);
  const own = { ...profile, contexts: { ...profile.contexts, 'app.icerom.size': { source: 'app', values: { '2k': { condition: '.k2' }, hd: { condition: '.hd' } } } } };
  assert.match(said({ ...own, web: { scopes: [':root[data-ice-pack]& .{app.icerom.size}'] } }), /start a CSS name with the digit of app\.icerom\.size's 2k/);
  assert.equal(said({ ...own, web: { scopes: [':root[data-ice-pack]& .s-{app.icerom.size}'] } }), '');
});

test('no pack or profile in the repository is refused by these rules', () => {
  for (const p of fs.readdirSync(path.join(ROOT, 'packs'))) assert.ok(compile(directorySource(path.join(ROOT, 'packs', p)), { state: 'draft', trust: 'trusted', audio: false }).compiled, p);
  for (const f of fs.readdirSync(path.join(ROOT, 'profiles'))) assert.equal(said(read(`profiles/${f}`)), '', f);
});
