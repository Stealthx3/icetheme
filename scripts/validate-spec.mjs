#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// validate-spec.mjs — Phase 1 exit test for the IceTheme spec draft.
//   1. Every schema in spec/schema compiles (JSON Schema 2020-12, strict).
//   2. The spec's own data (roles, vocabulary, registry, policy, examples) matches its schemas and agrees with itself.
//   3. Every sample pack is checked against the schemas and a reference implementation of the policy's rules;
//      each pack's expect.json names the rule ids that must fail (none for the good samples).
// The compiler's checker (Phase 2) replaces the reference checks here; this file keeps them honest until then.
// Usage: node scripts/validate-spec.mjs [--verbose]

import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const VERBOSE = process.argv.includes('--verbose');
const BASE = 'https://icetheme.invalid/schema/0.1/';
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
let failures = 0;
const fail = (msg) => { failures++; console.log(`  FAIL ${msg}`); };
const ok = (msg) => { if (VERBOSE) console.log(`  ok   ${msg}`); };

// ---------- 1. schemas ----------
const ajv = new Ajv2020({ strict: true, allErrors: true, allowUnionTypes: true, strictRequired: false });
addFormats(ajv);
const schemaDir = path.join(ROOT, 'spec/schema');
for (const f of fs.readdirSync(schemaDir).filter((f) => f.endsWith('.json'))) ajv.addSchema(readJson(path.join(schemaDir, f)));
const validator = (name) => ajv.getSchema(BASE + name);
console.log('schemas');
for (const f of fs.readdirSync(schemaDir).filter((f) => f.endsWith('.json'))) {
  try { if (!validator(f)) throw new Error('not registered'); ok(f); } catch (e) { fail(`${f}: ${e.message}`); }
}
const errorsOf = (v) => (v.errors || []).map((e) => `${e.instancePath || '/'} ${e.message}${e.params && e.params.additionalProperty ? ` (${e.params.additionalProperty})` : ''}`);
const check = (schema, data, label) => { const v = validator(schema); if (v(data)) { ok(label); return true; } fail(`${label}: ${errorsOf(v).slice(0, 5).join('; ')}`); return false; };

// ---------- 2. spec data ----------
console.log('spec data');
const roles = readJson(path.join(ROOT, 'spec/roles.json'));
const vocab = readJson(path.join(ROOT, 'spec/vocabulary.json'));
const registry = readJson(path.join(ROOT, 'spec/registry/capabilities.json'));
const policy = readJson(path.join(ROOT, 'policy/icetheme-policy.json'));
check('roles.schema.json', roles, 'spec/roles.json');
check('vocabulary.schema.json', vocab, 'spec/vocabulary.json');
check('registry.schema.json', registry, 'spec/registry/capabilities.json');
check('policy.schema.json', policy, 'policy/icetheme-policy.json');

