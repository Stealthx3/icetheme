#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// icetheme-convert: the theme thread's converters. Reads an app's themes straight from its repository at a
// pinned commit (`git show <ref>:<path>`), never from a working tree, and writes an IceTheme pack.
//
//   icetheme-convert icerom --repo <romm-themeable> --ref <commit> --profile profiles/icerom.json --out <dir>
//       [--pack <built-in id>]        a built-in pack; without it, IceRom's stock look ("icerom-default")
//       --license <spdx>               the converted pack's licence (required: an app's themes and art may differ)
//       [--license-file <repo path>]   the licence text in the app repository, written as assets/license.txt
//       [--expected <file.json>]      also write what IceRom draws for every target, for the fidelity test
//
//   icetheme-convert icefin --repo <icefin-player> --ref <commit> --theme plaza --profile profiles/icefin.json --out <dir>
//       --license <spdx> [--license-file <repo path>] [--expected <file.json>]
//       [--patch <file.patch>]        also write the patch that names the theme's hard-coded colours in IceFin
//   icetheme-convert icebreaker --repo <icebreaker-client> --ref <commit> --profile profiles/icebreaker.json --out <dir>
//       --license <spdx> [--license-file <repo path>] [--expected <file.json>]
//   icetheme-convert icefin-patch-check --repo <icefin-player> --ref <commit> --patch <file.patch>
//       does the patch still apply at that commit? Works on a temporary copy; IceFin's repository is only read.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
import { directorySource } from '../source.ts';
import { ROOT } from '../spec.ts';
import { loadModel } from '../model.ts';
import { drawPreview } from '../preview.ts';
import { convertIceBreaker } from './icebreaker.ts';
import { convertIceFin, resolveTheme, type IceFinTheme } from './icefin.ts';
import { addTokens, rewriteLiterals, type ColourTable, type NamedLiteral } from './icefin-literals.ts';
import { convertIceRom, type IceRomStock, type IceRomTheme, type Scheme } from './icerom.ts';

function parse(argv: string[]) {
  const args: string[] = [], flags: Record<string, string> = {};
  for (let i = 0; i < argv.length; i++) {
    if (argv[i].startsWith('--')) { const v = argv[i + 1]; if (v === undefined) throw new Error(`${argv[i]} needs a value`); flags[argv[i].slice(2)] = v; i++; }
    else args.push(argv[i]);
  }
  return { args, flags };
}

export function gitShow(repo: string, ref: string, rel: string): Buffer {
  if (!/^[0-9a-f]{7,40}$/.test(ref)) throw new Error('--ref must be a commit hash, so the conversion is reproducible');
  if (rel.split('/').includes('..') || rel.startsWith('/')) throw new Error(`${rel} leaves the repository`);
  return execFileSync('git', ['-C', repo, 'show', `${ref}:${rel}`], { maxBuffer: 64 * 1024 * 1024 });
}

/** Vuetify's two themes from RomM's `frontend/src/styles/themes.ts`: each `colors` block plus the shared colours. */
export function parseVuetifyThemes(src: string): Record<Scheme, Record<string, string>> {
  const block = (re: RegExp) => { const m = re.exec(src); if (!m) throw new Error('themes.ts: a block is missing'); return m[1]; };
  const pairs = (body: string) => Object.fromEntries([...body.matchAll(/"?([a-z][a-z-]*)"?\s*:\s*"(#[0-9a-fA-F]{3,8})"/g)].map((m) => [m[1], m[2].toLowerCase()]));
  const common = pairs(block(/const commonColors = \{([\s\S]*?)\};/));
  const scheme = (name: Scheme) => ({ ...common, ...pairs(block(new RegExp(`export const ${name} = \\{[\\s\\S]*?colors: \\{([\\s\\S]*?)\\}`))) });
  return { dark: scheme('dark'), light: scheme('light') };
}

export function iceRomStock(repo: string, ref: string): IceRomStock {
  const catalog = JSON.parse(gitShow(repo, ref, 'themeable/catalog/tokens.json').toString('utf8')).tokens;
  const vuetify = parseVuetifyThemes(gitShow(repo, ref, 'frontend/src/styles/themes.ts').toString('utf8'));
  // Vuetify picks white or black text for each ground from RomM's own colours: white on the dark ones, black on the light ones
  for (const g of ['background', 'surface', 'toplayer']) { vuetify.dark[`on-${g}`] = '#ffffff'; vuetify.light[`on-${g}`] = '#000000'; }
  const themeColor = /<meta name="theme-color" content="(#[0-9a-fA-F]{6})"/.exec(gitShow(repo, ref, 'frontend/index.html').toString('utf8'))?.[1];
  if (!themeColor) throw new Error('index.html: no theme-color');
  return { ref, catalog, vuetify, themeColor };
}

