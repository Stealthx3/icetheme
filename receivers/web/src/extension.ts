// SPDX-License-Identifier: MIT
// A style sheet of the pack, as it goes to the page. Its addresses name files of the pack, which the page must not fetch a
// second time (R2), so each becomes the address of the bytes that were checked. Nothing else in the sheet changes.
import { cssRules, packPath } from '../../../src/check/css.ts';
import { cssText, walkCss } from '../../../src/check/css-read.ts';
import { cssString } from '../../../src/webplan.ts';

// What follows a `#` is the pack's own text, so the whole address is written as a CSS string and never joined as it is.
/** An address that never leads anywhere. */
const NOWHERE = 'about:invalid';

/**
 * @param text a sheet that `sortFiles()` found fine
 * @param addressOf the address of a file's checked bytes, or null for one that was declined
 */
export function withAddresses(text: string, path: string, mode: 'strict' | 'extended', addressOf: (path: string) => string | null): string {
  const s = cssText(text.replace(/^\ufeff/, '')), found: { at: number; end: number; to: string }[] = [];
  walkCss(s, {
    ...cssRules(mode),
    add: (message) => { throw new Error(`${path}: ${message}`); }, // the sheet passed these rules already
    address(value, at, _face, end) {
      const v = value.trim();
      if (/^data:/i.test(v)) return;
      const hash = v.indexOf('#'), file = packPath(path, hash < 0 ? v : v.slice(0, hash)), to = file === null ? null : addressOf(file);
      found.push({ at, end, to: to === null ? NOWHERE : to + (hash < 0 ? '' : v.slice(hash)) });
    },
  });
  let out = '', from = 0;
  for (const { at, end, to } of found) { out += s.slice(from, at) + (s[at] === '"' || s[at] === "'" ? cssString(to) : `url(${cssString(to)})`); from = end; }
  return out + s.slice(from);
}
