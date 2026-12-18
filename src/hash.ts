// SPDX-License-Identifier: MIT
import { createHash } from 'node:crypto';
import { canonicalize } from './jcs.ts';

export const sha256 = (data: string | Uint8Array): string => `sha256:${createHash('sha256').update(data).digest('hex')}`;

/** The compiled pack's hash: SHA-256 over the RFC 8785 canonical JSON of the document with `hash` removed. */
export function packHash(doc: Record<string, unknown>): string {
  const { hash: _omit, ...rest } = doc;
  return sha256(canonicalize(rest));
}
