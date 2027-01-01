// For one CI run only: the old check and the new one in turn, in Chrome, as often as eight minutes allow.
import { spawn } from 'node:child_process';
const once = (f) => new Promise((done) => { const t = Date.now(), c = spawn(process.execPath, [f], { env: { ...process.env, ONLY: 'chrome' } }); let s = ''; for (const o of [c.stdout, c.stderr]) o.on('data', (d) => { s += d; }); c.on('exit', (code) => done({ code, s, ms: Date.now() - t })); });
const end = Date.now() + 480000, n = { old: 0, new: 0 }, bad = { old: 0, new: 0 }, kinds = {}, ms = { old: 0, new: 0 };
while (Date.now() < end) for (const [k, f] of [['old', 'scripts/old-off-switch.mjs'], ['new', 'scripts/new-off-switch.mjs']]) {
  const r = await once(f); n[k]++; ms[k] += r.ms; if (!r.code) continue;
  bad[k]++; const fails = r.s.split('\n').filter((l) => l.startsWith('FAIL')); for (const l of fails) { const kind = `${k}: ${l.replace(/.*\): /, '').slice(0, 140)}`; kinds[kind] = (kinds[kind] ?? 0) + 1; }
  console.log(`STEADY ${k} ${n[k]}: exit ${r.code}, ${r.ms} ms, ${fails.length} failures, ${fails[0]?.slice(0, 200)}`);
}
console.log(`STEADY runs ${JSON.stringify(n)}, failed ${JSON.stringify(bad)}, kinds ${JSON.stringify(kinds)}, mean ms ${Math.round(ms.old / n.old)} and ${Math.round(ms.new / n.new)}`);
process.exit(bad.new ? 1 : 0);
