#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// icetheme-convert: the theme thread's converters. Reads an app's themes straight from its repository at a
// pinned commit (`git show <ref>:<path>`), never from a working tree, and writes an IceTheme pack.
//
//   icetheme-convert icerom --repo <romm-themeable> --ref <commit> --profile profiles/icerom.json --out <dir>
//       [--pack <built-in id>]        a built-in pack; without it, IceRom's stock look ("icerom-default")
//       --license <spdx>               the converted pack's licence (required: an app's themes and art may differ)
//       [--license-file <repo path>]   the licence text in the app repository, written as license.txt
//       [--expected <file.json>]      also write what IceRom draws for every target, for the fidelity test
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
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
  return { ref, catalog, vuetify };
}

/** RomM's own credit: its licence names no copyright holder beyond the project and its contributors. */
export const STOCK_CREDIT = 'RomM is free software under the GNU Affero General Public License v3.0; copyright the RomM contributors. These files are unmodified.';

/** IceRom's stock look as a theme: no token changes, RomM's own sign-in art. */
export const STOCK_THEME: IceRomTheme = {
  id: 'icerom-default', name: 'IceRom', version: '1.0.0', author: 'IceRom',
  description: "IceRom's own look (RomM 5.4.1 with romm-themeable 2.0.5), converted from its stock tokens, Vuetify palette and sign-in art so that applying it changes nothing.",
  assets: { '/assets/auth_background.svg': 'frontend/assets/auth_background.svg', '/assets/auth_background_static.svg': 'frontend/assets/auth_background_static.svg' },
};

export function main(argv: string[]): number {
  let parsed;
  try { parsed = parse(argv); } catch (e) { console.error((e as Error).message); return 2; }
  const { args, flags } = parsed;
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
    const dir = `themeable/packs/${flags.pack}`;
    theme = JSON.parse(gitShow(repo, ref, `${dir}/theme.json`).toString('utf8'));
    read = (rel) => gitShow(repo, ref, `${dir}/${rel}`);
  } else { theme = STOCK_THEME; read = (rel) => gitShow(repo, ref, rel); }
  const r = convertIceRom(theme, stock, profile, read, {
    license: flags.license,
    ...(flags['license-file'] ? { licenseText: gitShow(repo, ref, flags['license-file']) } : {}),
    source: {
      app: flags.pack ? `IceRom's built-in pack ${flags.pack}` : 'RomM, as carried in IceRom (romm-themeable)',
      repository: 'https://github.com/Stealthx3/romm-themeable (RomM upstream: https://github.com/rommapp/romm)',
      ref: execFileSync('git', ['-C', repo, 'rev-parse', '--verify', `${ref}^{commit}`], { encoding: 'utf8' }).trim(),
      ...(flags.pack ? {} : { credit: STOCK_CREDIT }),
    },
  });
  for (const n of r.notes) console.log(`note    ${n}`);
  for (const p of r.problems) console.log(`problem ${p}`);
  const out = path.resolve(flags.out);
  for (const [rel, data] of r.files) {
    const f = path.resolve(out, rel);
    if (!f.startsWith(out + path.sep)) throw new Error(`refusing to write ${rel} outside --out`);
    fs.mkdirSync(path.dirname(f), { recursive: true });
    fs.writeFileSync(f, data);
  }
  if (flags.expected) {
    fs.writeFileSync(flags.expected, `${JSON.stringify({ app: 'icerom', repository: 'romm-themeable', ref, theme: theme.id, targets: r.expected }, null, 2)}\n`);
  }
  console.log(`converted ${theme.id}: ${r.files.size} files, ${r.expected.length} targets, ${r.problems.length} problem(s)`);
  return r.problems.length ? 1 : 0;
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) process.exitCode = main(process.argv.slice(2));
