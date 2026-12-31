// SPDX-License-Identifier: MIT
// Receiver rule R7 for a compiled pack: which of its files a receiver must not use. The reference for receivers; the
// conformance suite's `sanitize` cases ask for the same list.
import { policy } from './spec.ts';
import { assetsOf } from './fit.ts';
import { cssProblems } from './check/css.ts';
import { svgProblems } from './check/svg.ts';

/**
 * Every SVG and extension style sheet of a compiled pack that fails the policy's rules, with the first reason.
 * @param read a file's bytes, by its path in the pack; the pack has passed R2, so each is there with the right hash
 */
export function declinedFiles(doc: any, read: (path: string) => Uint8Array, trust: 'untrusted' | 'trusted' | 'built-in'): { path: string; rule: string; message: string }[] {
  const assets = new Map(assetsOf(doc).map(({ asset }) => [asset.path as string, asset])), out: { path: string; rule: string; message: string }[] = [];
  const text = (path: string) => { try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(read(path)); } catch { return null; } };
  const fonts = (doc.fonts ?? []).map((f: any) => f.files?.web?.path).filter(Boolean);
  const sheets = new Set<string>((doc.extensions?.web ?? []).map((a: any) => a.path));
  for (const [path, asset] of assets) {
    const svg = asset.media === 'image/svg+xml', src = svg || sheets.has(path) ? text(path) : '';
    if (src === null) out.push({ path, rule: svg ? 'sanitize-svg' : 'sanitize-css', message: 'not UTF-8' });
    else if (svg) { const [message] = svgProblems(src); if (message) out.push({ path, rule: 'sanitize-svg', message }); } else if (sheets.has(path)) {
      const [problem] = cssProblems(src, path, policy.trustLevels[trust].css, (p) => assets.has(p), fonts);
      if (problem) out.push({ path, rule: problem.rule, message: problem.message });
    }
  }
  return out;
}
