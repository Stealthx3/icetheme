// SPDX-License-Identifier: MIT
// Plaza's hard-coded colours → named IceFin tokens (G1, option (a)). IceFin's screens stay IceFin's code, so
// the change to its stylesheet is written as a patch kept here (patches/icefin-player/), pinned to the commit
// it applies to, and never applied to IceFin's repository from icetheme. The names are the ones IceFin should
// keep. IceFin's engine writes each `color.<name>` token as `--icefin-color-<name>` and `…-channel` (R G B),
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

function parseLiteral(text: string): { rgb: string; alpha: string | null } {
  let m = /^#([0-9a-f]{3}|[0-9a-f]{6})$/i.exec(text);
  if (m) { const h = m[1].toLowerCase(); return { rgb: `#${h.length === 3 ? [...h].map((c) => c + c).join('') : h}`, alpha: null }; }
  m = /^rgba?\(\s*(\d{1,3})[\s,]+(\d{1,3})[\s,]+(\d{1,3})\s*(?:[,/]\s*([\d.]+)\s*)?\)$/.exec(text);
  if (!m) throw new Error(`a colour this tool can't read exactly: ${text}`);
  return { rgb: `#${[m[1], m[2], m[3]].map((v) => Number(v).toString(16).padStart(2, '0')).join('')}`, alpha: m[4] ?? null };
}

const cap = (s: string) => s[0].toUpperCase() + s.slice(1);
/** What a colour that serves one purpose in Plaza is called. */
const BY_COLOUR: Record<string, string> = {
  '#ffd166': 'recordLabel', '#2b1d4f': 'record', '#4a3880': 'recordGroove', '#120c22': 'recordDark', '#171025': 'recordEdge',
  '#3b2d63': 'recordRingLight', '#2c2244': 'recordRing', '#e0514a': 'recording',
  '#f2f4f7': 'discShine', '#c9d3da': 'discMid', '#b9c4cc': 'discDark', '#eef2f5': 'discLight', '#c3ced6': 'discSoft', '#7a8ea0': 'discLabel', '#3d4b58': 'discLabelDeep',
  '#282e36': 'dim', '#0b0c0e': 'blackout', '#2a3a4a': 'tvScreen', '#5a1430': 'stackCardDeep', '#111111': 'favouriteFrame',
  '#a3b8c8': 'initials', '#6f8798': 'initialsDeep', '#ff8787': 'dangerLight', '#e03131': 'serverDown', '#2f9e44': 'success',
  '#7ed957': 'channelTvshows', '#b388ff': 'channelMusic', '#5cc8f5': 'channelLivetv', '#1b8fd6': 'channelLivetvDeep',
};

/** The token a literal becomes: by where it is used first, then by its colour. */
export function nameLiteral(l: Literal): string {
  const pair = /^--pz-ch-([ab])$/.exec(l.prop);
  if (pair) {
    const deep = pair[1] === 'b' ? 'Deep' : '';
    const kind = /\.pz-k-([a-z]+)$/.exec(l.selector)?.[1];
    if (kind) return `channel${cap(kind)}${deep}`;
    if (l.selector.includes('.pz-nowplaying')) return `channelMusic${deep}`;
    if (l.selector.includes('.pz-si-face')) return `signInOther${deep}`;
    if (/\[data-pz\]$/.test(l.selector)) return `channelDefault${deep}`;
  }
  if (l.rgb === '#000000') return /shadow|filter|--pz-lift/.test(l.prop) ? 'shadow' : 'artShade';
  if (l.rgb === '#ffffff') return /^(color|--pz-ink-on)$/.test(l.prop) ? 'onArt' : 'gloss';
  const name = BY_COLOUR[l.rgb];
  if (!name) throw new Error(`styles.css:${l.line}: ${l.text} (${l.prop} of ${l.selector.slice(-60)}) has no name yet`);
  return name;
}

/** The stylesheet with every colour literal read from a token, and the tokens with today's values. */
export function rewriteLiterals(css: string): { css: string; tokens: NamedLiteral[] } {
  const tokens = new Map<string, NamedLiteral>();
  let out = '', from = 0;
  for (const l of colourLiterals(css)) {
    const name = nameLiteral(l), t = tokens.get(name);
    if (t && t.value !== l.rgb) throw new Error(`${name} would hold both ${t.value} and ${l.rgb} (styles.css:${l.line})`);
    if (t) t.uses++; else tokens.set(name, { name, value: l.rgb, uses: 1 });
    out += css.slice(from, l.start) + (l.alpha === null ? `var(--icefin-color-${name})` : `rgb(var(--icefin-color-${name}-channel) / ${l.alpha})`);
    from = l.end;
  }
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

/** Plaza's tokens.json with the new colours added after its last colour, its own formatting kept. */
export function addTokens(json: string, tokens: NamedLiteral[]): string {
  const anchor = /("tileEmpty": "#[0-9a-f]{6}")(\n)/;
  if (!anchor.test(json)) throw new Error('tokens.json: color.tileEmpty is not where the patch expects it');
  const own = JSON.parse(json).color;
  for (const t of tokens) if (t.name in own) throw new Error(`tokens.json already has color.${t.name}`);
  return json.replace(anchor, (_, a, nl) => `${a},${nl}${tokens.map((t) => `    "${t.name}": "${t.value}"`).join(',\n')}${nl}`);
}
