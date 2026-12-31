#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Holds the frozen spec, policy and conformance suite in place (docs/spec/README.md, "Versions and corrections").
//
// Usage: node scripts/freeze.mjs [--base <git ref>] [--root <folder>]
//        node scripts/freeze.mjs --record spec=0.2.0 | policy=0.2.1 [--date 2027-01-31]
//        node scripts/freeze.mjs --keep 0.2
//
// --keep copies a frozen minor whole to spec/frozen/<minor>/, before work on the next one changes the files. Until that
// next one is recorded, a patch of the older one is made in its copy, and --record takes it from there.
//
// Without --record it checks every frozen file against spec/frozen.json. That alone would pass a change that also
// changes the record, so --base reads the record and the suite as every commit up to that one had them, and what was
// recorded first counts. CI gives the commit before, and runs that commit's copy of this script beside the one here:
// so it may import nothing but Node's own modules.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';

const stop = (why) => { console.error(`freeze: ${why}`); process.exit(2); };
const options = { base: undefined, root: path.resolve(import.meta.dirname, '..'), record: undefined, date: undefined, keep: undefined };
for (let args = process.argv.slice(2); args.length; args = args.slice(2)) {
  const name = args[0].replace(/^--/, '');
  if (!args[0].startsWith('--') || !Object.hasOwn(options, name)) stop(`unknown argument ${args[0]}`);
  if (!args[1] || args[1].startsWith('--')) stop(`${args[0]} takes a value`);
  options[name] = args[1];
}
const RECORD = 'spec/frozen.json', SUITE = 'spec/conformance/suite.json', POLICY = 'policy/icetheme-policy.json', STANDARD = 'spec/receiver-standard.md';
const OLD = 'spec/schema/frozen/', COPIES = 'spec/frozen/';
/** What decides whether a receiver passes: held under the suite's version. */
const RULES = ['spec/harness-protocol.md', 'scripts/conformance.mjs', 'scripts/lines.mjs'];
/** What in spec/ is not the spec's: the record, the copies of older minors, the list of apps, the examples, and what the suite's version holds. */
const FREE = [RECORD, COPIES, 'spec/apps.json', 'spec/examples/', 'spec/samples/', 'spec/conformance/', ...RULES];
const at = (f) => path.join(options.root, f);
const json = (f) => JSON.parse(fs.readFileSync(at(f), 'utf8'));
const sha = (f) => (fs.existsSync(at(f)) ? createHash('sha256').update(fs.readFileSync(at(f))).digest('hex') : null);
const filesIn = (dir, from) => fs.readdirSync(at(dir), { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => path.relative(at(from), path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
/** Everything a receiver or a pack is held to, except the policy, which has a version of its own; `from` is the copy of an older minor. */
const frozenFiles = (from = '') => filesIn(`${from}spec`, from).filter((f) => !FREE.some((x) => (x.endsWith('/') ? f.startsWith(x) : f === x)));

const parse = (v) => /^(\d+)\.(\d+)\.(\d+)(-.+)?$/.exec(v)?.slice(1);
/** Below 0 when `a` comes before `b`; a draft comes before its version. */
function compare(a, b) {
  const [x, y] = [parse(a), parse(b)];
  if (!x || !y) return NaN;
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return (x[3] ? 0 : 1) - (y[3] ? 0 : 1);
}
const minor = (v) => v.split('.').slice(0, 2).join('.');
const newest = (versions) => versions.sort(compare).at(-1);
const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));

const record = json(RECORD), working = json('spec/roles.json').spec, suite = json(SUITE);
/** The files that differ between a recorded version of the spec and the one before it, for the person who judges the change. */
function changes(version) {
  const before = newest(Object.keys(record.spec).filter((v) => compare(v, version) < 0)), now = record.spec[version].files, was = before ? record.spec[before].files : null;
  if (!was) return;
  const lines = [...new Set([...Object.keys(was), ...Object.keys(now)])].sort().filter((f) => was[f] !== now[f]).map((f) => `  ${!was[f] ? 'new    ' : !now[f] ? 'gone   ' : 'changed'} ${f}`);
  console.log(`spec ${version} against ${before}: ${lines.length} files. No check can tell a harmless change from a breaking one, so read them:\n${lines.join('\n')}`);
}

const copyOf = (m) => `${COPIES}${m}/`, isMinor = (m) => (v) => minor(v) === m;
/** What the copy of a minor holds: by path, the version it belongs to and its hash. */
function copied(m) {
  const spec = newest(Object.keys(record.spec).filter(isMinor(m))), policy = newest(Object.keys(record.policy).filter(isMinor(m)));
  return { spec, files: new Map([...Object.entries(record.spec[spec].files).map(([f, hash]) => [f, [`spec ${spec}`, hash]]), ...(policy ? [[POLICY, [`policy ${policy}`, record.policy[policy].sha256]]] : [])]) };
}
/** The version that closed a minor: a recorded one of the spec, of a later minor. */
const closedBy = (versions, v) => versions.filter((x) => compare(`${minor(x)}.0`, `${minor(v)}.0`) > 0).sort(compare)[0];

if (options.keep) {
  if (!Object.keys(record.spec).some(isMinor(options.keep))) stop(`no version of spec ${options.keep} is recorded`);
  const { files } = copied(options.keep), folder = copyOf(options.keep);
  if (fs.existsSync(at(folder))) stop(`${folder} is there already`);
  for (const [f, [version, hash]] of files) if (sha(f) !== hash) stop(`${f} isn't ${version}'s any more, so there is nothing to copy: take the files from the commit that recorded it`);
  for (const f of files.keys()) { fs.mkdirSync(path.dirname(at(folder + f)), { recursive: true }); fs.copyFileSync(at(f), at(folder + f)); }
  console.log(`${files.size} files copied to ${folder}`);
  process.exit(0);
}
if (options.record) {
  const [what, version] = options.record.split('='), date = options.date ?? new Date().toISOString().slice(0, 10);
  if (!['spec', 'policy'].includes(what) || !parse(version ?? '') || version.includes('-')) stop('--record takes spec=<version> or policy=<version>, and no draft');
  const earlier = Object.keys(record[what]).filter(isMinor(minor(version))), closed = closedBy(Object.keys(record.spec), version);
  if (earlier.some((v) => !(compare(version, v) > 0))) stop(`${what} ${version} does not come after ${newest(earlier)}; a recorded version never changes`);
  if (closed) stop(`${minor(version)} is closed since spec ${closed}`);
  // the files here, or those of an older minor beside the draft of the next one
  const copy = copyOf(minor(version)), beside = fs.existsSync(at(copy)) && (what === 'spec' ? minor(version) !== minor(working) : json(POLICY).policy !== version), from = beside ? copy : '';
  if (what === 'spec') {
    if (!beside && minor(version) !== minor(working)) stop(`the files here are spec ${working}`);
    // the one place in the frozen files where a reader sees the whole version
    const says = /^_Spec ([^,]*),/m.exec(fs.readFileSync(at(from + STANDARD), 'utf8'))?.[1];
    if (says !== version) stop(`${from}${STANDARD} says it is spec ${says ?? '(nothing)'}, not ${version}: its third line names the version`);
    if (!beside && suite.version.includes('-')) stop(`the conformance suite is still ${suite.version}`);
  }
  if (what === 'policy' && json(from + POLICY).policy !== version) stop(`the policy ${beside ? `in ${copy}` : 'here'} is ${json(from + POLICY).policy}`);
  record[what][version] = what === 'spec' ? { date, files: Object.fromEntries(frozenFiles(from).map((f) => [f, sha(from + f)])) } : { date, sha256: sha(from + POLICY) };
  fs.writeFileSync(at(RECORD), `${JSON.stringify(record, null, 1)}\n`);
  if (what === 'spec') changes(version);
  console.log(`${what} ${version} recorded`);
  process.exit(0);
}

const problems = [];
// ---------- the spec ----------
// The files are the newest version's. Once work on the next minor starts, its copy is held instead.
const last = newest(Object.keys(record.spec));
if (last) {
  const now = minor(working) === minor(last), files = record.spec[last].files;
  if (compare(`${minor(working)}.0`, `${minor(last)}.0`) < 0) problems.push(`the spec went back from ${last} to ${working}`);
  for (const f of Object.keys(files).filter((f) => now || f.startsWith(OLD))) {
    if (!sha(f)) problems.push(`${f} is gone, but spec ${last} is frozen with it`);
    else if (sha(f) !== files[f]) problems.push(`${f} changed after spec ${last} was frozen: a correction needs a new version`);
  }
  if (now) for (const f of frozenFiles()) if (!Object.hasOwn(files, f)) problems.push(`${f} is new, and spec ${last} is frozen without it: it belongs to the next minor`);
  for (const m of new Set(Object.keys(record.spec).map(minor))) {
    const { spec, files: want } = copied(m), folder = copyOf(m);
    if (!fs.existsSync(at(folder))) { if (m !== minor(working)) problems.push(`spec ${working} has started without a copy of ${spec} in ${folder}: node scripts/freeze.mjs --keep ${m}, before anything changes`); continue; }
    for (const [f, [version, hash]] of want) if (sha(folder + f) !== hash) problems.push(`${folder}${f} ${sha(folder + f) ? "isn't" : 'is missing: it must be'} ${version}'s, byte for byte; a patch is recorded`);
    for (const f of filesIn(folder, folder)) if (!want.has(f)) problems.push(`${folder}${f} is not one of spec ${spec}'s files`);
  }
}
// ---------- the policy ----------
const policy = json(POLICY).policy, held = record.policy[policy], lastPolicy = newest(Object.keys(record.policy));
if (held && held.sha256 !== sha(POLICY)) problems.push(`${POLICY} changed, but still calls itself ${policy}: a changed limit is a new patch version`);
if (lastPolicy && !(compare(policy, lastPolicy) >= 0)) problems.push(`the policy went back from ${lastPolicy} to ${policy}`);
if (!held && lastPolicy && !policy.includes('-')) problems.push(`policy ${policy} is not recorded: node scripts/freeze.mjs --record policy=${policy}`);
// ---------- the suite ----------
const vectors = new Set(Object.keys(suite.files).filter((f) => /^conformance\/jcs-[^/]*\.json$/.test(f) && sha(`spec/${f}`)).flatMap((f) => json(`spec/${f}`).vectors.map((v) => `jcs/${v.id}`)));
for (const id of Object.keys(suite.withdrawn ?? {})) if (!vectors.has(id) && !suite.files[`${id}/expect.json`]) problems.push(`${SUITE}: ${id} is withdrawn, but there is no such case or vector`);
if (!suite.version.includes('-')) {
  for (const [f, hash] of Object.entries(suite.files)) if (sha(`spec/${f}`) !== hash) problems.push(`spec/${f} isn't the file ${SUITE} lists`);
  for (const f of RULES) if (!sha(f) || suite.rules?.[f] !== sha(f)) problems.push(`${f} decides who passes the suite, and it isn't the file ${SUITE} lists: a change needs a new version of the suite`);
}

if (options.base) {
  const git = (...args) => execFileSync('git', ['-C', options.root, ...args], { encoding: 'utf8', maxBuffer: 1 << 28, stdio: ['ignore', 'pipe', 'pipe'] });
  try { git('rev-parse', '--verify', '--quiet', `${options.base}^{commit}`); } catch { stop(`there is no commit ${options.base}`); }
  // a commit that broke the rule doesn't become the rule, so every earlier state counts, the first one most
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') stop('the history here is cut short; fetch all of it');
  const commits = git('log', '--first-parent', '--reverse', '--format=%H', options.base, '--', RECORD, SUITE).split('\n').filter(Boolean);
  const then = (commit, f) => (git('ls-tree', '--name-only', commit, '--', f).trim() ? JSON.parse(git('show', `${commit}:${f}`)) : null);
  const recorded = { spec: {}, policy: {} }, suites = {}, files = {}, withdrawn = {};
  const whole = (s) => ({ files: s.files, withdrawn: s.withdrawn ?? {}, rules: s.rules ?? {}, spec: s.spec, protocol: s.protocol });
  for (const c of commits) {
    const r = then(c, RECORD), s = then(c, SUITE);
    for (const what of ['spec', 'policy']) for (const [v, was] of Object.entries(r?.[what] ?? {})) recorded[what][v] ??= was;
    if (!s || s.version.includes('-')) continue;
    suites[s.version] ??= whole(s);
    for (const [f, hash] of Object.entries(s.files)) files[f] ??= hash;
    for (const [id, why] of Object.entries(s.withdrawn ?? {})) withdrawn[id] ??= why;
  }
  for (const what of ['spec', 'policy']) for (const [v, was] of Object.entries(recorded[what])) if (!same(record[what][v], was)) problems.push(`${RECORD}: the record of ${what} ${v} changed or is gone`);
  for (const what of ['spec', 'policy']) for (const v of Object.keys(record[what])) if (!recorded[what][v]) {
    const closed = closedBy(Object.keys(recorded.spec), v);
    if (closed) problems.push(`${RECORD}: ${what} ${v} is new, but ${minor(v)} is closed since spec ${closed}`);
  }
  // the suite: no file changes, and whatever else changes raises its version
  for (const [f, hash] of Object.entries(files)) if (suite.files[f] !== hash) problems.push(`${SUITE}: ${f} ${suite.files[f] ? 'changed' : 'is gone'}; withdraw the case and add a corrected one`);
  for (const [id, why] of Object.entries(withdrawn)) if (suite.withdrawn?.[id] !== why) problems.push(`${SUITE}: ${id} is no longer withdrawn as it was`);
  const lastSuite = newest(Object.keys(suites));
  if (lastSuite && !(compare(suite.version, lastSuite) >= 0)) problems.push(`${SUITE}: the version went back from ${lastSuite} to ${suite.version}`);
  else if (suites[suite.version] && !same(whole(suite), suites[suite.version])) problems.push(`${SUITE}: cases, the protocol or the rules for passing changed, but the version is still ${suite.version}`);
  for (const v of Object.keys(record.spec)) if (!recorded.spec[v]) changes(v);
}
for (const p of problems) console.error(`FAIL ${p}`);
if (!problems.length) console.log(last || lastPolicy ? `frozen: spec ${last ?? 'none'}, policy ${lastPolicy ?? 'none'}, suite ${suite.version}; no frozen version changed` : 'nothing is frozen yet beside spec 0.1');
process.exit(problems.length ? 1 : 0);
