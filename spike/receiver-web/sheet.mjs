#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Phase 3 spike: write the stylesheet the spike web receiver would apply.
// Usage: node spike/receiver-web/sheet.mjs <compiled.json> <profile.json> [--context scheme=light] [--out file.css]
import fs from 'node:fs';
import { verify, buildSheet } from './ice-receiver.mjs';

const args = process.argv.slice(2);
const [docPath, profilePath] = args;
const contexts = {};
let out;
for (let i = 2; i < args.length; i++) {
  if (args[i] === '--context') { const [k, v] = args[++i].split('='); contexts[k] = v; }
  else if (args[i] === '--out') out = args[++i];
}
const doc = JSON.parse(fs.readFileSync(docPath, 'utf8'));
const profile = profilePath && profilePath !== '-' ? JSON.parse(fs.readFileSync(profilePath, 'utf8')) : undefined;
const problems = await verify(doc);
if (problems.length) { console.error(problems); process.exit(1); }
const { css, keys, unmapped } = buildSheet(doc, { profile, contexts });
if (out) fs.writeFileSync(out, css); else process.stdout.write(css);
const count = (css.match(/^\s+--/gm) ?? []).length;
console.error(`sheet: ${doc.pack.id}@${doc.pack.version} variants ${keys.join(' | ')}, ${count} declarations${unmapped.length ? `, roles missing from the pack: ${unmapped.join(', ')}` : ''}`);
