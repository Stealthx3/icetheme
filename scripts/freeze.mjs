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
// changes the record, so --base goes through main's earlier states, and what was recorded first counts. Each state is
// judged by the same rules as the files here, and one that breaks them counts for nothing: so a mistake that got in
// never becomes the rule, and putting it back is enough. CI gives the commit before, and runs two older copies of this script
// beside the one here, that commit's and a pinned one: so it may import nothing but Node's own modules.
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
const RECORD = 'spec/frozen.json', SUITE = 'spec/conformance/suite.json', POLICY = 'policy/icetheme-policy.json', STANDARD = 'spec/receiver-standard.md', ROLES = 'spec/roles.json';
const OLD = 'spec/schema/frozen/', COPIES = 'spec/frozen/';
/** What decides whether a receiver passes: held under the suite's version. */
const RULES = ['spec/harness-protocol.md', 'scripts/conformance.mjs', 'scripts/lines.mjs'];
/** What in spec/ is not the spec's: the record, the copies of older minors, the list of apps, the examples, and what the suite's version holds. */
const FREE = [RECORD, COPIES, 'spec/apps.json', 'spec/examples/', 'spec/samples/', 'spec/conformance/', ...RULES];

// ---------- versions ----------
const parse = (v) => /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(-.+)?$/.exec(v)?.slice(1);
const isDraft = (v) => v.includes('-');
/** Below 0 when `a` comes before `b`; a draft comes before its version. */
function compare(a, b) {
  const [x, y] = [parse(a), parse(b)];
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] - y[i];
  return (x[3] ? 0 : 1) - (y[3] ? 0 : 1);
}
const minor = (v) => v.split('.').slice(0, 2).join('.'), isMinor = (m) => (v) => minor(v) === m;
const newest = (versions) => [...versions].sort(compare).at(-1);
/** The version that closed a minor: a recorded one of the spec, of a later minor. */
const closedBy = (versions, v) => versions.filter((x) => compare(`${minor(x)}.0`, `${minor(v)}.0`) > 0).sort(compare)[0];
const sorted = (v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sorted(v[k])])) : v);
const same = (a, b) => JSON.stringify(sorted(a)) === JSON.stringify(sorted(b));
const isMap = (v) => !!v && typeof v === 'object' && !Array.isArray(v);

