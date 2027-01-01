// SPDX-License-Identifier: MIT
// Strict JSON and its canonical form, written for the receiver and not taken from the compiler (receiver standard R2):
// two readers that agree show more than one that is used twice. One pass over the text, so nothing is parsed by one set
// of rules and checked by another.

export class JsonError extends Error {}

/** How many objects and arrays may stand inside the document's own one. */
const MAX_DEPTH = 32;
const NUMBER = /-?(?:0|[1-9][0-9]*)(?:\.[0-9]+)?(?:[eE][+-]?[0-9]+)?/y;
const PLAIN = /[^"\\\u0000-\u001f]+/y;
const SPACE = /[ \t\n\r]*/y;
const ESCAPES: Record<string, string> = { '"': '"', '\\': '\\', '/': '/', b: '\b', f: '\f', n: '\n', r: '\r', t: '\t' };

/** Objects come without a prototype, so a member named `__proto__` or `constructor` is a member like any other. */
export function parseJson(text: string): unknown {
  let at = 0;
  const fail = (why: string): never => { throw new JsonError(`${why} at character ${at}`); };
  const space = () => { SPACE.lastIndex = at; SPACE.test(text); at = SPACE.lastIndex; };
  const word = (w: string, value: unknown) => { if (!text.startsWith(w, at)) fail('not JSON'); at += w.length; return value; };
  const string = (): string => {
    let out = '';
    at++;
    for (;;) {
      PLAIN.lastIndex = at;
      const run = PLAIN.exec(text)?.[0];
      if (run) { out += run; at += run.length; }
      const c = text[at];
      if (c === '"') { at++; break; }
      if (c !== '\\') fail(c === undefined ? 'a string that never ends' : 'a control character in a string');
      const e = text[at + 1];
      if (e === 'u') {
        const hex = text.slice(at + 2, at + 6);
        if (!/^[0-9a-fA-F]{4}$/.test(hex)) fail('a broken \\u escape');
        out += String.fromCharCode(parseInt(hex, 16)); at += 6;
      } else { if (e === undefined || !Object.hasOwn(ESCAPES, e)) fail('an unknown escape'); out += ESCAPES[e]; at += 2; }
    }
    if (!out.isWellFormed()) fail('a lone surrogate in a string');
    return out;
  };
  const value = (depth: number): unknown => {
    space();
    const c = text[at];
    if (c === '"') return string();
    if (c === '{' || c === '[') {
      if (depth > MAX_DEPTH) fail(`nested deeper than ${MAX_DEPTH} levels`);
      at++; space();
      return c === '[' ? array(depth) : object(depth);
    }
    if (c === 't') return word('true', true);
    if (c === 'f') return word('false', false);
    if (c === 'n') return word('null', null);
    NUMBER.lastIndex = at;
    const n = NUMBER.exec(text)?.[0];
    if (!n) return fail('not JSON');
    const number = Number(n);
    if (!Number.isFinite(number)) fail('a number too large for a double');
    at += n.length;
    return number;
  };
  const array = (depth: number): unknown[] => {
    const out: unknown[] = [];
    if (text[at] === ']') { at++; return out; }
    for (;;) {
      out.push(value(depth + 1)); space();
      if (text[at] === ']') { at++; return out; }
      if (text[at] !== ',') fail('not JSON');
      at++;
    }
  };
  const object = (depth: number): Record<string, unknown> => {
    const out: Record<string, unknown> = Object.create(null);
    if (text[at] === '}') { at++; return out; }
    for (;;) {
      space();
      if (text[at] !== '"') fail('not JSON');
      const name = string();
      if (Object.hasOwn(out, name)) fail(`the name ${JSON.stringify(name.slice(0, 80))} twice in one object`);
      space();
      if (text[at] !== ':') fail('not JSON');
      at++;
      out[name] = value(depth + 1); space();
      if (text[at] === '}') { at++; return out; }
      if (text[at] !== ',') fail('not JSON');
      at++;
    }
  };
  const out = value(0);
  space();
  if (at < text.length) fail('something after the end');
  return out;
}

/** The same from bytes, which must be UTF-8 without a byte-order mark. */
export function parseJsonBytes(bytes: Uint8Array): unknown {
  if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) throw new JsonError('a byte-order mark before the document');
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { throw new JsonError('not UTF-8'); }
  return parseJson(text);
}

/** RFC 8785 for a value that `parseJson` read: members by their names' UTF-16 units, numbers and strings as ECMAScript writes them. */
export function canonicalJson(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  if (value !== null && typeof value === 'object') return `{${Object.keys(value).sort().map((k) => `${JSON.stringify(k)}:${canonicalJson((value as Record<string, unknown>)[k])}`).join(',')}}`;
  return JSON.stringify(value);
}
