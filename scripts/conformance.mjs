#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Runs the conformance suite's core against a receiver's harness (docs/spec/reference/conformance.md): the
// canonical-JSON vectors, the load, profile, length and colour cases in spec/conformance/, and the compiled fixtures in
// spec/samples/compiled/. The harness is any command that speaks the harness protocol on stdin and stdout.
// Only the runner skips a case, never the harness, and it always prints why. A harness that crashes, hangs or answers
// nonsense fails that case; it is started again for the next one.
// Usage: node scripts/conformance.mjs [--harness "<command>"] [--receiver <id>] [--timeout <seconds>] [--only <text>] [--json]
//   --harness   the command to test (default: the reference harness)
//   --receiver  the receiver it must say it is
//   --timeout   seconds for one answer (default 30; `hello` gets at least 180, since a browser may have to start)
//   --only      only the cases whose id holds this text; that shows nothing about conformance
// Exit code: 0 all passed, 1 a case failed, 2 nothing could be tested (wrong arguments, or no valid `hello`).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lines } from './lines.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SPEC = path.join(ROOT, 'spec');
const PROTOCOL = 1, RECEIVERS = ['web', 'qml', 'compose', 'reference'], MINORS = ['0.1', '0.2'];
const stop = (message) => { console.error(`conformance: ${message}`); process.exit(2); };

const options = { harness: undefined, receiver: undefined, timeout: '30', only: undefined, json: false };
for (let args = process.argv.slice(2); args.length;) {
  const flag = args.shift(), name = flag.slice(2);
  if (!flag.startsWith('--') || !(name in options)) stop(`unknown argument ${JSON.stringify(flag)}`);
  if (name === 'json') { options.json = true; continue; }
  const value = args.shift();
  // an unset shell variable must not quietly test the reference harness instead
  if (!value?.trim() || value.startsWith('--')) stop(`${flag} needs a value`);
  options[name] = value;
}
if (options.receiver && !RECEIVERS.includes(options.receiver)) stop(`--receiver takes ${RECEIVERS.join(', ')}`);
const seconds = Number(options.timeout);
if (!(seconds > 0)) stop('--timeout takes a number of seconds');
const command = options.harness ?? `"${process.execPath}" "${path.join(ROOT, 'scripts/harness-reference.mjs')}"`;

// ---------- the harness ----------
let running = null, next = 0, gone = null;
/** Ends the harness and whatever it started: the shell runs it in a process group of its own. */
function kill(h) {
  try { process.kill(-h.child.pid, 'SIGKILL'); } catch { h.child.kill('SIGKILL'); }
}
process.on('exit', () => { if (running) kill(running); fs.rmSync(temporary, { recursive: true, force: true }); });
for (const signal of ['SIGINT', 'SIGTERM']) process.on(signal, () => process.exit(2));

async function send(req, limit) {
  const h = running, id = ++next;
  h.child.stdin.write(`${JSON.stringify({ id, ...req })}\n`);
  let timer;
  const late = new Promise((_, no) => { timer = setTimeout(() => no(new Error(`no answer within ${limit} seconds`)), limit * 1000); });
  try {
    const r = await Promise.race([h.answers.next(), late]);
    if (r.done) throw new Error(`the harness stopped (${await Promise.race([h.ended, new Promise((ok) => { setTimeout(() => ok('it closed its output'), 1000); })])})`);
    let res;
    try { res = JSON.parse(r.value); } catch { throw new Error(`not JSON: ${r.value.slice(0, 80)}`); }
    if (!res || typeof res !== 'object' || res.id !== id) throw new Error(`answered request ${JSON.stringify(res?.id)}, not ${id}`);
    return res;
  } finally { clearTimeout(timer); }
}
/** Starts the harness and checks what it says it is; an error message when it can't be tested. */
async function start() {
  const child = spawn(command, { shell: true, detached: true, stdio: ['pipe', 'pipe', 'inherit'] });
  child.stdin.on('error', () => {}); // a harness that is gone shows in its output
  const ended = new Promise((ok) => { child.on('exit', (code, signal) => ok(signal ?? `exit code ${code}`)); child.on('error', (e) => ok(e.message)); });
  running = { child, ended, answers: lines(child.stdout) };
  let hello;
  try { hello = await send({ op: 'hello' }, Math.max(seconds, 180)); } catch (e) { return { problem: `no \`hello\`: ${e.message}` }; }
  const wrong = hello.protocol !== PROTOCOL ? `it speaks protocol ${JSON.stringify(hello.protocol)}; this runner speaks ${PROTOCOL}`
    : !RECEIVERS.includes(hello.receiver) ? `it says it is ${JSON.stringify(hello.receiver)}, not one of ${RECEIVERS.join(', ')}`
    : options.receiver && hello.receiver !== options.receiver ? `it says it is ${hello.receiver}, not ${options.receiver}`
    : !Array.isArray(hello.spec) || !hello.spec.includes('0.1') || hello.spec.some((s) => !MINORS.includes(s)) ? `it declares spec ${JSON.stringify(hello.spec)}; it must be ["0.1"] or ["0.1","0.2"]`
    : hello.files !== undefined && typeof hello.files !== 'boolean' ? '`files` must be true or false' : null;
  return wrong ? { problem: `the \`hello\` can't be used: ${wrong}` } : { hello };
}
/** The answer to one request, or `{error}`. After a crash, a hang or nonsense the harness starts afresh for the next request. */
async function ask(req) {
  if (gone) return { error: gone };
  if (!running) {
    const again = await start();
    if (again.problem || JSON.stringify(identity(again.hello)) !== JSON.stringify(identity(hello))) {
      kill(running); running = null;
      return { error: gone = `the harness could not be started again: ${again.problem ?? 'its `hello` changed'}` };
    }
  }
  try { return await send(req, seconds); } catch (e) { kill(running); running = null; return { error: e.message }; }
}
const identity = (h) => [h.protocol, h.receiver, h.spec, h.files];

