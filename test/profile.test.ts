// SPDX-License-Identifier: MIT
// Spec 0.2 app profiles: validation (G8), target objects (G6), contexts, pins and kept values (G4, G5), role
// coverage and partial regions in fit reports (G7, G1), fixed-pair contrast (G15), profile-check (G3), and
// the review rulings on #3: strings that reach CSS, one entry per target, scopes, layers, `when` fallback.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { fitReport, fixedPairFindings, variantsWhen, selectableContexts } from '../src/fit.ts';
import { validateProfile, profileCheck, readCatalog, targetsOf } from '../src/profile.ts';
import { validate, ROOT } from '../src/spec.ts';
import { main } from '../src/cli.ts';
import { packHash } from '../src/hash.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const example = () => read('spec/examples/app-profile.icerom.json');
const web = read('spec/examples/receiver.web.json');
const qml = read('spec/examples/receiver.qml.json');
const compose = read('spec/examples/receiver.compose.json');
const compiled = (dir: string) => {
  const r = compile(directorySource(dir), { state: 'draft', trust: 'untrusted', audio: false });
  assert.ok(r.ok);
  return r.compiled as any;
};
const glacier = compiled(path.join(ROOT, 'packs/glacier'));
const minimal = compiled(path.join(ROOT, 'spec/samples/minimal')); // dark only: no modifiers
const minimalProfile = (over: Record<string, unknown> = {}) => ({
  format: 'icetheme-app-profile', spec: '0.2.0-draft', app: 'icebreaker', version: '0.0.0-test', receiver: 'compose',
  roles: { 'color.background': ['cs.background'], 'color.text': ['cs.onSurface'] }, capabilities: { color: 1 }, ...over,
});
const items = (fit: any, kind: string) => fit.items.filter((i: any) => i.kind === kind);
const msgs = (p: any) => validateProfile(p).map((x) => `${x.path ?? ''} ${x.message}`).join('\n');
const quiet = (fn: () => number) => { const e = console.error, l = console.log; console.error = () => {}; console.log = () => {}; try { return fn(); } finally { console.error = e; console.log = l; } };
const tmp = () => fs.mkdtempSync(path.join(os.tmpdir(), 'ice-profile-'));
/** A changed compiled pack, hashed again so it still verifies. */
const changed = (doc: any, fn: (d: any) => void) => { const d = structuredClone(doc); fn(d); d.hash = packHash(d); return d; };
/** Glacier compiled into a fresh folder, with its assets, for the CLI. */
const compiledDir = () => { const dir = tmp(); assert.equal(quiet(() => main(['compile', path.join(ROOT, 'packs/glacier'), '--out', dir])), 0); return dir; };

test('the 0.2 example profile validates and every target is in its catalog', () => {
  const p = example();
  assert.deepEqual(validateProfile(p), []);
  assert.deepEqual(profileCheck(p, readCatalog(fs.readFileSync(path.join(ROOT, 'test/fixtures/catalog.icerom.txt'), 'utf8'))), []);
});

test('G6: targets may be objects with a part and a colour format; both are checked against the role type', () => {
  const ts = targetsOf(example());
  assert.ok(ts.some((t) => t.name === '--r-font-size-md' && t.part === 'fontSize'));
  assert.ok(ts.some((t) => t.name === '--v-theme-primary' && t.format === 'rgb-channels-comma'));
  assert.ok(ts.some((t) => t.kind === 'alias' && t.name === '--r-color-brand-accent'));
  const m = msgs(minimalProfile({ roles: { 'color.text': [{ name: 'x', part: 'fontSize' }], 'type.body': [{ name: 'y', format: 'rgb-channels' }] } }));
  assert.match(m, /x: a color has no part fontSize/);
  assert.match(m, /y: format rgb-channels needs a colour/);
});