const roleIds = new Set(roles.roles.map((r) => r.id));
if (roleIds.size !== roles.roles.length) fail('roles: duplicate ids');
const groups = {}; for (const r of roles.roles) groups[r.group] = (groups[r.group] || 0) + 1;
if (Object.keys(groups).length !== 9) fail(`roles: ${Object.keys(groups).length} groups, expected 9`); else ok('roles: 40 roles in 9 groups');
const fbDeps = (r) => { const f = r.fallback || {}; return [f.of, f.toward, f.base, f.against].filter(Boolean); };
for (const r of roles.roles) for (const d of fbDeps(r)) if (!roleIds.has(d)) fail(`roles: ${r.id} falls back to unknown role ${d}`);
{ // fallback graph must be acyclic
  const byId = Object.fromEntries(roles.roles.map((r) => [r.id, r])); const state = {};
  const visit = (id, trail) => { if (state[id] === 2) return; if (state[id] === 1) { fail(`roles: fallback cycle ${[...trail, id].join(' → ')}`); return; } state[id] = 1; for (const d of fbDeps(byId[id] || {})) visit(d, [...trail, id]); state[id] = 2; };
  for (const id of roleIds) visit(id, []); ok('roles: fallbacks resolve, no cycles');
}
for (const o of vocab.componentOptions) if (!o.values.includes(o.default)) fail(`vocabulary: option ${o.id} default not in its values`);
for (const [m, d] of Object.entries(vocab.modifiers)) if (!d.contexts.includes(d.default)) fail(`vocabulary: modifier ${m} default not in its contexts`);
const famIds = new Set(registry.families.map((f) => f.id));
if (famIds.size !== 25) fail(`registry: ${famIds.size} unique families, expected 25`); else ok('registry: 25 families');
const LEVELS = ['untrusted', 'trusted', 'built-in'];
const capsOf = (level) => { const out = new Set(); for (const c of policy.trustLevels[level].capabilities) { if (c.startsWith('*')) capsOf(c.slice(1)).forEach((x) => out.add(x)); else out.add(c); } return out; };
for (const lvl of LEVELS) for (const c of capsOf(lvl)) if (!famIds.has(c)) fail(`policy: trust level ${lvl} names unknown family ${c}`);
for (const f of registry.families) for (const lvl of LEVELS) {
  const allowed = LEVELS.indexOf(lvl) >= LEVELS.indexOf(f.minTrust);
  if (allowed !== capsOf(lvl).has(f.id)) fail(`policy/registry disagree: ${f.id} at ${lvl} (minTrust ${f.minTrust})`);
}
ok('policy and registry agree on trust');
const ruleIds = new Set(policy.checker.rules.map((r) => r.id));

const exDir = path.join(ROOT, 'spec/examples');
if (fs.existsSync(exDir)) for (const f of fs.readdirSync(exDir)) {
  const data = readJson(path.join(exDir, f));
  const schema = { 'icetheme-compiled': 'compiled-pack.schema.json', 'icetheme-fit-report': 'fit-report.schema.json', 'icetheme-app-profile': 'app-profile.schema.json', 'icetheme-receiver': 'receiver.schema.json' }[data.format];
  if (!schema) { fail(`spec/examples/${f}: unknown format`); continue; }
  check(schema, data, `spec/examples/${f}`);
  if (data.format === 'icetheme-app-profile') for (const id of Object.keys(data.roles)) if (!roleIds.has(id)) fail(`spec/examples/${f}: unknown role ${id}`);
  // Declared capabilities (receiver standard §3): known families, at versions the registry has.
  const declared = data.format === 'icetheme-receiver' || data.format === 'icetheme-app-profile' ? data.capabilities
    : data.format === 'icetheme-fit-report' ? data.receiver.capabilities || {} : data.coverage.families;
  const famVersion = Object.fromEntries(registry.families.map((x) => [x.id, x.version]));
  for (const [fam, v] of Object.entries(declared)) {
    if (!famIds.has(fam)) fail(`spec/examples/${f}: unknown capability family ${fam}`);
    else if (v > famVersion[fam]) fail(`spec/examples/${f}: ${fam} version ${v} is above the registry's ${famVersion[fam]}`);
  }
  if (data.format === 'icetheme-receiver') { // a receiver supports every non-optional family the registry expects of it
    for (const x of registry.families) if (!x.optional && x.expected.includes(data.id) && !(x.id in data.capabilities)) fail(`spec/examples/${f}: ${data.id} receiver lacks expected family ${x.id}`);
    for (const x of registry.families) if (x.optional && x.expected.includes(data.id) && !(x.id in data.capabilities)) ok(`spec/examples/${f}: optional family ${x.id} not declared`);
  }
}

// ---------- 3. sample packs ----------
const walk = (dir, rel = '') => fs.readdirSync(dir).flatMap((n) => { const p = path.join(dir, n), r = rel ? `${rel}/${n}` : n, st = fs.lstatSync(p); return st.isDirectory() ? walk(p, r) : [{ rel: r, abs: p, st }]; });

