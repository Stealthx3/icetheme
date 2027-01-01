// SPDX-License-Identifier: MIT
// The receiver's code as one file, for `start-measure.mjs` only: an app's own build would bundle it. TypeScript writes the
// modules as functions, and what an import names is found by its path. Nothing is made smaller, so a real build does better.
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

const ROOT = path.join(path.dirname(new URL(import.meta.url).pathname), '../..'), ENTRY = 'receivers/web/src/index.js';

/** The text of one module that gives what `receivers/web/src/index.ts` gives, and how many it was made of. */
export function oneFile() {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-one-')), modules = new Map();
  try {
    execFileSync(process.execPath, [path.join(ROOT, 'node_modules/typescript/bin/tsc'), '-p', ROOT, '--outDir', dir, '--module', 'commonjs', '--moduleResolution', 'bundler', '--verbatimModuleSyntax', 'false', '--noCheck'], { stdio: 'pipe' });
    const add = (file) => {
      if (modules.has(file)) return;
      const text = fs.readFileSync(path.join(dir, file), 'utf8'); modules.set(file, '');
      if (file.endsWith('.json')) { modules.set(file, `m.exports=${JSON.stringify(JSON.parse(text))};`); return; }
      modules.set(file, text.replace(/\brequire\("(\.[^"]+)"\)/g, (_, to) => { const at = path.posix.join(path.posix.dirname(file), to); add(at); return `require(${JSON.stringify(at)})`; }));
    };
    add(ENTRY);
  } finally { fs.rmSync(dir, { recursive: true, force: true }); }
  const list = [...modules].map(([file, text]) => `${JSON.stringify(file)}:(m,exports,require)=>{${text}\n}`).join(',\n');
  return { count: modules.size, text: `const all={${list}},done={};const require=(p)=>{if(!done[p]){const m=done[p]={exports:{}};all[p](m,m.exports,require);}return done[p].exports;};\nexport const {WebReceiver,browserPage,MissingFile}=require(${JSON.stringify(ENTRY)});\n` };
}