/** RomM's own credit: its licence names no copyright holder beyond the project and its contributors. */
export const STOCK_CREDIT = 'RomM is free software under the GNU Affero General Public License v3.0; copyright the RomM contributors. These files are unmodified.';

/** IceRom's stock look as a theme: no token changes, RomM's own sign-in art. */
export const STOCK_THEME: IceRomTheme = {
  id: 'icerom-default', name: 'IceRom', version: '1.0.0', author: 'IceRom',
  description: "IceRom's own look (RomM 5.4.1 with romm-themeable 2.0.5), converted from its stock tokens, Vuetify palette and sign-in art so that applying it changes nothing.",
  assets: { '/assets/auth_background.svg': 'frontend/assets/auth_background.svg', '/assets/auth_background_static.svg': 'frontend/assets/auth_background_static.svg' },
};

// ---------------------------------------------------------------- IceFin Player
export const ICEFIN_CREDIT = 'IceFin Player is free software under the GNU General Public License v2.0, as inherited from Jellyfin Desktop; copyright its contributors.\nEvery sound and piece of music here is synthesised by IceFin Player\'s own scripts, with nothing recorded or sampled, so those scripts are its source.\nThe files are unmodified.';
/** What makes each generated asset, at the pinned commit. */
export const iceFinRecipe = (theme: string) => (rel: string) => (rel.startsWith('sounds/') ? 'scripts/icefin/theme-sounds.py' : `scripts/icefin/theme_music/${theme}.py with synth.py, rendered by scripts/icefin/theme-music.py`);
const fullCommit = (repo: string, ref: string) => execFileSync('git', ['-C', repo, 'rev-parse', '--verify', `${ref}^{commit}`], { encoding: 'utf8' }).trim();

const colours = (file: string) => JSON.parse(fs.readFileSync(path.join(ROOT, 'src/convert/icefin-colours', file), 'utf8'));
/** The table that says what a theme's hard-coded colours become. */
export function iceFinColours(id: string): ColourTable {
  if (!fs.existsSync(path.join(ROOT, 'src/convert/icefin-colours', `${id}.json`))) throw new Error(`${id} has no colour table yet: see src/convert/icefin-colours/README.md`);
  return colours(`${id}.json`);
}

/** A theme of IceFin Player at a commit, with the colours its stylesheet hard-codes given names. */
export function iceFinTheme(repo: string, ref: string, id: string): { theme: IceFinTheme; colours: NamedLiteral[]; before: Record<string, string>; after: Record<string, string> } {
  const dir = `themes/${id}`, text = (f: string) => gitShow(repo, ref, `${dir}/${f}`).toString('utf8');
  const before = { [`${dir}/styles.css`]: text('styles.css'), [`${dir}/tokens.json`]: text('tokens.json') };
  const manifest = JSON.parse(text('theme.json')), tokens = JSON.parse(before[`${dir}/tokens.json`]);
  const modes = [null, ...Object.keys(manifest.schemes ?? {})].map((s) => resolveTheme({ manifest, tokens }, s));
  const table = iceFinColours(id), r = rewriteLiterals(before[`${dir}/styles.css`], table, modes);
  const after = { [`${dir}/styles.css`]: r.css, [`${dir}/tokens.json`]: addTokens(before[`${dir}/tokens.json`], r.tokens) };
  // the theme's own files and IceFin's are all that can read a token
  const reads = (token: string) => spawnSync('git', ['-C', repo, 'grep', '-qwF', '-e', `--icefin-${token.replace('.', '-')}`, '-e', `--icefin-${token.replace('.', '-')}-channel`, ref, '--', dir, 'native', 'src']).status === 0;
  const { $comment: _, commit: __, ...unset } = colours('unset.json');
  return { theme: { manifest, tokens, unset, reads, ...(table.left ? { left: table.left } : {}), extra: Object.fromEntries(r.tokens.map((t) => [t.name, t.value])) }, colours: r.tokens, before, after };
}