// ---------- the cases ----------
const temporary = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-'));
/**
 * The case in a folder whose name says nothing, without its expect.json, so a harness can't tell what is expected.
 * `make` copies `from` to `to` (n from 1 to `count` in place of `{n}`) and pads with spaces to `padTo` bytes; `link`
 * replaces a file with a symbolic link to a copy outside the folder.
 */
function neutral(dir, expect) {
  const copy = path.join(temporary, randomBytes(6).toString('hex')), at = (rel) => path.join(copy, ...rel.split('/'));
  fs.cpSync(dir, copy, { recursive: true, filter: (f) => path.basename(f) !== 'expect.json' });
  for (const { from, to, count = 1, padTo } of expect.make ?? []) {
    let data = fs.readFileSync(at(from));
    if (padTo) data = Buffer.concat([data, Buffer.alloc(padTo - data.length, ' ')]);
    for (let n = 1; n <= count; n++) { const f = at(to.replace('{n}', n)); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); }
  }
  if (expect.link) { const outside = path.join(temporary, randomBytes(6).toString('hex')); fs.renameSync(at(expect.link), outside); fs.symlinkSync(outside, at(expect.link)); }
  return copy;
}
/** Why this harness isn't asked, or null. The reference harness answers for every receiver. */
function skipReason(expect) {
  const only = expect.receiver ? [expect.receiver].flat() : null; // one receiver, or a list
  if (only && hello.receiver !== 'reference' && !only.includes(hello.receiver)) return `for the ${only.join(' and ')} receiver${only.length > 1 ? 's' : ''}; this harness is ${hello.receiver}`;
  if (expect.since && !hello.spec.includes(expect.since)) return `a rule of spec ${expect.since}; this harness declares ${hello.spec.join(', ')}`;
  if (expect.link && hello.files === false) return 'a symbolic link; this harness says it reads no file system, so it can\'t see one';
  return null;
}

const results = [], skipped = [], wanted = (id) => !options.only || id.includes(options.only);
const record = (kind, id, detail) => results.push({ kind, id, ok: !detail, ...(detail ? { detail } : {}) });
const show = (r) => JSON.stringify(r, (k, v) => (k === 'id' ? undefined : v)).slice(0, 300);
const sha = (s) => createHash('sha256').update(s, 'utf8').digest('hex');
const flat = (o) => JSON.stringify(Object.entries(o).sort(([a], [b]) => (a < b ? -1 : 1)));
/** Whether two colours are the same but for one step of a channel: right receivers may round or convert a hair apart. */
const near = (a, b) => /^#[0-9a-f]{6}$/.test(a) && [1, 3, 5].every((i) => Math.abs(parseInt(a.slice(i, i + 2), 16) - parseInt(b.slice(i, i + 2), 16)) <= 1);
const same = { lengths: (got, want) => flat(got) === flat(want), colors: (got, want) => Object.keys(got).sort().join() === Object.keys(want).sort().join() && Object.keys(want).every((k) => near(got[k], want[k])) };
const isMap = (o) => !!o && typeof o === 'object' && !Array.isArray(o);

/** What is wrong with the answer to a `load` or `profile`, or null. */
function verdict(r, expect) {
  const listed = Array.isArray(r.refusals) && r.refusals.every((x) => typeof x === 'string') ? r.refusals : null;
  if (r.error !== undefined) return `expected it ${expect.accepts ? 'accepted' : 'refused'}; ${r.error}`;
  if (expect.accepts) return r.outcome === 'accepted' && (r.refusals === undefined || listed?.length === 0) ? null : `expected it accepted, with no refusals; got ${show(r)}`;
  return r.outcome === 'refused' && expect.refuses.every((x) => listed?.includes(x)) ? null : `expected it refused by ${expect.refuses.join(', ')} (${expect.why}); got ${show(r)}`;
}
function vectorVerdict(r, v) {
  if (r.error !== undefined) return String(r.error);
  if (v.refuse) return typeof r.refused === 'string' && r.refused && r.canonical === undefined ? null : `expected a refusal with its reason, got ${show(r)}`;
  return r.refused === undefined && r.canonical === v.canonical && sha(r.canonical) === v.sha256 ? null : `expected ${v.canonical.slice(0, 80)}, got ${show(r)}`;
}

