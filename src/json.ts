// SPDX-License-Identifier: MIT
// Strict JSON for compiled packs and pack sources. JSON.parse keeps the last of two members with the same
// name, while other parsers keep the first, so one document could mean two things to two readers. The
// canonical hash is taken over the parsed value, so such a document must be refused, not resolved. This
// reader also refuses lone surrogates and numbers too large for a double (RFC 8785 can't serialise either) and nesting past MAX_JSON_DEPTH.

export const MAX_JSON_DEPTH = 32;
/** Too deep to walk safely, or a value a canonical hash cannot hold (a lone surrogate, a number read as infinite). Iterative, so it cannot overflow. */
export function shapeProblem(root: unknown): string | null {
  const stack: [unknown, number][] = [[root, 0]];
  while (stack.length) {
    const [v, d] = stack.pop()!;
    if (typeof v === 'number' && !Number.isFinite(v)) return 'a number is too large for a double';
    if (typeof v === 'string') { if (!v.isWellFormed()) return 'a string holds a lone surrogate'; continue; }
    if (!v || typeof v !== 'object') continue;
    if (d > MAX_JSON_DEPTH) return `nested deeper than ${MAX_JSON_DEPTH} levels`;
    for (const [k, x] of Object.entries(v)) { if (!k.isWellFormed()) return 'a name holds a lone surrogate'; stack.push([x, d + 1]); }
  }
  return null;
}


export type StrictJson = { ok: true; value: unknown } | { ok: false; problem: string };

/** Duplicate member names (compared after unescaping), or null. Assumes `text` is valid JSON. */
function duplicateName(text: string): string | null {
  const stack: (Set<string> | null)[] = []; // a Set per open object, null per open array
  let expectName = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (c === '"') {
      let j = i + 1;
      while (text[j] !== '"') j += text[j] === '\\' ? 2 : 1;
      const top = stack[stack.length - 1];
      if (expectName && top) {
        const name = JSON.parse(text.slice(i, j + 1)) as string;
        if (top.has(name)) return name;
        top.add(name);
        expectName = false;
      }
      i = j;
    } else if (c === '{') { stack.push(new Set()); expectName = true; }
    else if (c === '[') { stack.push(null); expectName = false; }
    else if (c === '}' || c === ']') { stack.pop(); expectName = false; }
    else if (c === ',') expectName = stack[stack.length - 1] instanceof Set;
  }
  return null;
}

export function strictJson(text: string): StrictJson {
  let value: unknown;
  try { value = JSON.parse(text); } catch (e) { return { ok: false, problem: `not JSON: ${(e as Error).message}` }; }
  const shape = shapeProblem(value);
  if (shape) return { ok: false, problem: shape };
  const dup = duplicateName(text);
  if (dup !== null) return { ok: false, problem: `the name ${JSON.stringify(dup).slice(0, 80)} appears twice in one object` };
  return { ok: true, value };
}

/** Bytes to strict JSON: the bytes must be UTF-8 (no byte-order mark). */
export function strictJsonBytes(buf: Uint8Array): StrictJson {
  if (buf[0] === 0xef && buf[1] === 0xbb && buf[2] === 0xbf) return { ok: false, problem: 'starts with a byte-order mark' };
  let text: string;
  try { text = new TextDecoder('utf-8', { fatal: true }).decode(buf); } catch { return { ok: false, problem: 'not UTF-8' }; }
  return strictJson(text);
}