// Token helpers: flatten a DTCG tree into { path: { type, value, ext } } with $type inherited from groups.
function flatten(tree, prefix = '', inherited, out = {}) {
  const type = tree.$type || inherited;
  for (const [k, v] of Object.entries(tree)) {
    if (k.startsWith('$') && k !== '$root') continue;
    if (!v || typeof v !== 'object') continue;
    const p = prefix ? `${prefix}.${k}` : k;
    if ('$value' in v) out[p] = { type: v.$type || type, value: v.$value, ext: v.$extensions || {} };
    else flatten(v, p, type, out);
  }
  return out;
}
const ALIAS = /^\{([^{}]+)\}$/;
const aliasesIn = (v, acc = []) => { if (typeof v === 'string') { const m = ALIAS.exec(v); if (m) acc.push(m[1]); } else if (Array.isArray(v)) v.forEach((x) => aliasesIn(x, acc)); else if (v && typeof v === 'object') Object.values(v).forEach((x) => aliasesIn(x, acc)); return acc; };
const lookup = (tokens, ref) => tokens[ref] ? ref : tokens[`${ref}.$root`] ? `${ref}.$root` : null;
const resolve = (tokens, ref, seen = new Set()) => {
  const p = lookup(tokens, ref); if (!p || seen.has(p)) return undefined; seen.add(p);
  const v = tokens[p].value; const m = typeof v === 'string' && ALIAS.exec(v);
  return m ? resolve(tokens, m[1], seen) : v;
};
const lum = (c) => { const s = c.hex ? [1, 3, 5].map((i) => parseInt(c.hex.slice(i, i + 2), 16) / 255) : c.colorSpace === 'srgb' ? c.components : null; if (!s) return null; const [r, g, b] = s.map((x) => (x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4)); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)]; if (x == null || y == null) return null; return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05); };
const ms = (d) => (d ? (d.unit === 's' ? d.value * 1000 : d.value) : null);