/** The unified diff from `before` to `after`, with a header saying what it applies to. */
export function iceFinPatch(commit: string, id: string, before: Record<string, string>, after: Record<string, string>): string {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-patch-'));
  try {
    for (const [side, files] of [['a', before], ['b', after]] as const) for (const [rel, data] of Object.entries(files)) { const f = path.join(tmp, side, rel); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); }
    const r = spawnSync('git', ['diff', '--no-index', '--no-prefix', '--no-color', '--no-ext-diff', '--diff-algorithm=myers', '-U3', 'a', 'b'], { cwd: tmp, encoding: 'utf8', maxBuffer: 64 * 1024 * 1024, env: { ...process.env, GIT_CONFIG_GLOBAL: '/dev/null', GIT_CONFIG_NOSYSTEM: '1' } });
    if (r.status !== 1) throw new Error(`git diff failed: ${r.stderr}`);
    return [
      `IceFin Player, themes/${id}: the colours its stylesheet hard-codes become named tokens (G1, option (a)).`,
      `Applies-To: icefin-player ${commit}`,
      'Every token holds the colour the stylesheet had, so nothing looks different. Generated by icetheme-convert;',
      'kept in icetheme for IceFin Player to take up (refinement R1), never applied to its repository from here.',
      '', r.stdout].join('\n');
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

/** Why a patch does not apply to the files `read` gives, or null when it does. Everything happens in a temporary folder. */
export function patchProblem(patch: string, read: (rel: string) => Buffer): string | null {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'icetheme-apply-'));
  try {
    for (const rel of [...patch.matchAll(/^--- a\/(.+)$/gm)].map((m) => m[1])) {
      if (rel.split('/').includes('..')) return `${rel} leaves the repository`;
      const f = path.join(tmp, rel); fs.mkdirSync(path.dirname(f), { recursive: true });
      try { fs.writeFileSync(f, read(rel)); } catch { return `${rel} does not exist there`; }
    }
    const r = spawnSync('git', ['apply', '--check', '-'], { cwd: tmp, input: patch, encoding: 'utf8', env: { ...process.env, GIT_CEILING_DIRECTORIES: path.dirname(tmp) } });
    return r.status === 0 ? null : r.stderr.trim().split('\n').slice(0, 3).join('; ') || 'git apply failed';
  } finally { fs.rmSync(tmp, { recursive: true, force: true }); }
}

function mainIceFin(flags: Record<string, string>): number {
  if (!flags.repo || !flags.ref || !flags.theme || !flags.profile || !flags.out || !flags.license || !/^[a-z][a-z-]*$/.test(flags.theme)) {
    console.error('usage: icetheme-convert icefin --repo <dir> --ref <commit> --theme <id> --profile <profile.json> --out <dir> --license <spdx> [--license-file <repo path>] [--expected <file>] [--patch <file>]');
    return 2;
  }
  const { repo, ref, theme: id } = flags, commit = fullCommit(repo, ref), table = iceFinColours(id);
  const src = iceFinTheme(repo, ref, id);
  const r = convertIceFin(src.theme, JSON.parse(fs.readFileSync(flags.profile, 'utf8')), (rel) => gitShow(repo, ref, `themes/${id}/${rel}`), {
    license: flags.license, ...(flags['license-file'] ? { licenseText: gitShow(repo, ref, flags['license-file']) } : {}),
    source: { repository: 'https://github.com/Stealthx3/icefin-player', ref: commit, path: `themes/${id}`, credit: ICEFIN_CREDIT }, recipe: iceFinRecipe(id), ...(table.description ? { description: table.description } : {}),
  });
  for (const p of r.pending) console.log(`pending ${p.target}: ${p.value} (${p.why}); now: ${p.now}`);
  for (const p of r.problems) console.log(`problem ${p}`);
  if (r.unread.length) console.log(`left out, since this theme never reads them: ${r.unread.join(', ')}`);
  writeFiles(flags.out, r.files);
  // the generator draws shared layouts only, so the table names the nearest one
  const model = loadModel(directorySource(path.resolve(flags.out)));
  model.manifest = { ...model.manifest, ...table.preview };
  writeFiles(flags.out, new Map([['preview/layout.svg', drawPreview(model)]]));
  if (flags.expected) fs.writeFileSync(flags.expected, `${JSON.stringify({ app: 'icefin', repository: 'icefin-player', ref, theme: id, pending: r.pending, targets: r.expected }, null, 1)}\n`);
  if (flags.patch) { fs.mkdirSync(path.dirname(path.resolve(flags.patch)), { recursive: true }); fs.writeFileSync(flags.patch, iceFinPatch(commit, id, src.before, src.after)); }
  console.log(`converted icefin-${id}: ${r.files.size + 1} files, ${r.expected.length} targets, ${src.colours.length} named colours, ${r.pending.length} pending, ${r.problems.length} problem(s)`);
  return r.problems.length ? 1 : 0;
}

