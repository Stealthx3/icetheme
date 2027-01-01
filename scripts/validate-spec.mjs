#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// validate-spec.mjs — the IceTheme spec's own checks (Phase 1's exit test, kept as a regression check).
//   1. Every schema in spec/schema compiles (JSON Schema 2020-12, strict).
//   2. The spec's own data (roles, vocabulary, registry, policy, examples) matches its schemas and agrees with itself.
//   3. Every sample pack is checked by the compiler's checker (src/check); each pack's expect.json names
//      the rule ids that must fail (none for the good samples).
// Usage: node scripts/validate-spec.mjs [--verbose]

import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import Ajv2020 from 'ajv/dist/2020.js';
import addFormats from 'ajv-formats';

const ROOT = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const VERBOSE = process.argv.includes('--verbose');
const BASE = 'https://icetheme.invalid/schema/0.2/';
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));
let failures = 0;
const fail = (msg) => { failures++; console.log(`  FAIL ${msg}`); };
const ok = (msg) => { if (VERBOSE) console.log(`  ok   ${msg}`); };

// ---------- 1. schemas ----------
const ajv = new Ajv2020({ strict: true, allErrors: true, allowUnionTypes: true, strictRequired: false });
addFormats(ajv);
const schemaDir = path.join(ROOT, 'spec/schema');
for (const f of fs.readdirSync(schemaDir).filter((f) => f.endsWith('.json'))) ajv.addSchema(readJson(path.join(schemaDir, f)));
for (const f of fs.readdirSync(path.join(schemaDir, 'frozen')).filter((f) => f.endsWith('.json'))) ajv.addSchema(readJson(path.join(schemaDir, 'frozen', f)));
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
const { apps } = readJson(path.join(ROOT, 'spec/apps.json'));
check('roles.schema.json', roles, 'spec/roles.json');
check('vocabulary.schema.json', vocab, 'spec/vocabulary.json');
check('registry.schema.json', registry, 'spec/registry/capabilities.json');
check('policy.schema.json', policy, 'policy/icetheme-policy.json');

{ // the list of apps isn't frozen, so its form is checked here and not by a frozen schema
  const id = new RegExp(readJson(path.join(schemaDir, 'names.schema.json')).$defs.appId.pattern);
  if (!Array.isArray(apps) || !apps.length || new Set(apps).size !== apps.length || !apps.every((a) => typeof a === 'string' && id.test(a))) fail('spec/apps.json: `apps` must be a list of app ids, each once'); else ok('spec/apps.json');
}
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
{ // the compiled schema repeats the roles' types and the vocabulary's values, so that a receiver's schema check covers them
  const defs = readJson(path.join(schemaDir, 'compiled-pack.schema.json')).$defs;
  const same = (what, got, want) => { try { assert.deepStrictEqual(got, want); ok(`compiled-pack.schema.json: ${what} agree`); } catch { fail(`compiled-pack.schema.json: ${what} disagree with the spec's data: ${JSON.stringify(got)} against ${JSON.stringify(want)}`); } };
  const names = (list) => list.map((x) => x.replace(/\./g, '\\.')).join('|');
  const byType = {}; for (const r of roles.roles) (byType[r.type] ??= []).push(r.id);
  same('role types', defs.tokenMap.allOf.find((x) => /its own type/.test(x.$comment)).patternProperties, Object.fromEntries(Object.entries(byType).map(([type, list]) => [`^(${names(list)})$`, { type: 'object', properties: { type: { const: type } } }])));
  const option = `^(${names(vocab.componentOptions.map((o) => o.id))}|app\\..+)$`;
  same('option names', [defs.knownOptions.propertyNames.pattern, defs.knownControls.properties.option.pattern], [option, option]);
  same('option values', defs.knownOptions.properties, Object.fromEntries(vocab.componentOptions.map((o) => [o.id, { enum: o.values }])));
  same('preference values', defs.knownControls.allOf.map((x) => [x.if.properties.option.const, x.then.properties.values.items.enum]), vocab.componentOptions.map((o) => [o.id, o.values]));
  same('layout presets', defs.knownLayout.properties.preset.pattern, `^(${names(vocab.layoutPresets.map((p) => p.id))}|app\\..+)$`);
  same('layout parameters', defs.knownLayout.allOf.map((x) => [x.if.properties.preset.const, x.then.properties.parameters]), vocab.layoutPresets.map((p) => [p.id, { type: 'object', properties: Object.fromEntries(Object.entries(p.parameters).map(([k, { default: _, ...rest }]) => [k, rest])), additionalProperties: false }]));
}
const ruleIds = new Set(policy.checker.rules.map((r) => r.id));

