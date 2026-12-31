#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Draws test/pin-cases.ts in a real browser: each case's page with the reference block plan written as CSS, read back
// with getComputedStyle. The tests' own matcher decides the same cases in `npm test`; this checks it against an engine.
// The page is one local file with no network, in a throwaway browser profile.
// Usage: npm run browser-test   (needs Chrome or Chromium: $CHROME, or google-chrome or chromium on the PATH)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { fieldOf, pinCases, planOf, written } from '../dist/test/pin-cases.js';

const browser = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
if (!browser) { console.error('browser-pins: no Chrome or Chromium found; set CHROME'); process.exit(2); }

const css = (blocks) => blocks.map((b) => `${b.selectors.join(',\n')} { ${Object.entries(written(b)).map(([t, v]) => `${t}: "${v}";`).join(' ')} }`).join('\n');
/** The page's elements from the root to the probed one, as [tag, id, class]. */
const elements = (page) => page.map((c) => { const [, tag, id = '', classes] = /^([a-z][a-z0-9]*)(?:#([\w-]+))?((?:\.[\w-]+)*)$/.exec(c); return [tag, id, classes.replace(/\./g, ' ').trim()]; });
// each page without an app token, then with one the pack sets in light or in dark mode (row 17)
const cases = pinCases.flatMap((c) => [undefined, 'light', 'dark'].map((token) => ({
  name: token ? `${c.name}, token set in ${token} mode` : c.name, css: css(planOf(c, ['--accent'], token)), page: elements(c.page),
  wants: { '--accent': '"user"', '--other': JSON.stringify(c.draws), '--field': JSON.stringify(fieldOf(c, token)) },
})));

/** Runs in the browser: one frame per case, since a pin may be on the root element. */
function run(list) {
  const failed = [];
  for (const c of list) {
    const frame = document.body.appendChild(document.createElement('iframe')), doc = frame.contentDocument;
    let at = doc.documentElement;
    for (const [i, [tag, id, classes]] of c.page.entries()) {
      if (i) at = tag === 'body' ? doc.body : at.appendChild(doc.createElement(tag));
      if (id) at.id = id;
      at.className = classes;
    }
    doc.head.appendChild(doc.createElement('style')).textContent = c.css;
    if (doc.styleSheets[0].cssRules.length !== c.css.split(' }').length - 1) failed.push(`${c.name}: the browser dropped a rule`);
    for (const [t, want] of Object.entries(c.wants)) {
      const got = frame.contentWindow.getComputedStyle(at).getPropertyValue(t).trim();
      if (got !== want) failed.push(`${c.name}: ${t} is ${got || 'unset'}, not ${want}`);
    }
    frame.remove();
  }
  document.body.textContent = `RESULT ${JSON.stringify({ cases: list.length, failed })} END`;
}

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-'));
try {
  const file = path.join(dir, 'pins.html');
  fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>(${run})(${JSON.stringify(cases).replace(/</g, '\\u003c')})</script>`);
  // CI's runner is itself throwaway and may not allow the browser's own sandbox
  const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${path.join(dir, 'profile')}`, '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', timeout: 90000 });
  const text = /RESULT (\{.*\}) END/s.exec((r.stdout ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))?.[1];
  if (!text) { console.error(`browser-pins: no result from ${browser} (exit ${r.status})\n${(r.stderr ?? '').slice(-1500)}`); process.exitCode = 1; }
  else {
    const { cases: n, failed } = JSON.parse(text);
    failed.forEach((f) => console.log(`FAIL ${f}`));
    console.log(`browser-pins (${spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim()}): ${n} cases, ${failed.length} failures`);
    process.exitCode = failed.length || n !== cases.length ? 1 : 0;
  }
} finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
