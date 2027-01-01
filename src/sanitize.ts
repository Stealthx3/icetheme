// SPDX-License-Identifier: MIT
// Receiver rule R7 for a compiled pack: which of its files a receiver must not use, and which only after the app has
// passed on a person's yes. The reference for receivers; the conformance suite's `sanitize` cases ask for the same lists.
import { policy, type Trust } from './spec.ts';
import { MEDIA } from './compile.ts';
import { assetsOf } from './fit.ts';
import { longToken } from './motion.ts';
import { sortCss } from './check/css.ts';
import type { MotionReason } from './check/css-motion.ts';
import { movesIn, pictureProblem, svgProblems, utf8Text } from './check/svg.ts';

/** What a file can need a yes for (policy `consent`). */
export type Need = 'style-sheet' | 'motion';
export const NEEDS: Need[] = ['style-sheet', 'motion'];
export type Reason = 'untrusted' | MotionReason;
/** An entry of the fit report's `consent`. */
export interface ConsentNeed { for: Need; files: string[]; reasons: Reason[] }
/** A person's answers for one pack, as the app passes them in. Only `true` is a yes. */
export interface Consent { pack: string; 'style-sheet'?: boolean; motion?: boolean }

export interface SortedFiles {
  /** Every file that was checked: SVGs, other pictures, extension style sheets. */
  checked: string[];
  /** Refused, whatever anyone answers, with the first reason. */
  declined: { path: string; rule: string; message: string }[];
  /** What a file needs before it may be used. */
  needs: Map<string, Map<Need, Set<Reason>>>;
}

/**
 * Sorts the SVGs, other pictures and extension style sheets of a compiled pack. An asset without `media` is what its name says.
 * @param read a file's bytes, by its path in the pack; the pack has passed R2, so each is there with the right hash
 * @param only the files to sort, where not all are wanted
 */
export function sortFiles(doc: any, read: (path: string) => Uint8Array, trust: Trust, only: (path: string) => boolean = () => true): SortedFiles {
  const assets = new Map(assetsOf(doc).map(({ asset }) => [asset.path as string, asset])), out: SortedFiles = { checked: [], declined: [], needs: new Map() };
  const fonts = (doc.fonts ?? []).map((f: any) => f.files?.web?.path).filter(Boolean);
  const moves = movesIn((p) => utf8Text(read(p)) ?? '');
  const long = longToken([doc.variants, ...Object.values<any>(doc.overlays ?? {})].flatMap((v) => Object.values<any>(v ?? {})).map((tokens) => Object.entries<any>(tokens)));
  const sheets = new Set<string>((doc.extensions?.web ?? []).map((a: any) => a.path));
  const asks = (path: string, need: Need, reason: Reason) => {
    const of = out.needs.get(path) ?? new Map<Need, Set<Reason>>();
    out.needs.set(path, of.set(need, (of.get(need) ?? new Set()).add(reason)));
  };
  for (const [path, asset] of assets) if (only(path)) {
    const media: string = asset.media ?? MEDIA[path.slice(path.lastIndexOf('.') + 1)] ?? '', svg = media === 'image/svg+xml', sheet = !svg && sheets.has(path);
    const no = (rule: string, message: string) => { out.declined.push({ path, rule, message }); };
    if (!svg && !sheet && !media.startsWith('image/')) continue;
    out.checked.push(path);
    if (!svg && media.startsWith('image/')) { const problem = pictureProblem(media, read(path)); if (problem) { no('schema', problem); continue; } if (!sheet) continue; }
    const src = utf8Text(read(path));
    if (src === null) { no(svg ? 'sanitize-svg' : 'sanitize-css', 'not UTF-8'); continue; }
    if (svg) { const [message] = svgProblems(src); if (message) no('sanitize-svg', message); continue; }
    const { problems: [problem], motion } = sortCss(src, path, policy.trustLevels[trust].css, (p) => assets.has(p), fonts, moves, long);
    if (problem) { no(problem.rule, problem.message); continue; }
    if (policy.consent['style-sheet'].trust.includes(trust)) asks(path, 'style-sheet', 'untrusted');
    for (const { reason } of motion) asks(path, 'motion', reason);
  }
  return out;
}

/** The files a receiver must not use at all. One that only waits for a yes isn't among them: it may be served, but not loaded for a person who hasn't said yes. */
export const declinedFiles = (doc: any, read: (path: string) => Uint8Array, trust: Trust) => sortFiles(doc, read, trust).declined;

/** What the fit report says about the files that need a yes: the same whatever anyone has answered. */
export function consentNeeds({ needs }: Pick<SortedFiles, 'needs'>): ConsentNeed[] {
  return NEEDS.flatMap((need) => {
    const of = [...needs].filter(([, n]) => n.has(need)), reasons = new Set(of.flatMap(([, n]) => [...n.get(need)!]));
    return of.length ? [{ for: need, files: of.map(([path]) => path), reasons: (policy.consent[need].reasons as Reason[]).filter((r) => reasons.has(r)) }] : [];
  });
}

/**
 * The checked files that may be drawn for one person: none that is refused, and one that needs something only with a yes
 * to all of it, for this pack's hash. Reduced motion wins over a yes to `motion`.
 */
export function usedFiles({ checked, declined, needs }: SortedFiles, hash: string, consent?: Consent | null, reducedMotion = false): string[] {
  const no = new Set(declined.map((d) => d.path)), yes = (need: Need) => consent?.pack === hash && consent[need] === true && !(need === 'motion' && reducedMotion);
  return checked.filter((path) => !no.has(path) && [...needs.get(path)?.keys() ?? []].every(yes));
}