const exDir = path.join(ROOT, 'spec/examples');
if (fs.existsSync(exDir)) for (const f of fs.readdirSync(exDir)) {
  const data = readJson(path.join(exDir, f));
  const schema = { 'icetheme-compiled': 'compiled-pack.schema.json', 'icetheme-fit-report': 'fit-report.schema.json', 'icetheme-app-profile': 'app-profile.schema.json', 'icetheme-receiver': 'receiver.schema.json' }[data.format];
  if (!schema) { fail(`spec/examples/${f}: unknown format`); continue; }
  check(schema, data, `spec/examples/${f}`);
  if (data.format === 'icetheme-app-profile') {
    for (const id of Object.keys(data.roles)) if (!roleIds.has(id)) fail(`spec/examples/${f}: unknown role ${id}`);
    // The profile's own checks, and every target against the app's catalog when the fixtures have one (G3).
    const { validateProfile, profileCheck, readCatalog } = await import('../dist/src/profile.js');
    const cat = path.join(ROOT, 'test/fixtures', `catalog.${data.app}.txt`);
    const problems = fs.existsSync(cat) ? profileCheck(data, readCatalog(fs.readFileSync(cat, 'utf8'))) : validateProfile(data);
    for (const p of problems) fail(`spec/examples/${f}: ${p.path ?? ''} ${p.message}`);
    if (!problems.length) ok(`spec/examples/${f}: profile-check${fs.existsSync(cat) ? ` against test/fixtures/catalog.${data.app}.txt` : ''}`);
  }
  // Declared capabilities (receiver standard §3): known families, at versions the registry has.
  const declared = data.format === 'icetheme-receiver' || data.format === 'icetheme-app-profile' ? data.capabilities
    : data.format === 'icetheme-fit-report' ? data.receiver.capabilities || {} : data.coverage.families;
  const famVersion = Object.fromEntries(registry.families.map((x) => [x.id, x.version]));
  for (const [fam, v] of Object.entries(declared)) {
    if (!famIds.has(fam)) fail(`spec/examples/${f}: unknown capability family ${fam}`);
    else if (v > famVersion[fam]) fail(`spec/examples/${f}: ${fam} version ${v} is above the registry's ${famVersion[fam]}`);
  }
  if (data.format === 'icetheme-receiver') for (const s of Object.keys(data.platformSettings ?? {})) { // claims backed by the vocabulary (§5)
    const entry = vocab.platformSettings.find((x) => x.id === s);
    if (!entry) fail(`spec/examples/${f}: unknown platform setting ${s}`);
    else if (!['yes', 'conditional'].includes(entry.receivers[data.id]?.reads)) fail(`spec/examples/${f}: claims ${s}, which the vocabulary records as ${entry.receivers[data.id]?.reads ?? 'missing'} for ${data.id}`);
  }
  if (data.format === 'icetheme-receiver') { // a receiver supports every non-optional family the registry expects of it
    for (const x of registry.families) if (!x.optional && x.expected.includes(data.id) && !(x.id in data.capabilities)) fail(`spec/examples/${f}: ${data.id} receiver lacks expected family ${x.id}`);
    for (const x of registry.families) if (x.id in data.capabilities && !x.expected.includes(data.id) && !(x.optionalFor ?? []).includes(data.id)) fail(`spec/examples/${f}: family ${x.id} is not for the ${data.id} receiver`);
    for (const x of registry.families) if (x.optional && x.expected.includes(data.id) && !(x.id in data.capabilities)) ok(`spec/examples/${f}: optional family ${x.id} not declared`);
  }
}

// ---------- 3. sample packs ----------
// The compiler's checker (src/check, built to dist/ by `npm run validate`) replaced Phase 1's reference checks.
const { directorySource } = await import('../dist/src/source.js');
const { loadModel } = await import('../dist/src/model.js');
const { check: checkWith } = await import('../dist/src/check/index.js');
const checkPack = (dir, expect) => checkWith(loadModel(directorySource(dir)), { state: expect.state, trust: expect.trust });

console.log('sample packs');
const sampleRoot = path.join(ROOT, 'spec/samples');
const packs = [...['minimal', 'full', 'behaviour'].map((n) => path.join(sampleRoot, n)),
  ...fs.readdirSync(path.join(sampleRoot, 'hostile')).sort().map((n) => path.join(sampleRoot, 'hostile', n))];
for (const dir of packs) {
  const label = path.relative(sampleRoot, dir); const expect = readJson(path.join(dir, 'expect.json'));
  const findings = checkPack(dir, expect);
  for (const f of findings) if (!ruleIds.has(f.rule)) fail(`${label}: unknown rule id ${f.rule}`);
  const sev = (rule) => policy.checker.rules.find((r) => r.id === rule).severity[expect.state];
  const errors = [...new Set(findings.filter((f) => f.severity === 'error').map((f) => f.rule))].sort();
  const want = [...expect.fails].sort();
  for (const rule of expect.warns ?? []) if (!findings.some((f) => f.rule === rule && f.severity === 'warning')) fail(`${label}: no warning of ${rule}`);
  if (JSON.stringify(errors) === JSON.stringify(want)) { console.log(`  pass ${label}${want.length ? ` (refused: ${want.join(', ')})` : expect.warns ? ` (warned: ${expect.warns.join(', ')})` : ''}`); if (VERBOSE) findings.forEach((f) => console.log(`         ${f.rule}: ${f.message} [${f.path}]`)); }
  else { fail(`${label}: errors [${errors.join(', ')}], expected [${want.join(', ')}]`); findings.forEach((f) => console.log(`         ${f.rule} (${sev(f.rule)}): ${f.message} [${f.path}]`)); }
}

console.log(failures ? `validate-spec: ${failures} failure(s)` : 'validate-spec: all checks passed');
process.exit(failures ? 1 : 0);