// ---------- a state of the repository: the files here, or those of a commit ----------
const hashOf = (data) => createHash('sha256').update(data).digest('hex');
/** Something so wrong with a state that nothing in it can be judged. */
class Broken extends Error {}
/** @param read a file's bytes, or null when there is no such plain file @param list every file below a folder */
function stateOf(read, list) {
  const text = (f) => { const data = read(f); if (!data) throw new Broken(`${f} is gone, or is no plain file`); return data.toString('utf8'); };
  const json = (f) => {
    let value;
    try { value = JSON.parse(text(f)); } catch (e) { if (e instanceof SyntaxError) throw new Broken(`${f} is no JSON: ${e.message}`); throw e; }
    if (!isMap(value)) throw new Broken(`${f} holds no object`);
    return value;
  };
  return {
    text, json,
    sha: (f) => { const data = read(f); return data && hashOf(data); },
    has: (folder) => list(folder).length > 0,
    list,
    /** Everything a receiver or a pack is held to, except the policy, which has a version of its own; `from` is the copy of an older minor. */
    frozen: (from = '') => list(`${from}spec/`).map((f) => f.slice(from.length)).filter((f) => !FREE.some((x) => (x.endsWith('/') ? f.startsWith(x) : f === x))),
    /** The version a reader of the standard sees, in its third line. */
    says: (from = '') => /^_Spec ([^,]*),/.exec(text(from + STANDARD).split('\n')[2] ?? '')?.[1],
  };
}
const at = (f) => path.join(options.root, f), top = fs.realpathSync(options.root);
const here = stateOf(
  // a symbolic link holds nothing: what it leads to could change
  (f) => (fs.existsSync(at(f)) && fs.realpathSync(at(f)) === path.join(top, f) && fs.statSync(at(f)).isFile() ? fs.readFileSync(at(f)) : null),
  (folder) => (fs.existsSync(at(folder)) ? fs.readdirSync(at(folder), { recursive: true, withFileTypes: true }).filter((e) => !e.isDirectory()).map((e) => path.relative(options.root, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort() : []),
);

/** What a state says of its versions; everything after may rely on their form. */
function versionsIn(state) {
  const record = state.json(RECORD), working = state.json(ROLES).spec, policy = state.json(POLICY).policy, suite = state.json(SUITE);
  for (const [f, v] of [[ROLES, working], [POLICY, policy], [SUITE, suite.version]]) if (typeof v !== 'string' || !parse(v)) throw new Broken(`${f}: ${JSON.stringify(v)} is no version`);
  if (!isMap(suite.files)) throw new Broken(`${SUITE} lists no files`);
  for (const what of ['spec', 'policy']) {
    if (!isMap(record[what])) throw new Broken(`${RECORD} has no ${what}`);
    for (const [v, r] of Object.entries(record[what])) if (!parse(v) || isDraft(v) || !(what === 'spec' ? isMap(r?.files) : typeof r?.sha256 === 'string')) throw new Broken(`${RECORD}: ${what} ${v} is no record of a finished version`);
  }
  return { record, working, policy, suite };
}
const copyOf = (m) => `${COPIES}${m}/`;
/** What the copy of a minor holds: by path, the version it belongs to and its hash. */
function copied(record, m) {
  const spec = newest(Object.keys(record.spec).filter(isMinor(m))), policy = newest(Object.keys(record.policy).filter(isMinor(m)));
  return { spec, files: new Map([...Object.entries(record.spec[spec].files).map(([f, hash]) => [f, [`spec ${spec}`, hash]]), ...(policy ? [[POLICY, [`policy ${policy}`, record.policy[policy].sha256]]] : [])]) };
}
/** The files that differ between a recorded version of the spec and the one before it, for the person who judges the change. */
function changes(record, version) {
  const before = newest(Object.keys(record.spec).filter((v) => compare(v, version) < 0));
  if (!before) return;
  const now = record.spec[version].files, was = record.spec[before].files;
  const lines = [...new Set([...Object.keys(was), ...Object.keys(now)])].sort().filter((f) => was[f] !== now[f]).map((f) => `  ${!was[f] ? 'new    ' : !now[f] ? 'gone   ' : 'changed'} ${f}`);
  console.log(`spec ${version} against ${before}: ${lines.length} files. No check can tell a harmless change from a breaking one, so read them:\n${lines.join('\n')}`);
}

/** What was recorded first, by the states that were right. */
const nothing = () => ({ spec: {}, policy: {}, suites: {}, files: {}, withdrawn: {} });
const whole = (s) => ({ files: s.files, withdrawn: s.withdrawn ?? {}, rules: s.rules ?? {}, spec: s.spec, protocol: s.protocol });

/** What is wrong with a state, given what was recorded before it. */
function judge(state, before) {
  const problems = [], add = (p) => { problems.push(p); };
  const { record, working, policy, suite } = versionsIn(state);
  const specs = Object.keys(record.spec), policies = Object.keys(record.policy), last = newest(specs), lastPolicy = newest(policies);
  // the files are the newest version's, until work on the next minor starts: then its copy is held instead
  const frozen = specs.some(isMinor(minor(working)));

  // ---------- the spec ----------
  if (last) {
    const files = record.spec[last].files;
    if (compare(`${minor(working)}.0`, `${minor(last)}.0`) < 0) add(`the spec went back from ${last} to ${working}`);
    for (const f of Object.keys(files).filter((f) => frozen || f.startsWith(OLD))) {
      if (!state.sha(f)) add(`${f} is gone, but spec ${last} is frozen with it`);
      else if (state.sha(f) !== files[f]) add(`${f} changed after spec ${last} was frozen: a correction needs a new version`);
    }
    if (frozen) {
      for (const f of state.frozen()) if (!Object.hasOwn(files, f)) add(`${f} is new, and spec ${last} is frozen without it: it belongs to the next minor`);
      if (state.says() !== last) add(`${STANDARD} says it is spec ${state.says() ?? '(nothing)'}, not ${last}: its third line names the version`);
    }
    for (const m of new Set(specs.map(minor))) {
      const { spec, files: want } = copied(record, m), folder = copyOf(m), again = m === minor(working) ? `; after a patch of the files here, delete the folder and run node scripts/freeze.mjs --keep ${m} again` : '; a patch is recorded';
      if (!state.has(folder)) { if (m !== minor(working)) add(`spec ${working} has started without a copy of ${spec} in ${folder}: node scripts/freeze.mjs --keep ${m}, before anything changes`); continue; }
      for (const [f, [version, hash]] of want) if (state.sha(folder + f) !== hash) add(`${folder}${f} ${state.sha(folder + f) ? "isn't" : 'is missing: it must be'} ${version}'s, byte for byte${again}`);
      for (const f of state.list(folder)) if (!want.has(f.slice(folder.length))) add(`${f} is not one of spec ${spec}'s files`);
      if (want.has(STANDARD) && state.sha(folder + STANDARD) && state.says(folder) !== spec) add(`${folder}${STANDARD} says it is spec ${state.says(folder) ?? '(nothing)'}, not ${spec}: its third line names the version`);
    }
  }
  // ---------- the policy ----------
  const held = record.policy[policy];
  if (held && held.sha256 !== state.sha(POLICY)) add(`${POLICY} changed, but still calls itself ${policy}: a changed limit is a new patch version`);
  if (lastPolicy && compare(policy, lastPolicy) < 0) add(`the policy went back from ${lastPolicy} to ${policy}`);
  if (frozen && (isDraft(policy) || minor(policy) !== minor(working))) add(`policy ${policy} beside spec ${last}: a draft, or another minor, comes only with the next minor of the spec`);
  else if (!held && (last || lastPolicy) && !isDraft(policy)) add(`policy ${policy} is not recorded: node scripts/freeze.mjs --record policy=${policy}`);
  for (const v of policies) if (minor(v) !== minor(working) && !specs.some(isMinor(minor(v)))) add(`${RECORD}: policy ${v}, but there is no spec ${minor(v)}`);
  // ---------- the suite ----------
  for (const id of Object.keys(suite.withdrawn ?? {})) if (!isCase(state, suite, id)) add(`${SUITE}: ${id} is withdrawn, but there is no such case or vector`);
  if (!isDraft(suite.version)) {
    for (const [f, hash] of Object.entries(suite.files)) if (state.sha(`spec/${f}`) !== hash) add(`spec/${f} isn't the file ${SUITE} lists`);
    for (const f of RULES) if (!state.sha(f) || suite.rules?.[f] !== state.sha(f)) add(`${f} decides who passes the suite, and it isn't the file ${SUITE} lists: a change needs a new version of the suite`);
  } else if (frozen) add(`${SUITE}: ${suite.version} beside spec ${last}: a draft comes only with the next minor of the spec`);

  // ---------- what was recorded before ----------
  for (const what of ['spec', 'policy']) {
    for (const [v, was] of Object.entries(before[what])) if (!same(record[what][v], was)) add(`${RECORD}: the record of ${what} ${v} changed or is gone`);
    const fresh = Object.keys(record[what]).filter((v) => !Object.hasOwn(before[what], v));
    for (const m of new Set(fresh.map(minor))) {
      const joined = fresh.filter(isMinor(m)), closed = closedBy(Object.keys(before.spec), `${m}.0`), latest = newest(Object.keys(record[what]).filter(isMinor(m)));
      if (closed) add(`${RECORD}: ${what} ${joined.join(' and ')} is new, but ${m} is closed since spec ${closed}`);
      else if (options.base && (joined.length > 1 || joined[0] !== latest)) add(`${RECORD}: ${what} ${joined.join(' and ')}: one new version at a time, and it is the newest`);
    }
  }
  // no file of the suite ever changes, not even beside a draft, and whatever else changes raises its version
  for (const [f, hash] of Object.entries(before.files)) {
    if (suite.files[f] !== hash) add(`${SUITE}: ${f} ${suite.files[f] ? 'changed' : 'is gone'}; withdraw the case and add a corrected one`);
    else if (isDraft(suite.version) && state.sha(`spec/${f}`) !== hash) add(`spec/${f} isn't the file ${SUITE} lists`);
  }
  for (const [id, why] of Object.entries(before.withdrawn)) if (suite.withdrawn?.[id] !== why) add(`${SUITE}: ${id} is no longer withdrawn as it was`);
  const lastSuite = newest(Object.keys(before.suites)), was = before.suites[suite.version];
  if (lastSuite && compare(suite.version, lastSuite) < 0) add(`${SUITE}: the version went back from ${lastSuite} to ${suite.version}`);
  else if (was && !same(whole(suite), was)) add(`${SUITE}: cases, the protocol or the rules for passing changed, but the version is still ${suite.version}`);
  return problems;
}
/** Whether the suite has what is withdrawn: a vector, a case, or one file or check of a case (`<case>#<file>`, `<case>#<number>`). */
function isCase(state, suite, id) {
  if (id.startsWith('jcs/')) return Object.keys(suite.files).some((f) => /^conformance\/jcs-[^/]*\.json$/.test(f) && state.sha(`spec/${f}`) && [state.json(`spec/${f}`).vectors].flat().some((v) => `jcs/${v?.id}` === id));
  const [name, part] = id.split('#'), expect = `${name}/expect.json`;
  if (!Object.hasOwn(suite.files, expect)) return false;
  if (part === undefined) return true;
  const { files, checks } = state.json(`spec/${expect}`);
  return Object.hasOwn(files ?? {}, part) || (/^[1-9]\d*$/.test(part) && Number(part) <= (checks?.length ?? 0));
}
/** `judge`, for a state that may be broken. */
const problemsOf = (state, before) => { try { return judge(state, before); } catch (e) { if (e instanceof Broken) return [e.message]; throw e; } };

if (options.keep || options.record) {
  let is;
  try { is = versionsIn(here); } catch (e) { if (e instanceof Broken) stop(e.message); throw e; }
  const { record, working, policy, suite } = is;
  if (options.keep) {
    if (!Object.keys(record.spec).some(isMinor(options.keep))) stop(`no version of spec ${options.keep} is recorded`);
    const { files } = copied(record, options.keep), folder = copyOf(options.keep);
    if (fs.existsSync(at(folder))) stop(`${folder} is there already. If the files here were patched since, delete the folder and run this again`);
    for (const [f, [version, hash]] of files) if (here.sha(f) !== hash) stop(`${f} isn't ${version}'s any more, so there is nothing to copy: take the files from the commit that recorded it`);
    for (const f of files.keys()) { fs.mkdirSync(path.dirname(at(folder + f)), { recursive: true }); fs.copyFileSync(at(f), at(folder + f)); }
    console.log(`${files.size} files copied to ${folder}`);
    process.exit(0);
  }
  const [what, version] = options.record.split('='), date = options.date ?? new Date().toISOString().slice(0, 10);
  if (!['spec', 'policy'].includes(what) || !parse(version ?? '') || isDraft(version)) stop('--record takes spec=<version> or policy=<version>, and no draft');
  const earlier = Object.keys(record[what]).filter(isMinor(minor(version))), closed = closedBy(Object.keys(record.spec), version);
  if (earlier.some((v) => !(compare(version, v) > 0))) stop(`${what} ${version} does not come after ${newest(earlier)}; a recorded version never changes. One that isn't committed yet can be undone: git checkout ${RECORD}`);
  if (closed) stop(`${minor(version)} is closed since spec ${closed}`);
  if (what === 'policy' && minor(version) !== minor(working) && !Object.keys(record.spec).some(isMinor(minor(version)))) stop(`the files here are spec ${working}, and there is no spec ${minor(version)}`);
  // the files here, or those of an older minor beside the draft of the next one
  const copy = copyOf(minor(version)), beside = fs.existsSync(at(copy)) && (what === 'spec' ? minor(version) !== minor(working) : policy !== version), from = beside ? copy : '';
  try {
    if (what === 'spec') {
      if (!beside && minor(version) !== minor(working)) stop(`the files here are spec ${working}`);
      const says = here.says(from);
      if (says !== version) stop(`${from}${STANDARD} says it is spec ${says ?? '(nothing)'}, not ${version}: its third line names the version`);
      if (!beside && isDraft(suite.version)) stop(`the conformance suite is still ${suite.version}`);
    } else if (here.json(from + POLICY).policy !== version) stop(`the policy ${beside ? `in ${copy}` : 'here'} is ${here.json(from + POLICY).policy}`);
  } catch (e) { if (e instanceof Broken) stop(e.message); throw e; }
  record[what][version] = what === 'spec' ? { date, files: Object.fromEntries(here.frozen(from).map((f) => [f, here.sha(from + f)])) } : { date, sha256: here.sha(from + POLICY) };
  fs.writeFileSync(at(RECORD), `${JSON.stringify(record, null, 1)}\n`);
  if (what === 'spec') changes(record, version);
  console.log(`${what} ${version} recorded`);
  process.exit(0);
}

// ---------- main's earlier states ----------
const before = nothing(), aside = [];
let known = []; // the versions of the spec that main had
if (options.base) {
  const run = (args, more) => execFileSync('git', ['-C', options.root, ...args], { maxBuffer: 1 << 30, stdio: ['pipe', 'pipe', 'pipe'], ...more }), git = (...args) => run(args, { encoding: 'utf8' });
  try { git('rev-parse', '--verify', '--quiet', `${options.base}^{commit}`); } catch { stop(`there is no commit ${options.base}`); }
  if (git('rev-parse', '--is-shallow-repository').trim() !== 'false') stop('the history here is cut short; fetch all of it');
  const base = git('rev-parse', `${options.base}^{commit}`).trim(), short = base.slice(0, 9);
  if (!git('rev-list', '--first-parent', 'HEAD').split('\n').includes(base)) aside.push(`${short} isn't on this commit's line of first parents, so once this is main, what was recorded there would no longer count. The way out: git checkout ${short}, then git merge --no-ff with this commit, and push that; CI is red for that push once more, and green after it`);
  const blobs = new Map(); // by git's own id, since most files are the same from state to state
  const load = (ids) => {
    const missing = [...new Set(ids)].filter((id) => !blobs.has(id));
    if (!missing.length) return;
    const out = run(['cat-file', '--batch'], { input: `${missing.join('\n')}\n` });
    let from = 0;
    for (const id of missing) { const end = out.indexOf(10, from), size = Number(out.toString('utf8', from, end).split(' ')[2]); blobs.set(id, out.subarray(end + 1, end + 1 + size)); from = end + 2 + size; }
  };
  const HELD = ['spec', 'policy', ...RULES];
  const stateAt = (commit) => {
    const ids = new Map(git('ls-tree', '-r', '-z', commit, '--', ...HELD).split('\0').filter(Boolean).map((l) => /^(\d+) \w+ (\w+)\t([^]*)$/.exec(l)).filter(([, mode]) => mode.startsWith('100')).map(([, , id, f]) => [f, id]));
    const list = (folder) => [...ids.keys()].filter((f) => f.startsWith(folder)).sort();
    return { ids, ...stateOf((f) => { if (!ids.has(f)) return null; load([ids.get(f)]); return blobs.get(ids.get(f)); }, list) };
  };
  const statesIn = (...range) => git('log', '--first-parent', '--reverse', '--format=%H', ...range, '--', ...HELD).split('\n').filter(Boolean);
  const tip = git('rev-parse', 'HEAD').trim();
  const skip = (commit, why) => { if (commit !== tip) console.log(`${commit.slice(0, 9)} counts for nothing: ${why}`); }; // the tip's problems are listed below
  const learn = (commit) => {
    const state = stateAt(commit);
    let is;
    try { is = versionsIn(state); } catch (e) {
      if (!(e instanceof Broken)) throw e;
      if (Object.keys(before.spec).length) skip(commit, e.message); // before the first freeze there was no record to read
      return;
    }
    const { record, suite } = is, finished = !isDraft(suite.version);
    if (!finished && !Object.keys(record.spec).length && !Object.keys(record.policy).length) return; // nothing was frozen yet
    load(state.ids.values());
    const [wrong] = problemsOf(state, before);
    if (wrong) { skip(commit, wrong); return; }
    for (const what of ['spec', 'policy']) for (const [v, r] of Object.entries(record[what])) before[what][v] ??= r;
    for (const [id, why] of Object.entries(suite.withdrawn ?? {})) if (finished) before.withdrawn[id] ??= why;
    if (!finished) return;
    before.suites[suite.version] ??= whole(suite);
    for (const [f, hash] of Object.entries(suite.files)) before.files[f] ??= hash;
  };
  for (const c of statesIn(options.base)) learn(c);
  known = Object.keys(before.spec);
  // what a push brings beside its last commit counts too, or the next push would find a mistake in this one
  for (const c of statesIn(`${options.base}..HEAD`)) learn(c);
}

// ---------- the files here ----------
const problems = [...aside, ...problemsOf(here, before)];
for (const p of problems) console.error(`FAIL ${p}`);
if (problems.length) process.exit(1);
const { record, suite } = versionsIn(here), last = newest(Object.keys(record.spec)), lastPolicy = newest(Object.keys(record.policy));
if (options.base) for (const v of Object.keys(record.spec)) if (!known.includes(v)) changes(record, v);
console.log(last || lastPolicy ? `frozen: spec ${last ?? 'none'}, policy ${lastPolicy ?? 'none'}, suite ${suite.version}; no frozen version changed` : 'nothing is frozen yet beside spec 0.1');
