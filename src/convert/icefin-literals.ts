// SPDX-License-Identifier: MIT
// A theme's hard-coded colours → named IceFin tokens (G1, option (a)). Which colour becomes which token is data: one
// table per theme in src/convert/icefin-colours/. IceFin's screens stay IceFin's code, so the change to its stylesheet
// is written as a patch kept here (patches/icefin-player/), pinned to the commit it applies to, and never applied to
// IceFin's repository from icetheme. The names are the ones IceFin should keep. IceFin's engine writes each `color.<name>` token as `--icefin-color-<name>` and `…-channel` (R G B),
// so a translucent literal keeps its own strength in the stylesheet: rgb(var(--…-channel) / 0.25).

export interface NamedLiteral { name: string; value: string; uses: number }
export interface Literal { start: number; end: number; text: string; line: number; prop: string; selector: string; rgb: string; alpha: string | null }

/** Every colour literal used as a colour. `#000` in a mask is an opacity, not a colour, and is left alone. */
export function colourLiterals(css: string): Literal[] {
  const s = css.replace(/\/\*[\s\S]*?\*\//g, (c) => c.replace(/[^\n]/g, ' '));
  const out: Literal[] = [];
  for (const m of s.matchAll(/#[0-9a-fA-F]{3,8}\b|rgba?\([^()]*\)|hsla?\([^()]*\)/g)) {
    const at = m.index!, decl = Math.max(s.lastIndexOf(';', at), s.lastIndexOf('{', at));
    const before = s.slice(decl + 1, at);
    if (!before.includes(':')) continue; // an id in a selector, not a value
    const prop = before.split(':')[0].trim();
    if (/mask/.test(prop)) continue;
    const open = s.lastIndexOf('{', at), prev = Math.max(s.lastIndexOf('}', open), s.lastIndexOf('{', open - 1));
    const { rgb, alpha } = parseLiteral(m[0]);
    out.push({ start: at, end: at + m[0].length, text: m[0], line: s.slice(0, at).split('\n').length, prop, selector: s.slice(prev + 1, open).trim().replace(/\s+/g, ' '), rgb, alpha });
  }
  return out;
}

export function parseLiteral(text: string): { rgb: string; alpha: string | null } {
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (m) { const h = m[1].toLowerCase(); return { rgb: `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`, alpha: null }; }
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]+)\s*)?\)$/.exec(text);
  if (!m) throw new Error(`a colour this tool can't read exactly: ${text}`);
  return { rgb: `#${[m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`, alpha: m[4] ?? null };
}

/** One line of a theme's colour table: which literal it stands for, and what that becomes. The first line that fits counts. */
export interface ColourRow {
  colour: string;    // #rrggbb, whatever way the stylesheet writes it
  prop?: string;     // only in properties matching this expression
  in?: string;       // only under selectors matching this expression
  solid?: boolean;   // only where it has no strength of its own: a panel, not a wash of light
  token?: string;    // a colour the theme already has, `color.text`
  name?: string;     // or a new one, named after the table's prefix
  meaning?: string;
}
/** A theme's table, in src/convert/icefin-colours/. */
export interface ColourTable { theme: string; commit: string; prefix: string; description?: string; left?: Record<string, string>; preview: { layout: object; options: object }; 'styles.css': ColourRow[] }

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What IceFin calls a new colour: the table's prefix keeps two themes' names apart, since a profile gives each name one token. */
export const newName = (table: Pick<ColourTable, 'prefix'>, name: string) => (table.prefix ? table.prefix + cap(name) : name);

/**
 * The stylesheet with every colour literal read from a token, and the new tokens with today's values. `own` gives the
 * theme's own colours in each of its modes: a literal may become one only if it is that colour in every mode.
 */