test('ruling 5: every string that reaches CSS is restricted in the profile schema', () => {
  const p = example();
  const bad: [string, (x: any) => void][] = [
    ['target', (x) => { x.roles['color.text'] = ['--x:0}body{color:red']; }],
    ['object target', (x) => { x.roles['color.text'] = [{ name: '--a;b' }]; }],
    ['alias', (x) => { x.aliases = { '--a}': '--ice-color-text' }; }],
    ['condition', (x) => { x.contexts.scheme.values.dark.condition = '.d{}'; }],
    ['condition with arguments', (x) => { x.contexts.scheme.values.dark.condition = ':not(.x)'; }],
    ['media feature', (x) => { x.contexts.preset.values['high-contrast'].media = '(min-width: 1px)'; }],
    ['media escape', (x) => { x.contexts.preset.values['high-contrast'].media = '(prefers-contrast: more){}'; }],
    ['scope', (x) => { x.web.scopes = [':root&;x']; }],
    ['scope at-rule', (x) => { x.web.scopes = ['@media&']; }],
    ['pin selector', (x) => { x.pins[0].selector = '.a{}'; }],
    ['context name', (x) => { x.contexts.scheme.values = { 'Dark}': { condition: '.d' } }; }],
    ['kept value', (x) => { x.keepAppValues.input = ['--a}b']; }],
  ];
  for (const [what, fn] of bad) { const x = structuredClone(p); fn(x); assert.ok(validateProfile(x).some((e) => e.rule === 'schema'), what); }
});

test('ruling 5: compiled packs restrict modifier names, contexts and defaults', () => {
  const doc = structuredClone(glacier);
  doc.modifiers.scheme.default = 'dark}body{';
  assert.ok(validate('compiled-pack.schema.json', doc).length);
  const d2 = structuredClone(glacier);
  d2.modifiers['x;y'] = { contexts: ['a'], default: 'a' };
  assert.ok(validate('compiled-pack.schema.json', d2).length);
});

test('blocker 2: aliases, pin targets, kept values, roles in fallbacks and derivations, and context values are checked', () => {
  const p = example();
  const m = msgs({
    ...p,
    aliases: { '--r-color-brand-accent': '--ice-color-nope' },
    pins: [{ ...p.pins[0], targets: ['--not-written'] }],
    keepAppValues: { input: ['--r-focus-ring-width', '--also-not-written'] },
    appTokens: [{ ...p.appTokens[0], fallback: { role: 'color.nope' } }],
    derive: [{ target: '--r-color-brand-primary-pressed', from: { derive: 'mix', of: 'color.accent.hovr', toward: 'color.text', amount: 0.1 } }],
    contexts: { ...p.contexts, scheme: { source: 'app', values: { ligth: { condition: '.l' } } } },
    fixedPairs: [{ ...p.fixedPairs[0], when: { scheme: 'ligth' } }],
  });
  for (const want of [/alias --r-color-brand-accent points at --ice-color-nope/, /pin target --not-written/, /\/keepAppValues\/input kept value --also-not-written/, /unknown role color.nope in app.icerom/, /unknown role color.accent.hovr in derive/, /unknown context ligth for scheme/, /\/fixedPairs\/0\/when\/scheme unknown context ligth/]) assert.match(m, want);
});

test('blocker 3, G5: platform settings come from the vocabulary; unknown or mismatched ones are refused', () => {
  const p = example();
  assert.match(msgs({ ...p, contexts: { ...p.contexts, preset: { source: 'platform', platform: 'contrsat', values: { 'high-contrast': { media: '(prefers-contrast: more)' } } } } }), /unknown platform setting contrsat/);
  assert.match(msgs({ ...p, contexts: { ...p.contexts, scheme: { source: 'platform', platform: 'contrast', values: { dark: { condition: '.d' } } } } }), /contrast selects preset, not scheme/);
  assert.match(msgs({ ...p, contexts: { ...p.contexts, scheme: { source: 'app' } } }), /a web profile gives each context a condition or media query/);
});

test('ruling 6: one entry per target; aliases count as entries', () => {
  const p = example();
  assert.match(msgs({ ...p, aliases: { '--r-color-fg': '--ice-color-text' } }), /--r-color-fg is written by both \/roles\/color.text\/0 and \/aliases\/--r-color-fg/);
  assert.match(msgs({ ...p, roles: { ...p.roles, 'color.text.muted': ['--r-color-fg'] } }), /--r-color-fg is written by both/);
});

