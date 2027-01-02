// SPDX-License-Identifier: MIT
// Looks at the screen without stopping, in a thread of its own. Xvfb keeps its screen in a file, and a few lines of it are read some thousand times a second. So no frame is asked
// for, and the browser doesn't know that it's watched.
import fs from 'node:fs';
import { parentPort, receiveMessageOnPort, workerData } from 'node:worker_threads';
import { nameOf, screenOf } from './judge.mjs';

const fd = fs.openSync(workerData.file, 'r'), head = Buffer.alloc(160); fs.readSync(fd, head, 0, 160, 0);
const screen = screenOf(head), sleep = new Int32Array(new SharedArrayBuffer(4)), now = () => performance.now();
let places = null, seen = null;

/** Finds the stage by its colour: the box around all of its pixels. */
function find([r, g, b]) {
  const line = Buffer.alloc(screen.width * 4), box = [Infinity, Infinity, -1, -1];
  for (let y = 0; y < screen.height; y++) {
    fs.readSync(fd, line, 0, line.length, screen.at(0, y));
    for (let x = 0; x < screen.width; x++) if (line[x * 4 + 2] === r && line[x * 4 + 1] === g && line[x * 4] === b) { box[0] = Math.min(box[0], x); box[1] = Math.min(box[1], y); box[2] = Math.max(box[2], x); box[3] = y; }
  }
  return box[2] < 0 ? null : { x: box[0], y: box[1], width: box[2] - box[0] + 1, height: box[3] - box[1] + 1 };
}
function look() {
  const at = now();
  places.forEach(({ buffer, y, from, mark, points }, i) => {
    fs.readSync(fd, buffer, 0, buffer.length, screen.at(from, y));
    const name = (x) => { const o = (x - from) * 4; return nameOf(buffer[o + 2], buffer[o + 1], buffer[o]); };
    const m = name(mark), colours = [...new Set(points.map(name))].sort(), runs = seen.rows[i], was = runs.at(-1);
    if (was?.mark !== m || was.colours.join() !== colours.join()) runs.push({ at, mark: m, colours });
  });
  if (seen.looked) seen.gaps.push([seen.looked, at - seen.looked]);
  if (seen.gaps.length > 40000) seen.gaps.splice(0, 20000);
  seen.looked = at;
}
const does = {
  find: ({ colour }) => find(colour),
  from: ({ lines }) => { places = lines.map(({ y, mark, points }) => { const from = Math.min(mark, ...points); return { y, mark, points, from, buffer: Buffer.alloc((Math.max(mark, ...points) - from + 1) * 4) }; }); seen = { rows: lines.map(() => []), gaps: [], looked: 0 }; look(); return null; },
  to: () => {
    const { rows, gaps } = seen, end = now(), first = Math.min(...rows.map((r) => r.find((x) => x.mark === 'after')?.at ?? end)); seen = null;
    return { rows, end, count: gaps.length, looks: Math.max(0, ...gaps.filter(([at, ms]) => at + ms > first - 20 && at < first + 200).map(([, ms]) => ms)) };
  },
};
for (;;) {
  const m = receiveMessageOnPort(parentPort)?.message;
  if (m) { if (m.does === 'end') break; let said; try { said = { ok: does[m.does](m) }; } catch (e) { said = { error: String(e?.stack ?? e) }; } parentPort.postMessage({ id: m.id, ...said }); }
  if (seen) look();
  Atomics.wait(sleep, 0, 0, seen ? 0.2 : 2);
}
parentPort.close();
