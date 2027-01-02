#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// How long does a page stand still when a large picture comes into an <img> with decoding="sync"? Without it Firefox shows an empty place until the picture is decoded
// (docs/spec/background-trial.md). Measures the longest time between two frames around the change, in Chrome and Firefox. It proves nothing and never fails for a number.
// Starts browsers and a server on this machine, so it is run in CI or in a lab guest. Usage: node receivers/web/decode-measure.mjs
import fs from 'node:fs';
import http from 'node:http';
import os from 'node:os';
import path from 'node:path';
import { withTimeLimit } from '../../scripts/time-limit.mjs';
import { browsers, launch } from './trial/browsers.mjs';

const SIZES = [[1024, 576], [2048, 1152], [4096, 2304]], TYPES = ['image/png', 'image/jpeg', 'image/webp'], TIMES = 9;

/** Runs in the page. */
async function run({ sizes, types, times }) {
  const frame = () => new Promise((done) => { requestAnimationFrame(done); }), wait = (ms) => new Promise((done) => { setTimeout(done, ms); }), out = [];
  /** A picture with as much detail as a photo: soft colours, and some noise in each dot. */
  const picture = async (width, height, type) => {
    const c = new OffscreenCanvas(width, height), x = c.getContext('2d'), d = x.createImageData(width, height); let s = 7;
    for (let i = 0, p = 0; i < d.data.length; i += 4, p++) { s = (Math.imul(s, 1103515245) + 12345) >>> 0; const u = (p % width) / width, v = Math.floor(p / width) / height, n = (s >>> 16) & 15; d.data[i] = 90 + 80 * Math.sin(u * 9) + n; d.data[i + 1] = 100 + 70 * Math.sin(v * 7 + u * 3) + n; d.data[i + 2] = 120 + 60 * Math.cos(u * 5 - v * 4) + n; d.data[i + 3] = 255; }
    x.putImageData(d, 0, 0); const b = await c.convertToBlob({ type, quality: 0.85 }); if (b.type !== type) throw new Error(`${type} can't be written here`); return b;
  };
  const middle = (list) => [...list].sort((a, b) => a - b)[list.length >> 1];
  for (const [width, height] of sizes) for (const type of types) {
    const blob = await picture(width, height, type), gaps = { sync: [], auto: [], none: [] };
    for (let n = 0; n < times; n++) for (const how of Object.keys(gaps)) {
      const address = URL.createObjectURL(blob), held = new Image(); await new Promise((ok, no) => { held.onload = ok; held.onerror = no; held.src = address; });
      const e = new Image(); e.className = 'picture'; e.src = '/small.svg'; if (how !== 'none') e.decoding = how; document.body.append(e); await e.decode(); await wait(60);
      const at = []; let on = true; const look = (t) => { at.push(t); if (on) requestAnimationFrame(look); }; requestAnimationFrame(look);
      for (let i = 0; i < 6; i++) await frame();
      const from = performance.now(); if (how !== 'none') e.src = address; // "none" changes nothing: what the machine does by itself
      await wait(700); on = false; await frame();
      gaps[how].push(Math.max(...at.slice(1).map((t, i) => (t >= from ? t - at[i] : 0))));
      e.remove(); held.removeAttribute('src'); URL.revokeObjectURL(address);
    }
    out.push({ size: `${width} x ${height}`, type: type.slice(6), bytes: blob.size, ...Object.fromEntries(Object.entries(gaps).map(([k, v]) => [k, [middle(v), Math.max(...v)].map(Math.round)])) });
  }
  return out;
}
const html = `<!doctype html><meta charset="utf-8"><title>a</title><style>body{margin:0}.picture{position:fixed;inset:0;width:100%;height:100%;object-fit:cover}</style><body><script type="module">(${run})(${JSON.stringify({ sizes: SIZES, types: TYPES, times: TIMES })}).then((got) => ({ got }), (e) => ({ error: String(e?.stack ?? e) })).then((body) => fetch('/result', { method: 'POST', body: JSON.stringify(body) }));</script>`;

async function measure(browser, name) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-decode-')), own = path.join(dir, 'profile'); fs.mkdirSync(own);
  let answer; const result = new Promise((done) => { answer = done; });
  const server = http.createServer((req, res) => {
    if (req.url === '/result') { let b = ''; req.on('data', (d) => { b += d; }).on('end', () => { res.end(); answer(JSON.parse(b)); }); return; }
    if (req.url === '/') res.writeHead(200, { 'Content-Type': 'text/html' }).end(html);
    else if (req.url === '/small.svg') res.writeHead(200, { 'Content-Type': 'image/svg+xml' }).end('<svg xmlns="http://www.w3.org/2000/svg" width="16" height="9"><rect width="16" height="9" fill="#0a0"/></svg>');
    else res.writeHead(404).end();
  });
  await new Promise((done) => { server.listen(0, '127.0.0.1', done); });
  const child = launch(browser, name, own, `http://127.0.0.1:${server.address().port}/`);
  const { got, error } = await Promise.race([result, new Promise((done) => { setTimeout(done, 400000, { error: 'the page never answered' }); })]);
  await child.close(); server.closeAllConnections(); server.close();
  try { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); } catch { /* a temporary folder */ }
  console.log(`\n## ${child.version}\n\nThe longest time between two frames, in ms: the middle of ${TIMES} tries, and the longest.\n\n| Picture | Size in KB | decoding="sync" | without | no change at all |\n| --- | --- | --- | --- | --- |`);
  for (const r of got ?? []) console.log(`| ${r.type.toUpperCase()}, ${r.size} | ${Math.round(r.bytes / 1024)} | ${r.sync.join(', ')} | ${r.auto.join(', ')} | ${r.none.join(', ')} |`);
  if (error) console.log(`FAIL ${error}\n${child.said().slice(-800)}`);
  return error ? 1 : 0;
}

await withTimeLimit(import.meta.url, 840000);
const { chrome, firefox } = browsers();
if (!chrome || !firefox) { console.error(`decode-measure: no ${chrome ? 'Firefox' : 'Chrome'} here`); process.exit(2); }
const failures = await measure(chrome, 'chrome') + await measure(firefox, 'firefox');
process.exit(failures ? 1 : 0);
