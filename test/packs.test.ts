// SPDX-License-Identifier: MIT
// What the packs in packs/ must carry into every copy (theme thread).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
import { directorySource } from '../src/source.ts';
import { compile } from '../src/compile.ts';

test('compiled Glacier carries DejaVu Sans with both notices its licence requires', () => {
  // a draft until Glacier names its own licence text too (rule license-files, exchange row 8); then 'published' again
  const r = compile(directorySource(path.join(ROOT, 'packs/glacier')), { state: 'draft', trust: 'untrusted' });
  assert.ok(r.ok, r.findings.map((f) => f.message).join('\n'));
  assert.equal(r.compiled!.fonts.length, 2);
  for (const f of r.compiled!.fonts) {
    assert.equal(f.license, 'LicenseRef-DejaVu');
    const text = r.files.get(f.licenseFile.path)?.toString('utf8') ?? '';
    for (const notice of ['Copyright (c) 2003 by Bitstream, Inc.', 'Copyright (c) 2006 by Tavmjong Bah.', 'Arev Fonts Copyright', 'shall be included in all copies']) assert.ok(text.replace(/\s+/g, ' ').includes(notice), `${f.weight}: ${notice}`);
  }
});
