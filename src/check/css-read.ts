// SPDX-License-Identifier: MIT
// Reads CSS as a browser does: a tokenizer after CSS Syntax Module Level 3 (§3.3 and §4), then one walk over the tokens
// for the sanitizer's rules. Browsers don't follow that standard everywhere, so what has two readings is a `flaw`, and
// refused, whichever one the standard takes. The rules look at tokens and never at text, so a comment, an escape, a line end or an
// unclosed string can't make them see another style sheet than the browser. Every step is linear and nothing recurses.

export type TokenType = 'ident' | 'function' | 'at' | 'hash' | 'string' | 'bad-string' | 'url' | 'bad-url' | 'number' | 'space' | 'comment-mark' | 'delim' | 'flaw';
/** `value` is decoded; for a function it is the name without its bracket, for a flaw what is wrong. `at` and `end` are places in the text with its line ends normalised. */
export interface Token { type: TokenType; value: string; at: number; end: number }

/** How many bytes a text has in UTF-8. */
export const bytesIn = (text: string) => new TextEncoder().encode(text).length;

/** §3.3: CR LF, CR and form feed are line ends; NUL and lone surrogates are U+FFFD. */
export const cssText = (src: string) => src.replace(/\r\n?|\f/g, '\n').replace(/\0|[\ud800-\udbff](?![\udc00-\udfff])|(?<![\ud800-\udbff])[\udc00-\udfff]/g, '\ufffd');

const HEX = /[0-9a-fA-F]/, SPACE = /[ \t\n]/, NUMBER = /[+-]?(?:\d+(?:\.\d+)?|\.\d+)(?:[eE][+-]?\d+)?/y, RANGE = /u\+(?:[0-9a-f]{1,6}(?:-[0-9a-f]{1,6}|\?{0,5})|\?{1,6})/iy, UNPRINTABLE = /[\u0001-\u0008\u000b\u000e-\u001f\u007f]/;
/** §4.2 non-ASCII ident code point: what looks like a space or a symbol is not part of a name. Browsers count every character outside ASCII to one, so the others are flaws. */
const NON_ASCII = /[\u00b7\u00c0-\u00d6\u00d8-\u00f6\u00f8-\u037d\u037f-\u1fff\u200c\u200d\u203f\u2040\u2070-\u218f\u2c00-\u2fef\u3001-\udfff\uf900-\ufdcf\ufdf0-\ufffd]/;
const nameStart = (c: string | undefined) => c !== undefined && (/[A-Za-z_]/.test(c) || NON_ASCII.test(c));
const nameChar = (c: string | undefined) => c !== undefined && (nameStart(c) || /[0-9-]/.test(c));

