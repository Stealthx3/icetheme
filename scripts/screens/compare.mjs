#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Judges what capture.mjs shot: is the pack's picture the app's own? Writes report.md, report.json and, for each screen,
// a sheet with the app, the pack and where they differ. Exit 0 only when every screen matches.
// Usage: npx tsc -p . && node scripts/screens/compare.mjs icerom|icefin <the --out folder>
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { pickTheme } from './looks.mjs';
import { diffPixels, readPng, sheet, writePng } from './png.mjs';
import { parsePart } from '../../dist/src/convert/icerom.js';
import { parseRelative, sameValue } from '../../dist/src/convert/css.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../..');
const readJson = (p) => JSON.parse(fs.readFileSync(p, 'utf8'));

/**
 * One screen's verdict, from its four pictures and what the page reported.
 * unsteady: the app doesn't match itself, so nothing can be said. blind: the control looks like the app, so this screen
 * can't tell whether the pack was drawn. Both need another look, and neither passes.
 */
export function judge(pics, rule) {
  const { app, control, pack, again } = pics, d = (a, b) => diffPixels(a, b, rule.tolerance);
  const own = d(app, again), seen = d(app, control), diff = d(app, pack);
  const verdict = own.count ? 'unsteady' : seen.share < rule.control ? 'blind' : diff.count ? 'different' : 'same';
  return { verdict, own, control: seen.share, diff };
}

const bare = (css) => css.replace(/\s+/g, ' ').trim().toLowerCase(), channels = (css) => (/^\d+(\.\d+)?([ ,]+\d+(\.\d+)?){2}$/.test(css) ? `rgb(${css.trim().split(/[ ,]+/).join(', ')})` : css);
/** The targets that hold another value with the pack than with the app's theme, whatever way each is written. */
export function valueDiffs(app, pack, targets) {
  const out = [], kinds = new Map(targets.map((t) => [t.target.name, t]));
  for (const [root, names] of Object.entries(app)) for (const [name, a] of Object.entries(names)) {
    const b = pack[root]?.[name] ?? '', t = kinds.get(name) ?? { type: 'color', target: { name } };
    const own = a ? t.target.ownFonts : undefined; // the receiver writes the app's own fonts after the pack's list (R5)
    if (!own && bare(a) === bare(b)) continue;
    const read = (css) => parseRelative(css) ?? parsePart(t.type, t.target, channels(css)), y = read(b); let x = read(a);
    if (own && x) x = [...x, ...own];
    if (x === null || y === null || !sameValue(x, y)) out.push({ root, name, app: a, pack: b });
  }
  return out;
}

export function compare(app, dir, rule) {
  const run = readJson(path.join(dir, 'run.json')), fixture = readJson(path.join(ROOT, app.fixture)), targets = fixture.targets, rows = [];
  fs.mkdirSync(path.join(dir, 'sheets'), { recursive: true });
  for (const [id, looks] of Object.entries(run.shots)) {
    const pics = Object.fromEntries(['app', 'control', 'pack', 'again'].map((l) => [l, readPng(fs.readFileSync(path.join(dir, l, `${id}.png`)))]));
    const j = judge(pics, rule), moved = Object.entries(looks).filter(([, s]) => !s.steady).map(([l]) => l);
    if (moved.length) j.verdict = 'unsteady';
    rows.push({ id, ...j, moved, values: valueDiffs(looks.app.values, looks.pack.values, targets) });
    if (Number.isFinite(j.diff.count)) fs.writeFileSync(path.join(dir, 'sheets', `${id}.png`), writePng(sheet(pics.app, pics.pack, rule.tolerance)));
  }
  const pass = rows.length > 0 && rows.every((r) => r.verdict === 'same' && !r.values.length), pct = (x) => `${(x * 100).toFixed(1)}%`;
  const bad = new Map(); for (const r of rows) for (const v of r.values) { const k = `${v.name}\u0000${v.app}\u0000${v.pack}`; bad.set(k, [...(bad.get(k) ?? []), r.id]); }
  const md = [`# ${run.pack} against ${run.theme}`, '', `**${pass ? 'Same on every screen' : `${rows.filter((r) => r.verdict === 'same' && !r.values.length).length} of ${rows.length} screens the same`}.** A pixel counts as different when a channel is more than ${rule.tolerance} of 255 away. Drawn by ${run.browser}.`, '',
    '| Screen | Verdict | Pixels different | Where (x, y, width, height) | Largest step | Control differs by | Values different |', '| --- | --- | --- | --- | --- | --- | --- |',
    ...rows.map((r) => `| ${r.id} | ${r.verdict}${r.moved.length ? ` (${r.moved.join(', ')})` : ''} | ${r.diff.size ?? r.diff.count} | ${r.diff.box?.join(', ') ?? ''} | ${r.diff.largest} | ${pct(r.control)} | ${r.values.length} |`),
    ...(bad.size ? ['', '## Values that differ', '', '| Target | App | Pack | Screens |', '| --- | --- | --- | --- |', ...[...bad].map(([k, ids]) => { const [n, a, b] = k.split('\u0000'); return `| \`${n}\` | \`${a || 'not set'}\` | \`${b || 'not set'}\` | ${new Set(ids).size} |`; })] : []),
    ...(fixture.ahead ? [`\nThe app's own pictures carry the corrections this pack is ahead of it by (${fixture.ahead.why}).`] : []),
    ...Object.entries(run.notes).map(([k, v]) => `\n${k}: ${[v].flat().join(', ') || 'none'}`)].join('\n');
  fs.writeFileSync(path.join(dir, 'report.md'), `${md}\n`);
  fs.writeFileSync(path.join(dir, 'report.json'), `${JSON.stringify({ pass, browser: run.browser, rule, rows }, null, 1)}\n`);
  return { pass, rows, md };
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [name, dir] = process.argv.slice(2), plan = readJson(path.join(ROOT, 'scripts/screens/plan.json'));
  if (!plan.apps[name] || !dir) { console.error('compare: icerom|icefin and the folder capture.mjs wrote'); process.exit(2); }
  const r = compare(pickTheme(plan, name, readJson(path.join(dir, 'run.json')).theme), dir, plan.rule);
  console.log(r.md); process.exit(r.pass ? 0 : 1);
}
