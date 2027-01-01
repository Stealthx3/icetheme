// SPDX-License-Identifier: MIT
// A small, strict XML reader for the SVG check. It takes well-formed XML only, and of that only what reads the same in
// an XML parser and in an HTML one, since a page may parse a drawing either way: no DTD, no processing instructions, no
// entities but XML's own five, CDATA only where the caller expects raw text, and no comment that HTML would end early.
// Every scan is linear and nothing recurses.

export interface XmlElement { name: string; /** `html` is the value as an HTML parser has it, which keeps tabs and line ends that XML turns into spaces. */ attributes: [name: string, value: string, html: string][]; parent: XmlElement | null; /** Its own text, joined around comments and CDATA. */ text: string; depth: number; /** Where it begins and ends in `xmlText()`. */ at: number; end: number; /** For such an element, if asked for: where each character of `text` is written, which takes more than one for `&gt;`. */ places?: [from: number, to: number][] }
export class XmlError extends Error {}

const TAG = /<([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)/y;
const END = /<\/([A-Za-z_][\w.:-]*)[ \t\n]*>/y;
const ATTRIBUTE = /[ \t\n]+([A-Za-z_][\w.-]*(?::[A-Za-z_][\w.-]*)?)[ \t\n]*=[ \t\n]*(["'])/y;
const CLOSE = /[ \t\n]*(\/?)>/y;
const DECLARATION = /<\?xml[ \t\n]+version[ \t\n]*=[ \t\n]*(?:"1\.0"|'1\.0')(?:[ \t\n]+encoding[ \t\n]*=[ \t\n]*(?:"utf-8"|'utf-8'))?(?:[ \t\n]+standalone[ \t\n]*=[ \t\n]*(?:"(?:yes|no)"|'(?:yes|no)'))?[ \t\n]*\?>/iy;
/** What XML 1.0 allows as a character: no control characters but tab and line end, no lone surrogates. */
const NOT_XML = /[\u0000-\u0008\u000b\u000c\u000e-\u001f\ufffe\uffff]|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/;
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };

/** The text as it is read: without a byte-order mark, and with line feeds only. */
export const xmlText = (source: string) => source.replace(/^\ufeff/, '').replace(/\r\n?/g, '\n');

/**
 * Every element, in document order.
 * @param raw the elements whose text may hold CDATA
 * @param places whether to note for these where each character is written
 */
export function readXml(source: string, raw: string[], maxDepth: number, places = false): XmlElement[] {
  const s = xmlText(source);
  let i = 0;
  const fail = (what: string): never => { let line = 1; for (let k = s.indexOf('\n'); k >= 0 && k < i; k = s.indexOf('\n', k + 1)) line++; throw new XmlError(`${what} (line ${line})`); };
  const match = (re: RegExp) => { re.lastIndex = i; const m = re.exec(s); if (m) i = re.lastIndex; return m; };
  const decode = (t: string) => t.replace(/&(?:#x([0-9a-fA-F]{1,8});|#([0-9]{1,10});|(amp|lt|gt|quot|apos);)?/g, (all, hex, dec, name) => {
    if (name) return ENTITIES[name];
    const cp = hex ? parseInt(hex, 16) : dec ? Number(dec) : -1, c = cp >= 0 && cp <= 0x10ffff ? String.fromCodePoint(cp) : '\0';
    if (cp >= 0x80 && cp <= 0x9f) fail(`${all}, which HTML reads as another character`);
    return NOT_XML.test(c) ? fail(all === '&' ? "an `&` that starts none of XML's own references" : `${all} is no character`) : c;
  });

  /** Notes where the characters of a text are written. A character of two units belongs to the first. */
  const note = (el: XmlElement, t: string, at: number, plain: boolean) => {
    if (!el.places) return;
    for (const [one] of plain ? t.matchAll(/[^]/g) : t.matchAll(/&[^;]*;|[^]/g)) {
      el.places.push([at, at + one.length]);
      if (one.length > 1) for (let n = decode(one).length; n > 1; n--) el.places.push([at + one.length, at + one.length]);
      at += one.length;
    }
  };

  const bad = NOT_XML.exec(s);
  if (bad) { i = bad.index; fail(`the character U+${bad[0].charCodeAt(0).toString(16).padStart(4, '0').toUpperCase()}`); }
  match(DECLARATION);
  const all: XmlElement[] = [], texts = new Map<XmlElement, string[]>();
  let open: XmlElement | null = null;
  while (i < s.length) {
    if (s[i] !== '<') {
      const next = s.indexOf('<', i), t = s.slice(i, next < 0 ? s.length : next);
      if (!open && /[^ \t\n]/.test(t)) fail('text outside the drawing');
      if (t.includes(']]>')) fail('`]]>` in text');
      if (open) { texts.get(open)!.push(decode(t)); note(open, t, i, false); }
      i += t.length;
    } else if (s.startsWith('<!--', i)) {
      const end = s.indexOf('--', i + 4);
      if (end < 0 || s[end + 2] !== '>' || /^-?>/.test(s.slice(i + 4, i + 6))) fail('a comment that isn\'t closed, or that XML and HTML end in different places');
      i = end + 3;
    } else if (s.startsWith('<![CDATA[', i)) {
      const end = s.indexOf(']]>', i);
      if (!open || !raw.includes(open.name) || end < 0) fail('CDATA outside a style sheet, or not closed');
      texts.get(open!)!.push(s.slice(i + 9, end)); note(open!, s.slice(i + 9, end), i + 9, true);
      i = end + 3;
    } else if (s[i + 1] === '/') {
      const m = match(END);
      if (!m || m[1] !== open?.name) fail(`an end tag that closes nothing${open ? `, inside <${open.name}>` : ''}`);
      open!.end = i; open = open!.parent;
    } else {
      if (/^<[!?]/.test(s.slice(i, i + 2))) fail('a DTD, an entity or a processing instruction');
      const at = i, tag = match(TAG) ?? fail('a `<` that starts no element');
      if (!open && all.length) fail('a second root element');
      const el: XmlElement = { name: tag[1], attributes: [], parent: open, text: '', depth: open ? open.depth + 1 : 1, at, end: 0, ...(places && raw.includes(tag[1]) ? { places: [] } : {}) }, seen = new Set<string>();
      if (el.depth > maxDepth) fail(`more than ${maxDepth} elements inside one another`);
      for (let a = match(ATTRIBUTE); a; a = match(ATTRIBUTE)) {
        const end = s.indexOf(a[2], i), value = s.slice(i, end < 0 ? s.length : end);
        if (end < 0 || value.includes('<')) fail(`the value of ${a[1]} isn't closed, or holds a \`<\``);
        if (seen.has(a[1])) fail(`${a[1]} twice in one element`);
        seen.add(a[1]);
        el.attributes.push([a[1], decode(value.replace(/[\t\n]/g, ' ')), decode(value)]);
        i = end + 1;
      }
      const close = match(CLOSE) ?? fail(`the tag <${el.name}> isn't written as XML`);
      all.push(el); texts.set(el, []); el.end = i;
      if (!close[1]) open = el;
    }
  }
  if (open) fail(`<${open.name}> isn't closed`);
  if (!all.length) fail('no element');
  for (const [el, t] of texts) el.text = t.join('');
  return all;
}
