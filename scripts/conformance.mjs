#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Runs the conformance suite's core against a receiver's harness (spec/harness-protocol.md): the
// canonical-JSON vectors, the load, profile, length and colour cases in spec/conformance/, and the compiled fixtures in
// spec/samples/compiled/. The harness is any command that speaks the harness protocol on stdin and stdout.
// Only the runner skips a case, never the harness, and it always prints why. A harness that crashes, hangs or answers
// nonsense fails that case; it is started again for the next one.
// Usage: node scripts/conformance.mjs [--harness "<command>"] [--receiver <id>] [--timeout <seconds>] [--only <text>] [--seed <n>] [--json]
//   --harness   the command to test (default: the reference harness)
//   --receiver  the receiver it must say it is
//   --timeout   seconds for one answer (default 30; `hello` gets at least 180, since a browser may have to start)
//   --seed      the order to ask in, as an earlier run printed it (default: another order each time)
//   --only      only the cases whose id holds this text; that shows nothing about conformance
// Exit code: 0 all passed, 1 a case failed, 2 nothing could be tested (wrong arguments, no valid `hello`, or a file of
// the suite that isn't the one suite.json lists).
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash, randomBytes } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { lines } from './lines.mjs';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..'), SPEC = path.join(ROOT, 'spec');
const PROTOCOL = 1, RECEIVERS = ['web', 'qml', 'compose', 'reference'], MINORS = ['0.1', '0.2'], STILLS = ['cut', 'drawn', 'none'];
const stop = (message) => { console.error(`conformance: ${message}`); process.exit(2); };

const options = { harness: undefined, receiver: undefined, timeout: '30', only: undefined, seed: undefined, json: false };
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
const seed = options.seed === undefined ? randomBytes(4).readUInt32BE() : Number(options.seed);
if (!Number.isInteger(seed) || seed < 0 || seed > 0xffffffff) stop('--seed takes a whole number from 0 to 4294967295');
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
    : hello.files !== undefined && typeof hello.files !== 'boolean' ? '`files` must be true or false'
    : hello.animations !== undefined && typeof hello.animations !== 'boolean' ? '`animations` must be true or false'
    : hello.lowPower !== undefined && typeof hello.lowPower !== 'boolean' ? '`lowPower` must be true or false'
    : hello.start !== undefined && typeof hello.start !== 'boolean' ? '`start` must be true or false'
    : hello.stills !== undefined && !STILLS.includes(hello.stills) ? `\`stills\` must be one of ${STILLS.join(', ')}`
    : hello.files === false && hello.receiver !== 'web' ? '`files: false` is for a page that fetches over HTTP, so only web may say it' : null;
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
const identity = (h) => [h.protocol, h.receiver, h.spec, h.files, h.animations, h.lowPower, h.start, h.stills];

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
const show = (r) => JSON.stringify(r, (k, v) => (k === 'id' ? undefined : v)).slice(0, 300);
const sha = (s) => createHash('sha256').update(s).digest('hex');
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
  // each such pack has one fault, so another rule beside the right one is wrong too, unless the case allows it
  const right = r.outcome === 'refused' && listed && expect.refuses.every((x) => listed.includes(x)) && listed.every((x) => expect.refuses.includes(x) || Object.hasOwn(expect.allows ?? {}, x));
  return right ? null : `expected it refused by ${expect.refuses.join(', ')}${expect.allows ? ` (and perhaps ${Object.keys(expect.allows).join(', ')})` : ' alone'}: ${expect.why}; got ${show(r)}`;
}
function vectorVerdict(r, v) {
  if (r.error !== undefined) return String(r.error);
  if (v.refuse) return typeof r.refused === 'string' && r.refused && r.canonical === undefined ? null : `expected a refusal with its reason, got ${show(r)}`;
  return r.refused === undefined && r.canonical === v.canonical && sha(r.canonical) === v.sha256 ? null : `expected ${v.canonical.slice(0, 80)}, got ${show(r)}`;
}