export function rewriteLiterals(css: string, table: Pick<ColourTable, 'prefix' | 'styles.css'>, own: Record<string, string>[] = []): { css: string; tokens: NamedLiteral[] } {
  const rows = table['styles.css'].map((r) => ({ ...r, prop: r.prop && new RegExp(r.prop), in: r.in && new RegExp(r.in), used: 0 }));
  const tokens = new Map<string, NamedLiteral>();
  let out = '', from = 0;
  for (const l of colourLiterals(css)) {
    const at = `styles.css:${l.line}: ${l.text} (${l.prop} of ${l.selector.slice(-60)})`;
    const row = rows.find((r) => r.colour === l.rgb && (!r.prop || r.prop.test(l.prop)) && (!r.in || r.in.test(l.selector)) && (!r.solid || l.alpha === null));
    if (!row) throw new Error(`${at} is not in the theme's colour table`);
    row.used++;
    let name: string, whole = true;
    if (row.token) {
      name = row.token.replace(/^color\./, '');
      const now = own.map((m) => (m[row.token!] === undefined ? null : parseLiteral(m[row.token!])));
      if (!now.length || now.some((c) => c?.rgb !== l.rgb)) throw new Error(`${at} is not ${row.token} in every mode`);
      whole = now.every((c) => c!.alpha === null); // a translucent token, read whole, would bring its own strength
    } else {
      name = newName(table, row.name!);
      const t = tokens.get(name);
      if (own.some((m) => `color.${name}` in m)) throw new Error(`the theme already has color.${name}`);
      if (t && t.value !== l.rgb) throw new Error(`${name} would hold both ${t.value} and ${l.rgb} (styles.css:${l.line})`);
      if (t) t.uses++; else tokens.set(name, { name, value: l.rgb, uses: 1 });
    }
    out += css.slice(from, l.start) + (l.alpha !== null ? `rgb(var(--icefin-color-${name}-channel) / ${l.alpha})` : whole ? `var(--icefin-color-${name})` : `rgb(var(--icefin-color-${name}-channel))`);
    from = l.end;
  }
  const idle = rows.filter((r) => !r.used);
  if (idle.length) throw new Error(`the colour table has lines nothing uses: ${idle.map((r) => `${r.colour} ${r.token ?? r.name}`).join(', ')}`);
  return { css: out + css.slice(from), tokens: [...tokens.values()].sort((a, b) => (a.name < b.name ? -1 : 1)) };
}

/** Put the tokens' values back where the rewritten stylesheet reads them (the patch's own proof). */
export function expandTokens(css: string, tokens: Record<string, string>): string {
  const channel = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(' ');
  return css
    .replace(/var\(--icefin-color-([A-Za-z0-9]+)-channel\)/g, (m, n) => (tokens[n] ? channel(tokens[n]) : m))
    .replace(/var\(--icefin-color-([A-Za-z0-9]+)\)/g, (m, n) => tokens[n] ?? m);
}

/** Colour literals in one normal form, so `#fff` and `#ffffff`, or comma and space forms, compare equal. */
export const normalizeColours = (css: string) => css.replace(/#[0-9a-fA-F]{3}\b(?![0-9a-fA-F])|#[0-9a-fA-F]{6}\b|rgba?\(\s*\d[^()]*\)/g, (t) => { const { rgb, alpha } = parseLiteral(t); return alpha === null ? rgb : `${rgb}/${Number(alpha)}`; });

/** A theme's tokens.json with the new colours added after its last colour, its own formatting kept. */
export function addTokens(json: string, tokens: NamedLiteral[]): string {
  if (!tokens.length) return json;
  const own = JSON.parse(json).color ?? {}, last = Object.keys(own).at(-1);
  const block = json.indexOf('"color": {'), line = last === undefined || block < 0 ? null : new RegExp(`^ {4}"${last}": .*[^,\\n]$`, 'm').exec(json.slice(block));
  if (!line) throw new Error('tokens.json: its colours are not where the patch expects them');
  for (const t of tokens) if (t.name in own) throw new Error(`tokens.json already has color.${t.name}`);
  const end = block + line.index + line[0].length;
  return `${json.slice(0, end)},\n${tokens.map((t) => `    "${t.name}": "${t.value}"`).join(',\n')}${json.slice(end)}`;
}