/** @param s from `cssText()` */
export function cssTokens(s: string): Token[] {
  const out: Token[] = [];
  let i = 0;
  const flaw = (value: string, at: number) => { out.push({ type: 'flaw', value, at, end: Math.min(i, s.length) }); };
  const escapes = (k: number) => s[k] === '\\' && s[k + 1] !== '\n';
  const escape = () => { // after the backslash
    if (i >= s.length) { flaw('a backslash at the end', i - 1); return '\ufffd'; }
    if (!HEX.test(s[i])) { const c = String.fromCodePoint(s.codePointAt(i)!); i += c.length; return c; }
    let h = '';
    while (h.length < 6 && i < s.length && HEX.test(s[i])) h += s[i++];
    if (i < s.length && SPACE.test(s[i])) i++;
    const cp = parseInt(h, 16);
    return cp > 0 && cp <= 0x10ffff && (cp < 0xd800 || cp > 0xdfff) ? String.fromCodePoint(cp) : '\ufffd';
  };
  const startsName = (k: number) => (s[k] === '-' ? nameStart(s[k + 1]) || s[k + 1] === '-' || escapes(k + 1) : nameStart(s[k]) || escapes(k));
  const name = () => {
    const parts: string[] = [];
    for (;;) {
      const from = i;
      while (nameChar(s[i])) i++;
      if (i > from) parts.push(s.slice(from, i));
      if (i >= s.length || !escapes(i)) return parts.join('');
      i++; parts.push(escape());
    }
  };
  let closed = false; // whether the last `url(` was
  const url = (): [TokenType, string] => { // after `url(`, when no quote follows
    const parts: string[] = [];
    closed = false;
    while (i < s.length && SPACE.test(s[i])) i++;
    for (; i < s.length; ) {
      const c = s[i];
      if (c === ')') { i++; closed = true; break; }
      if (SPACE.test(c)) {
        while (i < s.length && SPACE.test(s[i])) i++;
        if (i >= s.length || s[i] === ')') continue;
      } else if (c === '\\' && escapes(i)) { i++; parts.push(escape()); continue; } else if (!/["'(\\]/.test(c) && !UNPRINTABLE.test(c)) { parts.push(c); i++; continue; }
      while (i < s.length && s[i] !== ')') { if (escapes(i)) { i++; escape(); } else i++; } // the remnants of a bad url
      closed = i < s.length; i++;
      return ['bad-url', parts.join('')];
    }
    return ['url', parts.join('')];
  };
  while (i < s.length) {
    const at = i, c = s[i];
    let type: TokenType = 'delim', value = c;
    NUMBER.lastIndex = RANGE.lastIndex = i;
    if (c === '/' && s[i + 1] === '*') { const end = s.indexOf('*/', i + 2); i = end < 0 ? s.length : end + 2; if (end < 0) flaw('a comment that is never closed', at); continue; }
    if (SPACE.test(c)) { type = 'space'; while (i < s.length && SPACE.test(s[i])) i++; } else if (c === '"' || c === "'") {
      const parts: string[] = [];
      type = 'string'; i++;
      while (i < s.length && s[i] !== c) {
        if (s[i] === '\n') { type = 'bad-string'; break; }
        if (s[i] !== '\\') { const from = i; while (i < s.length && s[i] !== c && s[i] !== '\n' && s[i] !== '\\') i++; parts.push(s.slice(from, i)); } else if (++i < s.length) { if (s[i] === '\n') i++; else parts.push(escape()); }
      }
      if (s[i] === c) i++; else if (type === 'string') flaw('a string that is never closed', at);
      value = parts.join('');
    } else if ((c === 'u' || c === 'U') && RANGE.test(s)) {
      type = 'number'; i = RANGE.lastIndex; value = s.slice(at, i);
      if (nameChar(s[i]) || s[i] === '\\' || s[i] === '(') flaw(`${value} and more right after it, which browsers read as a name`, at);
    } else if (/[0-9+.-]/.test(c) && NUMBER.test(s)) {
      type = 'number'; i = NUMBER.lastIndex;
      if (startsName(i)) name(); else if (s[i] === '%') i++;
      value = s.slice(at, i);
    } else if (s.startsWith('<!--', i) || s.startsWith('-->', i)) { type = 'comment-mark'; i += c === '<' ? 4 : 3; } else if (c === '#' && (nameChar(s[i + 1]) || escapes(i + 1))) { type = 'hash'; i++; value = name(); } else if (c === '@' && startsName(i + 1)) { type = 'at'; i++; value = name(); } else if (startsName(i)) {
      type = 'ident'; value = name();
      if (s[i] === '(') {
        type = 'function'; i++;
        if (value.toLowerCase() === 'url') {
          let k = i;
          while (k < s.length && SPACE.test(s[k])) k++;
          if (s[k] !== '"' && s[k] !== "'") {
            [type, value] = url();
            if (s.slice(k, i).includes('/*')) flaw('`/*` in an address without quotes, which starts a comment where the name before it is another', at);
            if (!closed) flaw('an address that is never closed', at);
          }
        }
      }
    } else { i++; if (c > '\x7f') flaw(`the character U+${c.charCodeAt(0).toString(16).toUpperCase().padStart(4, '0')}, which browsers count to a name`, at); }
    out.push({ type, value, at, end: Math.min(i, s.length) });
  }
  return out;
}

/** Without spaces, tabs and line ends around it. A pattern for the end of a text would try every space in it again. */
export function trimmed(s: string): string {
  let from = 0, to = s.length;
  while (from < to && SPACE.test(s[from])) from++;
  while (to > from && SPACE.test(s[to - 1])) to--;
  return s.slice(from, to);
}

export interface CssRules {
  /** At-rules that may be used, with their `@`. */
  atRules: Set<string>;
  properties: Set<string>;
  /** Functions that may not be used, in small letters. */
  functions: Set<string>;
  maxSelector: number;
  /** Functions that take no address, in small letters. In any other a string is one, and no value from elsewhere may stand. */
  plainFunctions: Set<string>;
  maxRules: number;
  /** A style sheet of its own, and not one in an SVG: a receiver may put it into `@scope`, where what stands outside every rule counts too (R8). */
  whole?: boolean;
  /** An address, from `url()` or a string in a function that takes one. */
  address: (value: string, at: number, inFontFace: boolean, end: number) => void;
  add: (message: string, at?: number, rule?: 'reserved') => void;
}

/** Functions that put in a value from elsewhere, so that nobody can see here what the address will be. A name of the pack's own (`--x()`) is one too. */
const SUBSTITUTES = /^(?:var|env|attr|inherit|--.*)$/i;
const RESERVED = /data-ice-(?:command|reserved)/i;
const CLOSES: Record<string, string> = { '(': ')', '[': ']', '{': '}' };

/** One walk over a style sheet or a declaration's value, telling `rules` about everything the policy doesn't allow. */
export function walkCss(s: string, rules: CssRules): void {
  const tokens = cssTokens(s), { add } = rules;
  const open: { close: string; /** The function around it that may take an address. */ address: string | null; face: boolean; /** A rule's block, and not one inside brackets. */ rule: boolean; /** It holds rules, as the sheet itself does, and no declarations (`@media` outside every rule). */ group?: boolean }[] = [];
  let count = 0, first = -1, before: Token | null = null; // the last token that isn't a space
  let forms: number[] = [], reserved = -1; // the prelude so far, which is a selector once a `{` ends it; `first` is its first token that counts
  const next = (k: number) => { while (tokens[k]?.type === 'space') k++; return k; };
  const is = (k: number, c: string) => tokens[k]?.type === 'delim' && tokens[k].value === c;
  const GROUPS = /^(?:media|supports|layer|container)$/i;
  /** What stands outside every rule from `first` up to `k`, at the end of it: nothing comes of it in a sheet of its own, but in `@scope` it does. */
  const loose = (k: number) => { if (rules.whole && (!open.length || open.at(-1)!.group) && first >= 0 && first < k && tokens[first].type !== 'at') add('a declaration or a `;` outside every rule', tokens[first].at); };
  const fresh = () => { first = -1; forms = []; reserved = -1; };
  /** What an attribute test at `[` reads: 'value' (`[value…]`), 'compared' (`[value^=…]`, `[type=password]`) or nothing. */
  const form = (k: number): 'value' | 'compared' | null => {
    let a = next(k + 1);
    if (is(a, '|')) a = next(a + 1); else if ((is(a, '*') || tokens[a]?.type === 'ident') && is(next(a + 1), '|') && !is(next(a + 1) + 1, '=')) a = next(next(a + 1) + 1);
    if (tokens[a]?.type !== 'ident') return null;
    const name = tokens[a].value.toLowerCase();
    let o = next(a + 1);
    if (/^[~|^$*]$/.test(tokens[o]?.value) && is(o + 1, '=')) o++;
    const compared = is(o, '='), what = tokens[next(o + 1)];
    if (name === 'value') return compared ? 'compared' : 'value';
    return name === 'type' && compared && (what?.type === 'ident' || what?.type === 'string') && /^\s*password/i.test(what.value) ? 'compared' : null;
  };
  tokens.forEach((t, k) => {
    const top = open.at(-1), inside = top?.address ?? null, face = Boolean(top?.face), v = t.value, low = v.toLowerCase();
    const outer = !top || top.rule; // where rules and declarations stand, not inside brackets
    if (first < 0 && t.type !== 'space' && t.type !== 'comment-mark') first = k;
    switch (t.type) {
      case 'flaw': add(v, t.at); break;
      case 'at': if (!rules.atRules.has(`@${low}`)) add(`@${low} not allowed`, t.at); break;
      case 'url': rules.address(v, t.at, face, t.end); break;
      case 'bad-url': add(`url(${v.slice(0, 80)} is not written as CSS`, t.at); break;
      case 'bad-string': add('a string that a line end cuts off', t.at); break;
      case 'string': if (inside) rules.address(v, t.at, face, t.end); break;
      case 'function':
        if (low === 'expression') add('expression( not allowed', t.at);
        if (rules.functions.has(low)) add(`${low}() not allowed`, t.at);
        if (low === 'local' && face) add('@font-face src: local() not allowed', t.at);
        if (inside && SUBSTITUTES.test(v)) add(`${low.slice(0, 80)}() inside ${inside.slice(0, 80)}(), which may take an address`, t.at);
        // `type("image/png")` in an image set names no file, and `local()` is refused by its name
        open.push({ close: ')', address: low === 'type' || low === 'local' ? null : inside ?? (rules.plainFunctions.has(low) ? null : low), face, rule: false });
        break;
      case 'delim':
        if (v === ':' && before?.type === 'ident') {
          const p = before.value.toLowerCase();
          if (p === 'javascript' || p === 'vbscript') add(`${p}: not allowed`, before.at); else if (rules.properties.has(p)) add(`property ${p} not allowed`, before.at);
        }
        if (v === '(' && before?.type === 'ident' && before.value.toLowerCase() === 'expression') add('expression( not allowed', before.at);
        if (v === '[') { const f = form(k); if (f === 'compared') add('selector reads form values', t.at); else if (f) forms.push(t.at); }
        if (v === '{' && outer) {
          const at = tokens[first].type === 'at'; // at the latest the `{` itself
          if (tokens[first].type === 'ident' && tokens[first].value.startsWith('--') && is(next(first + 1), ':')) loose(k); // `--x:{…}`, a rule to one reading and a custom property to the other
          open.push({ close: '}', address: null, face: face || (at && tokens[first].value.toLowerCase() === 'font-face'), rule: true, group: (!top || Boolean(top.group)) && at && GROUPS.test(tokens[first].value) });
          if (first < k && !at) {
            const prelude = tokens.slice(first, k), last = prelude.findLast((x) => x.type !== 'space')!;
            if (!prelude.every((x) => x.type === 'space' || (x.type === 'ident' && /^(from|to)$/i.test(x.value)) || (x.type === 'number' && x.value.endsWith('%')) || (x.type === 'delim' && x.value === ','))) count++;
            if (last.end - tokens[first].at > rules.maxSelector) add(`selector longer than ${rules.maxSelector} characters`, tokens[first].at);
            for (const f of forms) add('selector reads form values', f);
            if (reserved >= 0) add('selector targets a reserved command', reserved, 'reserved');
          }
          fresh();
        } else if (v in CLOSES) open.push({ close: CLOSES[v], address: inside, face, rule: false });
        else if (top?.close === v) { if (top.rule) loose(k); open.pop(); if (top.rule) fresh(); }
        else if (/^[)\]}]$/.test(v)) add(`a \`${v}\` that closes nothing`, t.at);
        else if (v === ';' && outer && rules.whole && (!top || top.group)) { loose(k + 1); fresh(); }
        else if (v === ';' && outer && (top || tokens[first].type === 'at')) fresh(); // outside a block it ends an at-rule only
        break;
    }
    if (reserved < 0 && (t.type === 'ident' || t.type === 'string') && RESERVED.test(v)) reserved = t.at;
    if (t.type !== 'space') before = t;
  });
  if (!open.length) loose(tokens.length);
  if (open.length) add(`a bracket that is never closed: \`${open.at(-1)!.close}\` is missing`);
  if (count > rules.maxRules) add(`${count} rules, more than ${rules.maxRules}`);
}
