// SPDX-License-Identifier: MIT
// What the packs in packs/ must carry into every copy (theme thread).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';

test('every pack ships its licence text, and the licence is the one it names', () => {
  const first: Record<string, RegExp> = { 'AGPL-3.0-only': /GNU AFFERO GENERAL PUBLIC LICENSE\s+Version 3/, 'GPL-3.0-only': /GNU GENERAL PUBLIC LICENSE\s+Version 3/, 'GPL-2.0-only': /GNU GENERAL PUBLIC LICENSE\s+Version 2/, 'CC-BY-4.0': /Creative Commons Attribution 4\.0 International Public License/ };
  for (const id of fs.readdirSync(path.join(ROOT, 'packs'))) {
    const r = compile(directorySource(path.join(ROOT, 'packs', id)), { state: 'draft', trust: 'untrusted', audio: false });
    assert.ok(r.ok, id);
    assert.deepEqual(r.findings.filter((f) => f.rule === 'license-files'), [], id);
    const text = r.files.get('assets/license.txt')?.toString('utf8') ?? '';
    assert.match(text, first[r.compiled!.pack.license], `${id}: ${r.compiled!.pack.license}`);
  }
});

test('compiled Glacier carries DejaVu Sans with both notices its licence requires', () => {
  const r = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'published', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.map((f) => f.message).join('\n'));
  assert.equal(r.compiled!.fonts.length, 2);
  for (const f of r.compiled!.fonts) {
    assert.equal(f.license, 'LicenseRef-DejaVu');
    const text = r.files.get(f.licenseFile.path)?.toString('utf8') ?? '';
    for (const notice of ['Copyright (c) 2003 by Bitstream, Inc.', 'Copyright (c) 2006 by Tavmjong Bah.', 'Arev Fonts Copyright', 'shall be included in all copies']) assert.ok(text.replace(/\s+/g, ' ').includes(notice), `${f.weight}: ${notice}`);
  }
});
