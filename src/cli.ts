#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// icetheme — the IceTheme compiler's command line.
import fs from 'node:fs';
import path from 'node:path';
import { openSource } from './archive.ts';
import { loadModel } from './model.ts';
import { check, type CheckFinding } from './check/index.ts';
import { compile, compiledBytes } from './compile.ts';
import { untrustedView, fitReport, limitProblems, verifyCompiledBytes } from './fit.ts';
import { validateProfile, profileCheck, readCatalog } from './profile.ts';
import { drawPreview } from './preview.ts';
import { generateTypes } from './typegen.ts';
import { strictJsonBytes } from './json.ts';
import { COMPILER, STATES, TRUST_LEVELS, type State, type Trust } from './spec.ts';

const USAGE = `icetheme ${COMPILER.version} — IceTheme compiler

Usage:
  icetheme check   <pack> [--state draft|submitted|published|built-in] [--trust untrusted|trusted|built-in] [--json] [--no-audio]
  icetheme resolve <pack> [--variant <key>] [--receiver web|qml|compose]
  icetheme compile <pack> --out <dir> [--state …] [--trust …]
  icetheme fit     <compiled.json> --receiver <declaration.json> [--profile <app-profile.json>] [--state …] [--trust …] [--out <file>]
  icetheme profile-check <app-profile.json> [--catalog <names file>]
  icetheme verify  <compiled.json>
  icetheme preview <pack> [--out <file>] [--app <app>]
  icetheme types   --out <dir>

<pack> is a pack folder or a .icetheme archive. Exit status: 0 clean, 1 errors, 2 usage.`;

function parse(argv: string[]) {
  const args: string[] = [];
  const flags: Record<string, string | true> = {};
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith('--')) {
      const k = a.slice(2);
      if (['json', 'no-audio', 'help'].includes(k)) flags[k] = true;
      else { const v = argv[++i]; if (v === undefined) throw new Error(`--${k} needs a value`); flags[k] = v; }
    } else args.push(a);
  }
  return { args, flags };
}

function report(findings: CheckFinding[], json: boolean) {
  if (json) { process.stdout.write(`${JSON.stringify(findings, null, 2)}\n`); return; }
  for (const f of findings) console.log(`${f.severity === 'error' ? 'error  ' : 'warning'} ${f.rule.padEnd(14)} ${f.message}${f.path ? `  [${f.path}]` : ''}`);
  const e = findings.filter((f) => f.severity === 'error').length, w = findings.length - e;
  console.log(`${e} error(s), ${w} warning(s)`);
}

/** The absolute path for a compiled-pack file under `out`, or null when it would land outside `out` (or on compiled.json). */
export function insideOut(out: string, rel: string): string | null {
  if (!rel || path.isAbsolute(rel) || rel.includes('\\') || rel.includes('\0')) return null;
  const file = path.resolve(out, ...rel.split('/'));
  if (!file.startsWith(out + path.sep) || file === path.join(out, 'compiled.json')) return null;
  return file;
}

function writeJson(file: string, data: unknown) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, `${JSON.stringify(data, null, 2)}\n`);
}