test('ruling 7: a scope that can\'t tell a modifier\'s contexts apart is refused, as are identical context values', () => {
  const p = example();
  assert.match(msgs({ ...p, web: { scopes: [':root[data-ice-pack] .v-theme--{scheme}'] } }), /can't tell input's contexts apart/);
  assert.match(msgs({ ...p, contexts: { ...p.contexts, scheme: { source: 'app', values: { dark: { condition: '.x' }, light: { condition: '.x' } } } } }), /light is selected exactly like dark/);
});

test('G4: web pins need a selector; values, web and selector pins are web only', () => {
  const p = example();
  assert.match(msgs({ ...p, pins: [{ screen: 'login', contexts: { scheme: 'dark' }, why: 'x' }] }), /a web pin needs a selector/);
  const m = msgs(minimalProfile({ contexts: { scheme: { source: 'app', values: { dark: { condition: '.d' } } } }, web: { scopes: [':root&'] }, pins: [{ selector: '.x', contexts: { scheme: 'dark' }, why: 'x' }] }));
  for (const want of [/values are web only/, /`web` is for web profiles only/, /pin selector is web only/]) assert.match(m, want);
});

test('G7: partly drawn groups are adapted, undrawn ones declined; readsPrefix and no profile keep them applied', () => {
  const g = Object.fromEntries(items(fitReport(glacier, compose, { profile: minimalProfile(), trust: 'untrusted' }), 'role-group').map((i: any) => [i.id, i]));
  assert.equal(g.surfaces.status, 'adapted');
  assert.match(g.surfaces.how, /only color.background drawn/);
  assert.equal(g.status.status, 'declined');
  const all = fitReport(glacier, web, { profile: { ...example(), roles: { 'color.background': ['--r-color-bg'] }, readsPrefix: true, aliases: {}, pins: [], keepAppValues: {}, derive: [], appTokens: [], fixedPairs: [] }, trust: 'untrusted' });
  assert.ok(items(all, 'role-group').every((i: any) => i.status === 'applied'));
  assert.ok(items(fitReport(glacier, web, { trust: 'untrusted' }), 'role-group').every((i: any) => i.status === 'applied'));
});

test('ruling 6, blocker 3: kept values are the app\'s while the pack doesn\'t vary their modifier', () => {
  const p = example(); // keeps --r-focus-ring-width by input; Glacier has no input modifier
  const shape = fitReport(glacier, web, { profile: p, trust: 'untrusted' }).items.find((i: any) => i.id === 'shape');
  assert.equal(shape.status, 'adapted');
  assert.match(shape.why, /keeps its own values for size.focus.width/);
  const withInput = changed(glacier, (d) => { d.modifiers.input = { contexts: ['pointer', 'gamepad'], default: 'pointer' }; for (const [k, v] of Object.entries(d.variants)) d.variants[k === 'default' ? 'input=gamepad' : `${k},input=gamepad`] = v; });
  const s2 = fitReport(withInput, web, { profile: p, trust: 'untrusted' }).items.find((i: any) => i.id === 'shape');
  assert.doesNotMatch(s2.why ?? '', /keeps its own values/);
});

test('G4, G5: context items follow what the app and the receiver can select; covered preferences apply', () => {
  const ctx = (rec: any, contexts: any, pack = glacier) => Object.fromEntries(items(fitReport(pack, rec, { profile: minimalProfile({ receiver: rec.id, contexts }), trust: 'untrusted' }), 'context').map((i: any) => [i.id, i]));
  let c = ctx(compose, { scheme: { source: 'app' }, preset: { source: 'platform', platform: 'contrast' } });
  assert.equal(c.scheme.status, 'applied');
  assert.equal(c.preset.status, 'adapted'); // compose reads contrast only on Android API 34 or later
  assert.match(c.preset.why, /only where the platform allows/);
  c = ctx(compose, { scheme: { source: 'fixed', value: 'dark' } });
  assert.deepEqual([c.scheme.status, c.scheme.how], ['adapted', 'always dark']);
  assert.match(c.preset.why, /no way to pick preset/);
  const w = fitReport(glacier, web, { profile: example(), trust: 'untrusted' });
  assert.deepEqual(items(w, 'context').map((i: any) => `${i.id}:${i.status}`), ['scheme:applied', 'preset:applied']);
  assert.deepEqual(items(w, 'preference').map((i: any) => `${i.id}:${i.status}`), ['scheme:applied', 'contrast:applied']);
  const moving = { modifiers: { motion: { contexts: ['full', 'reduced', 'low'], default: 'full' } }, variants: {} };
  assert.deepEqual(selectableContexts(moving, { ...example(), contexts: { motion: { source: 'app', values: { full: { condition: '.f' }, low: { condition: '.l' } } } } }, 'web').motion, ['full', 'reduced', 'low'], 'reduced keeps its place in `contexts`');
  assert.deepEqual(selectableContexts(glacier, { ...example(), contexts: { scheme: { source: 'app', values: { dark: { condition: '.d' } } } } }, 'web').scheme, ['dark']);
});

