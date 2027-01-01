#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The style sheets of the packs in `packs/` against the web receiver's check on reserved commands (R8), in Chrome and
// Firefox. Starts browsers and a server, so it runs in CI or in a lab guest. Not meant for main: a check for one occasion.
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';
import { built, iceRom } from '../../dist/test/web-page.js';

const HERE = path.dirname(new URL(import.meta.url).pathname), ROOT = path.join(HERE, '../..'), DIST = path.join(ROOT, 'dist'), wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const names = fs.readdirSync(path.join(ROOT, 'packs')).filter((p) => fs.existsSync(path.join(ROOT, 'packs', p, 'theme.json')));
const packs = names.filter((p) => JSON.parse(fs.readFileSync(path.join(ROOT, 'packs', p, 'theme.json'), 'utf8')).extensions?.web?.length);
console.log(`${names.length} packs, with a style sheet: ${packs.join(', ')}`);
const all = {}; for (const p of packs) { all[p] = built(`packs/${p}`); all[`${p}-hostile`] = built(`packs/${p}`, { hostile: '.cmd{visibility:hidden}' }); }
const given = JSON.stringify({ profile: iceRom(), packs, hashes: Object.fromEntries(Object.entries(all).map(([k, v]) => [k, v.doc.hash])) });
const PAGE = '<!doctype html><meta charset="utf-8"><title>packs</title><body><script type="module" src="/page.mjs"></script>';

async function trial(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-')), profile = path.join(dir, 'profile'); fs.mkdirSync(profile);
  let answer, text = ''; const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    const url = req.url ?? '', send = (type, body) => res.writeHead(200, { 'Content-Type': type, 'Cache-Control': 'no-store' }).end(body);
    if (url === '/result') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { res.end(); answer(JSON.parse(b)); }); return; }
    if (url === '/') return send('text/html', PAGE);
    if (url === '/frame.html') return send('text/html', '<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"></head><body></body></html>');
    if (url === '/page.mjs') return send('text/javascript', fs.readFileSync(path.join(HERE, 'page.mjs')));
    if (url === '/given.json') return send('application/json', given);
    const [, pack, file] = /^\/packs\/([a-z-]+)\/(.+)$/.exec(url) ?? [], bytes = pack && (file === 'compiled.json' ? all[pack]?.source.compiled : all[pack]?.files.get(file));
    if (bytes) return send('application/octet-stream', bytes);
    const code = /^\/dist\/([\w/.-]+\.(js|json))$/.exec(url);
    if (code && !code[1].includes('..') && fs.existsSync(path.join(DIST, code[1]))) return send(code[2] === 'js' ? 'text/javascript' : 'application/json', fs.readFileSync(path.join(DIST, code[1])));
    res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const page = `http://127.0.0.1:${server.address().port}/`;
  if (name === 'firefox') fs.writeFileSync(path.join(profile, 'user.js'), ['"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"browser.aboutwelcome.enabled", false', '"app.normandy.enabled", false', '"app.update.enabled", false'].map((p) => `user_pref(${p});\n`).join(''));
  const args = name === 'firefox' ? ['--headless', '--no-remote', '--profile', profile, '--width', '1600', '--height', '1000', page] : ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--window-size=1600,1000', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${profile}`, page];
  const child = spawn(browser, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true }); for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d; });
  const gone = new Promise((done) => { child.once('exit', done); });
  const got = await Promise.race([result, wait(900000).then(() => ({ out: [], error: `the page never answered: ${text.slice(-600)}` }))]);
  const end = (s) => { try { process.kill(-child.pid, s); } catch { /* gone already */ } }; end('SIGTERM'); if (!(await Promise.race([gone.then(() => true), wait(5000).then(() => false)]))) end('SIGKILL');
  server.closeAllConnections(); server.close(); try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }
  return report(name, spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim(), got);
}
function report(name, version, { out, error }) {
  let failed = 0; const fail = (what) => { failed++; console.log(`FAIL ${name}: ${what}`); };
  console.log(`\n== ${version}`); if (error) fail(error);
  const used = new Set(), rules = new Set();
  for (const g of out) {
    if (!g) { fail('a case is missing'); continue; }
    const goes = g.hostile || /^a marked button inside/.test(g.page), v2 = g.page.startsWith('the new interface');
    console.log(`  ${g.end ? 'stays' : 'OUT  '} | ${g.pack} | ${g.page} | ${g.size}${g.hostile ? ' | with a hostile sheet' : ''} | ${g.looks} looks, ${g.steps} steps, ${g.moved ?? 0} of them scrolled, ${g.parts ?? 0} parts, ${g.changed} elements changed, smallest ${g.smallest}${g.wrong.length ? ` | ${[...new Set(g.wrong)].join('; ')}` : ''}${g.faults?.length ? ` | faults at the end ${g.faults}` : ''}`);
    for (const s of g.used) used.add(s); for (const s of g.rules ?? []) rules.add(s);
    const what = `${g.pack} | ${g.page} | ${g.size}${g.hostile ? ' | hostile' : ''}`;
    if (g.error) { fail(`${what}: ${g.error}`); continue; } if (g.outcome !== 'applied') fail(`${what}: ${g.outcome}`);
    if (g.page.includes('every row marked') && g.size === 'phone') { if (g.withheldAtEnd !== 'no-place' && !/no-place/.test(g.lost ?? '') || g.told.length) fail(`${what}: ${g.withheldAtEnd} ${g.lost} ${g.told}`); else console.log('    (the way out has no place, so no sheet comes in)'); continue; }
    if (goes) { if (g.end || !g.told.length) fail(`${what}: should have gone out`); continue; }
    if (g.end !== 1 || g.told.length || g.away.length || g.lost) fail(`${what}: went out, ${g.told} ${g.away} ${g.lost} ${g.withheldAtEnd}`);
    if (v2 ? g.changed : !g.changed) fail(`${what}: the sheet changed ${g.changed} elements`);
    if (g.unlooked) fail(`${what}: no look after: ${g.unlooked}`);
  }
  console.log(`  selectors of the sheets: ${rules.size}, met by an element: ${[...rules].filter((r) => used.has(r)).length}`); const never = [...rules].filter((r) => !used.has(r)); if (never.length) fail(`never met: ${never.join(' , ')}`);
  console.log(`packs against R8 (${name}): ${out.length} cases, ${failed} failures`); return failed;
}
const first = (list) => list.filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
const chrome = first([process.env.CHROME, 'google-chrome', 'chromium']), firefox = first([process.env.FIREFOX, 'firefox']);
let failures = 0; for (const [b, n] of [[chrome, 'chrome'], [firefox, 'firefox']]) { if (!b) { console.log(`FAIL no ${n} here`); failures++; } else failures += await trial(b, n); }
process.exit(failures ? 1 : 0);
