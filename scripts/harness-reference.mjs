#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// The reference conformance harness: the compiler's own R2 checks behind the harness protocol (one JSON
// request per line on stdin, one JSON response per line on stdout; docs/spec/reference/conformance.md).
// It proves the suite against the compiler; each receiver ships a harness of its own that speaks the same.
import fs from 'node:fs';
import path from 'node:path';
import { canonicalize } from '../dist/src/jcs.js';
import { strictJson, strictJsonBytes } from '../dist/src/json.js';
import { verifyCompiledBytes } from '../dist/src/fit.js';
import { validateProfile } from '../dist/src/profile.js';
import { SPEC_MINORS } from '../dist/src/spec.js';
import { lengthValues } from '../dist/src/webplan.js';
import { appTokenAt } from '../dist/src/compiled.js';
import { srgbColor, toSrgb } from '../dist/src/color.js';
import { sortFiles, usedFiles } from '../dist/src/sanitize.js';
import { couldPlay, hooksOf, playedFor, sortAnimations, startedBy } from '../dist/src/animations.js';
import { lines } from './lines.mjs';

const reply = (o) => process.stdout.write(`${JSON.stringify(o)}\n`);
for await (const line of lines(process.stdin)) {
  if (!line.trim()) continue;
  let req;
  try { req = JSON.parse(line); } catch { reply({ error: 'bad request' }); continue; }
  const { id, op } = req;
  try {
    if (op === 'hello') reply({ id, protocol: 1, receiver: 'reference', spec: SPEC_MINORS });
    else if (op === 'canonicalize') {
      const r = strictJson(req.json);
      reply(r.ok ? { id, canonical: canonicalize(r.value) } : { id, refused: r.problem });
    } else if (op === 'load') {
      const { problems } = verifyCompiledBytes(fs.readFileSync(req.compiled), path.dirname(req.compiled));
      reply(problems.length ? { id, outcome: 'refused', refusals: [...new Set(problems.map((p) => p.rule))], detail: problems.map((p) => p.message).slice(0, 3) } : { id, outcome: 'accepted', refusals: [] });
    } else if (op === 'profile') {
      const r = strictJsonBytes(fs.readFileSync(req.profile));
      const problems = r.ok ? validateProfile(r.value) : [{ rule: 'schema', message: r.problem }];
      reply(problems.length ? { id, outcome: 'refused', refusals: [...new Set(problems.map((p) => p.rule))], detail: problems.map((p) => p.message).slice(0, 3) } : { id, outcome: 'accepted', refusals: [] });
    } else if (op === 'lengths') { // as the web receiver writes them; a pack or profile it would refuse gives none
      const pack = verifyCompiledBytes(fs.readFileSync(req.compiled), path.dirname(req.compiled)), profile = strictJsonBytes(fs.readFileSync(req.profile));
      const problems = [...pack.problems, ...(profile.ok ? validateProfile(profile.value) : [{ message: profile.problem }])];
      if (problems.length) reply({ id, error: problems.map((p) => p.message).slice(0, 3).join('; ') });
      else reply({ id, lengths: lengthValues(JSON.parse(fs.readFileSync(req.compiled, 'utf8')), profile.value, req.contexts, profile.value.pins?.[req.pin]) });
    } else if (op === 'colors') { // each receiver has its own overlay; this harness stands for all of them
      const { doc, problems } = verifyCompiledBytes(fs.readFileSync(req.compiled), path.dirname(req.compiled));
      if (problems.length) reply({ id, error: problems.map((p) => p.message).slice(0, 3).join('; ') });
      else reply({ id, colors: Object.fromEntries(req.tokens.map((t) => [t, srgbColor(toSrgb(appTokenAt(doc, req.receiver, req.contexts, t).value)).hex])) });
    } else if (op === 'start') { // only what has to come out: what the last visit left is good for the same pack, person and version
      const read = (f, contexts = {}) => { const { doc, problems } = verifyCompiledBytes(fs.readFileSync(f), path.dirname(f)); return problems.length ? null : Object.fromEntries(req.tokens.map((t) => [t, srgbColor(toSrgb(appTokenAt(doc, 'web', contexts, t).value)).hex])); };
      const gone = ['person', 'removed'].includes(req.change), first = read(req.compiled, req.contexts);
      reply({ id, before: ['none', 'spoilt', 'contexts'].includes(req.change) ? first : null, after: gone ? null : req.next && req.change !== 'refused' ? read(req.next) : first });
    } else if (op === 'sanitize') {
      const dir = path.dirname(req.compiled), { doc, problems } = verifyCompiledBytes(fs.readFileSync(req.compiled), dir);
      if (problems.length) reply({ id, error: problems.map((p) => p.message).slice(0, 3).join('; ') });
      else {
        const files = sortFiles(doc, (f) => fs.readFileSync(path.join(dir, f)), req.trust);
        reply({ id, refused: files.declined.map((f) => f.path), consent: Object.fromEntries([...files.needs].map(([f, needs]) => [f, [...needs.keys()]])), used: usedFiles(files, doc.hash, req.consent, req.reducedMotion === true, req.note === true, req.lowPower === true), detail: files.declined.map((f) => f.message) });
      }
    } else if (op === 'animations') {
      const { doc, problems } = verifyCompiledBytes(fs.readFileSync(req.compiled), path.dirname(req.compiled));
      if (problems.length) reply({ id, error: problems.map((p) => p.message).slice(0, 3).join('; ') });
      else {
        const sorted = sortAnimations(doc, req.trust), now = { consent: req.consent, reduced: req.reducedMotion === true, low: req.lowPower === true, note: req.note === true }, plays = [...sorted.flashes.keys()].map((a) => [a, playedFor(doc, sorted, a, now)]);
        reply({ id, flashes: Object.fromEntries(sorted.flashes), refused: sorted.refused.map((r) => r.id), consent: couldPlay(doc, sorted, 'web').map((a) => a.id), plays: Object.fromEntries(plays.filter(([, p]) => p)), hooks: Object.fromEntries(hooksOf(doc).map((h) => [h, startedBy(doc, sorted, h, now)])) });
      }
    } else reply({ id, error: `unknown op ${op}` });
  } catch (e) { reply({ id, error: String(e?.message ?? e) }); }
}
