// SPDX-License-Identifier: MIT
// The SVG sanitizer's checks (policy `svg`): the drawing is parsed, and only listed elements and attributes pass. So a
// new way to write an address is refused because nobody listed it, not because somebody thought of it. Style sheets and
// every attribute go through the CSS reader, where an address may only be `#id`. Receivers sanitise again before drawing
// (receiver rule R7).
import { policy } from '../data.ts';
import { cssRules } from './css.ts';
import { bytesIn, cssText, walkCss } from './css-read.ts';
import { drawingLimits, isAnimated } from './svg-limits.ts';
import { readXml, XmlError, type XmlElement } from './xml.ts';

const SVG_NS = 'http://www.w3.org/2000/svg', XLINK_NS = 'http://www.w3.org/1999/xlink';
/** What a drawing may declare. No element may use a prefix, but Inkscape writes the second one. */
const NAMESPACES: Record<string, string> = { xmlns: SVG_NS, 'xmlns:svg': SVG_NS, 'xmlns:xlink': XLINK_NS };
/** Attributes that are no drawing's property, so no animation may set them; and `seed`, of which every value is another picture. */
const NOT_ANIMATED = /^(?:seed|href|xlink:href|style|id|class|data-name|lang|role|type|media|version|baseProfile|focusable|attribute.*|xml.*|aria-.*)$/;

/** An SVG's proportions, from its root's `viewBox`, else its `width` and `height`; null when it gives neither. */
export function svgSize(src: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]{0,20000}/i.exec(src)?.[0];
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(root ?? '');
  const box = attr('viewBox'), v = (box?.[1] ?? box?.[2] ?? '').trim().split(/[\s,]+/).map(Number);
  const [width, height] = v.length === 4 ? [v[2], v[3]] : ['width', 'height'].map((n) => { const m = attr(n), t = (m?.[1] ?? m?.[2] ?? '').trim(); return /^[\d.]+(px)?$/.test(t) ? parseFloat(t) : NaN; });
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A text file of a pack; null when it isn't UTF-8. A byte-order mark stays. */
export function utf8Text(bytes: Uint8Array): string | null {
  try { return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true }).decode(bytes); } catch { return null; }
}

/** Whether a picture starts as its media type does (R7): a decoder that looks at the content could take it for an SVG that nobody checked. */
export function isPicture(media: string, b: Uint8Array): boolean {
  const at = (from: number, ...bytes: number[]) => bytes.every((x, i) => b[from + i] === x);
  switch (media) {
    case 'image/png': return at(0, 0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a);
    case 'image/jpeg': return at(0, 0xff, 0xd8, 0xff);
    case 'image/webp': return at(0, 0x52, 0x49, 0x46, 0x46) && at(8, 0x57, 0x45, 0x42, 0x50);
    default: return false;
  }
}

/** Why a picture may not be used (R7): it doesn't start as its media type does, or it moves by itself, and nobody counts how often that flashes. */
export function pictureProblem(media: string, b: Uint8Array): string | null {
  return !isPicture(media, b) ? `not ${media}, as its name says` : hasFrames(media, b) ? 'an animated picture; only a still one is allowed' : null;
}

const latin = (b: Uint8Array, at: number, n: number) => String.fromCharCode(...b.subarray(at, at + n));

/** Whether a PNG has an `acTL` chunk before its first `IDAT`, or a WebP the animation flag or a chunk of an animation. */
function hasFrames(media: string, bytes: Uint8Array): boolean {
  const b = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength), png = media === 'image/png';
  if (!png && media !== 'image/webp') return false;
  for (let at = png ? 8 : 12; at + 8 <= bytes.length;) {
    const name = latin(bytes, png ? at + 4 : at, 4), size = b.getUint32(png ? at : at + 4, !png);
    if (png ? name === 'acTL' : /^AN(?:IM|MF)$/.test(name) || (name === 'VP8X' && (bytes[at + 8] & 2) !== 0)) return true;
    if (png && name === 'IDAT') return false;
    at += png ? size + 12 : 8 + size + (size % 2); // a PNG's chunk ends with its checksum, and a WebP's has an even length
  }
  return false;
}

/** A PNG's pixel size, from its header; null when it isn't a PNG. */
export function pngSize(buf: Uint8Array): { width: number; height: number } | null {
  const b = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
  if (buf.length < 24 || b.getUint32(0) !== 0x89504e47 || b.getUint32(4) !== 0x0d0a1a0a || latin(buf, 12, 4) !== 'IHDR') return null;
  return { width: b.getUint32(16), height: b.getUint32(20) };
}

/** What a drawing was found to be: why it may not be used, and whether it moves by itself. One that is too large or no XML is declined for that, and isn't asked whether it moves. */
export interface Drawing { problems: string[]; moving: boolean }
/** Both answers from one reading of the drawing, which is what takes the time. */
export function lookAt(src: string): Drawing {
  const all = readDrawing(src);
  return typeof all === 'string' ? { problems: [all], moving: false } : { problems: problemsOf(all), moving: isAnimated(all) };
}
export function svgProblems(src: string): string[] { const all = readDrawing(src); return typeof all === 'string' ? [all] : problemsOf(all); }