export function main(argv: string[]): number {
  let cmd: string | undefined, args: string[], flags: Record<string, string | true>;
  try { ({ args, flags } = parse(argv)); cmd = args.shift(); } catch (e) { console.error((e as Error).message); return 2; }
  if (!cmd || flags.help) { console.log(USAGE); return cmd ? 0 : 2; }
  const state = (flags.state ?? 'draft') as State, trust = (flags.trust ?? 'untrusted') as Trust;
  if (!STATES.includes(state) || !TRUST_LEVELS.includes(trust)) { console.error('unknown --state or --trust'); return 2; }
  const need = (n: number) => { if (args.length < n) throw new Error(USAGE); };
  try {
    switch (cmd) {
      case 'check': {
        need(1);
        const findings = check(loadModel(openSource(args[0])), { state, trust, audio: !flags['no-audio'] });
        report(findings, !!flags.json);
        return findings.some((f) => f.severity === 'error') ? 1 : 0;
      }
      case 'compile': {
        need(1);
        if (typeof flags.out !== 'string') throw new Error('compile needs --out <dir>');
        const r = compile(openSource(args[0]), { state, trust, audio: !flags['no-audio'] });
        report(r.findings, false);
        if (!r.ok) return 1;
        const out = path.resolve(flags.out);
        const targets = [...r.files].map(([rel, buf]) => ({ rel, buf, file: insideOut(out, rel) }));
        const bad = targets.filter((t) => t.file === null);
        if (bad.length) { for (const t of bad) console.error(`icetheme: refusing to write ${t.rel}: it resolves outside --out`); return 1; }
        for (const t of targets) { fs.mkdirSync(path.dirname(t.file!), { recursive: true }); fs.writeFileSync(t.file!, t.buf); }
        fs.mkdirSync(out, { recursive: true });
        fs.writeFileSync(path.join(out, 'compiled.json'), compiledBytes(r.compiled));
        console.log(`compiled ${r.compiled!.pack.id} ${r.compiled!.pack.version}: ${Object.keys(r.compiled!.variants).length} variant(s), overlays for ${Object.keys(r.compiled!.overlays).join(', ') || 'none'}; ${r.compiled!.hash}`);
        const view = trust === 'built-in' ? null : untrustedView(r.compiled, out);
        if (view) console.log(view);
        return 0;
      }
      case 'resolve': {
        need(1);
        const r = compile(openSource(args[0]), { state: 'draft', trust: 'built-in', audio: false });
        if (!r.ok) { report(r.findings, false); return 1; }
        const key = typeof flags.variant === 'string' ? flags.variant : 'default';
        const base = r.compiled!.variants[key];
        if (!base) { console.error(`no variant ${key}; the pack has ${Object.keys(r.compiled!.variants).join(', ')}`); return 1; }
        const rec = typeof flags.receiver === 'string' ? flags.receiver : 'web';
        process.stdout.write(`${JSON.stringify({ ...base, ...(r.compiled!.overlays[rec]?.[key] ?? {}) }, null, 2)}\n`);
        return 0;
      }
      case 'fit': {
        need(1);
        if (typeof flags.receiver !== 'string') throw new Error('fit needs --receiver <declaration.json>');
        const compiledFile = args[0];
        let docIn: any, receiver: any, profile: any;
        try {
          const read = (f: string) => { const r = strictJsonBytes(fs.readFileSync(f)); if (!r.ok) throw new Error(`${f}: ${r.problem}`); return r.value as any; };
          const over = limitProblems({}, fs.statSync(compiledFile).size); // before it is read, as a receiver would
          if (over.length) throw new Error(over[0].message);
          docIn = read(compiledFile); receiver = read(flags.receiver);
          if (typeof flags.profile === 'string') profile = read(flags.profile);
        } catch (e) { console.error(`icetheme: ${(e as Error).message}`); return 2; }
        if (typeof flags.profile === 'string') {
          const bad = validateProfile(profile);
          if (!bad.length && profile.receiver !== receiver?.id) bad.push({ rule: 'schema', message: `the profile is for the ${profile.receiver} receiver, not ${receiver?.id}` });
          if (bad.length) { for (const b of bad) console.error(`error   schema         ${flags.profile}${b.path ? ` ${b.path}` : ''}: ${b.message}`); console.error('icetheme: the app profile is not valid here; no fit report written'); return 2; }
        }
        const fit = fitReport(docIn, receiver, { profile, trust, state, assetsDir: path.dirname(compiledFile) });
        if (typeof flags.out === 'string') writeJson(flags.out, fit); else process.stdout.write(`${JSON.stringify(fit, null, 2)}\n`);
        const view = trust !== 'trusted' || fit.outcome === 'refused' ? null : untrustedView(docIn, path.dirname(compiledFile)); // an untrusted report says it itself
        if (view) console.error(view);
        for (const f of (fit.findings ?? []) as CheckFinding[]) console.error(`${f.severity.padEnd(7)} ${f.rule.padEnd(14)} ${f.message}`);
        return fit.outcome === 'refused' || (fit.findings ?? []).some((f: CheckFinding) => f.severity === 'error') ? 1 : 0;
      }
      case 'profile-check': {
        need(1);
        let profile: any;
        try { const r = strictJsonBytes(fs.readFileSync(args[0])); if (!r.ok) throw new Error(r.problem); profile = r.value; } catch (e) { console.error(`icetheme: ${args[0]}: ${(e as Error).message}`); return 2; }
        const catalog = typeof flags.catalog === 'string' ? readCatalog(fs.readFileSync(flags.catalog, 'utf8')) : null;
        const problems = catalog ? profileCheck(profile, catalog) : validateProfile(profile);
        for (const p of problems) console.log(`error   ${p.rule.padEnd(14)} ${p.path ? `${p.path}: ` : ''}${p.message}`);
        console.log(problems.length ? `${problems.length} problem(s)` : `profile ${profile.app}@${profile.version} is valid${catalog ? ` and every target is in the catalog (${catalog.size} names)` : ''}`);
        return problems.length ? 1 : 0;
      }
      case 'verify': {
        need(1);
        const over = limitProblems({}, fs.statSync(args[0]).size); // before it is read, as a receiver would
        const problems = over.length ? over : verifyCompiledBytes(fs.readFileSync(args[0]), path.dirname(args[0])).problems;
        for (const p of problems) console.log(`error   ${p.rule.padEnd(14)} ${p.message}`);
        console.log(problems.length ? `${problems.length} problem(s)` : 'compiled pack verified');
        return problems.length ? 1 : 0;
      }
      case 'preview': {
        need(1);
        const svg = drawPreview(loadModel(openSource(args[0])), { app: typeof flags.app === 'string' ? flags.app : undefined });
        if (typeof flags.out === 'string') { fs.mkdirSync(path.dirname(flags.out), { recursive: true }); fs.writeFileSync(flags.out, svg); } else process.stdout.write(svg);
        return 0;
      }
      case 'types': {
        if (typeof flags.out !== 'string') throw new Error('types needs --out <dir>');
        for (const [rel, text] of generateTypes()) { const f = path.join(flags.out, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, text); console.log(f); }
        return 0;
      }
      default:
        console.error(`unknown command ${cmd}\n\n${USAGE}`);
        return 2;
    }
  } catch (e) {
    console.error(`icetheme: ${(e as Error).message}`);
    return (e as Error).message === USAGE ? 2 : 1;
  }
}

if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname)) process.exitCode = main(process.argv.slice(2));
