// For one CI run only: the old check and the new one in turn, on a machine that is busy with something else.
import { spawn } from 'node:child_process';
import os from 'node:os';
const load = Number(process.argv[2]) * os.cpus().length, burn = Array.from({ length: load }, () => spawn(process.execPath, ['-e', 'for(;;);'], { stdio: 'ignore' }));
const once = (f) => new Promise((done) => { const t = Date.now(), c = spawn(process.execPath, [f]); let s = ''; for (const o of [c.stdout, c.stderr]) o.on('data', (d) => { s += d; }); c.on('exit', (code) => done({ code, s, ms: Date.now() - t })); });
const bad = { old: 0, new: 0 };
for (let i = 0; i < 6; i++) for (const [k, f] of [['old', 'scripts/old-off-switch.mjs'], ['new', 'scripts/browser-off-switch.mjs']]) { const r = await once(f); if (r.code) bad[k]++; console.log(`STEADY load ${load}, ${k} ${i}: exit ${r.code}, ${Math.round(r.ms / 1000)} s\n${r.s.split('\n').filter((l) => /^FAIL|failures|Error/.test(l)).map((l) => `   ${l.slice(0, 220)}`).join('\n')}${k === 'new' && !i ? `\n${r.s}` : ''}`); }
for (const b of burn) b.kill();
console.log(`STEADY of 6 runs each: old failed ${bad.old}, new failed ${bad.new}`);
process.exit(bad.new ? 1 : 0);
