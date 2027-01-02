// SPDX-License-Identifier: MIT
// A pack that stands behind an address. The app names the folder; the pack's own paths have passed the schema's rule by the
// time one is asked for, so none leads out of it, and no redirect is followed, so the server can't send the page elsewhere.
import { MissingFile, type PackSource } from './pack.ts';

/** Reads an answer up to `limit` bytes and no further. One that is longer comes back one byte over, which no check takes. */
async function read(response: Response, limit: number): Promise<Uint8Array> {
  const reader = response.body?.getReader();
  if (!reader) return new Uint8Array(0);
  const parts: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    parts.push(value); size += value.length;
    if (size > limit) { reader.cancel().catch(() => {}); break; }
  }
  const out = new Uint8Array(Math.min(size, limit + 1));
  let at = 0;
  for (const p of parts) { const some = p.subarray(0, out.length - at); out.set(some, at); at += some.length; }
  return out;
}

/** Whether the server said nothing of the file itself: it gave up waiting, had too many requests, or failed. */
const unanswered = (status: number) => status === 408 || status === 429 || status >= 500;
/**
 * @param folder the address of the pack's folder, as an absolute address
 * @param request what to fetch with; the page's own `fetch`, unless the app or a test has another
 */
export function httpSource(folder: string, request: typeof fetch = (...a) => fetch(...a)): PackSource {
  const base = new URL(folder.endsWith('/') ? folder : `${folder}/`);
  const get = async (path: string, limit: number, signal: AbortSignal) => {
    const url = new URL(path, base);
    if (!url.href.startsWith(base.href)) throw new MissingFile(path); // the schema's rule says so already
    const response = await request(url.href, { signal, redirect: 'manual', credentials: 'same-origin' });
    if (!response.ok) { response.body?.cancel().catch(() => {}); if (unanswered(response.status)) throw new Error(`${path}: the server answered ${response.status}`); throw new MissingFile(path); } // a redirect has the status 0
    return read(response, limit);
  };
  return { document: (limit, signal) => get('compiled.json', limit, signal), file: get };
}
