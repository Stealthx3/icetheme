// SPDX-License-Identifier: MIT
// A time limit for a script that starts browsers. Once a run hung after its last line until CI's own limit, and nothing
// said why. So the script runs in a process of its own, and the one that waits says what is still open there.
import fs from 'node:fs';
import { spawn } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const MARK = 'ICE_TIME_LIMIT', tried = (f) => { try { return f(); } catch { return null; } };

/** Every process below this one, from Linux's /proc. */
function below(pid) {
  const all = (tried(() => fs.readdirSync('/proc')) ?? []).filter((d) => /^\d+$/.test(d)).flatMap((d) => { const stat = tried(() => fs.readFileSync(`/proc/${d}/stat`, 'utf8')); return stat ? [{ pid: Number(d), name: /\((.*)\)/s.exec(stat)[1], parent: Number(stat.slice(stat.lastIndexOf(')') + 4).split(' ')[0]) }] : []; });
  const found = [], from = [pid];
  while (from.length) { const p = from.pop(); for (const c of all) if (c.parent === p) { found.push(c); from.push(c.pid); } }
  return found;
}

/** What a process that may not answer any more still holds: its files and sockets, its threads, and the processes it started. */
function held(pid) {
  const list = (dir, f) => (tried(() => fs.readdirSync(`/proc/${pid}/${dir}`)) ?? []).map((d) => tried(() => f(`/proc/${pid}/${dir}/${d}`, d)) ?? `${d} ?`);
  const count = (all) => [...all.reduce((m, x) => m.set(x, (m.get(x) ?? 0) + 1), new Map())].map(([x, n]) => (n > 1 ? `${x} (${n} times)` : x)).join(', ') || 'none seen';
  return [`files and sockets: ${count(list('fd', (at) => fs.readlinkSync(at).replace(/:\[\d+\]$/, '')))}`, `threads: ${count(list('task', (at) => `${fs.readFileSync(`${at}/comm`, 'utf8').trim()} in ${fs.readFileSync(`${at}/wchan`, 'utf8') || '?'}`))}`, `processes it started: ${count(below(pid).map((p) => p.name))}`];
}

/**
 * Runs the script that calls this a second time, in a process of its own, and ends that one with an error when it takes
 * longer than `ms`. The first thing in the script; only in the second process does it come back.
 */
export async function withTimeLimit(url, ms) {
  if (process.env[MARK] === '1') {
    delete process.env[MARK]; // what this one starts has its own limits
    process.on('SIGUSR2', () => { console.error(`  still open in Node: ${process.getActiveResourcesInfo().join(', ') || 'nothing'}`); });
    return;
  }
  const child = spawn(process.execPath, [fileURLToPath(url), ...process.argv.slice(2)], { stdio: 'inherit', env: { ...process.env, [MARK]: '1' } }), wait = (t) => new Promise((done) => { setTimeout(done, t); });
  const ended = new Promise((done) => { child.once('exit', (code, signal) => done({ code: code ?? 1, signal })); child.once('error', (e) => done({ code: 1, signal: e.message })); });
  const end = await Promise.race([ended, wait(ms).then(() => null)]);
  if (end) { if (end.signal) console.error(`ended by ${end.signal}`); process.exit(end.code); }
  console.error(`FAIL it took longer than ${ms / 1000} seconds. What it still holds:`);
  for (const line of held(child.pid)) console.error(`  ${line}`);
  child.kill('SIGUSR2'); // says nothing when it is stuck outside of its own loop, and then that is the answer
  if (!(await Promise.race([ended.then(() => true), wait(1000).then(() => false)]))) {
    const rest = below(child.pid); child.kill('SIGKILL');
    for (const p of rest) tried(() => process.kill(p.pid, 'SIGKILL'));
  }
  process.exit(1);
}
