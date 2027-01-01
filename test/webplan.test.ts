// SPDX-License-Identifier: MIT
// The web receiver's block plan (receiver standard R4; reviews of #3 and #7): the base block first (the pack's
// default with every fixed context applied), then variants from fewer differing contexts to more (ties in the
// pack's modifier order), then pins, which fix only the modifiers they name, then the user's overrides; every
// selector at least as specific as the base block's selector from the same scope.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';
import { blockPlan, contextAttribute, documentValues, lengthValues, specificity, atLeast, fontStack, cssString } from '../src/webplan.ts';
import { ROOT } from '../src/spec.ts';
import { packHash } from '../src/hash.ts';
import { element, winner, type El } from './css-match.ts';

const read = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));
const profile = read('spec/examples/app-profile.icerom.json');
const web = read('spec/examples/receiver.web.json');
const compiled = (rel: string) => compile(directorySource(path.join(ROOT, rel)), { state: 'draft', trust: 'untrusted', audio: false }).compiled as any;
const glacier = compiled('packs/glacier');
const minimal = compiled('spec/samples/minimal');
const changed = (doc: any, fn: (d: any) => void) => { const d = structuredClone(doc); fn(d); d.hash = packHash(d); return d; };
const kinds = (blocks: ReturnType<typeof blockPlan>) => blocks.map((b) => `${b.kind}:${b.key}`);

function assertSpecificity(blocks: ReturnType<typeof blockPlan>) {
  const base = blocks[0];
  for (const b of blocks.slice(1)) b.selectors.forEach((sel, i) => {
    const root = base.selectors.find((_, j) => base.scopes[j] === b.scopes[i])!;
    assert.ok(atLeast(specificity(sel), specificity(root)), `${b.kind} ${b.key}: ${sel} ${specificity(sel)} < ${root} ${specificity(root)}`);
  });
}

