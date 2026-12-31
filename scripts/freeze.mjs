#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Holds the frozen spec, policy and conformance suite in place (docs/spec/README.md, "Versions and corrections").
//
// Usage: node scripts/freeze.mjs [--base <git ref>] [--root <folder>]
//        node scripts/freeze.mjs --record spec=0.2.0 | policy=0.2.1 [--date 2027-01-31]
//
// Without --record it checks every frozen file against spec/frozen.json. That alone would pass a change that also
// changes the record, so --base compares the record and the suite with an earlier commit's: CI gives the one before.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const stop = (why) => { console.error(`freeze: ${why}`); process.exit(2); };
const options = { base: undefined, root: path.resolve(import.meta.dirname, '..'), record: undefined, date: undefined };
for (let args = process.argv.slice(2); args.length; args = args.slice(2)) {
  const name = args[0].replace(/^--/, '');
  if (!args[0].startsWith('--') || !Object.hasOwn(options, name)) stop(`unknown argument ${args[0]}`);
  if (!args[1] || args[1].startsWith('--')) stop(`${args[0]} takes a value`);
  options[name] = args[1];
}
const RECORD = 'spec/frozen.json', SUITE = 'spec/conformance/suite.json', POLICY = 'policy/icetheme-policy.json', OLD = 'spec/schema/frozen/';
const at = (f) => path.join(options.root, f);
const json = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const sha = (f) => createHash('sha256').update(fs.readFileSync(at(f))).digest('hex');
const schemas = (dir) => fs.readdirSync(at(dir)).filter((f) => f.endsWith('.json')).map((f) => `${dir}${f}`);
/** Everything a receiver or a pack is held to, except the policy, which has a version of its own. */
const frozenFiles = () => [...schemas('spec/schema/'), ...schemas(OLD), 'spec/roles.json', 'spec/vocabulary.json', 'spec/registry/capabilities.json', 'spec/receiver-standard.md'].sort();

const parse = (v) => /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(v)?.slice(1);
/** Below 0 when `a` comes before `b`; a draft comes before its version. */
function compare(a, b) {
  const [x, y] = [parse(a), parse(b)];
  if (!x || !y) return NaN;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return (x[3] ? 0 : 1) - (y[3] ? 0 : 1);
}
const minor = (v) => v.split('.').slice(0, 2).join('.');
const newest = (o) => Object.keys(o).sort(compare).at(-1);
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

const record = json(RECORD), working = json('spec/roles.json').spec;

if (options.record) {
  const [what, version] = options.record.split('='), date = options.date ?? new Date().toISOString().slice(0, 10);
  if (!['spec', 'policy'].includes(what) || !parse(version ?? '') || version.includes('-')) stop('--record takes spec=<version> or policy=<version>, and no draft');
  if (Object.keys(record[what]).some((v) => !(compare(version, v) > 0))) stop(`${what} ${version} does not come after ${newest(record[what])}; a recorded version never changes`);
  if (what === 'spec' && minor(version) !== minor(working)) stop(`the files here are spec ${working}`);
  if (what === 'policy' && json(POLICY).policy !== version) stop(`the policy here is ${json(POLICY).policy}`);
  record[what][version] = what === 'spec' ? { date, files: Object.fromEntries(frozenFiles().map((f) => [f, sha(f)])) } : { date, sha256: sha(POLICY) };
  fs.writeFileSync(at(RECORD), `${JSON.stringify(record, null, 1)}\n`);
  console.log(`${what} ${version} recorded`);
  process.exit(0);
}

const problems = [];
// the spec: the files are the newest version's. Once work on the next minor starts, only the frozen copies are held
const last = newest(record.spec);
if (last) {
  const now = minor(working) === minor(last), files = record.spec[last].files, held = (f) => now || f.startsWith(OLD);
  for (const f of Object.keys(files).filter(held)) {
    if (!fs.existsSync(at(f))) problems.push(`${f} is gone, but spec ${last} is frozen with it`);
    else if (sha(f) !== files[f]) problems.push(`${f} changed after spec ${last} was frozen: a correction needs a new version`);
  }
  if (now) for (const f of frozenFiles()) if (!Object.hasOwn(files, f)) problems.push(`${f} is new, and spec ${last} is frozen without it: it belongs to the next minor`);
  for (const m of new Set(Object.keys(record.spec).map(minor))) if (m !== minor(working) && !fs.existsSync(at(`${OLD}compiled-pack.${m}.schema.json`))) problems.push(`spec ${working} has started without a frozen copy of ${m}'s compiled-pack schema`);
}
const policy = json(POLICY).policy, held = record.policy[policy], lastPolicy = newest(record.policy);
if (held && held.sha256 !== sha(POLICY)) problems.push(`${POLICY} changed, but still calls itself ${policy}: a stricter limit is a new patch version`);
if (!held && lastPolicy && !(compare(policy, lastPolicy) > 0)) problems.push(`the policy went back from ${lastPolicy} to ${policy}`);
if (!held && lastPolicy && !policy.includes('-')) problems.push(`policy ${policy} is not recorded: node scripts/freeze.mjs --record policy=${policy}`);

if (options.base) {
  const git = (...args) => execFileSync('git', ['-C', options.root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  try { git('rev-parse', '--verify', '--quiet', `${options.base}^{commit}`); } catch { stop(`there is no commit ${options.base}`); }
  const before = (f) => (git('ls-tree', '--name-only', options.base, '--', f).trim() ? JSON.parse(git('show', `${options.base}:${f}`)) : null);
  const old = before(RECORD);
  for (const what of ['spec', 'policy']) for (const [v, was] of Object.entries(old?.[what] ?? {})) if (!same(record[what][v], was)) problems.push(`${RECORD}: the record of ${what} ${v} changed or is gone`);
  // the suite: no file changes, and whatever joins or leaves it raises its version
  const was = before(SUITE), is = json(SUITE);
  if (was && !was.version.includes('-')) {
    for (const [f, hash] of Object.entries(was.files)) if (is.files[f] !== hash) problems.push(`${SUITE}: ${f} ${is.files[f] ? 'changed' : 'is gone'}; withdraw the case and add a corrected one`);
    for (const [id, why] of Object.entries(was.withdrawn ?? {})) if (is.withdrawn?.[id] !== why) problems.push(`${SUITE}: ${id} is no longer withdrawn as it was`);
    const order = compare(is.version, was.version), changed = !same(is.files, was.files) || !same(is.withdrawn ?? {}, was.withdrawn ?? {});
    if (!(order >= 0)) problems.push(`${SUITE}: the version went back from ${was.version} to ${is.version}`);
    else if (changed && order === 0) problems.push(`${SUITE}: cases were added or withdrawn, but the version is still ${was.version}`);
  }
}
for (const p of problems) console.error(`FAIL ${p}`);
if (!problems.length) console.log(last || lastPolicy ? `frozen: spec ${last ?? 'none'}, policy ${lastPolicy ?? 'none'}, suite ${json(SUITE).version}; nothing changed` : 'nothing is frozen yet beside spec 0.1');
process.exit(problems.length ? 1 : 0);
