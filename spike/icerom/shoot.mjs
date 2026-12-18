// SPDX-License-Identifier: MIT
// Phase 3 spike: apply the compiled Glacier pack to IceRom's web UI (romm-themeable's patched front end,
// served by its own themeable/dev/preview.mjs with nginx) through the spike web receiver, and screenshot.
// For each scheme (RomM's own settings.theme): stock look with ?romm-theme=none, then the receiver injected as
// a page script and IceReceiver.applyCompiled(compiled, {profile}); computed --r-* values are read back.
// With a creds file (the lab's servers/creds.json and a server name), it also signs in through RomM's API and
// shoots the home and one platform's library: the generated password never leaves the guest or the page.
// Usage (in the web guest): node shoot.mjs <romm-checkout> <base-url> <compiled.json> <profile.json> <iife.js> <out-dir> [creds.json server]
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const [repo, base, compiledPath, profilePath, iifePath, out, credsPath, server] = process.argv.slice(2);
const cred = credsPath ? JSON.parse(fs.readFileSync(credsPath, 'utf8'))[server] : null;
const { chromium } = await import(pathToFileURL(path.join(repo, 'frontend/node_modules/playwright/index.mjs')).href);
fs.mkdirSync(out, { recursive: true });
const compiled = JSON.parse(fs.readFileSync(compiledPath, 'utf8'));
const profile = JSON.parse(fs.readFileSync(profilePath, 'utf8'));
const iife = fs.readFileSync(iifePath, 'utf8');
const READ = ['--r-color-bg', '--r-color-canvas-bg-deep', '--r-color-surface', '--r-color-fg', '--r-color-brand-primary', '--r-color-focus', '--r-radius-card', '--r-font-family-sans', '--ice-color-accent'];
const browser = await chromium.launch(process.env.CHROMIUM_PATH ? { executablePath: process.env.CHROMIUM_PATH } : {});
const report = {};
for (const scheme of ['dark', 'light']) {
  const ctx = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  await ctx.addInitScript((mode) => localStorage.setItem('settings.theme', mode), scheme);
  const page = await ctx.newPage();
  const errors = [];
  page.on('pageerror', (e) => errors.push(String(e)));
  await page.goto(`${base}/login?romm-theme=none`, { waitUntil: 'networkidle' });
  await page.waitForTimeout(800);
  const read = () => page.evaluate((names) => {
    const cs = getComputedStyle(document.documentElement);
    const v = Object.fromEntries(names.map((n) => [n, cs.getPropertyValue(n).trim()]));
    v.htmlClass = document.documentElement.className;
    v.bodyBackground = getComputedStyle(document.body).backgroundColor;
    return v;
  }, READ);
  const screens = [['login', null]];
  if (cred) {
    const auth = 'Basic ' + Buffer.from(`${cred.user}:${cred.password}`).toString('base64');
    const r = await ctx.request.post(`${base}/api/login`, { headers: { Authorization: auth } });
    if (!r.ok()) throw new Error(`sign-in failed: ${r.status()}`);
    const platforms = await (await ctx.request.get(`${base}/api/platforms`)).json();
    screens.push(['home', '/'], ['platform', `/platform/${platforms[0].id}`]);
  }
  report[scheme] = {};
  for (const [name, route] of screens) {
    if (route) { await page.goto(`${base}${route}?romm-theme=none`, { waitUntil: 'networkidle' }); await page.waitForTimeout(1500); }
    const before = await read();
    await page.screenshot({ path: path.join(out, `${name}-${scheme}-stock.png`) });
    await page.addScriptTag({ content: iife });
    const apply = await page.evaluate(async ([doc, prof]) => window.IceReceiver.applyCompiled(doc, { profile: prof }), [compiled, profile]);
    await page.waitForTimeout(500);
    const after = await read();
    await page.screenshot({ path: path.join(out, `${name}-${scheme}-glacier.png`) });
    report[scheme][name] = { apply, before, after };
    console.log(scheme, name, JSON.stringify({ ok: apply.ok, ms: Math.round(apply.ms * 10) / 10, problems: apply.problems, bg: after['--r-color-bg'], accent: after['--r-color-brand-primary'], errors: errors.length }));
  }
  report[scheme].pageErrors = errors;
  await ctx.close();
}
await browser.close();
fs.writeFileSync(path.join(out, 'report.json'), JSON.stringify(report, null, 1));