test('ruling 9, G1: a partial region applies only when the pack picks its layout or option', () => {
  const plaza = { where: 'plaza', why: 'not yet converted', when: { layout: 'grid' } };
  const fit = (doc: any) => items(fitReport(doc, compose, { profile: minimalProfile({ partial: [plaza] }), trust: 'untrusted' }), 'region');
  assert.equal(fit(glacier).length, 0); // Glacier's layout is shelf
  const grid = changed(glacier, (d) => { d.layout = { preset: 'grid', parameters: {} }; });
  assert.deepEqual(fit(grid).map((i: any) => [i.id, i.how]), [['plaza', 'partial']]);
  const always = items(fitReport(glacier, compose, { profile: minimalProfile({ partial: [{ where: 'player', why: 'its own palette' }] }), trust: 'untrusted' }), 'region');
  assert.equal(always.length, 1);
});

test('blocker 1: `when` resolves as the receiver would; a pack without the modifier is still checked', () => {
  // the minimal pack is dark only: in the app's light mode the receiver shows its default variant
  const pair = { role: 'color.text', against: '#ffffff', layer: 'role-on-top', where: 'text on the app\'s white light-mode bar', when: { scheme: 'light' } };
  const p = minimalProfile({ contexts: { scheme: { source: 'app' } }, fixedPairs: [pair] });
  assert.deepEqual(variantsWhen(minimal, p, 'compose', pair.when), ['default']);
  const f = fixedPairFindings(minimal, 'compose', p, 'published');
  assert.equal(f.length, 1);
  assert.equal(f[0].severity, 'error');
  // an app fixed at dark is never in light: nothing to check
  assert.deepEqual(fixedPairFindings(minimal, 'compose', { ...p, contexts: { scheme: { source: 'fixed', value: 'dark' } } }), []);
  // Glacier with the app's own switch: in light the light variants, never the dark ones
  assert.deepEqual(variantsWhen(glacier, minimalProfile({ contexts: { scheme: { source: 'app' }, preset: { source: 'fixed', value: 'default' } } }), 'compose', { scheme: 'light' }), ['scheme=light']);
});