const first = await start(), hello = first.hello;
if (!hello) stop(first.problem);

const suite = JSON.parse(fs.readFileSync(path.join(SPEC, 'conformance/suite.json'), 'utf8'));
const files = Object.keys(suite.files);
for (const f of files.filter((x) => /^conformance\/jcs-[^/]*\.json$/.test(x))) {
  for (const v of JSON.parse(fs.readFileSync(path.join(SPEC, f), 'utf8')).vectors.filter((x) => wanted(`jcs/${x.id}`))) record('jcs', v.id, vectorVerdict(await ask({ op: 'canonicalize', json: v.json }), v));
}
for (const f of files.filter((x) => x.endsWith('/expect.json'))) {
  const at = path.posix.dirname(f), kind = f.startsWith('samples/') ? 'load' : f.split('/')[1], id = `spec/${at}`;
  if (!wanted(id)) continue;
  const expect = JSON.parse(fs.readFileSync(path.join(SPEC, f), 'utf8')), reason = skipReason(expect);
  if (reason) { skipped.push({ kind, id, reason }); continue; }
  const dir = neutral(path.join(SPEC, at), expect), compiled = path.join(dir, 'compiled.json'), profile = path.join(dir, 'profile.json');
  if (kind === 'load') record(kind, id, verdict(await ask({ op: 'load', compiled, trust: 'untrusted' }), expect));
  else if (kind === 'profile') record(kind, id, verdict(await ask({ op: 'profile', profile }), expect));
  else if (kind === 'sanitize') {
    const r = await ask({ op: 'sanitize', compiled, trust: 'untrusted' }), listed = Array.isArray(r.declined) && r.declined.every((x) => typeof x === 'string') ? r.declined : null;
    // each file is a result of its own, so one gap doesn't hide another
    for (const [file, { declines, why }] of Object.entries(expect.files)) record(kind, `${id}#${file}`, listed && listed.includes(file) === declines ? null : `expected it ${declines ? 'declined' : 'used'} (${why}); got ${r.error ?? (listed ? 'the opposite' : show(r))}`);
    const others = listed?.filter((f) => !(f in expect.files)) ?? [];
    record(kind, `${id}#others`, !listed || others.length ? `expected no other file declined; got ${listed ? others.join(', ') : r.error ?? show(r)}` : null);
  } else for (const [i, c] of expect.checks.entries()) {
    const want = c[kind];
    const r = await ask(kind === 'lengths' ? { op: 'lengths', compiled, profile, contexts: c.contexts, ...(c.pin !== undefined ? { pin: c.pin } : {}) } : { op: 'colors', compiled, contexts: c.contexts, tokens: Object.keys(want) });
    record(kind, `${id}#${i + 1}`, r.error === undefined && isMap(r[kind]) && same[kind](r[kind], want) ? null : `expected ${flat(want)}; got ${r.error ?? show(r)}`);
  }
  fs.rmSync(dir, { recursive: true, force: true });
}

// the harness is done when its input ends; one that stays is ended, and one that fails then is named
const notes = [];
if (running) {
  const h = running;
  h.child.stdin.end();
  const end = await Promise.race([h.ended, new Promise((ok) => { setTimeout(() => ok(null), 10000).unref(); })]);
  if (end === null) notes.push('the harness did not stop when its input ended, so it was stopped');
  else if (end !== 'exit code 0') notes.push(`the harness ended with ${end}`);
  kill(h); running = null;
}
if (options.only) notes.push(`only the cases whose id holds ${JSON.stringify(options.only)} ran, which says nothing about conformance`);
if (!results.length) stop(`no case ran${skipped.length ? `: ${skipped.length} skipped` : ''}`);
const passed = results.filter((r) => r.ok).length;
const out = [];
if (options.json) out.push(JSON.stringify({ suite: suite.version, harness: hello, passed, total: results.length, skipped, notes, results }, null, 1));
else {
  for (const r of results.filter((x) => !x.ok)) out.push(`FAIL ${r.kind.padEnd(7)} ${r.id}: ${r.detail}`);
  for (const s of skipped) out.push(`SKIP ${s.kind.padEnd(7)} ${s.id}: ${s.reason}`);
  for (const n of notes) out.push(`NOTE ${n}`);
  out.push(`conformance suite ${suite.version} (${hello.receiver} harness): ${passed}/${results.length} pass, ${skipped.length} skipped`);
}
process.stdout.write(`${out.join('\n')}\n`, () => process.exit(passed === results.length ? 0 : 1));