test('a pack with a scheme: base, then one-context variants in modifier order, then two, then pins', () => {
  const blocks = blockPlan(glacier, profile, web);
  assert.deepEqual(kinds(blocks), ['base:default', 'variant:scheme=light', 'variant:preset=high-contrast', 'variant:scheme=light,preset=high-contrast', 'pin:default', 'pin:preset=high-contrast']);
  assert.deepEqual(blocks[2].media, [['(prefers-contrast: more)', '(forced-colors: active)']]);
  assert.ok(blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--light'), 'the base block covers every listed scheme');
  assert.ok(blocks[1].selectors.includes(':root[data-ice-pack].r-v2.r-v2-light'));
  // the pin fixes the scheme only: under high contrast the sign-in screen gets the high-contrast dark values
  assert.deepEqual(blocks[5].media, [['(prefers-contrast: more)', '(forced-colors: active)']]);
  assert.ok(blocks[4].selectors.every((s) => / :is\(\.r-v2-auth\)$|:is\(\.r-v2-auth, \.r-v2-auth \*\)$/.test(s)));
  assertSpecificity(blocks);
});

test('a pack without a scheme: only the base block, its {scheme} expanded to every listed value', () => {
  const blocks = blockPlan(minimal, profile, web);
  assert.deepEqual(blocks.map((b) => b.kind), ['base', 'pin']);
  assert.ok(['dark', 'light'].every((s) => blocks[0].selectors.includes(`:root[data-ice-pack] .v-theme--${s}`)));
  assertSpecificity(blocks);
});

test('review of #7: a fixed context becomes the base; the app\'s other scheme is never written', () => {
  const fixedLight = { ...profile, contexts: { ...profile.contexts, scheme: { source: 'fixed', value: 'light' } } };
  const blocks = blockPlan(glacier, fixedLight, web);
  assert.equal(blocks[0].key, 'scheme=light', 'Glacier is drawn light, as the report says');
  assert.ok(!blocks.some((b) => b.kind === 'variant' && !b.key.includes('scheme=light')));
  assert.ok(blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--light') && !blocks[0].selectors.includes(':root[data-ice-pack] .v-theme--dark'));
  assertSpecificity(blocks);
});

test('review of #7: reduced motion is written (R6), through the condition the receiver sets itself', () => {
  const moving = changed(glacier, (d) => { d.modifiers.motion = { contexts: ['full', 'reduced'], default: 'full' }; for (const [k, v] of Object.entries(d.variants)) d.variants[k === 'default' ? 'motion=reduced' : `${k},motion=reduced`] = v; });
  const blocks = blockPlan(moving, profile, web);
  const reduced = blocks.find((b) => b.key === 'motion=reduced')!;
  assert.ok(reduced, 'motion=reduced has a block');
  assert.ok(reduced.selectors.includes(':root[data-ice-context-motion="reduced"][data-ice-pack].r-v2'));
  assert.ok(reduced.selectors.includes(':root[data-ice-context-motion="reduced"][data-ice-pack] .v-theme--dark'), 'the Vuetify scope gets it too: otherwise its base block keeps full motion there');
  assertSpecificity(blocks);
});

test('review of #7: a preset chosen on a pack preferences page is written, through the receiver\'s condition', () => {
  const pages = { ...profile, contexts: { scheme: profile.contexts.scheme, preset: { source: 'preference' } }, capabilities: { ...profile.capabilities, 'preference-pages': 1 } };
  const hc = blockPlan(glacier, pages, web).find((b) => b.key === 'preset=high-contrast')!;
  assert.ok(hc.selectors.includes(':root[data-ice-context-preset="high-contrast"][data-ice-pack].r-v2'));
  assert.deepEqual(hc.media, []);
});

test('review of #7: the user\'s overrides come after every variant and every pin', () => {
  const blocks = blockPlan(glacier, profile, web, ['--r-color-brand-primary']);
  const k = blocks.map((b) => b.kind);
  assert.ok(k.indexOf('user') > k.lastIndexOf('variant') && k.indexOf('user') > k.lastIndexOf('pin') && k.includes('pin'));
  assert.deepEqual(blocks[k.indexOf('user')].targets, ['--r-color-brand-primary']);
});

// ---- which block wins, in every scope and every state of the page (second reading of #7) ----

test('second reading of #7: in every scope and every page state, fixed, pinned or selected, the right variant wins, and the user\'s overrides over all of them', () => {
  const REDUCED = '(prefers-reduced-motion: reduce)', CONTRAST = '(prefers-contrast: more)';
  const withModifier = (pack: any, m: string, contexts: string[]) => changed(pack, (d) => {
    d.modifiers[m] = { contexts, default: contexts[0] };
    for (const k of Object.keys(d.variants)) for (const c of contexts.slice(1)) d.variants[k === 'default' ? `${m}=${c}` : `${k},${m}=${c}`] = d.variants[k];
  });
  const paged = (d: any) => changed(d, (x) => { x.preferences = [{ controls: { modifier: 'preset' } }]; });
  const packs: Record<string, any> = {
    minimal, glacier: paged(glacier), moving: withModifier(paged(glacier), 'motion', ['full', 'reduced']),
    'high contrast only': changed(paged(minimal), (d) => { d.modifiers = { preset: { contexts: ['standard', 'high-contrast'], default: 'standard' } }; d.variants['preset=high-contrast'] = d.variants.default; }),
  };
  // the page's schemes include one no pack has, which must get the pack's default
  const scheme = { source: 'app', values: { ...profile.contexts.scheme.values, dim: { condition: '.r-v2-dim' } } };
  const byPage = { source: 'preference' }, bySystem = profile.contexts.preset;
  const contexts: Record<string, any> = {};
  for (const [s, sc] of Object.entries<any>({ selected: scheme, 'fixed dark': { source: 'fixed', value: 'dark' }, 'fixed light': { source: 'fixed', value: 'light' } })) {
    for (const [p, pc] of Object.entries<any>({ 'by the system': bySystem, 'by a page': byPage, 'fixed high contrast': { source: 'fixed', value: 'high-contrast' } })) {
      contexts[`scheme ${s}, preset ${p}`] = { scheme: sc, preset: pc };
      contexts[`scheme ${s}, preset ${p}, motion by media`] = { scheme: sc, preset: pc, motion: { source: 'platform', platform: 'reduced-motion', values: { reduced: { media: REDUCED } } } };
    }
  }
  const pinsOf: Record<string, any> = { dark: { scheme: 'dark' }, light: { scheme: 'light' }, 'high contrast': { preset: 'high-contrast' }, 'dark and standard': { scheme: 'dark', preset: 'standard' } };
  let states = 0;
  for (const [packName, doc] of Object.entries(packs)) for (const [ctxName, ctx] of Object.entries(contexts)) for (const [pinName, pinned] of Object.entries(pinsOf)) {
    const p = { ...profile, contexts: ctx, pins: [{ selector: '.pinned', contexts: pinned, why: 'test' }], capabilities: { ...profile.capabilities, 'preference-pages': 1 } };
    const plan = blockPlan(doc, p, web), own = blockPlan(doc, p, web, ['--x']);
    const keyOf = (active: Record<string, string>) => Object.entries<any>(doc.modifiers).map(([m, d]) => [m, d.contexts.includes(active[m]) ? active[m] : d.default, d.default]).filter(([, c, d]) => c !== d).map(([m, c]) => `${m}=${c}`).join(',') || 'default';
    const schemes = ctx.scheme.source === 'fixed' ? [ctx.scheme.value] : Object.keys(ctx.scheme.values);
    const presets = ctx.preset.source === 'fixed' ? [ctx.preset.value] : ['standard', 'high-contrast'];
    for (const sch of schemes) for (const preset of presets) for (const motion of ['full', 'by the system', 'by the app']) {
      // the page: the app's own classes, the media the browser reports and the attributes the receiver sets
      const media = [...(preset !== 'standard' && ctx.preset === bySystem ? [CONTRAST] : []), ...(motion === 'by the system' && ctx.motion ? [REDUCED] : [])];
      const active = { scheme: sch, preset, motion: motion === 'full' ? 'full' : 'reduced' };
      const attrs: Record<string, string> = { 'data-ice-pack': 'x', 'data-ice-context-scheme': sch };
      if (ctx.preset !== bySystem) attrs['data-ice-context-preset'] = preset;
      if (motion === 'by the app' || (motion !== 'full' && !ctx.motion)) attrs['data-ice-context-motion'] = 'reduced';
      for (const [i, scope] of profile.web.scopes.entries()) {
        const t: string = scope.template ?? scope;
        const chain = t.replace('&', ctx.scheme.values?.[sch]?.condition ?? '').replace('{scheme}', sch).split(' ').map(element);
        chain[0].attrs = attrs;
        const at = `${packName}; ${ctxName}; scheme ${sch}, preset ${preset}, motion ${motion}; scope ${i}`;
        assert.equal(winner(plan, chain, media)?.key, keyOf(active), at);
        assert.equal(winner(own, chain, media)?.kind, 'user', `${at}: the user's override`);
        const inner = winner(plan, [...chain, element('.pinned')], media);
        assert.equal(inner?.kind, 'pin', at);
        assert.equal(winner(own, [...chain, element('.pinned')], media)?.kind, 'user', `${at}: the user's override inside the pin`);
        assert.equal(inner?.key, keyOf({ ...active, ...pinned }), `${at}; pinned ${pinName}`);
        // a scope's own element inside the pinned one, or the pinned element itself, whatever scheme it is marked with
        // (a scheme the pin leaves open is the one the element itself is marked with)
        const parts = (mark: string) => t.replace('&', '').split(' ').slice(1).map((c) => element(c.replace('{scheme}', mark)));
        const other = schemes[states % schemes.length];
        for (const [what, mark, c] of [['inside the pin', other, [chain[0], element('.pinned'), ...parts(other)]], ['pinned itself', sch, [chain[0], ...parts(sch)]]] as [string, string, El[]][]) {
          if (!t.includes(' ')) continue;
          if (what === 'pinned itself') c.at(-1)!.classes.push('pinned');
          const w = winner(plan, c, media);
          assert.equal(w?.kind, 'pin', `${at}; ${what}`);
          assert.equal(winner(own, c, media)?.kind, 'user', `${at}; ${what}: the user's override`);
          assert.equal(w?.key, keyOf({ ...active, ...(t.includes('{scheme}') ? { scheme: mark } : {}), ...pinned }), `${at}; ${what}, ${pinName}`);
        }
        states++;
      }
    }
  }
  assert.ok(states > 3000, `${states} states walked`);
});

test('third reading of #7: a pin reaches the scope elements inside it, even with a weak selector or an id on the page', () => {
  const pinned = (selector: string, contexts: any, more: any = {}) => blockPlan(glacier, { ...profile, contexts: { ...profile.contexts, ...more }, pins: [{ selector, contexts, why: 'test' }] }, web);
  const inside = (plan: ReturnType<typeof blockPlan>) => plan.filter((b) => b.kind === 'pin').flatMap((b) => b.selectors.map((s, i) => ({ s, scope: b.scopes[i] }))).filter(({ s }) => /v-theme--light:is/.test(s));
  const plain = inside(pinned('.r-v2-auth', { scheme: 'dark' })).map((x) => x.s);
  assert.ok(plain.some((s) => /^:root\S* \.v-theme--light:is\(\.r-v2-auth, \.r-v2-auth \*\)$/.test(s)), plain.join('\n'));
  // `main` alone is weaker than the preset's attribute and the id: the pin's selectors are raised to the strongest one they meet
  const byId = { preset: { source: 'app', values: { 'high-contrast': { condition: '#contrast' } } } };
  for (const plan of [pinned('main', { scheme: 'dark', preset: 'standard' }), pinned('main', { scheme: 'dark', preset: 'standard' }, byId)]) {
    const own = inside(plan);
    assert.ok(own.length);
    for (const { s, scope } of own) for (const b of plan.filter((x) => x.kind !== 'pin')) b.selectors.forEach((x, i) => { if (b.scopes[i] === scope) assert.ok(atLeast(specificity(s), specificity(x)), `${s} < ${x}`); });
  }
});

test('row 17: a pin\'s app token follows the mode wherever the pack sets it, the pinned value stands in elsewhere, and the user wins', () => {
  const T = '--r-color-bg-elevated', P = 'app.icerom.color.signin-field';
  const p = { ...profile, pins: [{ screen: 'login', selector: '.pinned', contexts: { scheme: 'dark' }, targets: [T, '--r-color-bg'], values: { [T]: P }, why: 'test' }] };
  const setIn = (keys: (k: string) => boolean) => changed(glacier, (d) => { for (const k of Object.keys(d.variants)) if (keys(k)) d.variants[k][P] = d.variants[k]['color.surface.raised']; });
  const writes = (plan: ReturnType<typeof blockPlan>, t: string) => plan.filter((b) => !b.targets || b.targets.includes(t));
  let states = 0;
  for (const [name, sets] of Object.entries({ everywhere: () => true, 'in light only': (k: string) => k.includes('scheme=light'), nowhere: () => false })) {
    const doc = setIn(sets), plan = blockPlan(doc, p, web), own = blockPlan(doc, p, web, [T]);
    assertSpecificity(plan);
    for (const sch of ['dark', 'light']) for (const contrast of [false, true]) for (const scope of profile.web.scopes) {
      const t: string = scope.template ?? scope, media = contrast ? ['(prefers-contrast: more)'] : [];
      const chain = t.replace('&', profile.contexts.scheme.values[sch].condition).replace('{scheme}', sch).split(' ').map(element);
      chain[0].attrs = { 'data-ice-pack': 'x', 'data-ice-context-scheme': sch };
      const key = (s: string) => [s === 'light' ? 'scheme=light' : '', contrast ? 'preset=high-contrast' : ''].filter(Boolean).join(',') || 'default';
      const rest = t.replace('&', '').replace('{scheme}', sch).split(' ').slice(1).map(element);
      for (const c of [[...chain, element('.pinned')], ...(rest.length ? [[chain[0], element('.pinned'), ...rest]] : [])]) {
        const at = `${name}; ${sch}, contrast ${contrast}, ${t}`, token = sets(key(sch));
        const w = winner(writes(plan, T), c, media);
        assert.deepEqual([w?.kind, w?.key, w?.values?.[T]], ['pin', token ? key(sch) : key('dark'), token ? P : undefined], at);
        const other = winner(writes(plan, '--r-color-bg'), c, media);
        assert.deepEqual([other?.kind, other?.key, other?.values], ['pin', key('dark'), undefined], `${at}: the pin's other target`);
        // the user's own choice of that target wins inside the pin too; the pin keeps its other target
        assert.equal(winner(writes(own, T), c, media)?.kind, 'user', at);
        assert.equal(winner(writes(own, '--r-color-bg'), c, media)?.kind, 'pin', at);
        states++;
      }
    }
  }
  assert.ok(states >= 48, `${states}`);
});

test('two contexts of one modifier at once: the later in the pack\'s list is drawn, whether a class or media shows it, pins included; the default gives way', () => {
  const orders = [['soft', 'standard', 'high-contrast'], ['high-contrast', 'soft', 'standard'], ['standard', 'high-contrast', 'soft']];
  const shows: Record<string, any> = { soft: { condition: '.soft.very' }, standard: { condition: '.std' }, 'high-contrast': { media: '(prefers-contrast: more)' } };
  const p = { ...profile, contexts: { ...profile.contexts, preset: { source: 'app', values: shows } }, pins: [{ screen: 'login', selector: '.pinned', contexts: { scheme: 'dark' }, why: 'test' }] };
  for (const contexts of orders) {
    const doc = changed(glacier, (d) => { d.modifiers.preset = { contexts, default: 'standard' }; for (const k of Object.keys(d.variants).filter((x) => x.includes('preset'))) d.variants[k.replace('high-contrast', 'soft')] = d.variants[k]; });
    const plan = blockPlan(doc, p, web), last = contexts.filter((c) => c !== 'standard').at(-1);
    assertSpecificity(plan);
    for (const sch of ['dark', 'light']) for (const scope of ['.r-v2', '.v-theme']) {
      const root = element(`:root.r-v2.r-v2-${sch}.soft.very.std`); root.attrs = { 'data-ice-pack': 'x' };
      const page = scope === '.r-v2' ? [root] : [root, element(`.v-theme--${sch}`)];
      // the Vuetify scope may take a context from the receiver's attribute, which names the one that counts
      root.attrs['data-ice-context-preset'] = last!; root.attrs['data-ice-context-scheme'] = sch;
      assert.equal(winner(plan, page, ['(prefers-contrast: more)'])?.key, `${sch === 'light' ? 'scheme=light,' : ''}preset=${last}`, `${contexts}, ${sch}, ${scope}`);
      const pin = winner(plan, [...page, element('.pinned')], ['(prefers-contrast: more)']);
      assert.deepEqual([pin?.kind, pin?.key], ['pin', `preset=${last}`], `${contexts}, ${sch}, ${scope}: pinned`);
    }
  }
});

test('reduced motion counts whatever else the page shows, wherever the pack lists it (R6)', () => {
  for (const contexts of [['full', 'reduced', 'calm'], ['full', 'calm', 'reduced']]) {
    const doc = changed(glacier, (d) => { d.modifiers = { motion: { contexts, default: 'full' } }; const v = d.variants.default; d.variants = { default: v, 'motion=reduced': v, 'motion=calm': v }; });
    const plan = blockPlan(doc, { ...profile, contexts: { motion: { source: 'app', values: { calm: { condition: '.calm.very' }, reduced: { media: '(prefers-reduced-motion: reduce)' } } } }, pins: [] }, web);
    const root = element(':root.r-v2.calm.very');
    root.attrs = { 'data-ice-pack': 'x' };
    assert.equal(winner(plan, [root])?.key, 'motion=calm');
    assert.equal(winner(plan, [root], ['(prefers-reduced-motion: reduce)'])?.key, 'motion=reduced', 'the system asks');
    root.attrs['data-ice-context-motion'] = 'reduced';
    assert.equal(winner(plan, [root])?.key, 'motion=reduced', 'the app\'s own switch asks');
  }
});

test('reduced motion counts where the profile shows it by a class and only the system asks, and where it is the pack\'s own default (R4, R6)', () => {
  const plan = (def: string, values: any) => blockPlan(changed(glacier, (d) => { d.modifiers = { motion: { contexts: ['full', 'reduced'], default: def } }; const v = d.variants.default; d.variants = { default: v, [`motion=${def === 'full' ? 'reduced' : 'full'}`]: v }; }), { ...profile, contexts: { motion: { source: 'app', values } }, pins: [{ selector: '.pinned', contexts: { scheme: 'dark' }, why: 'test' }] }, web);
  const at = (classes: string, active: string) => { const root = element(`:root.r-v2${classes}`); root.attrs = { 'data-ice-pack': 'x', 'data-ice-context-motion': active }; return root; };
  const byClass = plan('full', { reduced: { condition: '.calm' } });
  for (const [root, key] of [[at('', 'reduced'), 'motion=reduced'], [at('.calm', 'reduced'), 'motion=reduced'], [at('', 'full'), 'default']] as [El, string][]) for (const chain of [[root], [root, element('.pinned')]]) assert.equal(winner(byClass, chain)?.key, key);
  for (const full of [{ condition: '.lively' }, { media: '(prefers-reduced-motion: no-preference)' }, { condition: '.lively.very' }]) {
    const byDefault = plan('reduced', { full }), media = [(full as any).media ?? ''];
    assert.equal(winner(byDefault, [at('.lively.very', 'full')], media)?.key, 'motion=full', 'nobody asks for less');
    for (const end of [[], [element('.pinned')]]) assert.equal(winner(byDefault, [at('.lively.very', 'reduced'), ...end], media)?.key, 'default', 'the app or the system asks');
  }
});

test('an app token that one mode lacks: the profile\'s fallback, else the pack\'s default variant, else nothing (R4)', () => {
  const bar = 'app.icerom.color.browser-bar', size = 'app.icerom.test.size', red = { type: 'color', value: { colorSpace: 'srgb', components: [1, 0, 0] } }, blue = { colorSpace: 'srgb', components: [0, 0, 1] };
  const px = (n: number) => ({ type: 'dimension', value: { value: n, unit: 'px' } });
  const doc = changed(glacier, (d) => { d.variants.default[bar] = red; d.variants.default[size] = px(3); d.overlays = { ...d.overlays, web: { ...d.overlays?.web, default: { ...d.overlays?.web?.default, [size]: px(5) } } }; for (const k of Object.keys(d.variants)) if (k !== 'default') delete d.variants[k][bar]; });
  const p = (fallback?: any) => ({ ...profile, appTokens: [{ path: bar, type: 'color', targets: ['meta:theme-color'], ...(fallback ? { fallback } : {}) }, { path: size, type: 'dimension', targets: ['--size'] }] });
  const at = (fallback?: any) => documentValues(doc, p(fallback), { scheme: 'light' })['meta:theme-color'];
  assert.equal(at(), '#ff0000');
  assert.equal(at({ value: blue }), '#0000ff');
  assert.equal(documentValues(doc, p({ value: blue }), {})['meta:theme-color'], '#ff0000', 'the pack\'s own value comes first');
  assert.deepEqual(lengthValues(doc, p(), { scheme: 'light' }), { ...lengthValues(doc, p(), { scheme: 'light' }), '--size': '5px' }, 'the default variant with the receiver\'s overlay');
  assert.ok(!('meta:theme-color' in documentValues(glacier, { ...p(), appTokens: [{ path: 'app.icerom.color.nowhere', type: 'color', targets: ['meta:theme-color'] }] }, {})), 'no value anywhere: the app keeps its own');
});

test('no two modifiers share the attribute that names their context', () => {
  const names = ['scheme', 'app.icetome-reader.x', 'app.icetome.reader-x', 'app-icetome-reader-x'];
  assert.equal(new Set(names.map(contextAttribute)).size, names.length);
  assert.equal(contextAttribute('app.icerom.x'), 'data-ice-context-app_icerom_x');
});

test('a receiver that reads no platform setting writes no platform-selected variant', () => {
  assert.ok(!blockPlan(glacier, profile, { ...web, platformSettings: {} }).some((b) => b.key.includes('preset=high-contrast') && b.kind === 'variant'));
});

test('specificity counts ids, classes, attributes, pseudo-classes and types', () => {
  assert.deepEqual(specificity(':root[data-ice-pack].r-v2.r-v2-dark'), [0, 4, 0]);
  assert.deepEqual(specificity(':root[data-ice-pack] .v-theme--dark'), [0, 3, 0]);
  assert.deepEqual(specificity('html #a > p.b'), [1, 1, 2]);
  assert.deepEqual(specificity(':root:not(#x):root'), [1, 2, 0]);
  assert.deepEqual(specificity(':root .a:is(main .b[x="),("], #c, p *) > p'), [1, 2, 1], ':is() counts as its strongest argument');
});

// ---- font lists (exchange row 12) ----

const iceromList = '"Twemoji Country Flags", "Segoe UI", -apple-system, BlinkMacSystemFont, system-ui, "Inter", "Roboto", sans-serif';

test('row 12: the web writes a font list whole and in order: IceRom\'s own list', () => {
  const list = compiled('packs/icerom-default').variants.default['font.body'].value;
  assert.equal(list.length, 8);
  assert.equal(fontStack(list), iceromList);
});

test('row 12: only registered pack fonts are renamed, whatever their case; the app\'s own list follows', () => {
  const app = ['Inter', 'sans-serif'];
  assert.equal(fontStack(['Flags', 'pack SANS', 'serif'], { 'Pack Sans': 'ice-p1-pack-sans' }, app), '"Flags", "ice-p1-pack-sans", serif, "Inter", sans-serif');
  assert.equal(fontStack(['Pack Sans'], {}, app), '"Pack Sans", "Inter", sans-serif', 'a declined font keeps its name, and the app\'s list still follows');
  assert.equal(fontStack(['SANS-serif']), 'SANS-serif', 'a generic family stays a keyword');
});

test('row 12: a family name can\'t leave its string', () => {
  assert.equal(cssString('a"; } body { display: none'), '"a\\"; } body { display: none"');
  assert.equal(cssString('a\\'), '"a\\\\"');
  assert.equal(cssString('\\a "'), '"\\\\a \\""'); // a backslash of its own is never read as an escape
  assert.equal(cssString('a\nb\0'), '"a\\a b\ufffd"');
});
