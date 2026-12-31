#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Builds the conformance suite's core in spec/conformance/ (run after `npm run build`):
//   jcs-vectors.json  canonical-JSON vectors: RFC 8785's number examples and more, strings, member order,
//                     nesting, and inputs that must be refused; each with the canonical form and its SHA-256
//   load/<case>/      compiled packs a receiver must apply (ok-*) or refuse, each with expect.json
// The cases are made from the minimal and full samples' compiled packs, so the suite follows the compiler.
// Usage: node scripts/make-conformance.mjs [--out <dir>]   (default spec/conformance; tests use --out to compare)
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { compile } from '../dist/src/compile.js';
import { directorySource } from '../dist/src/source.js';
import { canonicalize } from '../dist/src/jcs.js';
import { packHash } from '../dist/src/hash.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outAt = process.argv.indexOf('--out');
const OUT = outAt > 0 ? path.resolve(process.argv[outAt + 1]) : path.join(ROOT, 'spec/conformance');
const sha = (s) => createHash('sha256').update(s).digest('hex');
fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(path.join(OUT, 'load'), { recursive: true });

// ---------- canonical JSON ----------
const f64 = (hex) => Buffer.from(hex, 'hex').readDoubleBE(0);
// RFC 8785 Appendix B (IEEE 754 bit patterns), then edges of ECMAScript's Number::toString.
const numberBits = ['0000000000000000', '8000000000000000', '0000000000000001', '8000000000000001', '7fefffffffffffff', 'ffefffffffffffff',
  '4340000000000000', 'c340000000000000', '4430000000000000', '44b52d02c7e14af5', '44b52d02c7e14af6', '44b52d02c7e14af7',
  '444b1ae4d6e2ef4e', '444b1ae4d6e2ef4f', '444b1ae4d6e2ef50', '3eb0c6f7a0b5ed8c', '3eb0c6f7a0b5ed8d', '41b3de4355555553',
  '41b3de4355555554', '41b3de4355555555', '41b3de4355555556', '41b3de4355555557', 'becbf647612f3696', '43143ff3c1cb0959'];
const extraNumbers = [0.1, 0.2, 0.30000000000000004, 1, 10, 100, 1e20, 1e21, 1.5e-6, 1e-6, 1e-7, 123456789.125, 0.1765, 0.8431, 220, -0.5, 2 ** 53, 2 ** 53 + 2, 4.35, 0.07];
const vectors = [];
const add = (id, json, note) => { const v = JSON.parse(json); const c = canonicalize(v); vectors.push({ id, json, canonical: c, sha256: sha(c), ...(note ? { note } : {}) }); };
numberBits.forEach((b) => { const x = f64(b); add(`number-${b}`, Object.is(x, -0) ? '-0.0' : x.toPrecision(17), 'RFC 8785 Appendix B; the input has 17 significant digits, the output is the shortest form'); });
extraNumbers.forEach((x, i) => add(`number-extra-${i + 1}`, x.toPrecision(17)));
add('number-exponent-forms', '[1E2, 1e+2, 1.0e2, 100.00, 0.01e4]');
add('string-escapes', '"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/"', 'RFC 8785 §3.2.2.2');
add('string-controls', JSON.stringify(Array.from({ length: 32 }, (_, i) => String.fromCharCode(i)).join('') + '\u007f\u0080\u2028\u2029'));
add('string-non-bmp', '"\\ud83d\\ude00 \\u00e9 \u00e9 \\ufb33"');
add('members-utf16-order', '{"\\u20ac":"Euro Sign","\\r":"Carriage Return","\\ufb33":"Hebrew Letter Dalet With Dagesh","1":"One","\\ud83d\\ude00":"Emoji: Grinning Face","\\u0080":"Control","\\u00f6":"Latin Small Letter O With Diaeresis"}', 'RFC 8785 §3.2.3');
add('nesting-and-literals', '{ "b": [ true, false, null, { "z": 1, "a": [] } ], "a": { } }');
add('rfc-example', '{"numbers":[333333333.33333329,1E30,4.50,2e-3,0.000000000000000000000000001],"string":"\\u20ac$\\u000F\\u000aA\'\\u0042\\u0022\\u005c\\\\\\"\\/","literals":[null,true,false]}', 'RFC 8785 §3.2.4');
// a compiled pack's hash: the canonical form without `hash`
const minimal = (() => { const r = compile(directorySource(path.join(ROOT, 'spec/samples/minimal')), { state: 'draft', trust: 'untrusted', audio: false }); if (!r.ok) throw new Error('minimal did not compile'); return r; })();
{ const { hash, ...rest } = minimal.compiled; const c = canonicalize(rest); vectors.push({ id: 'compiled-minimal-without-hash', json: JSON.stringify(rest), canonical: c, sha256: sha(c), note: `the minimal sample's compiled pack; its hash is sha256:${sha(c)}` }); if (`sha256:${sha(c)}` !== hash) throw new Error('hash drift'); }
const refusedJson = [
  ['lone-high-surrogate', '"\\ud800"'], ['lone-low-surrogate', '{"a":"x\\udc00y"}'], ['lone-surrogate-name', '{"\\ud800":1}'],
];
for (const [id, json] of refusedJson) vectors.push({ id, json, refuse: true, note: 'RFC 8785 can\'t serialise a lone surrogate; refuse' });
fs.writeFileSync(path.join(OUT, 'jcs-vectors.json'), `${JSON.stringify({ format: 'icetheme-conformance-jcs', note: 'Each `json` is a JSON text. Parse it, canonicalize it (RFC 8785), and compare with `canonical` and, as SHA-256 over its UTF-8 bytes, with `sha256`. A vector with `refuse` must be refused.', vectors }, null, 1)}\n`);

