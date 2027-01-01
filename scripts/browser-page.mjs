// SPDX-License-Identifier: MIT
// Runs a function in a page of a real browser and gives back what it returns. The page is one local file with no
// network, in a throwaway browser profile. Chrome or Chromium: $CHROME, or google-chrome or chromium on the PATH.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';

/** @param name what the messages call this check @param run runs in the page, with `data`, and returns `{cases, failed}` */
export function checkInBrowser(name, run, data) {
  const browser = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
  if (!browser) { console.error(`${name}: no Chrome or Chromium found; set CHROME`); process.exit(2); }
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-browser-'));
  try {
    const file = path.join(dir, 'page.html');
    fs.writeFileSync(file, `<!doctype html><meta charset="utf-8"><body><script>{ const result = (${run})(${JSON.stringify(data).replace(/</g, '\\u003c')}); document.body.textContent = \`RESULT \${JSON.stringify(result)} END\`; }</script>`);
    // CI's runner is itself throwaway and may not allow the browser's own sandbox
    const r = spawnSync(browser, ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${path.join(dir, 'profile')}`, '--dump-dom', pathToFileURL(file).href], { encoding: 'utf8', timeout: 90000 });
    const text = /RESULT (\{.*\}) END/s.exec((r.stdout ?? '').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&'))?.[1];
    if (!text) { console.error(`${name}: no result from ${browser} (exit ${r.status})\n${(r.stderr ?? '').slice(-1500)}`); process.exitCode = 1; return; }
    const { cases, failed } = JSON.parse(text);
    failed.forEach((f) => console.log(`FAIL ${f}`));
    console.log(`${name} (${spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim()}): ${cases} cases, ${failed.length} failures`);
    process.exitCode = failed.length || cases !== data.length ? 1 : 0;
  } finally { fs.rmSync(dir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 }); }
}
