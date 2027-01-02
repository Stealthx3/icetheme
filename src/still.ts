// SPDX-License-Identifier: MIT
// Receiver rule R7 for a picture that may not move: the drawing as if its `<animate>`, `<animateTransform>` and `<set>`
// elements and its `@keyframes` weren't there, and which picture stands in a slot then. The fit report and the receivers
// choose alike.
import { policy, vocabulary } from './data.ts';
import { cssText, cssTokens, type Token } from './check/css-read.ts';
import { lookAt } from './check/svg.ts';
import { SMIL } from './check/svg-limits.ts';
import { readXml, xmlText, type XmlElement } from './check/xml.ts';

/** From an `@keyframes` to the end of its block, in the sheet's text. Without one it ends at its `;`, or else where the block or the sheet around it ends. */
function keyframes(css: string): [from: number, to: number][] {
  const tokens = cssTokens(css), out: [number, number][] = [];
  for (let k = 0; k < tokens.length; k++) if (tokens[k].type === 'at' && /keyframes$/i.test(tokens[k].value)) {
    const from = tokens[k].at;
    let depth = 0;
    for (; k < tokens.length; k++) if (tokens[k].type === 'delim') {
      const v = tokens[k].value;
      if (v === '}' && !depth) { k--; break; } // the end of the block around it, which stays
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
  const left = lookAt(out);
  return left.problems.length || left.moving ? null : out;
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
/** A zero, in any unit. Nobody writes a long one. */
const nothing = (v: string | undefined) => v !== undefined && v.length <= 40 && /^\s*[+-]?(?:0+\.?0*|\.0+)(?:%|[a-z]+)?\s*$/i.test(v);
/** Whether a piece of a style sheet, which holds declarations only, takes an element out of sight. */
function hides(tokens: Token[]): boolean {
  const solid = tokens.filter((t) => t.type !== 'space' && t.type !== 'comment-mark');
  return solid.some((t, k) => {
    if (t.type !== 'ident' || solid[k + 1]?.value !== ':' || (k && solid[k - 1].value !== ';')) return false;
    const name = t.value.toLowerCase(), v = solid[k + 2]?.value.toLowerCase();
    return (name === 'opacity' && nothing(v)) || (name === 'display' && v === 'none') || (name === 'visibility' && v === 'hidden');
  });
}
/** The selectors of a sheet's rules that do, each as it is written. A rule around another one isn't read. */
function hidden(css: string): string[] {
  const s = cssText(css), tokens = cssTokens(s), out: string[] = [];
  let from = 0, open = -1; // where this rule starts, and its `{`
  tokens.forEach((t, k) => {
    if (t.type !== 'delim' || (t.value !== '{' && t.value !== '}')) return;
    if (t.value === '}' && open >= 0 && hides(tokens.slice(open + 1, k))) { const names = tokens.slice(from, open); for (const n of plain(names)) out.push(n); }
    if (t.value === '{') { if (open >= 0) from = open + 1; open = k; } else { from = k + 1; open = -1; }
  });
  return out;
}
/** `a`, `#a` and `.a` of a list of selectors; any other is left out. */
function plain(tokens: Token[]): string[] {
  const out: string[] = [];
  let part: Token[] = [];
  const end = () => { const [a, b, more] = part; if (a?.type === 'hash' && !b) out.push(`#${a.value}`); else if (a?.type === 'ident' && !b) out.push(a.value); else if (a?.value === '.' && b?.type === 'ident' && !more) out.push(`.${b.value}`); part = []; };
  for (const t of tokens) if (t.type === 'delim' && t.value === ',') end(); else if (t.type !== 'space' && t.type !== 'comment-mark') part.push(t);
  end();
  return out;
}
/**
 * Whether nothing of a drawing seems to be seen, as where each part only appears through its animation. A hint for
 * authors and no proof: it reads attributes, `style`, and rules of one plain selector, and knows nothing of colours or places.
 */
export function looksEmpty(src: string): boolean {
  const all = readXml(src, ['style'], policy.svg.maxDepth), sheet = new Set<string>(), gone = new Set<XmlElement>();
  for (const el of all) if (el.name === 'style') for (const n of hidden(el.text)) sheet.add(n);
  return !all.some((el) => { // a parent comes before what it holds
    const a = (name: string) => el.attributes.find(([n]) => n === name)?.[1];
    const names = [el.name, ...(a('id') ? [`#${a('id')}`] : []), ...(a('class') ?? '').split(/\s+/).filter(Boolean).map((c) => `.${c}`)];
    if ((el.parent && gone.has(el.parent)) || NOT_DRAWN.test(el.name) || nothing(a('opacity')) || a('display') === 'none' || a('visibility') === 'hidden' || hides(cssTokens(cssText(a('style') ?? ''))) || names.some((n) => sheet.has(n))
      || (el.name === 'circle' && nothing(a('r'))) || (el.name === 'rect' && (nothing(a('width')) || nothing(a('height'))))) { gone.add(el); return false; }
    return SHAPES.test(el.name);
  });
}