// ---------- load cases ----------
const write = (dir, rel, data) => { const f = path.join(dir, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
const caseDir = (id) => path.join(OUT, 'load', id);
function emit(id, base, { doc, text, bytes, expect, rehash = true, assets = true }) {
  const dir = caseDir(id);
  let d = doc ? structuredClone(doc) : null;
  if (d && rehash) d.hash = packHash(d);
  write(dir, 'compiled.json', bytes ?? Buffer.from(text ?? `${JSON.stringify(d, null, 1)}\n`, 'utf8'));
  if (assets) for (const [rel, buf] of base.files) write(dir, rel, buf);
  write(dir, 'expect.json', `${JSON.stringify(expect)}\n`);
}
const full = (() => { const r = compile(directorySource(path.join(ROOT, 'spec/samples/full')), { state: 'draft', trust: 'untrusted', audio: false }); if (!r.ok) throw new Error('full did not compile'); return r; })();
const M = minimal.compiled;
const mutate = (fn) => { const d = structuredClone(M); fn(d); return d; };
const refuses = (rule, why) => ({ refuses: [rule], why });

emit('ok-minimal', minimal, { doc: M, rehash: false, expect: { applies: true, why: 'The minimal sample, as compiled' } });
emit('ok-full', full, { doc: full.compiled, rehash: false, expect: { applies: true, why: 'The full sample, as compiled: fonts, sounds, animations, actions and extensions' } });
const good = JSON.stringify(M);
emit('not-json', minimal, { text: good.slice(0, good.length / 2), expect: refuses('schema', 'The document stops half way') });
emit('not-utf8', minimal, { bytes: Buffer.concat([Buffer.from(good.slice(0, -2)), Buffer.from([0x2c, 0x22, 0x78, 0xff, 0x22, 0x3a, 0x31, 0x7d])]), expect: refuses('schema', 'A byte that is not UTF-8') });
emit('byte-order-mark', minimal, { bytes: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(good)]), expect: refuses('schema', 'Starts with a UTF-8 byte-order mark') });
emit('array-root', minimal, { text: `[${good}]`, expect: refuses('schema', 'The document is an array, not an object') });
emit('wrong-format', minimal, { doc: mutate((d) => { d.format = 'icetheme-pack'; }), expect: refuses('schema', '`format` is not icetheme-compiled (hash recomputed)') });
emit('missing-hash', minimal, { doc: mutate((d) => {}), rehash: false, text: JSON.stringify((({ hash, ...r }) => r)(M)), expect: refuses('schema', 'No `hash`') });
emit('missing-variants', minimal, { doc: mutate((d) => { delete d.variants; }), expect: refuses('schema', 'No `variants` (hash recomputed)') });
emit('no-variants', minimal, { doc: mutate((d) => { d.variants = {}; }), expect: refuses('schema', '`variants` is empty (hash recomputed)') });
emit('bad-variant-key', minimal, { doc: mutate((d) => { d.variants = { Default: d.variants.default }; }), expect: refuses('schema', 'A variant key that is neither `default` nor `modifier=context` (hash recomputed)') });
emit('token-wrong-shape', minimal, { doc: mutate((d) => { d.variants.default['color.text'] = { type: 'color', value: '#ffffff' }; }), expect: refuses('schema', 'A colour token whose value is a string, not a colour object (hash recomputed)') });
emit('unknown-property', minimal, { doc: mutate((d) => { d.script = 'alert(1)'; }), expect: refuses('schema', 'A top-level member the schema does not have (hash recomputed)') });
emit('hash-malformed', minimal, { doc: mutate((d) => { d.hash = 'md5:0123456789abcdef'; }), rehash: false, expect: refuses('schema', '`hash` is not sha256:<64 hex>') });
emit('duplicate-name', minimal, { text: good.replace('"format":"icetheme-compiled"', '"format":"icetheme-compiled","format":"icetheme-compiled-x"'), expect: refuses('schema', '`format` appears twice; readers disagree on which one counts') });
emit('duplicate-escaped-name', minimal, { text: good.replace('"format":"icetheme-compiled"', '"format":"icetheme-compiled","\\u0066ormat":"icetheme-compiled"'), expect: refuses('schema', '`format` appears twice, once escaped') });
emit('lone-surrogate', minimal, { text: good.replace(`"name":${JSON.stringify(M.pack.name)}`, '"name":"x\\ud800"'), expect: refuses('schema', 'A lone surrogate, which no canonical hash can hold') });
emit('too-deep', minimal, { text: good.replace('"format":"icetheme-compiled"', `"format":"icetheme-compiled","deep":${'['.repeat(40)}${']'.repeat(40)}`), expect: refuses('schema', 'Nested deeper than 32 levels') });
emit('spec-unsupported', minimal, { doc: mutate((d) => { d.spec = '9.0.0'; }), expect: refuses('integrity', 'Written for spec 9.0 (hash recomputed)') });
emit('hash-mismatch', minimal, { doc: mutate((d) => { d.variants.default['color.text'].value.components = [1, 0, 0]; d.variants.default['color.text'].value.hex = '#ff0000'; }), rehash: false, expect: refuses('integrity', 'A value changed after compiling; the hash no longer matches') });
emit('asset-traversal', minimal, { doc: mutate((d) => { d.preview.layout.path = '../ok-minimal/preview/layout.svg'; }), expect: refuses('integrity', 'An asset path that leaves the pack (hash recomputed)') });
emit('asset-missing', minimal, { doc: mutate((d) => { d.preview.layout.path = 'preview/missing.svg'; }), expect: refuses('integrity', 'An asset the pack names is not there (hash recomputed)') });
emit('asset-changed', minimal, { doc: M, rehash: false, expect: refuses('integrity', 'An asset changed after compiling; its hash no longer matches') });
fs.appendFileSync(path.join(caseDir('asset-changed'), 'preview/layout.svg'), '<!-- changed -->\n');

const count = fs.readdirSync(path.join(OUT, 'load')).length;
console.log(`conformance: ${vectors.length} JCS vectors, ${count} load cases -> ${path.relative(ROOT, OUT) || OUT}`);
