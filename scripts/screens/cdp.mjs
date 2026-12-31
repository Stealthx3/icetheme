// SPDX-License-Identifier: MIT
// A small DevTools client over Node's own WebSocket: one connection, optional sessions, promises for replies.
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export class Cdp {
  static async open(url) {
    const c = new Cdp(); c.ws = new WebSocket(url); c.next = 1; c.waiting = new Map(); c.listeners = [];
    await new Promise((ok, no) => { c.ws.onopen = ok; c.ws.onerror = () => no(new Error('DevTools refused the connection')); });
    c.ws.onclose = () => { for (const w of c.waiting.values()) w.no(new Error('DevTools closed the connection')); c.waiting.clear(); };
    c.ws.onmessage = (m) => {
      const d = JSON.parse(m.data), w = c.waiting.get(d.id);
      if (!w) { for (const l of c.listeners) l(d); return; }
      c.waiting.delete(d.id);
      if (d.error) w.no(new Error(`${w.method}: ${d.error.message}`)); else w.ok(d.result);
    };
    return c;
  }
  send(method, params = {}, sessionId) {
    const id = this.next++;
    return new Promise((ok, no) => { this.waiting.set(id, { ok, no, method }); this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) })); });
  }
  close() { this.ws.close(); }
}

/** One page: the calls the comparison needs. */
export class Page {
  constructor(cdp, session) { this.cdp = cdp; this.session = session; }
  send(method, params) { return this.cdp.send(method, params, this.session); }
  async eval(expression) {
    const r = await this.send('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`in the page: ${(r.exceptionDetails.exception?.description ?? r.exceptionDetails.text).split('\n')[0]}`);
    return r.result.value;
  }
  async until(expression, what, ms = 45000) {
    for (const end = Date.now() + ms; ;) {
      try { if (await this.eval(`!!(${expression})`)) return; } catch (e) { if (/closed the connection/.test(e.message)) throw e; } // a page that is just loading
      if (Date.now() > end) throw new Error(`timed out waiting for ${what}`);
      await sleep(200);
    }
  }
  async picture() { return Buffer.from((await this.send('Page.captureScreenshot', { format: 'png' })).data, 'base64'); }
}
export const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

/** The browser behind a DevTools port, as "Chrome/140.0.1.2", and Qt WebEngine's version where it is one. */
export async function browserVersion(port) {
  const v = await (await fetch(`http://127.0.0.1:${port}/json/version`)).json(), qt = /QtWebEngine\/[\d.]+/.exec(v['User-Agent'] ?? '');
  return [v.Browser, qt?.[0]].filter(Boolean).join(', ');
}

/** A Chrome or Chromium of our own in a throwaway profile. */
export async function launchBrowser() {
  const names = [process.env.CHROME, 'google-chrome', 'google-chrome-stable', 'chromium', 'chromium-browser'].filter(Boolean);
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-screens-'));
  const flags = ['--headless=new', '--remote-debugging-port=0', `--user-data-dir=${dir}`, '--no-first-run', '--disable-gpu', '--hide-scrollbars', '--force-color-profile=srgb', '--font-render-hinting=none', '--disable-lcd-text', 'about:blank'];
  for (const name of names) {
    const child = spawn(name, flags, { stdio: ['ignore', 'ignore', 'pipe'] });
    const url = await new Promise((ok) => { let s = ''; child.on('error', () => ok(null)); child.on('exit', () => ok(null)); child.stderr.on('data', (d) => { s += d; const m = /DevTools listening on (ws:\S+)/.exec(s); if (m) ok(m[1]); }); });
    if (!url) continue;
    const close = async () => { const gone = new Promise((r) => child.once('exit', r)); try { const c = await Cdp.open(url); c.send('Browser.close').catch(() => {}); } catch { child.kill(); } await gone;
      for (let i = 0; i < 20; i++) { try { return fs.rmSync(dir, { recursive: true, force: true }); } catch { await sleep(250); } } }; // its helpers may still be writing
    return { url, port: Number(new URL(url).port), close };
  }
  fs.rmSync(dir, { recursive: true, force: true });
  throw new Error('no Chrome or Chromium found; set CHROME');
}