// ---------------------------------------------------------------- IceBreaker
export const ICEBREAKER_REPOSITORY = 'https://github.com/Stealthx3/icebreaker-client';

function mainIceBreaker(flags: Record<string, string>): number {
  if (!flags.repo || !flags.ref || !flags.profile || !flags.out || !flags.license) {
    console.error('usage: icetheme-convert icebreaker --repo <dir> --ref <commit> --profile <profile.json> --out <dir> --license <spdx> [--license-file <repo path>] [--expected <file>]');
    return 2;
  }
  const { repo, ref } = flags;
  const r = convertIceBreaker(JSON.parse(gitShow(repo, ref, 'design-system-docs/tokens.json').toString('utf8')), JSON.parse(fs.readFileSync(flags.profile, 'utf8')), {
    license: flags.license, ...(flags['license-file'] ? { licenseText: gitShow(repo, ref, flags['license-file']) } : {}), source: { repository: ICEBREAKER_REPOSITORY, ref: fullCommit(repo, ref) },
  });
  for (const p of r.problems) console.log(`problem ${p}`);
  writeFiles(flags.out, r.files);
  writeFiles(flags.out, new Map([['preview/layout.svg', drawPreview(loadModel(directorySource(path.resolve(flags.out))))]]));
  if (flags.expected) fs.writeFileSync(flags.expected, `${JSON.stringify({ app: 'icebreaker', repository: 'icebreaker-client', ref, theme: 'default', targets: r.expected }, null, 1)}\n`);
  console.log(`converted icebreaker-default: ${r.files.size + 1} files, ${r.expected.length} targets, ${r.problems.length} problem(s)`);
  return r.problems.length ? 1 : 0;
}

function writeFiles(dir: string, files: Map<string, string | Buffer>) {
  const out = path.resolve(dir);
  for (const [rel, data] of files) {
    const f = path.resolve(out, rel);
    if (!f.startsWith(out + path.sep)) throw new Error(`refusing to write ${rel} outside --out`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, data);
  }
}

/** Corrections made here ahead of IceRom, so never part of the pinned commit. Today: the high-contrast themes' text on the
 *  classic screens, which IceRom draws white on white or black on black (exchange row 20). The same values wait as a patch
 *  for IceRom; once it carries them, convert from that commit and remove these. */
export const AHEAD: Record<string, { why: string; vuetify: Record<string, string>; mediumEmphasis: Record<Scheme, string> }> = Object.fromEntries(Object.entries<Record<string, string>>({
  'contrast-dark': { 'on-background': '#ffffff', 'on-surface': '#ffffff', toplayer: '#171717', 'on-toplayer': '#ffffff', 'romm-red': '#ff7a7a' },
  'contrast-light': { 'on-background': '#000000', 'on-surface': '#000000', toplayer: '#f3f3f3', 'on-toplayer': '#000000', 'romm-red': '#a50e0e', 'romm-green': '#0a5424' },
}).map(([id, vuetify]) => [id, { why: 'exchange row 20: text on the classic screens', vuetify, mediumEmphasis: { dark: '0.7', light: '0.7' } }]));

/** One of IceRom's built-in packs as a theme, under the id `icerom-<id>`. */
export function iceRomBuiltIn(repo: string, ref: string, id: string): { theme: IceRomTheme; read: (rel: string) => Buffer } {
  const dir = `themeable/packs/${id}`, theme = JSON.parse(gitShow(repo, ref, `${dir}/theme.json`).toString('utf8'));
  const ahead = AHEAD[id];
  if (ahead) {
    for (const s of ['dark', 'light'] as const) theme.vuetify[s] = { ...theme.vuetify[s], ...ahead.vuetify };
    theme.mediumEmphasis = ahead.mediumEmphasis;
    theme.changedHere = `Changed here, ahead of IceRom, so that text on its classic screens can be read: ${Object.keys(ahead.vuetify).join(', ')}\nand the strength of secondary text. Every other value is the theme's own at that commit.`;
  }
  return { theme: { ...theme, id: `icerom-${id}` }, read: (rel) => gitShow(repo, ref, `${dir}/${rel}`) };
}
export const BUILT_IN_CREDIT = "Drawn for IceRom's theme module (romm-themeable), which is part of a fork of RomM and under RomM's licence.\nThese files are unmodified.";
/** Everything a conversion records about where a theme comes from. */
export const iceRomSource = (repo: string, ref: string, builtIn?: string) => ({
  app: builtIn ? `IceRom's built-in theme ${builtIn} (themeable/packs/${builtIn})` : 'RomM, as carried in IceRom (romm-themeable)',
  repository: 'https://github.com/Stealthx3/romm-themeable (RomM upstream: https://github.com/rommapp/romm)',
  ref: fullCommit(repo, ref), credit: builtIn ? BUILT_IN_CREDIT : STOCK_CREDIT,
});

