// SPDX-License-Identifier: MIT
// Draws the before and after pictures and writes the tables of docs/themes/contrast-proposals.md from pairs.mjs.
//   npm run build && node scripts/proposals/build.mjs [--check]
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../../dist/src/spec.js';
import { directorySource } from '../../dist/src/source.js';
import { loadModel } from '../../dist/src/model.js';
import { groundsOf } from '../../dist/src/check/index.js';
import { toSrgb } from '../../dist/src/color.js';
import { packs, icerom } from './pairs.mjs';
import { contrast, distance, hexOf, over } from './nearest.mjs';

const split = (c) => { const [hex, a] = c.split('@'); return [hex, a ? Number(a) : 1]; };
const shown = (c, ground) => { const [hex, a] = split(c); return a < 1 ? over(hex, a, ground) : hex; };
/** The lowest contrast of one side of a row. */
export const lowest = ({ fg, on }) => Math.min(...on.map((g) => contrast(shown(fg, g), g)));
const fix = (n) => n.toFixed(2); // as the checker rounds
const worstOn = ({ fg, on }) => on.reduce((w, g) => (contrast(shown(fg, g), g) < contrast(shown(fg, w), w) ? g : w));
const xml = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const nice = (c) => { const [hex, a] = split(c); return a < 1 ? `${hex} at ${Math.round(a * 100)}%` : hex; };

/** IceRom's light grounds: what its translucent cards really show as. */
export const grounds = (theme) => {
  const v = loadModel(directorySource(path.join(ROOT, `packs/icerom-${theme}`))).variants.find((x) => x.key === 'scheme=light').resolution;
  const col = (id) => { const t = v.get(id); return t?.type === 'color' ? t.value : null; };
  const on = (id) => [...new Set(groundsOf(id, col).map((c) => hexOf(toSrgb(c).slice(0, 3).map((x) => x * 255))))];
  return { page: on('color.background'), card: on('color.surface'), raised: on('color.surface.raised') };
};

const swatch = (x, y, side, { mark, large }, g = worstOn(side), inner) => {
  const c = shown(side.fg, g);
  const what = inner ? `<rect x="${x + 14}" y="${y + 10}" width="64" height="24" fill="#008a00" stroke="${c}" stroke-width="9"/><rect x="${x + 14}" y="${y + 10}" width="64" height="24" fill="#008a00" stroke="${inner}" stroke-width="5"/>` : large ? `<text x="${x + 14}" y="${y + 33}" font-size="30" font-weight="bold" fill="${c}">Movies</text>` : mark
    ? `<rect x="${x + 14}" y="${y + 10}" width="64" height="24" rx="6" fill="none" stroke="${c}" stroke-width="5"/><circle cx="${x + 100}" cy="${y + 22}" r="8" fill="${c}"/>`
    : `<text x="${x + 14}" y="${y + 29}" font-size="20" fill="${c}">Sample text</text>`;
  return `<rect x="${x}" y="${y}" width="140" height="44" rx="6" fill="${g}" stroke="#c8c8c8"/>${what}<text x="${x + 148}" y="${y + 28}" font-size="15">${fix(lowest(side))}</text>`;
};
const frame = (w, h, title, desc, body) => `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" font-family="sans-serif" font-size="15" fill="#202020">\n<title>${title}</title>\n<desc>${desc}</desc>\n<rect width="${w}" height="${h}" fill="#ffffff"/>\n${body.join('\n')}\n</svg>\n`;

function pairsPicture(list, title) {
  const out = []; let y = 16;
  for (const p of list) {
    out.push(`<text x="16" y="${y + 20}" font-size="18" font-weight="bold">${xml(p.name)}</text><text x="380" y="${y + 20}">Today</text><text x="590" y="${y + 20}">Proposed</text>`);
    y += 32;
    for (const r of p.rows) { out.push(`<text x="16" y="${y + 20}">${xml(r.pair)}</text><text x="16" y="${y + 38}" font-size="13" fill="#555555">${r.mode}, needs ${r.need}</text>`, swatch(380, y, r.before, r, undefined, r.inner), swatch(590, y, r.after, r, String(r.before.on) === String(r.after.on) ? worstOn(r.before) : undefined, r.inner)); y += 54; }
    y += 14;
  }
  return frame(800, y, title, 'Each weak colour pair on the ground where it is weakest today, as it is and as proposed, with its lowest contrast on any ground. Samples, not screens.', out);
}
function iceromPicture() {
  const out = ['<text x="170" y="28" font-size="18" font-weight="bold">Today</text><text x="590" y="28" font-size="18" font-weight="bold">Proposed</text>'];
  icerom.themes.forEach((t, i) => {
    const y = 44 + i * 92, g = grounds(t);
    out.push(`<text x="16" y="${y + 44}" font-size="17">${t[0].toUpperCase() + t.slice(1)}</text>`);
    [icerom.today, t === 'handheld' ? icerom.handheld : icerom.stock].forEach((set, k) => {
      const x = 170 + k * 420;
      out.push(`<rect x="${x}" y="${y}" width="400" height="80" rx="6" fill="${g.page[0]}"/><rect x="${x + 8}" y="${y + 8}" width="384" height="64" rx="6" fill="${g.card[0]}"/>`);
      Object.entries(set).forEach(([n, c], j) => out.push(`<circle cx="${x + 24 + j * 94}" cy="${y + 27}" r="6" fill="${c}"/><text x="${x + 34 + j * 94}" y="${y + 32}" font-size="15" fill="${c}">${n}</text><text x="${x + 18 + j * 94}" y="${y + 58}" font-size="15" fill="${c}">Aa 123</text>`));
    });
  });
  return frame(1006, 44 + icerom.themes.length * 92 + 8, 'IceRom\'s status colours in light mode', 'Success, warning, error and info on a card of each of eight IceRom themes, today and as proposed.', out);
}