function checkPack(dir, expect) {
  const findings = []; const add = (rule, message, where) => findings.push({ rule, message, where });
  const files = walk(dir).filter((f) => f.rel !== 'expect.json');
  const has = (rel) => files.some((f) => f.rel === rel);
  const A = policy.archive;
  // archive
  let total = 0;
  for (const f of files) {
    total += f.st.size;
    if (f.st.isSymbolicLink()) add('archive', 'symlink', f.rel);
    else if (f.rel.split('/').some((s) => s.startsWith('.'))) add('archive', 'hidden file', f.rel);
    else if (!new RegExp(A.pathPattern).test(f.rel) || f.rel.length > A.maxPathLength) add('archive', 'path not allowed', f.rel);
    else if (!A.allowedExtensions.includes(path.extname(f.rel).slice(1))) add('archive', 'file type not allowed', f.rel);
  }
  if (files.length > A.maxFiles) add('archive', `${files.length} files`, '.');
  if (total > A.maxUncompressedBytes) add('archive', `${total} bytes`, '.');
  // manifest
  if (!has('theme.json')) { add('schema', 'theme.json missing', '.'); return findings; }
  const theme = readJson(path.join(dir, 'theme.json'));
  const vt = validator('theme.schema.json');
  if (!vt(theme)) errorsOf(vt).forEach((e) => add('schema', e, 'theme.json'));
  const refPath = (p, from) => {
    if (typeof p !== 'string') return;
    if (/^[a-z][a-z0-9+.-]*:/i.test(p) || p.startsWith('/') || p.split('/').includes('..')) { add('archive', `reference leaves the pack: ${p}`, from); return; }
    if (!has(p)) add('refs', `missing file ${p}`, from);
  };
  const manifestPaths = [...(theme.tokens || []), theme.resolver, theme.actions, ...Object.values(theme.slots || {}).flat(), ...Object.values(theme.sounds || {}),
    ...(theme.fonts || []).map((f) => f.src), ...Object.values(theme.extensions || {}).flat(), theme.preview && theme.preview.layout, ...Object.values((theme.preview && theme.preview.layoutByReceiver) || {})].filter(Boolean);
  manifestPaths.forEach((p) => refPath(p, 'theme.json'));
  // token files, in resolution order with default contexts
  let order = theme.tokens || (theme.resolver ? [] : ['tokens/base.tokens.json']);
  const allFiles = new Set(order);
  if (theme.resolver && has(theme.resolver)) {
    const res = readJson(path.join(dir, theme.resolver));
    const vr = validator('resolver.schema.json');
    if (!vr(res)) errorsOf(vr).forEach((e) => add('schema', e, theme.resolver));
    const expand = (ref, ctxAll) => {
      if (ref.startsWith('#/sets/')) return (res.sets?.[ref.slice(7)]?.sources || []).flatMap((s) => expand(s.$ref, ctxAll));
      if (ref.startsWith('#/modifiers/')) { const m = res.modifiers?.[ref.slice(12)]; if (!m) { add('refs', `unknown ${ref}`, theme.resolver); return []; }
        Object.values(m.contexts).flat().forEach((s) => expand(s.$ref, false).forEach((x) => allFiles.add(x)));
        return (m.contexts[m.default] || []).flatMap((s) => expand(s.$ref, ctxAll)); }
      refPath(ref, theme.resolver); allFiles.add(ref); return [ref];
    };
    order = (res.resolutionOrder || []).flatMap((r) => expand(r.$ref, true));
  }
  const vk = validator('tokens.schema.json');
  const union = {}; const merged = {};
  const loaded = {};
  for (const f of allFiles) { if (!has(f)) continue; const t = readJson(path.join(dir, f)); loaded[f] = t;
    if (!vk(t)) errorsOf(vk).forEach((e) => add('schema', e, f)); Object.assign(union, flatten(t)); }
  for (const f of order) if (loaded[f]) Object.assign(merged, flatten(loaded[f]));
  // refs: every alias exists somewhere; no cycles in the default resolution
  for (const [p, t] of Object.entries(union)) for (const a of [...aliasesIn(t.value), ...aliasesIn(t.ext)]) if (!lookup(union, a)) add('refs', `unresolved {${a}}`, p);
  for (const p of Object.keys(merged)) { const seen = []; let cur = p;
    while (cur) { if (seen.includes(cur)) { add('refs', `cycle ${[...seen, cur].join(' → ')}`, p); break; } seen.push(cur);
      const v = merged[cur]?.value; const m = typeof v === 'string' && ALIAS.exec(v); cur = m ? lookup(merged, m[1]) : null; } }
  for (const req of roles.roles.filter((r) => r.required)) if (!lookup(merged, req.id)) add('schema', `required role ${req.id} missing`, 'tokens');
  // contrast (default variant; sRGB and hex values)
  const col = (id, fb) => resolve(merged, id) || (fb && resolve(merged, fb));
  const bg = col('color.background'), surf = col('color.surface', 'color.background'), text = col('color.text'), focus = col('color.focus', 'color.accent');
  for (const [fg, on, min, what] of [[text, bg, 4.5, 'text on background'], [text, surf, 4.5, 'text on surface'], [focus, bg, 3, 'focus on background']]) {
    const r = fg && on && ratio(fg, on); if (r != null && r < min) add('contrast', `${what} ${r.toFixed(2)}:1 < ${min}:1`, 'tokens');
  }
  // motion: flash
  for (const [p, t] of Object.entries(union)) { const an = t.ext['org.icesuite.animation']; if (!an) continue;
    const dur = ms(typeof t.value?.duration === 'string' ? resolve(union, ALIAS.exec(t.value.duration)?.[1] || '') : t.value?.duration);
    const repeats = an.iterations === 'infinite' || an.iterations > 1;
    let big = 0; for (let i = 1; i < an.keyframes.length; i++) { const a = an.keyframes[i - 1], b = an.keyframes[i];
      if (Math.abs((b.opacity ?? a.opacity ?? 1) - (a.opacity ?? 1)) >= 0.5 || Math.abs((b.brightness ?? 1) - (a.brightness ?? 1)) >= 0.5) big++; }
    const flashes = repeats ? big / 2 : Math.floor(big / 2);
    if (dur && flashes / (dur / 1000) > policy.motion.maxFlashesPerSecond) add('flash', `${(flashes / (dur / 1000)).toFixed(1)} flashes a second`, p);
  }
  // trust: capabilities used versus the trust level
  const caps = capsOf(expect.trust); const need = (fam, why) => { if (!caps.has(fam)) add('trust', `${why} needs ${fam} (not allowed for ${expect.trust})`, 'theme.json'); };
  if (theme.actions) need('scripted-actions', 'actions');
  if (theme.extensions?.qml?.length) need('qml-extensions', 'QML extensions');
  if (theme.extensions?.shaders?.length) need('shaders', 'shaders');
  if (Object.values(union).some((t) => t.ext['org.icesuite.effect'])) need('effects', 'engine effects');
  // actions
  const reservedTarget = (s) => typeof s === 'string' && (/^command\./.test(s) || policy.reservedCommands.includes(s));
  if (theme.actions && has(theme.actions)) { const acts = readJson(path.join(dir, theme.actions)); const va = validator('actions.schema.json');
    if (!va(acts)) errorsOf(va).forEach((e) => add('schema', e, theme.actions));
    for (const a of acts.actions || []) for (const st of a.steps || []) for (const [k, v] of Object.entries(st)) {
      if ([v.target, v.region].some(reservedTarget)) add('reserved', `${k} targets a reserved command`, `${theme.actions}#${a.id}`);
      if (v.animation) { const m = ALIAS.exec(v.animation); if (!m || !lookup(union, m[1])) add('refs', `unresolved ${v.animation}`, `${theme.actions}#${a.id}`); }
    } }
  // css
  const cssMode = policy.css[policy.trustLevels[expect.trust].css];
  for (const f of (theme.extensions?.web || []).filter(has)) { const css = fs.readFileSync(path.join(dir, f), 'utf8');
    const max = cssMode.maxBytes || policy.css.strict.maxBytes; if (css.length > max) add('sanitize-css', `larger than ${max} bytes`, f);
    for (const at of css.matchAll(/@([a-z-]+)/gi)) { const r = `@${at[1].toLowerCase()}`; const allowed = [...policy.css.strict.allowedAtRules, ...(cssMode.allowedAtRules || [])];
      if (!allowed.includes(r)) add('sanitize-css', `${r} not allowed`, f); }
    if (/expression\s*\(|javascript:|behavior\s*:|-moz-binding/i.test(css)) add('sanitize-css', 'script-like construct', f);
    if (/\[\s*(value|type\s*=\s*["']?password)/i.test(css)) add('sanitize-css', 'selector reads form values', f);
    for (const u of css.matchAll(/url\(\s*["']?([^"')]+)["']?\s*\)/gi)) { const target = u[1];
      if (/^data:image\/svg\+xml/i.test(target)) continue;
      const rel = path.posix.normalize(path.posix.join(path.posix.dirname(f), target));
      if (/^[a-z][a-z0-9+.-]*:|^\/\//i.test(target) || rel.startsWith('..') || !has(rel)) add('sanitize-css', `url(${target}) is not one of the pack's assets`, f); }
    if (/data-ice-(command|reserved)/i.test(css)) add('reserved', 'selector targets a reserved command', f);
  }
  // svg: every SVG in the pack
  const svgProblems = (src) => { const out = [];
    const el = src.match(/<\s*(script|foreignObject|iframe|embed|object|audio|video|handler|listener)\b/i); if (el) out.push(`<${el[1]}> not allowed`);
    if (/\son[a-z]+\s*=/i.test(src)) out.push('event attribute');
    for (const h of src.matchAll(/(?:xlink:)?href\s*=\s*["']([^"']*)["']/gi)) if (!h[1].startsWith('#')) out.push(`external reference ${h[1]}`);
    for (const u of src.matchAll(/url\(\s*["']?([^"')]+)/gi)) if (!u[1].startsWith('#')) out.push(`url(${u[1]})`);
    if (/<!DOCTYPE|<!ENTITY|<\?xml-stylesheet/i.test(src)) out.push('DTD, entity or stylesheet');
    return out; };
  for (const f of files.filter((f) => f.rel.endsWith('.svg') && f.st.isFile())) { const src = fs.readFileSync(f.abs, 'utf8');
    svgProblems(src).forEach((m) => add('sanitize-svg', m, f.rel));
    if (f.st.size > policy.svg.maxBytes) add('sanitize-svg', 'too large', f.rel); }
  // preview
  const previews = [theme.preview?.layout, ...Object.values(theme.preview?.layoutByReceiver || {})].filter(Boolean);
  if (!previews.length) add('preview-layout', 'no layout preview (preview.layout)', 'theme.json');
  for (const p of previews.filter(has)) { const src = fs.readFileSync(path.join(dir, p), 'utf8');
    const vb = /viewBox\s*=\s*["']\s*[-\d.]+[\s,]+[-\d.]+[\s,]+([\d.]+)[\s,]+([\d.]+)/.exec(src);
    if (!vb) add('preview-layout', 'no viewBox', p); else if (+vb[1] < policy.preview.minViewBox.width || +vb[2] < policy.preview.minViewBox.height) add('preview-layout', 'viewBox too small', p);
    if (!/<title>[^<]+<\/title>/.test(src)) add('preview-layout', 'no <title>', p);
    if (!/<desc>[^<]+<\/desc>/.test(src)) add('preview-layout', 'no <desc>', p);
    if (/<\s*(image|text|animate\w*|set)\b|@keyframes/i.test(src)) add('preview-layout', 'image, text or animation in the preview', p);
    if (svgProblems(src).length) add('preview-layout', 'preview fails the SVG sanitizer', p);
    if (Buffer.byteLength(src) > policy.preview.maxBytes) add('preview-layout', 'larger than the preview limit', p); }
  return findings;
}

console.log('sample packs');
const sampleRoot = path.join(ROOT, 'spec/samples');
const packs = [...['minimal', 'full'].map((n) => path.join(sampleRoot, n)),
  ...fs.readdirSync(path.join(sampleRoot, 'hostile')).sort().map((n) => path.join(sampleRoot, 'hostile', n))];
for (const dir of packs) {
  const label = path.relative(sampleRoot, dir); const expect = readJson(path.join(dir, 'expect.json'));
  const findings = checkPack(dir, expect);
  for (const f of findings) if (!ruleIds.has(f.rule)) fail(`${label}: unknown rule id ${f.rule}`);
  const sev = (rule) => policy.checker.rules.find((r) => r.id === rule).severity[expect.state];
  const errors = [...new Set(findings.filter((f) => sev(f.rule) === 'error').map((f) => f.rule))].sort();
  const want = [...expect.fails].sort();
  if (JSON.stringify(errors) === JSON.stringify(want)) { console.log(`  pass ${label}${want.length ? ` (refused: ${want.join(', ')})` : ''}`); if (VERBOSE) findings.forEach((f) => console.log(`         ${f.rule}: ${f.message} [${f.where}]`)); }
  else { fail(`${label}: errors [${errors.join(', ')}], expected [${want.join(', ')}]`); findings.forEach((f) => console.log(`         ${f.rule} (${sev(f.rule)}): ${f.message} [${f.where}]`)); }
}

console.log(failures ? `validate-spec: ${failures} failure(s)` : 'validate-spec: all checks passed');
process.exit(failures ? 1 : 0);
