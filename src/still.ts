// SPDX-License-Identifier: MIT
// Receiver rule R7 for a picture that may not move: the drawing as if its `<animate>`, `<animateTransform>` and `<set>`
// elements and its `@keyframes` weren't there, and which picture stands in a slot then. The fit report and the receivers
// choose alike.
import { policy, vocabulary } from './data.ts';
import { cssText, cssTokens } from './check/css-read.ts';
import { movesByItself, svgProblems } from './check/svg.ts';
import { SMIL } from './check/svg-limits.ts';
import { readXml, xmlText, type XmlElement } from './check/xml.ts';

/** From an `@keyframes` to the end of its block, in the sheet's text. */
function keyframes(css: string): [from: number, to: number][] {
  const tokens = cssTokens(css), out: [number, number][] = [];
  for (let k = 0; k < tokens.length; k++) if (tokens[k].type === 'at' && /keyframes$/i.test(tokens[k].value)) {
    const from = tokens[k].at;
    let depth = 0;
    for (; k < tokens.length; k++) if (tokens[k].type === 'delim') {
      const v = tokens[k].value;
      if (v === '{') depth++; else if ((v === '}' && --depth === 0) || (v === ';' && !depth)) break;
    }
    out.push([from, tokens[Math.min(k, tokens.length - 1)].end]);
  }
  return out;
}

/** The pieces of the drawing's text that make it move, in order. */
function moving(all: XmlElement[]): [from: number, to: number][] {
  const out: [number, number][] = [];
  for (const el of all) {
    if (SMIL.test(el.name)) out.push([el.at, el.end]);
    // character by character, so that a comment or the marks of a CDATA section in between stay as they are
    else if (el.name === 'style') for (const [from, to] of keyframes(el.text)) for (let i = from; i < to; i++) out.push([el.places![i][0], el.places![i][1]]);
  }
  return out;
}

/**
 * A drawing that passed the SVG rules, without what makes it move; everything else stays as it was written. `null` when
 * what is left doesn't pass the same rules, or still moves: then it can't be shown still.
 */
export function stillDrawing(src: string): string | null {
  const s = xmlText(src), all = readXml(src, ['style'], policy.svg.maxDepth, true);
  if (all.some((el) => el.name === 'style' && cssText(el.text) !== el.text)) return null; // its places would be others
  let out = '', from = 0;
  for (const [a, b] of moving(all)) if (b > from) { out += s.slice(from, Math.max(from, a)); from = b; } // one may stand inside another
  out += s.slice(from);
  return svgProblems(out).length || movesByItself(out) ? null : out;
}

/** A picture of the pack for a slot: the file as it is, or `cut`: drawn without its animations. */
export interface Choice { slot: string; path: string; cut: boolean }
const STILL = '.still';
/** The registry's family of a slot. An app whose profile lacks it uses no such slot of a pack. */
export const slotFamily = (k: string) => (/^(background\.|wallpaper$)/.test(k) ? 'backgrounds' : /^music\.|^app\.[a-z0-9-]+\.music\./.test(k) ? 'music' : k === 'font.files' ? 'fonts' : 'image-slots');
/** The slots whose picture may stand in this one, itself first (R5). */
export function slotsFor(slot: string): string[] {
  const out: string[] = [];
  for (let k: string | undefined = slot; k && !out.includes(k); k = vocabulary.slots.find((s: any) => s.id === k)?.fallback) out.push(k);
  return out;
}
/**
 * The pictures for a slot, the best one first: the next one counts only where one can't be shown. Without any, the app's own stays.
 * @param moves the pack's pictures that move by themselves
 * @param out whether a file is declined, or can't be decoded
 * @param may whether what moves may do so here: with every answer it needs, and without reduced motion, low-power mode, R8's note, or a marked element on or around it
 * @param nth which one of a slot that holds a list
 */
export function picturesFor(doc: any, slot: string, moves: ReadonlySet<string>, out: (path: string) => boolean, may: boolean, nth = 0): Choice[] {
  const fileOf = (k: string): string | null => { const all = Object.hasOwn(doc.slots ?? {}, k) ? [doc.slots[k]].flat() : [], p = all[nth % all.length]?.path; return typeof p === 'string' && !out(p) ? p : null; };
  const still = (k: string): Choice[] => { const path = fileOf(k); return path === null ? [] : [{ slot: k, path, cut: moves.has(path) }]; };
  const list = slotsFor(slot).flatMap((k) => {
    const path = fileOf(k);
    if (path === null || !moves.has(path)) return still(k);
    return [...(may && !slot.endsWith(STILL) ? [{ slot: k, path, cut: false }] : []), ...(k.endsWith(STILL) ? [] : still(k + STILL)), ...still(k)];
  });
  return list.filter((c, i) => list.findIndex((d) => d.path === c.path && d.cut === c.cut) === i);
}

const SHAPES = /^(?:path|rect|circle|ellipse|line|polyline|polygon|text|use)$/, NOT_DRAWN = /^(?:defs|symbol|clipPath|mask|pattern|marker)$/;
const nothing = (v: string | undefined) => v !== undefined && /^\s*[+-]?0*\.?0*(?:%|[a-z]+)?\s*$/i.test(v) && /0/.test(v);
const hides = (css: string) => css.split(';').some((d) => { const [name, ...v] = d.split(':').map((x) => x.trim().toLowerCase()); return (name === 'opacity' && nothing(v[0])) || (name === 'display' && v[0] === 'none') || (name === 'visibility' && v[0] === 'hidden'); });
/**
 * Whether nothing of a drawing seems to be seen, as where each part only appears through its animation. A hint for
 * authors and no proof: it reads attributes, `style`, and rules of one plain selector, and knows nothing of colours or places.
 */
export function looksEmpty(src: string): boolean {
  const all = readXml(src, ['style'], policy.svg.maxDepth), sheet = new Set<string>(), gone = new Set<XmlElement>();
  for (const el of all) if (el.name === 'style') for (const [, names, body] of el.text.matchAll(/([^{}]*)\{([^{}]*)\}/g)) if (hides(body)) for (const n of names.split(',')) sheet.add(n.trim());
  return !all.some((el) => { // a parent comes before what it holds
    const a = (name: string) => el.attributes.find(([n]) => n === name)?.[1];
    const names = [el.name, ...(a('id') ? [`#${a('id')}`] : []), ...(a('class') ?? '').split(/\s+/).filter(Boolean).map((c) => `.${c}`)];
    if ((el.parent && gone.has(el.parent)) || NOT_DRAWN.test(el.name) || nothing(a('opacity')) || a('display') === 'none' || a('visibility') === 'hidden' || hides(a('style') ?? '') || names.some((n) => sheet.has(n))
      || (el.name === 'circle' && nothing(a('r'))) || (el.name === 'rect' && (nothing(a('width')) || nothing(a('height'))))) { gone.add(el); return false; }
    return SHAPES.test(el.name);
  });
}
