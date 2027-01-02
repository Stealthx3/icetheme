// SPDX-License-Identifier: MIT
// What a page can't do for itself: real presses and keys, and a look at what is drawn. Over the browser's own debugging line.
import fs from 'node:fs';
import path from 'node:path';
import { readPng } from '../../../scripts/screens/png.mjs';

const wait = (ms) => new Promise((done) => { setTimeout(done, ms); });

/** Sends commands over a browser's own debugging line, and waits for the answers. */
async function line(url) {
  const ws = new WebSocket(url), waits = new Map(); let n = 0;
  ws.onmessage = ({ data }) => { const m = JSON.parse(data), w = waits.get(m.id); if (!w) return; waits.delete(m.id); if (m.error) w.no(new Error(JSON.stringify(m.error) + (m.message ?? ''))); else w.ok(m.result); };
  await new Promise((ok, no) => { ws.onopen = ok; ws.onerror = () => no(new Error(`no line to ${url}`)); });
  return { send: (method, params = {}) => new Promise((ok, no) => { waits.set(++n, { ok, no }); ws.send(JSON.stringify({ id: n, method, params })); }), close: () => ws.close() };
}
/** What is drawn there: most of the colours around a point, as the control has a ground and a label. */
function colour(shot, [x, y]) { const { width, height, data } = readPng(Buffer.from(shot, 'base64')); if (x >= width || y >= height) return `outside ${width} x ${height}`; const seen = {}; for (let i = -12; i <= 12; i += 3) for (let j = -9; j <= 9; j += 3) { const p = ((y + j) * width + x + i) * 4, c = [...data.subarray(p, p + 3)].join(); seen[c] = (seen[c] ?? 0) + 1; } return Object.entries(seen).sort((a, b) => b[1] - a[1])[0][0]; }
/** Where Chrome's debugging line listens. */
async function chromePort(profile) {
  const file = path.join(profile, 'DevToolsActivePort');
  for (let i = 0; i < 100 && !fs.existsSync(file); i++) await wait(100);
  return fs.readFileSync(file, 'utf8').split('\n')[0];
}
/** The same for Firefox, which says it in its output. */
async function firefoxLine(said) {
  let at; for (let i = 0; i < 200 && !(at = /ws:\/\/[\w.:[\]]+/.exec(said())?.[0]); i++) await wait(100);
  if (!at) throw new Error(`no debugging line: ${said().slice(-500)}`);
  const l = await line(`${at}/session`); await l.send('session.new', { capabilities: {} }); return l;
}
/** Opens a tab that no page has opened, as a person does, and closes it again. */
export async function tabsOf(name, profile, said) {
  if (name === 'firefox') { const l = await firefoxLine(said); return { open: async (url) => { const { context } = await l.send('browsingContext.create', { type: 'tab', background: true }); await l.send('browsingContext.navigate', { context, url, wait: 'none' }); return context; }, close: (context) => l.send('browsingContext.close', { context }), end: l.close }; }
  const { webSocketDebuggerUrl } = await (await fetch(`http://127.0.0.1:${await chromePort(profile)}/json/version`)).json(), l = await line(webSocketDebuggerUrl);
  return { open: async (url) => (await l.send('Target.createTarget', { url, background: true })).targetId, close: (targetId) => l.send('Target.closeTarget', { targetId }), end: l.close };
}
/** Real presses and keys, which a page can't make for itself. */
async function chromeInput(profile) {
  const port = await chromePort(profile), page = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((t) => t.type === 'page'), l = await line(page.webSocketDebuggerUrl);
  return { close: l.close, async act({ x, y, key, colour: at, colours }) {
    if (at) return colour((await l.send('Page.captureScreenshot', { format: 'png' })).data, at);
    if (colours) { const { data } = await l.send('Page.captureScreenshot', { format: 'png' }); return colours.map((c) => colour(data, c)).join(' '); }
    if (key) { const k = { key, code: key, windowsVirtualKeyCode: key === 'Enter' ? 13 : 27 }; await l.send('Input.dispatchKeyEvent', { type: 'keyDown', ...k, ...(key === 'Enter' ? { text: '\r' } : {}) }); await l.send('Input.dispatchKeyEvent', { type: 'keyUp', ...k }); return; }
    for (const type of ['mouseMoved', 'mousePressed', 'mouseReleased']) await l.send('Input.dispatchMouseEvent', { type, x, y, button: type === 'mouseMoved' ? 'none' : 'left', clickCount: type === 'mouseMoved' ? 0 : 1 });
  } };
}
async function firefoxInput(said) {
  const l = await firefoxLine(said);
  const { contexts } = await l.send('browsingContext.getTree'), context = contexts.find((c) => c.url.startsWith('http://127.0.0.1'))?.context;
  return { close: l.close, async act({ x, y, key, colour: at, colours }) {
    if (at) return colour((await l.send('browsingContext.captureScreenshot', { context })).data, at);
    if (colours) { const { data } = await l.send('browsingContext.captureScreenshot', { context }); return colours.map((c) => colour(data, c)).join(' '); }
    const value = { Enter: '\uE007', Escape: '\uE00C' }[key];
    await l.send('input.performActions', { context, actions: [key ? { type: 'key', id: 'k', actions: [{ type: 'keyDown', value }, { type: 'keyUp', value }] } : { type: 'pointer', id: 'm', actions: [{ type: 'pointerMove', x, y }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] });
  } };
}

/** `act({ x, y })` presses, `act({ key })` too, and `act({ colour: [x, y] })` says what is drawn there; for more than one point, `act({ colours: [[x, y], …] })` takes them from one picture. */
export const inputOf = (name, profile, said) => (name === 'chrome' ? chromeInput(profile) : firefoxInput(said));