const pairTable = (p) => ['| Pair | Mode | Today | Lowest | Proposed | Lowest then | Step | What changes in the app |', '| --- | --- | --- | --- | --- | --- | --- | --- |',
  ...p.rows.map((r) => {
    const same = r.before.fg === r.after.fg, a = same ? r.before.on[0] : r.before.fg, b = same ? r.after.on[0] : r.after.fg;
    const both = !same && r.before.on[0] !== r.after.on[0];
    const step = distance(shown(a, r.before.on[0]), shown(b, r.after.on[0]));
    return `| ${r.pair}${r.finds ? ' ✓' : ''} | ${r.mode} | ${same ? 'ground ' : ''}\`${nice(a)}\` | ${fix(lowest(r.before))} | ${same ? 'ground ' : ''}\`${nice(b)}\`${both ? ` on \`${r.after.on[0]}\`` : ''}${r.floor && r.floor !== r.after.fg ? ` (\`${r.floor}\`)` : ''} | ${fix(lowest(r.after))} | ${step.toFixed(0)} | ${r.change} |`;
  })].join('\n');
const all = (t) => Object.values(grounds(t)).flat();
function iceromTable() {
  const names = Object.keys(icerom.today), seven = icerom.themes.filter((t) => t !== 'handheld');
  const low = (c, ts) => Math.min(...ts.flatMap(all).map((g) => contrast(c, g)));
  const values = (label, set, floor, ts) => names.map((n) => `| ${label} | ${n} | \`${icerom.today[n]}\` | ${fix(low(icerom.today[n], ts))} | \`${set[n]}\` (\`${floor[n]}\`) | ${fix(low(set[n], ts))} | ${distance(icerom.today[n], set[n]).toFixed(0)} |`);
  return ['| Themes | Colour | Today | Lowest | Proposed | Lowest then | Step |', '| --- | --- | --- | --- | --- | --- | --- |', ...values('The seven', icerom.stock, icerom.floor.stock, seven), ...values('Handheld', icerom.handheld, icerom.floor.handheld, ['handheld']), '',
    '| Theme | Success | Warning | Error | Info |', '| --- | --- | --- | --- | --- |',
    ...icerom.themes.map((t) => `| ${t[0].toUpperCase() + t.slice(1)} | ${names.map((n) => `${fix(low(icerom.today[n], [t]))} → ${fix(low((t === 'handheld' ? icerom.handheld : icerom.stock)[n], [t]))}`).join(' | ')} |`)].join('\n');
}

/** Every file the script writes, by path. */
export function files() {
  const page = 'docs/themes/contrast-proposals.md';
  let md = fs.readFileSync(path.join(ROOT, page), 'utf8');
  for (const [key, table] of [...packs.map((p) => [p.id, pairTable(p)]), ['icerom', iceromTable()]]) {
    const at = new RegExp(`(<!-- table ${key} -->\\n)[\\s\\S]*?(<!-- end -->)`);
    if (!at.test(md)) throw new Error(`${page} has no place for the table ${key}`);
    md = md.replace(at, (_, a, b) => `${a}\n${table}\n\n${b}`);
  }
  return {
    [page]: md,
    'docs/themes/contrast-icebreaker.svg': pairsPicture(packs.slice(0, 1), 'IceBreaker\'s weak colour pairs, before and after'),
    'docs/themes/contrast-icefin.svg': pairsPicture(packs.slice(1), 'IceFin\'s weak colour pairs, before and after'),
    'docs/themes/contrast-icerom.svg': iceromPicture(),
  };
}

if (process.argv[1] === import.meta.filename) {
  const check = process.argv.includes('--check'); let stale = 0;
  for (const [f, text] of Object.entries(files())) {
    const at = path.join(ROOT, f);
    if (fs.existsSync(at) && fs.readFileSync(at, 'utf8') === text) continue;
    if (check) { console.error(`${f} is out of date`); stale++; } else { fs.writeFileSync(at, text); console.log(`wrote ${f}`); }
  }
  process.exit(stale ? 1 : 0);
}
