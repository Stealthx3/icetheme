// SPDX-License-Identifier: MIT
// What the trial of CSS backgrounds saw on the screen, and whether it was right. No browser is needed here, so the tests reach all of it.

/** Where the pixels of an Xvfb screen lie in the file that `-fbdir` names (an XWD file). `at(x, y)` is a place in the file, and each pixel is blue, green, red and one byte more. */
export function screenOf(head) {
  const big = head.readUInt32BE(4) === 7, n = (i) => (big ? head.readUInt32BE(i * 4) : head.readUInt32LE(i * 4));
  if (n(1) !== 7) throw new Error('not an XWD file');
  const [width, height, order, bits, line] = [n(4), n(5), n(7), n(11), n(12)], from = n(0) + n(19) * 12;
  if (bits !== 32 || order !== 0) throw new Error(`a screen with ${bits} bits and byte order ${order} can't be read`);
  return { width, height, line, at: (x, y) => from + y * line + x * 4 };
}

// each picture has a colour of its own that stays apart from the others when it gets darker, as under a filter
const NAMES = { '100': 'moving', '001': 'moving', '010': 'still', '111': 'own', '101': 'ground', '011': 'before', '110': 'after', '000': 'black' };
/** Which of the trial's colours a pixel is. */
export const nameOf = (r, g, b) => { const top = Math.max(r, g, b); return top < 24 ? 'black' : NAMES[[r, g, b].map((c) => (c * 2 >= top ? 1 : 0)).join('')]; };

/** Two parts of one frame reach the screen a moment after each other. What is gone sooner than this (in ms) was never a frame: at 60 frames a second one stands for 16. */
export const TORN = 4;
/** With a longer time between two looks (in ms) a frame could have been missed. */
export const BLIND = 8;

/**
 * Judges one change of a picture. Beside the picture is a mark that changes in the same step, so a right frame has both or neither.
 * @param seen `rows`: for each line that was looked at, what it showed one after the other: `{ at, mark, colours }`; `looks`: the longest time between two looks near the change; `end`: when the looking ended
 * @param want what may be seen once the mark has changed
 * @returns `wrong`: each wrong picture with the time it stood; `blind`: whether a frame could have been missed; `never`: whether the right one didn't come
 */
export function judge({ rows, looks, end }, want) {
  const wrong = {}; let never = false;
  for (const runs of rows) {
    const after = runs.map((r, i) => ({ ...r, ms: (runs[i + 1]?.at ?? end) - r.at })).filter((r) => r.mark === 'after');
    if (!after.length || after.at(-1).colours.some((c) => c !== want)) never = true;
    // the same wrong thing may go on over several runs, as when the old picture goes on moving
    let since = null;
    const close = () => { if (since && since.ms >= TORN) wrong[since.what] = Math.max(wrong[since.what] ?? 0, since.ms); since = null; };
    for (const r of after) {
      const bad = r.colours.filter((c) => c !== want), what = !bad.length ? null : bad.includes('ground') || bad.includes('black') ? 'nothing' : bad.includes('moving') ? 'the old one' : 'something else';
      if (since && since.what !== what) close();
      if (what) { since ??= { what, ms: 0 }; since.ms += r.ms; }
    }
    close();
  }
  return { wrong, never, blind: looks > BLIND };
}

/** One line of the result: how many of the tries were right, and what the others showed. */
export function summed(tries) {
  const count = {}, longest = {}; let right = 0, blind = 0;
  for (const t of tries) {
    const kinds = Object.entries(t.wrong); if (t.never && !kinds.length) kinds.push(['not in the end', 0]);
    for (const [k, ms] of kinds) { count[k] = (count[k] ?? 0) + 1; longest[k] = Math.max(longest[k] ?? 0, Math.round(ms)); }
    if (!kinds.length) { if (t.blind) blind++; else right++; }
  }
  return { tries: tries.length, right, blind, wrong: Object.fromEntries(Object.keys(count).map((k) => [k, { times: count[k], longest: longest[k] }])) };
}