/** The drawing's elements, or why it isn't read. */
function readDrawing(src: string): XmlElement[] | string {
  const { maxBytes, maxDepth } = policy.svg;
  if (bytesIn(src) > maxBytes) return `larger than ${maxBytes} bytes; not read further`;
  try { return readXml(src, ['style'], maxDepth); } catch (e) { if (e instanceof XmlError) return `not XML that every parser reads alike: ${e.message}`; throw e; }
}
function problemsOf(all: XmlElement[]): string[] {
  const { elements, attributes, maxDrawn } = policy.svg;
  const out = new Set<string>(), allowed = new Set<string>(elements), listed = new Set<string>(attributes), plain = new Set<string>(policy.svg.plainText);
  const rules = { ...cssRules('svg'), add: (m: string) => { out.add(m); }, address: (v: string) => { if (!inside(v)) out.add(`url(${v.trim().slice(0, 80)}) is not in the drawing; only #id is`); } };
  const css = (text: string) => walkCss(cssText(text), rules);

  if (all[0].name !== 'svg' || !all[0].attributes.some(([n, v]) => n === 'xmlns' && v === SVG_NS)) out.add(`the root is not <svg xmlns="${SVG_NS}">`);
  const xlink = new Set<XmlElement>(); // where the prefix is declared
  for (const el of all) {
    if (!allowed.has(el.name)) out.add(`<${el.name.slice(0, 80)}> not allowed`);
    if (el.parent && policy.svg.textOnly.includes(el.parent.name)) out.add(`<${el.name.slice(0, 80)}> inside <${el.parent.name}>`);
    if ((el.parent && xlink.has(el.parent)) || el.attributes.some(([n]) => n === 'xmlns:xlink')) xlink.add(el);
    for (const [name, xml, html] of el.attributes) for (const value of new Set([xml, html])) {
      if (Object.hasOwn(NAMESPACES, name)) { if (value !== NAMESPACES[name]) out.add(`namespace ${value.slice(0, 80)} not allowed`); continue; }
      if (!listed.has(name)) { out.add(`attribute ${name.slice(0, 80)} not allowed`); continue; }
      if (name === 'xlink:href' && !xlink.has(el)) out.add('xlink:href without its namespace');
      if (name === 'href' || name === 'xlink:href') { if (!inside(value)) out.add(`external reference ${value.trim().slice(0, 80)}`); } else if (name === 'attributeName') {
        if (!listed.has(value) || NOT_ANIMATED.test(value)) out.add(`animation that sets ${value.trim().slice(0, 80)}`);
      } else if (name === 'type' && el.name === 'style') { if (value !== 'text/css') out.add('a style sheet that is not CSS'); } else if (!plain.has(name)) {
        // an animation's values are read one by one; no address without a bracket, no escape without a backslash, no property without a colon
        for (const one of name === 'values' ? value.split(';') : [value]) if (/[(\\:]/.test(one)) css(one);
      }
    }
    if (el.name === 'style') { if (el.text.includes('<')) out.add('`<` in a style sheet'); css(el.text); }
  }
  if (out.size) return [...out]; // the two limits below take a drawing whose names and lengths are in order
  const { drawn, flash } = drawingLimits(all, policy.motion.maxFlashesPerSecond);
  if (drawn > maxDrawn) out.add(drawn === Infinity ? 'a reference that leads back to itself' : `draws more than ${maxDrawn} elements once every reference is followed`);
  if (flash) out.add(flash);
  return [...out];
}

/** Whether an SVG is animated; one that is too large or no XML is declined for that. */
export function movesByItself(src: string): boolean {
  const all = readDrawing(src);
  return typeof all !== 'string' && isAnimated(all);
}

/** Which SVGs of a pack are animated. Each is read once, however many style sheets name it. @param read an SVG's text, by its path */
export function movesIn(read: (path: string) => string): (path: string) => boolean {
  const known = new Map<string, boolean>();
  return (path) => { if (!known.has(path)) known.set(path, movesByItself(read(path))); return known.get(path)!; };
}

/**
 * What each SVG of a pack was found to be; null for one that isn't UTF-8. Each is read once, whoever asks.
 * @param read a file's bytes, by its path
 * @param known what was found before, for the same bytes
 */
export function drawingsIn(read: (path: string) => Uint8Array, known: Drawings = new Map()): (path: string) => Drawing | null {
  return (path) => {
    let found = known.get(path);
    if (found === undefined) { const src = utf8Text(read(path)); known.set(path, found = src === null ? null : lookAt(src)); }
    return found;
  };
}
export type Drawings = Map<string, Drawing | null>;

/** Whether an address points into the drawing itself; spaces and line ends around it don't count. */
const inside = (address: string) => /^[ \t\n]*#[^\u0000- ]+[ \t\n]*$/.test(address);
