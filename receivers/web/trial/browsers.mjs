// SPDX-License-Identifier: MIT
// Finds Chrome and Firefox on this machine and starts one without a window, with a profile of its own.
import fs from 'node:fs';
import path from 'node:path';
import { spawn, spawnSync } from 'node:child_process';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });
const first = (list) => list.filter(Boolean).find((b) => spawnSync(b, ['--version']).status === 0);
export const browsers = () => ({ chrome: first([process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser']), firefox: first([process.env.FIREFOX, 'firefox']) });

/** @param profile an empty folder that exists */
export function launch(browser, name, profile, page) {
  let text = '';
  if (name === 'firefox') fs.writeFileSync(path.join(profile, 'user.js'), ['"browser.shell.checkDefaultBrowser", false', '"datareporting.policy.dataSubmissionEnabled", false', '"toolkit.telemetry.reportingpolicy.firstRun", false', '"browser.aboutwelcome.enabled", false', '"app.normandy.enabled", false', '"app.update.enabled", false', '"privacy.reduceTimerPrecision", false', '"dom.disable_open_during_load", false'].map((p) => `user_pref(${p});\n`).join(''));
  const args = name === 'firefox' ? ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port=0', '--width', '1600', '--height', '1000', page]
    : ['--headless=new', '--disable-gpu', '--no-first-run', '--disable-background-networking', '--disable-popup-blocking', '--remote-debugging-port=0', '--remote-allow-origins=*', '--window-size=1600,1000', '--force-device-scale-factor=1', ...(process.env.CI ? ['--no-sandbox'] : []), `--user-data-dir=${profile}`, page];
  const child = spawn(browser, args, { stdio: ['ignore', 'pipe', 'pipe'], detached: true }); for (const s of [child.stdout, child.stderr]) s.on('data', (d) => { text += d; });
  const gone = new Promise((done) => { child.once('exit', done); }), end = (signal) => { try { process.kill(-child.pid, signal); } catch { /* gone already */ } };
  return {
    pid: child.pid, version: spawnSync(browser, ['--version'], { encoding: 'utf8' }).stdout.trim(), said: () => text,
    async close() { end('SIGTERM'); if (!(await Promise.race([gone.then(() => true), wait(5000).then(() => false)]))) end('SIGKILL'); },
  };
}