export function main(argv: string[]): number {
  let parsed;
  try { parsed = parse(argv); } catch (e) { console.error((e as Error).message); return 2; }
  const { args, flags } = parsed;
  if (args[0] === 'icefin') return mainIceFin(flags);
  if (args[0] === 'icebreaker') return mainIceBreaker(flags);
  if (args[0] === 'icefin-patch-check') {
    if (!flags.repo || !flags.ref || !flags.patch) { console.error('usage: icetheme-convert icefin-patch-check --repo <dir> --ref <commit> --patch <file>'); return 2; }
    // a branch name or an unknown commit says nothing about the patch: stop before judging it
    const ref = flags.ref; if (!/^[0-9a-f]{7,40}$/.test(ref)) { console.error(`--ref must be a commit hash, not ${ref}: the patch was not checked`); return 2; }
    if (spawnSync('git', ['-C', flags.repo, 'cat-file', '-e', `${ref}^{commit}`]).status !== 0) { console.error(`${flags.repo} has no commit ${ref}: the patch was not checked`); return 2; }
    const why = patchProblem(fs.readFileSync(flags.patch, 'utf8'), (rel) => gitShow(flags.repo, flags.ref, rel));
    console.log(why ? `the patch does NOT apply at ${flags.ref}: ${why}\nConvert again from that commit (icetheme-convert icefin --ref ${flags.ref} --patch …) and review what changed.` : `the patch applies at ${flags.ref}`);
    return why ? 1 : 0;
  }
  if (args[0] !== 'icerom' || !flags.repo || !flags.ref || !flags.profile || !flags.out || !flags.license) {
    console.error('usage: icetheme-convert icerom --repo <dir> --ref <commit> --profile <profile.json> --out <dir> --license <spdx> [--license-file <repo path>] [--pack <id>] [--expected <file>]');
    return 2;
  }
  const { repo, ref } = flags;
  const stock = iceRomStock(repo, ref);
  const profile = JSON.parse(fs.readFileSync(flags.profile, 'utf8'));
  let theme: IceRomTheme, read: (rel: string) => Buffer;
  if (flags.pack) {
    if (!/^[a-z0-9][a-z0-9-]{0,63}$/.test(flags.pack)) { console.error('--pack must be a built-in pack id'); return 2; }
    ({ theme, read } = iceRomBuiltIn(repo, ref, flags.pack));
  } else { theme = STOCK_THEME; read = (rel) => gitShow(repo, ref, rel); }
  const r = convertIceRom(theme, stock, profile, read, {
    license: flags.license,
    ...(flags['license-file'] ? { licenseText: gitShow(repo, ref, flags['license-file']) } : {}),
    source: iceRomSource(repo, ref, flags.pack),
  });
  for (const n of r.notes) console.log(`note    ${n}`);
  for (const p of r.pending) console.log(`pending ${p.what}: ${p.value.slice(0, 80)} (${p.why})`);
  for (const p of r.problems) console.log(`problem ${p}`);
  writeFiles(flags.out, r.files);
  if (flags.pack) writeFiles(flags.out, new Map([['preview/layout.svg', drawPreview(loadModel(directorySource(path.resolve(flags.out))))]]));
  if (flags.expected) {
    fs.writeFileSync(flags.expected, `${JSON.stringify({ app: 'icerom', repository: 'romm-themeable', ref, theme: theme.id, ...(r.pending.length ? { pending: r.pending } : {}), ...(flags.pack && AHEAD[flags.pack] ? { ahead: AHEAD[flags.pack] } : {}), ...(r.inputs ? { inputs: r.inputs } : {}), pinned: r.pinned, targets: r.expected }, null, 2)}\n`);
  }
  console.log(`converted ${theme.id}: ${r.files.size} files, ${r.expected.length} targets, ${r.problems.length} problem(s)`);
  return r.problems.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) process.exitCode = main(process.argv.slice(2));