test('ruling 8: layers composite translucent roles in drawing order', () => {
  const border = { role: 'color.border', against: '#000000', layer: 'role-on-top', min: 1.5, where: 'a hairline on a black bar' };
  const top = fixedPairFindings(minimal, 'compose', minimalProfile({ fixedPairs: [border] }));
  assert.equal(top.length, 1); // 12% light over black is barely there
  assert.match(top[0].message, /color.border on #000000/);
  const under = { role: 'color.border', against: '#ffffff', layer: 'fixed-on-top', min: 3, where: 'white text on a hairline fill' };
  assert.equal(fixedPairFindings(minimal, 'compose', minimalProfile({ fixedPairs: [under] })).length, 0); // composited over the dark background first
  assert.match(fixedPairFindings(minimal, 'compose', minimalProfile({ fixedPairs: [{ ...under, against: '#111111' }] }))[0].message, /#111111 on color.border/);
});

test('G15: fixed pairs warn while written and are errors once submitted; the CLI exits 1 only then', () => {
  const p = example();
  const draft = fixedPairFindings(glacier, 'web', p, 'draft');
  assert.ok(draft.length >= 1 && draft.every((f) => f.rule === 'contrast-app' && f.severity === 'warning'));
  assert.ok(!draft.some((f) => /variant scheme=light;/.test(f.message)), 'the light accent passes against white');
  const fit = fitReport(glacier, web, { profile: p, trust: 'untrusted', state: 'built-in' });
  assert.equal(fit.outcome, 'needs-review');
  assert.ok(fit.findings.every((f: any) => f.severity === 'error'));
  assert.deepEqual(validate('fit-report.schema.json', fit), []);
  const dir = compiledDir();
  const args = (state: string) => ['fit', path.join(dir, 'compiled.json'), '--receiver', path.join(ROOT, 'spec/examples/receiver.web.json'), '--profile', path.join(ROOT, 'spec/examples/app-profile.icerom.json'), '--state', state, '--out', path.join(dir, 'fit.json')];
  assert.equal(quiet(() => main(args('draft'))), 0);
  assert.equal(quiet(() => main(args('submitted'))), 1);
});

test('nits: fit exits 2 on a null profile, malformed JSON, or a profile for another receiver', () => {
  const dir = compiledDir();
  fs.writeFileSync(path.join(dir, 'null.json'), 'null');
  fs.writeFileSync(path.join(dir, 'broken.json'), '{"format":');
  fs.writeFileSync(path.join(dir, 'compose.json'), JSON.stringify(minimalProfile()));
  const fit = (profile: string, receiver = 'web') => quiet(() => main(['fit', path.join(dir, 'compiled.json'), '--receiver', path.join(ROOT, `spec/examples/receiver.${receiver}.json`), '--profile', path.join(dir, profile)]));
  assert.equal(fit('null.json'), 2);
  assert.equal(fit('broken.json'), 2);
  assert.equal(fit('compose.json', 'web'), 2);
  assert.equal(fit('compose.json', 'compose'), 0);
  assert.equal(quiet(() => main(['profile-check', path.join(dir, 'broken.json')])), 2);
});

test('a 0.1 profile still validates; its report gains coverage and context items', () => {
  const p01 = { format: 'icetheme-app-profile', spec: '0.1.0-draft', app: 'icefin', version: '0.1', receiver: 'qml', roles: { 'color.background': ['background'], 'color.text': ['text'], 'color.accent': ['accent'] }, capabilities: { color: 1, 'preference-pages': 1 } };
  assert.deepEqual(validateProfile(p01), []);
  const fit = fitReport(glacier, qml, { profile: p01, trust: 'untrusted' });
  assert.equal(items(fit, 'role-group').find((i: any) => i.id === 'surfaces').status, 'adapted'); // 0.1 said applied
  assert.deepEqual(items(fit, 'context').map((i: any) => `${i.id}:${i.status}`), ['scheme:applied', 'preset:applied']); // through its preferences page
});

test('G3: profile-check names every target the catalog lacks, aliases included; catalogs may be JSON or text', () => {
  const p = example();
  const missing = profileCheck(p, readCatalog('# nothing but\n--r-color-bg\n'));
  assert.ok(missing.some((m) => m.rule === 'target' && /--r-color-surface \(from color.surface\)/.test(m.message)));
  assert.ok(missing.some((m) => m.rule === 'target' && /--r-color-brand-accent \(from alias of/.test(m.message)));
  assert.ok(!missing.some((m) => /--r-color-bg \(/.test(m.message)));
  assert.deepEqual([...readCatalog('["a", {"name": "b"}]')], ['a', 'b']);
  assert.deepEqual([...readCatalog('{"tokens": [{"name": "c"}], "targets": ["d"]}')].sort(), ['c', 'd']);
  assert.equal(quiet(() => main(['profile-check', path.join(ROOT, 'spec/examples/app-profile.icerom.json'), '--catalog', path.join(ROOT, 'test/fixtures/catalog.icerom.txt')])), 0);
});

// ---------- second review of #3 ----------

test('review 2, fix 1: a fixed context is the only one the app shows; the pack default is not added', () => {
  const p = example(); // white on the accent, fixed on top, min 3
  const light = { ...p, contexts: { ...p.contexts, scheme: { source: 'fixed', value: 'light' } } };
  const keys = fixedPairFindings(glacier, 'web', light, 'submitted').map((f) => /variant (\S+);/.exec(f.message)![1]);
  assert.ok(!keys.includes('default') && !keys.includes('preset=high-contrast'), 'no dark variant for an app fixed at light');
  const ctx = fitReport(glacier, web, { profile: light, trust: 'untrusted' }).items.find((i: any) => i.kind === 'context' && i.id === 'scheme');
  assert.deepEqual([ctx.status, ctx.how], ['adapted', 'always light']);
  const dark = { ...p, contexts: { ...p.contexts, scheme: { source: 'fixed', value: 'dark' } } };
  assert.ok(fixedPairFindings(glacier, 'web', dark, 'submitted').some((f) => /variant default;/.test(f.message)));
  assert.ok(!fixedPairFindings(glacier, 'web', dark, 'submitted').some((f) => /variant scheme=light/.test(f.message)));
});

test('review 2, fix 2: a role reached only through an alias is drawn', () => {
  const p = { ...example(), aliases: { '--r-color-brand-accent': '--ice-color-accent-subtle' } };
  const accent = fitReport(glacier, web, { profile: p, trust: 'untrusted' }).items.find((i: any) => i.id === 'accent');
  assert.equal(accent.status, 'applied');
});

test('review 2, ruling 10: a part taken from a shadow list says "first of N layers"', () => {
  const two = changed(glacier, (d) => { const l = d.variants.default['shadow.low'].value; d.variants.default['shadow.low'].value = [l, l]; });
  const p = minimalProfile({ roles: { 'shadow.low': [{ name: 'cs.shadowColor', part: 'color' }] }, capabilities: { color: 1, elevation: 1 } });
  const el = fitReport(two, compose, { profile: p, trust: 'untrusted' }).items.find((i: any) => i.id === 'elevation');
  assert.equal(el.status, 'adapted');
  assert.match(el.how, /first of 2 layers of shadow.low/);
});

test('review 2, addition b: alpha in `against` is refused with a clear message', () => {
  const p = example();
  assert.match(msgs({ ...p, fixedPairs: [{ ...p.fixedPairs[0], against: '#ffffffcc' }] }), /alpha isn't supported in `against`/);
});

test('review 2, strings: balanced brackets and quotes; comma-free media queries; media lists', () => {
  const p = example();
  assert.match(msgs({ ...p, web: { scopes: [':root[a&'] } }), /must match/);
  assert.match(msgs({ ...p, pins: [{ ...p.pins[0], selector: '.a[data-x="y]' }] }), /must match pattern/);
  const comma = structuredClone(p); comma.contexts.preset.values['high-contrast'].media = '(prefers-contrast: more), (forced-colors: active)';
  assert.ok(validateProfile(comma).some((e) => e.rule === 'schema'));
  assert.deepEqual(validateProfile(p), []); // the example's list form
});

test('review 2, nits: shared media can\'t tell contexts apart; placeholders need values; no part on a derivation', () => {
  const p = example();
  const shared = { ...p, web: { scopes: [':root[data-ice-pack] .v-{scheme}', ':root[data-ice-pack] .x'] }, contexts: { scheme: { source: 'app', values: { dark: { condition: '.d', media: '(prefers-color-scheme: dark)' }, light: { condition: '.l', media: '(prefers-color-scheme: dark)' } } } } };
  assert.match(msgs(shared), /scope :root\[data-ice-pack\] \.x can't tell scheme's contexts apart/);
  assert.match(msgs({ ...p, web: { scopes: [':root&', '.t--{time}'] } }), /uses \{time\}, but contexts.time lists no values/);
  assert.match(msgs({ ...p, derive: [{ target: { name: '--r-color-brand-primary-pressed', part: 'fontSize' }, from: p.derive[0].from }] }), /part on a derived value/);
});

test('review 2, nit: a platform setting selects only the contexts it stands for', () => {
  const oled = changed(glacier, (d) => { d.modifiers.preset.contexts.push('oled'); d.variants['preset=oled'] = d.variants['preset=high-contrast']; });
  const sel = selectableContexts(oled, minimalProfile({ contexts: { preset: { source: 'platform', platform: 'contrast' } } }), compose);
  assert.deepEqual(sel.preset.sort(), ['default', 'high-contrast']);
});
