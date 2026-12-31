// SPDX-License-Identifier: MIT
// Receiver rule R7 for a compiled pack: which of its files a receiver must not use. The reference for receivers; the
// conformance suite's `sanitize` cases ask for the same list.
import { capabilitiesOf, policy } from './spec.ts';
import { MEDIA } from './compile.ts';
import { assetsOf } from './fit.ts';
import { cssProblems } from './check/css.ts';
import { movesIn, pictureProblem, svgProblems, utf8Text } from './check/svg.ts';

/**
 * Every SVG and extension style sheet of a compiled pack that fails the policy's rules, and every other picture that moves
 * or isn't what its `media` says, with the first reason. Without the trust for `web-css` no style sheet is used, or read. An asset without `media` is what its name says.
 * @param read a file's bytes, by its path in the pack; the pack has passed R2, so each is there with the right hash
 */
export function declinedFiles(doc: any, read: (path: string) => Uint8Array, trust: 'untrusted' | 'trusted' | 'built-in'): { path: string; rule: string; message: string }[] {
  const assets = new Map(assetsOf(doc).map(({ asset }) => [asset.path as string, asset])), out: { path: string; rule: string; message: string }[] = [];
  const fonts = (doc.fonts ?? []).map((f: any) => f.files?.web?.path).filter(Boolean);
  const moves = movesIn((p) => utf8Text(read(p)) ?? '');
  const sheets = new Set<string>((doc.extensions?.web ?? []).map((a: any) => a.path));
  const styled = capabilitiesOf(trust).has('web-css');
  for (const [path, asset] of assets) {
    if (sheets.has(path) && !styled) { out.push({ path, rule: 'trust', message: `web-css needs a more trusted pack than ${trust}` }); continue; }
    const media: string = asset.media ?? MEDIA[path.slice(path.lastIndexOf('.') + 1)] ?? '', svg = media === 'image/svg+xml', src = svg || sheets.has(path) ? utf8Text(read(path)) : '';
    const picture = !svg && media.startsWith('image/') ? pictureProblem(media, read(path)) : null;
    if (picture) { out.push({ path, rule: 'schema', message: picture }); continue; }
    if (src === null) out.push({ path, rule: svg ? 'sanitize-svg' : 'sanitize-css', message: 'not UTF-8' });
    else if (svg) { const [message] = svgProblems(src); if (message) out.push({ path, rule: 'sanitize-svg', message }); } else if (sheets.has(path)) {
      const [problem] = cssProblems(src, path, policy.trustLevels[trust].css, (p) => assets.has(p), fonts, moves);
      if (problem) out.push({ path, rule: problem.rule, message: problem.message });
    }
  }
  return out;
}
