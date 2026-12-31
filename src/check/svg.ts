// SPDX-License-Identifier: MIT
// The SVG sanitizer's checks (policy `svg`): the drawing is parsed, and only listed elements and attributes pass. So a
// new way to write an address is refused because nobody listed it, not because somebody thought of it. Style sheets and
// every attribute go through the CSS reader, where an address may only be `#id`. Receivers sanitise again before drawing
// (receiver rule R7).
import { policy } from '../spec.ts';
import { cssRules } from './css.ts';
import { cssText, walkCss } from './css-read.ts';
import { readXml, XmlError, type XmlElement } from './xml.ts';

const SVG_NS = 'http://www.w3.org/2000/svg', XLINK_NS = 'http://www.w3.org/1999/xlink';
/** Attributes a browser never reads as CSS, whose text may hold a bracket or an apostrophe. */
const PLAIN_TEXT = new Set(['aria-label', 'id', 'class', 'data-name', 'lang', 'xml:lang']);
/** Attributes that are no drawing's property, so no animation may set them. */
const NOT_ANIMATED = /^(?:href|xlink:href|style|id|class|data-name|lang|role|type|media|version|attribute.*|xml.*|aria-.*)$/;

/** An SVG's proportions, from its root's `viewBox`, else its `width` and `height`; null when it gives neither. */
export function svgSize(src: string): { width: number; height: number } | null {
  const root = /<svg\b[^>]{0,20000}/i.exec(src)?.[0];
  const attr = (name: string) => new RegExp(`\\s${name}\\s*=\\s*(?:"([^"]*)"|'([^']*)')`, 'i').exec(root ?? '');
  const box = attr('viewBox'), v = (box?.[1] ?? box?.[2] ?? '').trim().split(/[\s,]+/).map(Number);
  const [width, height] = v.length === 4 ? [v[2], v[3]] : ['width', 'height'].map((n) => { const m = attr(n), t = (m?.[1] ?? m?.[2] ?? '').trim(); return /^[\d.]+(px)?$/.test(t) ? parseFloat(t) : NaN; });
  return width > 0 && height > 0 ? { width, height } : null;
}

/** A PNG's pixel size, from its header; null when it isn't a PNG. */
export function pngSize(buf: Uint8Array): { width: number; height: number } | null {
  const b = Buffer.from(buf.buffer, buf.byteOffset, buf.byteLength);
  if (b.length < 24 || b.readUInt32BE(0) !== 0x89504e47 || b.readUInt32BE(4) !== 0x0d0a1a0a || b.toString('latin1', 12, 16) !== 'IHDR') return null;
  return { width: b.readUInt32BE(16), height: b.readUInt32BE(20) };
}

export function svgProblems(src: string): string[] {
  const { elements, attributes, maxBytes, maxDepth } = policy.svg;
  if (Buffer.byteLength(src) > maxBytes) return [`larger than ${maxBytes} bytes; not read further`];
  const out = new Set<string>(), allowed = new Set<string>(elements), listed = new Set<string>(attributes);
  let all: XmlElement[];
  try { all = readXml(src, ['style'], maxDepth); } catch (e) { if (e instanceof XmlError) return [`not XML that every parser reads alike: ${e.message}`]; throw e; }
  const rules = { ...cssRules('strict'), add: (m: string) => { out.add(m); }, address: (v: string) => { if (!inside(v)) out.add(`url(${v.trim().slice(0, 80)}) is not in the drawing; only #id is`); } };
  const css = (text: string) => walkCss(cssText(text), rules);

  if (all[0].name !== 'svg' || !all[0].attributes.some(([n, v]) => n === 'xmlns' && v === SVG_NS)) out.add(`the root is not <svg xmlns="${SVG_NS}">`);
  const xlink = new Set<XmlElement>(); // where the prefix is declared
  for (const el of all) {
    if (!allowed.has(el.name)) out.add(`<${el.name.slice(0, 80)}> not allowed`);
    if (el.parent && policy.svg.textOnly.includes(el.parent.name)) out.add(`<${el.name.slice(0, 80)}> inside <${el.parent.name}>`);
    if ((el.parent && xlink.has(el.parent)) || el.attributes.some(([n]) => n === 'xmlns:xlink')) xlink.add(el);
    for (const [name, value] of el.attributes) {
      if (name === 'xmlns' || name === 'xmlns:xlink') { if (value !== (name === 'xmlns' ? SVG_NS : XLINK_NS)) out.add(`namespace ${value.slice(0, 80)} not allowed`); continue; }
      if (!listed.has(name)) { out.add(`attribute ${name.slice(0, 80)} not allowed`); continue; }
      if (name === 'xlink:href' && !xlink.has(el)) out.add('xlink:href without its namespace');
      if (name === 'href' || name === 'xlink:href') { if (!inside(value)) out.add(`external reference ${value.trim().slice(0, 80)}`); } else if (name === 'attributeName') {
        if (!listed.has(value) || NOT_ANIMATED.test(value)) out.add(`animation that sets ${value.trim().slice(0, 80)}`);
      } else if (name === 'type' && el.name === 'style') { if (value !== 'text/css') out.add('a style sheet that is not CSS'); } else if (!PLAIN_TEXT.has(name) && /[(\\:]/.test(value)) {
        // no address without a bracket, no escape without a backslash, no property without a colon
        for (const one of name === 'values' ? value.split(';') : [value]) { // an animation's values are read one by one
          css(one);
          if (/[\t\n]/.test(one)) css(one.replace(/[\t\n]/g, ' ')); // an XML parser makes these spaces, an HTML one doesn't
        }
      }
    }
    if (el.name === 'style') { if (el.text.includes('<')) out.add('`<` in a style sheet'); css(el.text); }
  }
  return [...out];
}

/** Whether an address points into the drawing itself; spaces and line ends around it don't count. */
const inside = (address: string) => /^[ \t\n]*#[^\u0000- ]+[ \t\n]*$/.test(address);