// a changed copy of the suite shows nothing about the version it names
const read = (f) => { try { return fs.readFileSync(path.join(SPEC, f)); } catch { return null; } };
const suite = JSON.parse(read('conformance/suite.json') ?? stop('there is no spec/conformance/suite.json'));
for (const [f, hash] of Object.entries(suite.files)) { const data = read(f); if (!data || sha(data) !== hash) stop(`spec/${f} ${data ? "isn't the file" : 'is missing, though'} suite.json lists`); }
if (!suite.version.includes('-')) for (const [f, hash] of Object.entries(suite.rules)) { const data = read(`../${f}`); if (!data || sha(data) !== hash) stop(`${f} isn't the one suite ${suite.version} was made with, so a pass here would show nothing about it`); }
const files = Object.keys(suite.files), withdrawn = suite.withdrawn ?? {}; // a case found wrong stays in place, and nobody is asked it any more

const first = await start(), hello = first.hello;
if (!hello) stop(first.problem);

// ---------- what to ask ----------
const questions = []; // {kind, id, ask}: `ask` gives what is wrong with the answer, or null
const consider = (kind, id, reason, ask) => { if (reason) skipped.push({ kind, id, reason }); else questions.push({ kind, id, ask }); };
for (const f of files.filter((x) => /^conformance\/jcs-[^/]*\.json$/.test(x))) {
  for (const v of JSON.parse(read(f)).vectors.filter((x) => wanted(`jcs/${x.id}`))) {
    const reason = Object.hasOwn(withdrawn, `jcs/${v.id}`) ? `withdrawn: ${withdrawn[`jcs/${v.id}`]}` : skipReason(v);
    consider('jcs', v.id, reason, async () => vectorVerdict(await ask({ op: 'canonicalize', json: v.json }), v));
  }
}
for (const f of files.filter((x) => x.endsWith('/expect.json'))) {
  const at = path.posix.dirname(f), kind = f.startsWith('samples/') ? 'load' : f.split('/')[1], id = `spec/${at}`;
  if (!wanted(id)) continue;
  const expect = JSON.parse(read(f)), reason = Object.hasOwn(withdrawn, at) ? `withdrawn: ${withdrawn[at]}` : skipReason(expect);
  const partly = (part) => (Object.hasOwn(withdrawn, `${at}#${part}`) ? `withdrawn: ${withdrawn[`${at}#${part}`]}` : null); // one file or one check of the case
  const inCopy = (put) => async () => {
    let dir;
    try { dir = neutral(path.join(SPEC, at), expect); } catch (e) { return `the runner couldn't write this case's files here, so it wasn't asked (${e.message}); some need file names that Windows forbids`; }
    try { return await put({ compiled: path.join(dir, 'compiled.json'), profile: path.join(dir, 'profile.json') }); } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  };
  const still = kind === 'animations' && hello.animations === false ? 'this harness says its receiver plays no animations of a pack' : null;
  const unasked = (request) => (request.lowPower && hello.lowPower === false ? 'this harness says its receiver has no low-power mode' : null);
  if (reason || still || kind === 'load') consider(kind, id, reason ?? still, inCopy(async ({ compiled }) => verdict(await ask({ op: 'load', compiled, trust: 'untrusted' }), expect)));
  else if (kind === 'profile') consider(kind, id, null, inCopy(async ({ profile }) => verdict(await ask({ op: 'profile', profile }), expect)));
  else if (kind === 'start') {
    const { change, next: other, text, contexts, after } = expect.start, before = hello.start === false ? null : expect.start.before, tokens = Object.keys(expect.start.before ?? after ?? { 'color.background': '' });
    const as = (got, want) => (want === null ? got === null : isMap(got) && same.colors(got, want)), say = (x) => (x === null ? "the app's own look" : isMap(x) ? flat(x) : JSON.stringify(x));
    consider(kind, id, null, inCopy(async ({ compiled }) => {
      const r = await ask({ op: 'start', compiled, change, ...(other ? { next: path.join(path.dirname(compiled), 'next/compiled.json') } : {}), ...(text === undefined ? {} : { text }), ...(contexts ? { contexts } : {}), tokens });
      return r.error === undefined && as(r.before, before) && as(r.after, after) ? null : `expected ${say(before)} before the check and ${say(after)} after it (${expect.why}); got ${r.error ?? `${say(r.before)} and ${say(r.after)}`}`;
    }));
  } else if (kind === 'sanitize') { // each file is a result of its own for each request, so one gap doesn't hide another
    let answers; // the requests are put one after the other, in the case's own order, since a later answer replaces an earlier one
    const putAll = inCopy(async ({ compiled }) => { const all = []; for (const one of expect.requests) all.push(unasked(one.ask) ? null : await ask({ op: 'sanitize', compiled, ...one.ask })); return all; });
    const isList = (x) => Array.isArray(x) && x.every((y) => typeof y === 'string');
    const asList = (x) => (isList(x) ? [...new Set(x)].sort() : x);
    expect.requests.forEach(({ ask: request, answer: want, why: about }, n) => {
      const { trust, consent, reducedMotion, lowPower, note } = request;
      const yes = Object.keys(consent ?? {}).filter((x) => consent[x] === true), told = [trust, ...(yes.length ? [`yes to ${yes.join(' and ')}`] : []), ...(reducedMotion ? ['reduced motion'] : []), ...(lowPower ? ['low-power mode'] : []), ...(note ? ['the note stands'] : []), ...(about ? [about] : [])].join(', ');
      const each = (part, judge) => consider(kind, `${id}#${expect.requests.length > 1 ? `${n + 1}/` : ''}${part}`, partly(part) ?? unasked(request), async () => {
        const all = await (answers ??= putAll());
        if (typeof all === 'string') return all; // the files weren't written
        const r = all[n];
        return judge(r.error === undefined && isList(r.refused) && isList(r.used) && isMap(r.consent) && Object.values(r.consent).every(isList) ? r : null, r.error ?? show(r));
      });
      const of = (r, file) => ({ refused: r.refused.includes(file), needs: Object.hasOwn(r.consent, file) ? asList(r.consent[file]) : [], used: r.used.includes(file) });
      const say = ({ refused, needs, used }) => [...(refused ? ['refused'] : []), ...(needs.length ? [`needing ${needs.join(' and ')}`] : []), used ? 'used' : 'not used'].join(', ');
      for (const [file, why] of Object.entries(expect.files)) each(file, (r, said) => {
        const right = say(of(want, file)), got = r ? say(of(r, file)) : said;
        return got === right ? null : `expected it ${right} (${why}; ${told}); got ${got}`;
      });
      each('others', (r, said) => { const others = r ? [...r.refused, ...Object.keys(r.consent)].filter((f) => !Object.hasOwn(expect.files, f)) : null; return others?.length === 0 ? null : `expected no other file refused or waiting; got ${others?.join(', ') ?? said}`; });
    });
  } else if (kind === 'animations') { // the same, for each animation
    let answers;
    const putAll = inCopy(async ({ compiled }) => { const all = []; for (const one of expect.requests) all.push(unasked(one.ask) ? null : await ask({ op: 'animations', compiled, ...one.ask })); return all; });
    const isList = (x) => Array.isArray(x) && x.every((y) => typeof y === 'string'), of = (r, a) => ({ flashes: Object.hasOwn(r.flashes, a) ? r.flashes[a] : null, refused: r.refused.includes(a), waits: r.consent.includes(a), plays: Object.hasOwn(r.plays, a) ? r.plays[a] : null });
    const say = ({ flashes, refused, waits, plays }) => `${typeof flashes === 'number' ? `${flashes >= 12 ? '12 or more' : flashes} flashes` : 'not counted'}, ${refused ? 'refused, ' : ''}${waits ? 'needing animations, ' : ''}${plays === null ? 'nothing plays' : `${plays} plays`}`;
    expect.requests.forEach(({ ask: request, answer: want, why: about }, n) => {
      const { trust, consent, reducedMotion, lowPower, note } = request, told = [trust, ...(consent?.animations === true ? ['yes to animations'] : []), ...(reducedMotion ? ['reduced motion'] : []), ...(lowPower ? ['low-power mode'] : []), ...(note ? ['the note stands'] : []), ...(about ? [about] : [])].join(', ');
      const each = (part, judge) => consider(kind, `${id}#${n + 1}/${part}`, partly(part) ?? unasked(request), async () => {
        const all = await (answers ??= putAll());
        if (typeof all === 'string') return all;
        const r = all[n];
        return judge(r.error === undefined && isMap(r.flashes) && isList(r.refused) && isList(r.consent) && isMap(r.plays) && isMap(r.hooks) && Object.values(r.hooks).every((h) => isMap(h) && typeof h.flashes === 'number' && isList(h.plays)) ? r : null, r.error ?? show(r));
      });
      for (const [a, why] of Object.entries(expect.animations)) each(a, (r, said) => { const right = say(of(want, a)), got = r ? say(of(r, a)) : said; return got === right ? null : `expected ${right} (${why}; ${told}); got ${got}`; });
      const start = (r, h) => (Object.hasOwn(r.hooks, h) ? `${r.hooks[h].flashes >= 12 ? '12 or more' : r.hooks[h].flashes} flashes, ${[...new Set(r.hooks[h].plays)].sort().join(' and ') || 'nothing'} plays` : 'no answer for it');
      for (const [h, why] of Object.entries(expect.hooks)) each(`on ${h}`, (r, said) => { const right = start(want, h), got = r ? start(r, h) : said; return got === right ? null : `expected for ${h}: ${right} (${why}; ${told}); got ${got}`; });
      each('others', (r, said) => { const others = r ? [...new Set([...Object.keys(r.flashes), ...r.refused, ...r.consent, ...Object.keys(r.plays)])].filter((a) => !Object.hasOwn(expect.animations, a)).concat(Object.keys(r.hooks).filter((h) => !Object.hasOwn(expect.hooks, h))) : null; return others?.length === 0 ? null : `expected no other animation or hook; got ${others?.join(', ') ?? said}`; });
    });
  } else if (kind === 'pictures') { // each slot is a result of its own for each request
    let answers;
    const slots = Object.keys(expect.slots), how = hello.stills ?? 'cut', putAll = inCopy(async ({ compiled }) => { const all = []; for (const one of expect.requests) all.push(unasked(one.ask) ? null : await ask({ op: 'pictures', compiled, slots, ...one.ask })); return all; });
    const notCut = expect.stills === 'cut' && how !== 'cut' ? (how === 'drawn' ? "this harness says its receiver shows a moving picture still without cutting its text, so the suite can't see whether it stands still" : "this harness says its receiver can't show a moving picture still, so it isn't asked how") : null;
    const plain = (text) => text.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n'), say = (x) => (x === null ? 'nothing of the pack' : `${x.file}${x.still ? ', still' : ''}${how === 'cut' && x.still ? `, as ${JSON.stringify(plain(x.text))}` : ''}`);
    const right = (x) => x === null || (isMap(x) && typeof x.file === 'string' && (x.still === undefined || typeof x.still === 'boolean') && !(how === 'cut' && x.still && typeof x.text !== 'string'));
    expect.requests.forEach(({ ask: request, why: about, ...one }, n) => {
      const want = (how !== 'cut' && one[how]) || one.answer, { trust, consent, reducedMotion, lowPower, note, marked } = request, told = [trust, ...(consent?.animations === true ? ['yes to animations'] : []), ...(marked ? ['on a marked element'] : []), ...(reducedMotion ? ['reduced motion'] : []), ...(lowPower ? ['low-power mode'] : []), ...(note ? ['the note stands'] : []), ...(about ? [about] : [])].join(', ');
      for (const [slot, why] of Object.entries(expect.slots)) consider(kind, `${id}#${expect.requests.length > 1 ? `${n + 1}/` : ''}${slot}`, partly(slot) ?? notCut ?? unasked(request), async () => {
        const all = await (answers ??= putAll());
        if (typeof all === 'string') return all; // the files weren't written
        const r = all[n], x = r.error === undefined && isMap(r.pictures) && Object.hasOwn(r.pictures, slot) && right(r.pictures[slot]) ? r.pictures[slot] : undefined, got = x === undefined ? r.error ?? show(r) : say(x);
        return x !== undefined && got === say(want[slot]) ? null : `expected ${say(want[slot])} (${why}; ${told}); got ${got}`;
      });
    });
  } else for (const [i, c] of expect.checks.entries()) {
    const want = c[kind];
    // the receiver whose values are meant: the harness's own, and for the reference one the case is for
    const receiver = c.receiver ?? (hello.receiver === 'reference' ? [expect.receiver ?? 'web'].flat()[0] : hello.receiver);
    consider(kind, `${id}#${i + 1}`, partly(i + 1) ?? skipReason(c), inCopy(async ({ compiled, profile }) => {
      const r = await ask(kind === 'lengths' ? { op: 'lengths', receiver, compiled, profile, contexts: c.contexts, ...(c.pin !== undefined ? { pin: c.pin } : {}) } : { op: 'colors', receiver, compiled, contexts: c.contexts, tokens: Object.keys(want) });
      return r.error === undefined && isMap(r[kind]) && same[kind](r[kind], want) ? null : `expected ${flat(want)}; got ${r.error ?? show(r)}`;
    }));
  }
}
// In another order each time, so that nothing a harness keeps from one pack to the next goes unseen. The seed repeats a run.
let state = seed;
const random = () => { state = (state + 0x6d2b79f5) | 0; let t = Math.imul(state ^ (state >>> 15), 1 | state); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const order = questions.map((_, i) => i);
for (let i = order.length - 1; i > 0; i--) { const j = Math.floor(random() * (i + 1)); [order[i], order[j]] = [order[j], order[i]]; }
for (const [n, i] of order.entries()) { const { kind, id, ask: put } = questions[i], detail = await put(); results[i] = { kind, id, ok: !detail, asked: n + 1, ...(detail ? { detail } : {}) }; }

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
// what a harness says its receiver can't do isn't in the count, so it is said beside it
for (const reason of new Set(skipped.map((s) => s.reason).filter((x) => x.includes('this harness says')))) { const n = skipped.filter((s) => s.reason === reason).length; notes.push(`${n} ${n === 1 ? 'check was' : 'checks were'} not asked, and a pass says nothing about ${n === 1 ? 'it' : 'them'}: ${reason}`); }
if (options.only) notes.push(`only the cases whose id holds ${JSON.stringify(options.only)} ran, which says nothing about conformance`);
if (!results.length) stop(`no case ran${skipped.length ? `: ${skipped.length} skipped` : ''}`);
const passed = results.filter((r) => r.ok).length;
const out = [];
if (options.json) out.push(JSON.stringify({ suite: suite.version, seed, harness: hello, passed, total: results.length, skipped, notes, results }, null, 1));
else {
  for (const r of results.filter((x) => !x.ok)) out.push(`FAIL ${r.kind.padEnd(7)} ${r.id}: ${r.detail}`);
  for (const s of skipped) out.push(`SKIP ${s.kind.padEnd(7)} ${s.id}: ${s.reason}`);
  for (const n of notes) out.push(`NOTE ${n}`);
  out.push(`conformance suite ${suite.version} (${hello.receiver} harness): ${passed}/${results.length} pass, ${skipped.length} skipped (order: --seed ${seed})`);
}
process.stdout.write(`${out.join('\n')}\n`, () => process.exit(passed === results.length ? 0 : 1));
