#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Builds the conformance suite's core in spec/conformance/ (run after `npm run build`):
//   jcs-vectors.json  canonical-JSON vectors: RFC 8785's number examples and more, strings, member order,
//                     nesting, and inputs that must be refused; each with the canonical form and its SHA-256
//   load/<case>/      compiled packs a receiver must accept (ok-*) or refuse, each with expect.json
//   profile/<case>/   app profiles a receiver must accept (ok-*) or refuse, each with expect.json
//   lengths/<case>/   a pack, a profile and the text the web writes into each dimension target (relative lengths, R4)
//   colors/<case>/    a pack and the colours any receiver draws for some of its tokens (R4)
//   sanitize/<case>/  a pack with many small SVGs or style sheets, of which a receiver refuses some and uses others only after a yes (R7)
//   animations/<case>/  a pack with many animations: how often each flashes, which wait for a yes, and what plays (R6, R7)
//   start/<case>/     a pack that was used, what changed until the next start, and what stands there before and after the check (R9)
//   pictures/<case>/  a pack with pictures that move: which one stands in each slot for each answer, trust level and setting, and its text where it is cut (R7, R8)
//   suite.json        the suite's version, and the SHA-256 of every file in it and of what judges the answers
// The cases are made from the minimal and full samples' compiled packs. While the suite's version is a draft, it
// follows the compiler. After that its files never change: a run adds the cases and vectors that are new, raises the
// version (1.0.0 to 1.1.0) and touches no other. New vectors go into a file of their own, jcs-vectors-<version>.json.
// Usage: node scripts/make-conformance.mjs [--out <dir>]   (default spec/conformance; tests use --out)
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { compile } from '../dist/src/compile.js';
import { directorySource } from '../dist/src/source.js';
import { canonicalize } from '../dist/src/jcs.js';
import { packHash } from '../dist/src/hash.js';
import { SPEC_VERSION } from '../dist/src/spec.js';

const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const outAt = process.argv.indexOf('--out');
const TARGET = outAt > 0 ? path.resolve(process.argv[outAt + 1]) : path.join(ROOT, 'spec/conformance');
const OUT = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-make-conformance-')); // built here, then published at the end
const sha = (s) => createHash('sha256').update(s).digest('hex');

// ---------- canonical JSON ----------
const f64 = (hex) => Buffer.from(hex, 'hex').readDoubleBE(0);
// RFC 8785 Appendix B (IEEE 754 bit patterns), then edges of ECMAScript's Number::toString.
const numberBits = ['0000000000000000', '8000000000000000', '0000000000000001', '8000000000000001', '7fefffffffffffff', 'ffefffffffffffff',
  '4340000000000000', 'c340000000000000', '4430000000000000', '44b52d02c7e14af5', '44b52d02c7e14af6', '44b52d02c7e14af7',
  '444b1ae4d6e2ef4e', '444b1ae4d6e2ef4f', '444b1ae4d6e2ef50', '3eb0c6f7a0b5ed8c', '3eb0c6f7a0b5ed8d', '41b3de4355555553',
  '41b3de4355555554', '41b3de4355555555', '41b3de4355555556', '41b3de4355555557', 'becbf647612f3696', '43143ff3c1cb0959'];
const extraNumbers = [0.1, 0.2, 0.30000000000000004, 1, 10, 100, 1e20, 1e21, 1.5e-6, 1e-6, 1e-7, 123456789.125, 0.1765, 0.8431, 220, -0.5, 2 ** 53, 2 ** 53 + 2, 4.35, 0.07];
const vectors = [];
const add = (id, json, note, since) => { const v = JSON.parse(json); const c = canonicalize(v); vectors.push({ id, json, canonical: c, sha256: sha(c), ...(since ? { since } : {}), ...(note ? { note } : {}) }); };
numberBits.forEach((b) => { const x = f64(b); add(`number-${b}`, Object.is(x, -0) ? '-0.0' : x.toPrecision(17), 'RFC 8785 Appendix B; the input has 17 significant digits, the output is the shortest form'); });
extraNumbers.forEach((x, i) => add(`number-extra-${i + 1}`, x.toPrecision(17)));
vectors.push({ id: 'number-too-large', json: '1e400', refuse: true, note: 'RFC 8785 §3.2.2.3: a number no double can hold has no canonical form' });
add('number-beyond-2-53', '9007199254740993', 'Numbers are doubles, so an integer above 2^53 becomes the nearest one; a reader that keeps 64-bit integers gets another hash');
add('number-too-small', '[1e-400, -1e-400]', 'A number too small for a double is 0, as in most parsers; some refuse it (receiver standard R2)', '0.2');
add('number-many-digits', '[1.00000000000000011102230246251565404236316680908203125, 1.00000000000000011102230246251565404236316680908203126]', 'Every digit counts: the first lies exactly half way between two doubles and goes to the even one, the second just above it; a reader that stops after 17 or so digits gets 1 for both (receiver standard R2)', '0.2');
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
add('nesting-33-open', '['.repeat(33) + ']'.repeat(33), 'The deepest a document may nest: the outermost array is at depth 0, the innermost at depth 32');
vectors.push({ id: 'nesting-34-open', json: '['.repeat(34) + ']'.repeat(34), refuse: true, since: '0.2', note: 'One level more than a document may nest (receiver standard R2)' });
const writeVectors = (name, vectors) => fs.writeFileSync(path.join(OUT, name), `${JSON.stringify({ format: 'icetheme-conformance-jcs', note: 'Each `json` is a JSON text. Parse it, canonicalize it (RFC 8785), and compare with `canonical` and, as SHA-256 over its UTF-8 bytes, with `sha256`. A vector with `refuse` must be refused: strict JSON, as for a compiled pack (receiver standard R2).', vectors }, null, 1)}\n`);

// ---------- load cases ----------
const write = (dir, rel, data) => { const f = path.join(dir, ...rel.split('/')); fs.mkdirSync(path.dirname(f), { recursive: true }); fs.writeFileSync(f, data); };
/**
 * The load cases spec 0.1 settles, by its schema (spec/schema/frozen/compiled-pack.0.1.schema.json), the document's
 * hash or an asset's. Listed by hand from 0.1's text, not asked of the compiler, which the suite is there to test.
 * Strict JSON, the sizes and numbers of assets, links, and every rule of 0.2 are for receivers that declare 0.2.
 */
const SETTLED_BY_0_1 = new Set(['ok-minimal', 'ok-full', 'not-json', 'array-root', 'wrong-format', 'missing-hash', 'missing-variants', 'no-variants', 'bad-variant-key', 'unknown-property', 'hash-malformed', 'newline-hash',
  'hash-mismatch', 'asset-missing', 'asset-changed', 'css-modifier-name', 'css-context-name', 'css-relative-unit', 'css-token-path', 'newline-token-path', 'newline-context-name',
  'token-untyped', 'token-unknown-type', 'token-extra-member', 'relative-on-number', 'coverage-given-in-0.1']);
const caseDir = (id) => path.join(OUT, 'load', id);
function emit(id, base, { doc, text, bytes, expect, rehash = true, compact = false, assets = true, extra = [], dir = caseDir(id) }) {
  let d = doc ? structuredClone(doc) : null;
  if (d && rehash) d.hash = packHash(d);
  const data = bytes ?? Buffer.from(text ?? `${compact ? JSON.stringify(d) : JSON.stringify(d, null, 1)}\n`, 'utf8');
  if (typeof expect === 'function') expect = expect(d); // what depends on the pack's hash
  // `since`: a receiver that declares only 0.1 is asked no more than 0.1's own rules settle
  if (!expect.since && !SETTLED_BY_0_1.has(id)) expect = { ...expect, since: '0.2' };
  write(dir, 'compiled.json', data);
  if (assets) for (const [rel, buf] of [...base.files, ...extra]) write(dir, rel, buf);
  write(dir, 'expect.json', `${JSON.stringify(expect)}\n`);
}
const full = (() => { const r = compile(directorySource(path.join(ROOT, 'spec/samples/full')), { state: 'draft', trust: 'untrusted', audio: false }); if (!r.ok) throw new Error('full did not compile'); return r; })();
const M = minimal.compiled;
const mutate = (fn) => { const d = structuredClone(M); fn(d); return d; };
/** The minimal sample stamped 0.2, which must say which roles it gives each receiver. */
const mutate2 = (fn) => mutate((d) => {
  const own = Object.keys(d.coverage.roles).filter((r) => d.coverage.roles[r] === 'set');
  d.spec = SPEC_VERSION;
  d.coverage.given = { web: own, qml: own, compose: own };
  fn(d);
});
/** Refused by exactly this rule. `allows` names another a right receiver may report as well, with the reason. */
const refuses = (rule, why, allows) => ({ refuses: [rule], ...(allows ? { allows } : {}), why });

emit('ok-minimal', minimal, { doc: M, rehash: false, expect: { accepts: true, why: 'The minimal sample, as compiled' } });
emit('ok-full', full, { doc: full.compiled, rehash: false, expect: { accepts: true, why: 'The full sample, as compiled: fonts, sounds, animations, actions and extensions' } });
const good = JSON.stringify(M);
emit('not-json', minimal, { text: good.slice(0, good.length / 2), expect: refuses('schema', 'The document stops half way') });
{ // valid but for one byte: a reader that puts U+FFFD in its place finds a good pack with the right hash
  const d = mutate((x) => { x.pack.name = 'x\ufffd'; });
  const [before, after] = JSON.stringify({ ...d, hash: packHash(d) }).split('\ufffd');
  emit('not-utf8', minimal, { bytes: Buffer.concat([Buffer.from(before), Buffer.from([0xff]), Buffer.from(after)]), expect: refuses('schema', "A byte in the pack's name that is not UTF-8 (the hash is right for a reader that replaces it)") });
}
emit('byte-order-mark', minimal, { bytes: Buffer.concat([Buffer.from([0xef, 0xbb, 0xbf]), Buffer.from(good)]), expect: refuses('schema', 'Starts with a UTF-8 byte-order mark') });
emit('array-root', minimal, { text: `[${good}]`, expect: refuses('schema', 'The document is an array, not an object', { integrity: 'an array has no `hash` and no `spec`, and a receiver may compare its own with none' }) });
emit('wrong-format', minimal, { doc: mutate((d) => { d.format = 'icetheme-pack'; }), expect: refuses('schema', '`format` is not icetheme-compiled (hash recomputed)') });
emit('missing-hash', minimal, { doc: mutate((d) => {}), rehash: false, text: JSON.stringify((({ hash, ...r }) => r)(M)), expect: refuses('schema', 'No `hash`', { integrity: 'a receiver that goes on compares its own hash with none' }) });
emit('missing-variants', minimal, { doc: mutate((d) => { delete d.variants; }), expect: refuses('schema', 'No `variants` (hash recomputed)') });
emit('no-variants', minimal, { doc: mutate((d) => { d.variants = {}; }), expect: refuses('schema', '`variants` is empty (hash recomputed)') });
emit('bad-variant-key', minimal, { doc: mutate((d) => { d.variants = { Default: d.variants.default }; }), expect: refuses('schema', 'A variant key that is neither `default` nor `modifier=context` (hash recomputed)') });
emit('token-wrong-shape', minimal, { doc: mutate((d) => { d.variants.default['color.text'] = { type: 'color', value: '#ffffff' }; }), expect: refuses('schema', 'A colour token whose value is a string, not a colour object (hash recomputed)') });
emit('unknown-property', minimal, { doc: mutate((d) => { d.script = 'alert(1)'; }), expect: refuses('schema', 'A top-level member the schema does not have (hash recomputed)') });
emit('hash-malformed', minimal, { doc: mutate((d) => { d.hash = 'md5:0123456789abcdef'; }), rehash: false, expect: refuses('schema', '`hash` is not sha256:<64 hex>', { integrity: 'a receiver that goes on finds another hash' }) });
emit('duplicate-name', minimal, { text: good.replace('"format":"icetheme-compiled"', '"format":"icetheme-compiled","format":"icetheme-compiled"'), expect: refuses('schema', '`format` appears twice with one value, so the pack is good for a reader that keeps the first and for one that keeps the last') });
emit('duplicate-escaped-name', minimal, { text: good.replace('"format":"icetheme-compiled"', '"format":"icetheme-compiled","\\u0066ormat":"icetheme-compiled"'), expect: refuses('schema', '`format` appears twice, once escaped') });
emit('lone-surrogate', minimal, { text: good.replace(`"name":${JSON.stringify(M.pack.name)}`, '"name":"x\\ud800"'), expect: refuses('schema', 'A lone surrogate, which no canonical hash can hold', { integrity: 'no hash can be right for it' }) });
emit('too-deep', minimal, { text: good.replace('"format":"icetheme-compiled"', `"format":"icetheme-compiled","checks":${'['.repeat(20000)}${']'.repeat(20000)}`).replace(/,"checks":\[\](?=[,}])/, ''), expect: refuses('schema', 'Nested 20,000 levels deep, which a reader that calls itself for each level may not survive (the vectors nesting-33-open and nesting-34-open test where the limit lies)', { integrity: 'the hash is the one from before the nesting was added' }) });
emit('spec-unsupported', minimal, { doc: mutate((d) => { d.spec = '9.0.0'; }), expect: refuses('integrity', 'Written for spec 9.0 (hash recomputed)', { schema: 'the schema of every minor names the stamps it takes' }) });
emit('hash-mismatch', minimal, { doc: mutate((d) => { d.variants.default['color.text'].value.components = [1, 0, 0]; d.variants.default['color.text'].value.hex = '#ff0000'; }), rehash: false, expect: refuses('integrity', 'A value changed after compiling; the hash no longer matches') });
emit('asset-missing', minimal, { doc: mutate((d) => { d.preview.layout.path = 'preview/missing.svg'; }), expect: refuses('integrity', 'An asset the pack names is not there (hash recomputed)') });
emit('asset-changed', minimal, { doc: M, rehash: false, expect: refuses('integrity', 'One byte of an asset changed after compiling: its size is right, its SHA-256 is not') });
{ const f = path.join(caseDir('asset-changed'), 'preview/layout.svg'), b = fs.readFileSync(f), at = b.findIndex((c) => c === 0x31); b[at] = 0x32; fs.writeFileSync(f, b); }

// text that would end a declaration and start a rule, in each place a receiver might write into CSS (receiver standard R4)
const css = 'x;}body{display:none}';
const black = { colorSpace: 'srgb', components: [0, 0, 0] }, px = (value) => ({ value, unit: 'px' });
const withToken = (token) => mutate((d) => { d.variants.default['app.icerom.x'] = token; });
const animation = (more = {}) => ({ duration: 100, delay: 0, timingFunction: [0, 0, 1, 1], keyframes: [{ offset: 0, opacity: 0 }, { offset: 1, opacity: 1 }], cost: 'light', reduced: 'none', ...more });
const effect = (more = {}) => ({ use: 'glass', intensity: 1, fallback: 'none', ...more });
const moving = (animations, effects = {}) => mutate((d) => { d.animations = animations; d.effects = effects; });
const second = (d, name, context) => { d.modifiers = { [name]: { contexts: ['one', context], default: 'one' } }; d.variants[`${name}=${context}`] = d.variants.default; };
const bad = (id, doc, why, rule = 'schema', more = {}) => emit(id, minimal, { doc, expect: { ...refuses(rule, `${why} (hash recomputed)`), ...more } });
bad('css-modifier-name', mutate((d) => second(d, 'x"],body{', 'two')), 'A modifier name that would leave its attribute selector');
bad('css-context-name', mutate((d) => second(d, 'preset', 'x"],body{')), 'A context name that would leave its attribute selector');
bad('css-pack-id', mutate((d) => { d.pack.id = css; }), 'A pack id that is not one');
bad('css-animation-id', moving({ [css]: animation() }), 'An animation id that is not a token path');
bad('css-animation-trigger', moving({ a: animation({ trigger: css }) }), 'An animation trigger that is free text');
bad('css-animation-reduced', moving({ a: animation({ reduced: css }) }), 'A reduced alternative that is not an animation id');
bad('css-keyframe', moving({ a: animation({ keyframes: [{ offset: 0, translateX: `1px${css}` }, { offset: 1 }] }) }), 'A keyframe length that is a string');
bad('css-effect-id', moving({}, { [css]: effect() }), 'An effect id that is not a token path');
bad('css-effect-parameter', moving({}, { a: effect({ parameters: { blur: css } }) }), 'An effect parameter that is free text');
bad('css-effect-parameter-name', moving({}, { a: effect({ parameters: { [css]: 1 } }) }), 'An effect parameter name that is free text');
bad('css-border-style', withToken({ type: 'border', value: { color: black, width: px(1), style: css } }), 'A border style that is not one');
bad('css-font-weight', withToken({ type: 'fontWeight', value: css }), 'A font weight that is not one');
bad('css-relative-unit', withToken({ type: 'dimension', value: px(1), relative: { value: 1, unit: css } }), 'A relative length with a unit that is neither em nor %');
bad('css-token-path', mutate((d) => { d.variants.default[css] = { type: 'number', value: 1 }; }), 'A token path that is not one');
// tokens
bad('token-untyped', withToken({ value: 1 }), 'A token with no type');
bad('token-unknown-type', withToken({ type: 'script', value: 'x' }), 'A token type the format does not have');
bad('token-extra-member', withToken({ type: 'number', value: 1, note: 'x' }), 'A token with a member the schema does not have');
bad('token-reference', withToken({ type: 'color', value: '{color.text}' }), 'A reference the compiler should have resolved');
bad('relative-on-number', withToken({ type: 'number', value: 1, relative: { value: 1, unit: 'em' } }), 'A relative length on a token that is not a dimension');
{ // the hash is one a reader would find that takes the number for infinity and writes it as JavaScript does, `null`
  const d = withToken({ type: 'number', value: null }), text = JSON.stringify({ ...d, hash: packHash(d) }).replace('"value":null', '"value":1e400');
  emit('number-too-large', minimal, { text, expect: refuses('schema', 'A token whose number no double can hold', { integrity: 'no hash can be right for it' }) });
}
bad('gradient-one-stop', withToken({ type: 'gradient', value: [{ color: black, position: 0 }] }), 'A gradient with a single stop');
// asset paths and sizes
const layout = (fn) => mutate((d) => fn(d.preview.layout));
// The right file lies where a receiver without the path rule would look, so nothing but the rule refuses these. A
// receiver that reads only inside the pack may say as well that it finds no such file.
const OUTSIDE = { integrity: "a receiver that looks only among the pack's files doesn't find it either" };
const badPath = (id, rel, why, allows) => bad(id, layout((a) => { a.path = rel; }), why, 'schema', { ...(allows ? { allows } : {}), make: [{ from: M.preview.layout.path, to: rel }] });
badPath('asset-traversal', '../layout.svg', 'An asset path that leaves the pack', OUTSIDE);
badPath('asset-path-absolute', '/etc/hostname', 'An absolute asset path', OUTSIDE);
badPath('asset-path-url', 'https://example.com/layout.svg', 'An asset path that is a URL', OUTSIDE);
badPath('asset-path-backslash', 'preview\\layout.svg', 'An asset path with a backslash');
badPath('asset-path-device-name', 'preview/con.svg', 'An asset path that is a Windows device name');
badPath('asset-path-uppercase', 'preview/Layout.svg', 'An asset path with a capital, which some file systems do not tell apart');
bad('asset-path-dot-segment', layout((a) => { a.path = 'preview/./layout.svg'; }), 'An asset path with a dot segment', 'schema', { allows: OUTSIDE });
bad('asset-size-wrong', layout((a) => { a.bytes += 1; }), 'An asset whose size is not the one its entry gives', 'integrity');
// Every file is there with the size and hash its entry gives, so only the limit can refuse the pack. The runner makes
// the files: `make` copies `from` to `to` (n from 1 to `count` in place of `{n}`), padded with spaces to `padTo` bytes.
const original = minimal.files.get(M.preview.layout.path), LAYOUT = M.preview.layout.path;
const padded = (bytes) => ({ hash: `sha256:${sha(Buffer.concat([original, Buffer.alloc(bytes - original.length, ' ')]))}`, bytes });
const MAX = 16777216;
bad('asset-too-large', layout((a) => Object.assign(a, padded(MAX + 1))), 'An asset of one byte over the 16 MiB limit', 'integrity', { make: [{ from: LAYOUT, to: LAYOUT, padTo: MAX + 1 }] });
bad('assets-total-too-large', mutate((d) => { d.slots = { 'cover.missing': Array.from({ length: 8 }, (_, i) => ({ ...d.preview.layout, ...padded(MAX), path: `assets/a${i + 1}.svg` })) }; }), 'Nine assets, none over its own limit, that add up to more than 128 MiB', 'integrity', { make: [{ from: LAYOUT, to: 'assets/a{n}.svg', count: 8, padTo: MAX }] });
bad('assets-too-many', mutate((d) => { d.slots = Object.fromEntries(Array.from({ length: 1024 }, (_, i) => [`app.icerom.a${i + 1}`, { ...d.preview.layout, path: `assets/a${i + 1}.svg` }])); }), '1,025 assets, one over the limit', 'integrity', { make: [{ from: LAYOUT, to: 'assets/a{n}.svg', count: 1024 }] });
// each mention counts, even of a file already named
bad('assets-total-one-file', mutate((d) => { d.slots = { 'cover.missing': Array.from({ length: 8 }, () => ({ ...d.preview.layout, ...padded(MAX), path: 'assets/a1.svg' })) }; }), 'One file of 16 MiB named eight times, which with the preview makes more than 128 MiB', 'integrity', { make: [{ from: LAYOUT, to: 'assets/a{n}.svg', count: 1, padTo: MAX }] });
bad('assets-too-many-one-file', mutate((d) => { d.slots = Object.fromEntries(Array.from({ length: 1024 }, (_, i) => [`app.icerom.a${i + 1}`, d.preview.layout])); }), 'One file named 1,025 times, one over the limit', 'integrity');
// a final line feed, which `$` in some regular expressions lets through
const NL = '\n';
bad('newline-pack-id', mutate((d) => { d.pack.id += NL; }), 'A pack id that ends in a line feed');
bad('newline-token-path', mutate((d) => { d.variants.default[`app.icerom.x${NL}`] = { type: 'number', value: 1 }; }), 'A token path that ends in a line feed');
bad('newline-context-name', mutate((d) => second(d, 'preset', `two${NL}`)), 'A context name that ends in a line feed');
badPath('newline-asset-path', `${LAYOUT}${NL}`, 'An asset path that ends in a line feed');
emit('newline-hash', minimal, { doc: mutate((d) => { d.hash += NL; }), rehash: false, expect: refuses('schema', 'The right hash with a line feed after it', { integrity: 'a receiver that goes on finds another hash' }) });
// names that lead nowhere, and variants (R2, R4)
const loose = (id, doc, why) => bad(id, doc, why, 'schema', { since: '0.2' });
const slide = [{ offset: 0, translateX: px(20) }, { offset: 1, translateX: px(0) }];
loose('reduced-missing', moving({ a: animation({ reduced: 'gone' }) }), 'An animation whose reduced alternative is not in the pack');
loose('reduced-moves', moving({ a: animation({ keyframes: slide, reduced: 'b' }), b: animation({ keyframes: slide }) }), 'An animation whose reduced alternative moves too');
for (const [id, member, what] of [['down', { translateY: px(20) }, 'moves down'], ['scaled', { scale: 0.5 }, 'changes size'], ['turned', { rotate: 90 }, 'turns']])
  loose(`reduced-moves-${id}`, moving({ a: animation({ keyframes: slide, reduced: 'b' }), b: animation({ keyframes: [{ offset: 0, ...member }, { offset: 1 }] }) }), `An animation whose reduced alternative ${what}`);
loose('animation-named-none', moving({ none: animation() }), 'An animation called `none`, the word for no alternative');
loose('effect-named-none', moving({}, { none: effect() }), 'An effect called `none`, the word for no fallback');
loose('fallback-missing', moving({}, { a: effect({ fallback: 'gone' }) }), 'An effect whose fallback is not in the pack');
loose('fallback-circular', moving({}, { a: effect({ fallback: 'b' }), b: effect({ fallback: 'a' }) }), 'Two effects that fall back to each other');
loose('fallback-circular-later', moving({}, { a: effect({ fallback: 'b' }), b: effect({ fallback: 'c' }), c: effect({ fallback: 'b' }) }), 'An effect that leads into a circle it is not part of');
loose('fallback-circular-shared-id', moving({ b: animation() }, { a: effect({ fallback: 'b' }), b: effect({ fallback: 'a' }) }), 'Two effects that fall back to each other, one with the id of an animation too: an id is an effect first');
loose('action-animation-missing', mutate((d) => { d.actions = [{ id: 'hello', on: { trigger: 'screen.open' }, steps: [{ 'play-animation': { animation: '{gone}', target: 'header' } }] }]; }), 'An action that plays an animation that is not in the pack');
const MODES = { scheme: { contexts: ['dark', 'light'], default: 'dark' }, preset: { contexts: ['default', 'high-contrast'], default: 'default' } };
const KEYS = ['default', 'scheme=light', 'preset=high-contrast', 'scheme=light,preset=high-contrast'];
/** A pack with these modifiers and variant keys; `tokens` gives each variant its own values. */
const modes = (modifiers, keys, tokens = () => ({})) => mutate((d) => { const base = d.variants.default; d.modifiers = modifiers; d.variants = Object.fromEntries(keys.map((k) => [k, { ...base, ...tokens(k) }])); });
loose('default-not-a-context', modes({ scheme: { ...MODES.scheme, default: 'sepia' } }, KEYS.slice(0, 2)), 'A modifier whose default is not one of its contexts');
loose('variant-missing', modes(MODES, KEYS.slice(0, 3)), 'No variant for one combination of contexts');
loose('variant-extra', modes({ scheme: MODES.scheme }, KEYS), 'Variants for a modifier the pack does not have');
loose('variant-order-mixed', modes({ ...MODES, 'app.icerom.view': { contexts: ['a', 'b'], default: 'a' } }, [...KEYS, 'app.icerom.view=b', 'app.icerom.view=b,scheme=light', 'preset=high-contrast,app.icerom.view=b', 'scheme=light,preset=high-contrast,app.icerom.view=b']), 'A variant key whose modifiers are in another order than in the longest key');
loose('variant-default-spelled-out', modes(MODES, ['default', 'scheme=light', 'scheme=dark,preset=high-contrast', KEYS[3]]), 'A variant key that names a context at its default, which keys leave out');
loose('overlay-without-variant', mutate((d) => { d.overlays = { ...d.overlays, web: { 'scheme=light': {} } }; }), 'An overlay for a variant the pack does not have');
// members of `modifiers` in another order than in the keys, as a reader that sorts them sees every pack
const { scheme: S, preset: P } = MODES;
emit('ok-modifier-order', minimal, { doc: modes({ preset: P, scheme: S }, KEYS), expect: { accepts: true, since: '0.2', why: 'The members of `modifiers` are in another order than the pairs in the variant keys (hash recomputed)' } });
// what the list of references in R2 doesn't refuse
const fine = (id, doc, why, more = {}) => emit(id, minimal, { doc, expect: { accepts: true, since: '0.2', why: `${why} (hash recomputed)` }, ...more });
const does = (step) => [{ id: 'hello', on: { trigger: 'screen.open' }, steps: [step] }];
const play = (animation) => does({ 'play-animation': { animation, target: 'header' } });
fine('ok-action-animation', mutate((d) => { d.animations = { 'motion.animation.card-rise': animation() }; d.actions = play('{motion.animation.card-rise}'); }), 'An action refers to an animation in braces, which are not part of its id');
fine('ok-action-animation-root', mutate((d) => { d.animations = { 'motion.animation.card': animation() }; d.actions = play('{motion.animation.card.$root}'); }), 'The same with a final `.$root`, which is not part of the id either');
fine('ok-action-sound-missing', mutate((d) => { d.actions = does({ 'play-sound': { event: 'open' } }); }), "An action plays a sound event the pack has no sound for, so the app's own sound plays");
fine('ok-action-music-missing', mutate((d) => { d.actions = does({ 'play-music': { slot: 'music.menu' } }); }), "An action plays a music slot the pack has no file for, so the app's own music plays");
fine('ok-preference-without-modifier', mutate((d) => { d.preferences = [{ id: 'look', label: 'Look', controls: { modifier: 'preset' } }]; }), 'A preference for a modifier the pack does not have, which is ignored and reported (R3)');
fine('ok-reduced-at-rest', moving({ a: animation({ keyframes: slide, reduced: 'b' }), b: animation({ keyframes: [{ offset: 0, translateX: px(0), translateY: { value: 0, unit: 'rem' }, scale: 1, rotate: 0, opacity: 0 }, { offset: 1 }] }) }), 'A reduced alternative that names each transform at rest, so it does not move');
fine('ok-fallback-moves', moving({ a: animation({ keyframes: slide }) }, { b: effect({ fallback: 'a' }) }), 'An effect that falls back to an animation that moves, whose own alternative counts under reduced motion');
fine('ok-modifier-digit', mutate2((d) => { const base = d.variants.default; d.modifiers = { 'app.icerom.view2': { contexts: ['a', 'b2'], default: 'a' } }; d.variants = { default: base, 'app.icerom.view2=b2': base }; }), "A modifier and a context with digits, stamped 0.2 because 0.1's schema refuses the name");
// the caps (R2): each at the limit, and one over
const numbered = (n, value) => Object.fromEntries(Array.from({ length: n }, (_, i) => [`x${i + 1}`, value]));
const contexts = (n) => Array.from({ length: n }, (_, i) => `c${i + 1}`);
const grid = (sizes) => { // one variant for every combination of modifiers with these numbers of contexts
  const names = sizes.map((_, i) => `m${i + 1}`);
  const keys = sizes.reduce((all, n, i) => all.flatMap((k) => contexts(n).map((c) => (c === 'c1' ? k : [...k, `${names[i]}=${c}`]))), [[]]).map((k) => k.join(',') || 'default');
  return modes(Object.fromEntries(sizes.map((n, i) => [names[i], { contexts: contexts(n), default: 'c1' }])), keys);
};
const caps = [
  ['modifiers', 64, (n) => mutate((d) => { d.modifiers = numbered(n, { contexts: ['a'], default: 'a' }); }), 'modifiers, each with one context'],
  ['animations', 1024, (n) => mutate((d) => { d.animations = numbered(n, animation()); }), 'animations'],
  ['effects', 1024, (n) => mutate((d) => { d.effects = numbered(n, effect()); }), 'effects'],
];
for (const [id, most, make, what] of caps) {
  fine(`ok-cap-${id}`, make(most), `${most} ${what}, the most a pack may have`, { compact: true });
  emit(`cap-${id}`, minimal, { doc: make(most + 1), compact: true, expect: { ...refuses('schema', `${most + 1} ${what}, one over the cap (hash recomputed)`), since: '0.2' } });
}
fine('ok-cap-variants', grid([64]), '64 variants, the most a pack may have, from one modifier with 64 contexts', { compact: true });
emit('cap-variants', minimal, { doc: grid([5, 13]), compact: true, expect: { ...refuses('schema', '65 variants, one over the cap, for every combination of two modifiers (hash recomputed)'), since: '0.2' } });
// made by the runner in a temporary copy, since neither belongs in a repository
emit('document-too-large', minimal, { doc: M, rehash: false, expect: { ...refuses('schema', 'Spaces after the document take it one byte over the 4 MiB limit; refused before it is read'), make: [{ from: 'compiled.json', to: 'compiled.json', padTo: 4194305 }] } });
emit('asset-folder-linked', minimal, { doc: M, rehash: false, expect: { ...refuses('integrity', 'An asset in a folder that is a symbolic link to one outside the pack, with the right content'), link: 'preview' } });
emit('asset-linked', minimal, { doc: M, rehash: false, expect: { ...refuses('integrity', 'An asset that is a symbolic link to a file outside the pack, with the right content'), link: 'preview/layout.svg' } });
// what 0.2 adds, used well
const licence = Buffer.from('A licence text.\n');
emit('ok-0.2', minimal, { extra: [['license.txt', licence]], doc: mutate2((d) => {
  d.variants.default['app.icerom.round'] = { type: 'dimension', value: px(9999), relative: { value: 50, unit: '%' } };
  d.animations = { 'motion.enter': animation({ reduced: 'motion.fade', trigger: 'card.appear' }), 'motion.fade': animation() };
  d.effects = { 'motion.glow': effect({ fallback: 'motion.fade', parameters: { blur: 24, soft: true, tint: black, edge: 'color.accent' } }) };
  d.licenseFiles = [{ path: 'license.txt', hash: `sha256:${sha(licence)}`, bytes: licence.length }];
}), expect: { accepts: true, why: 'A 0.2 pack with a relative length, animations, an effect with every kind of parameter, and a licence file (hash recomputed)' } });
// what 0.2 ties down
bad('coverage-given-missing', mutate2((d) => { delete d.coverage.given; }), 'A 0.2 pack that does not say which roles it gives each receiver');
bad('coverage-given-receiver-missing', mutate2((d) => { delete d.coverage.given.compose; }), 'A 0.2 pack that leaves one receiver out of that list');
bad('cap-coverage-given', mutate2((d) => { d.coverage.given.web = contexts(1025); }), '1,025 roles in one list of `coverage.given`, one over the cap');
bad('coverage-given-in-0.1', mutate((d) => { d.coverage.given = { web: [], qml: [], compose: [] }; }), 'A pack stamped 0.1 with a member only 0.2 has');
bad('asset-media-wrong', layout((a) => { a.media = 'text/css'; }), 'An SVG whose entry calls it a style sheet');
bad('role-wrong-type', mutate((d) => { d.variants.default['color.text'] = { type: 'number', value: 1 }; }), 'A shared colour role that holds a number');
const percent = (value) => ({ type: 'dimension', value: px(8), relative: { value, unit: '%' } });
bad('relative-percent-focus', mutate2((d) => { d.variants.default['size.focus.width'] = percent(50); }), 'A percentage on a length that is neither a radius nor one of an app', 'schema', { since: '0.2' });
bad('radius-negative', mutate((d) => { d.variants.default['radius.card'] = { type: 'dimension', value: px(-1) }; }), 'A negative radius', 'schema', { since: '0.2' });
bad('radius-negative-relative', mutate2((d) => { d.variants.default['radius.card'] = percent(-50); }), 'A negative relative radius', 'schema', { since: '0.2' });
bad('option-unknown-value', mutate((d) => { d.options = { density: 'huge' }; }), "A shared option with a value the vocabulary doesn't have");

// ---------- app profiles ----------
const example = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/examples/app-profile.icerom.json'), 'utf8'));
function profile(id, fn, expect, from = example) {
  const p = structuredClone(from), dir = path.join(OUT, 'profile', id);
  fn(p);
  write(dir, 'profile.json', `${JSON.stringify(p, null, 1)}\n`);
  write(dir, 'expect.json', `${JSON.stringify({ receiver: p.receiver, since: '0.2', ...expect })}\n`);
}
const refusedProfile = (id, fn, why, from) => profile(id, fn, refuses('schema', why), from);
profile('ok-icerom', () => {}, { accepts: true, why: "The spec's example profile" });
refusedProfile('css-target-name', (p) => { p.roles['color.text'] = [`--x:${css}`]; }, 'A target name that would end its declaration');
refusedProfile('css-condition', (p) => { p.contexts.scheme.values.light.condition = '.x{}body'; }, 'A condition with braces');
refusedProfile('css-condition-list', (p) => { p.contexts.scheme.values.light.condition = '.x,body'; }, 'A condition that is a selector list');
refusedProfile('css-media', (p) => { p.contexts.preset.values['high-contrast'].media = '(prefers-contrast: more), all'; }, 'A media query with a comma, which means something else beside another condition');
refusedProfile('css-scope', (p) => { p.web.scopes = [':root&{}body']; }, 'A scope with braces');
refusedProfile('css-pin-selector', (p) => { p.pins[0].selector = '.x{}body'; }, 'A pin selector with braces');
refusedProfile('css-unbalanced', (p) => { p.pins[0].selector = '.x[a="b'; }, 'A pin selector whose quote and bracket never close');
refusedProfile('duplicate-target', (p) => { p.roles['color.text.muted'] = [...p.roles['color.text.muted'], '--r-color-bg']; }, 'Two roles that write one target');
refusedProfile('colliding-scopes', (p) => { p.web.scopes = [{ template: ':root .app--{scheme}', for: ['scheme', 'input'] }]; p.contexts.input = { source: 'app', values: { gamepad: { condition: '.pad' }, pointer: { condition: '.mouse' } } }; }, "A scope that can't tell one modifier's contexts apart, so two variants would land on one selector");
refusedProfile('scope-not-root', (p) => { p.web.scopes = ['.app&']; }, 'A scope that does not start at the root element');
refusedProfile('scope-two-marks', (p) => { p.web.scopes = [':root& .app&']; }, 'A scope with two places for the conditions');
refusedProfile('motion-fixed-full', (p) => { p.contexts.motion = { source: 'fixed', value: 'full' }; }, "Full motion fixed, against the user's setting (R6)");
refusedProfile('pin-value-undeclared', (p) => { p.pins[0].values = { '--r-color-bg-elevated': 'app.icerom.color.nope' }; }, 'A pin that names an app token the profile does not declare');
refusedProfile('css-condition-pseudo-class', (p) => { p.contexts.scheme.values.light.condition = ':hover'; }, 'A condition with a pseudo-class');
refusedProfile('relative-on-colour', (p) => { p.roles['color.text'] = [{ name: '--r-color-fg', relative: false }]; }, '`relative: false` on a target that takes a colour');
profile('ok-own-fonts', (p) => { p.roles['font.body'] = [{ name: '--r-font-family-sans', ownFonts: ['Inter', 'Noto "Sans"', 'sans-serif'] }]; }, { accepts: true, why: "The app's own font list beside a target (R5)" });
refusedProfile('own-fonts-on-colour', (p) => { p.roles['color.text'] = [{ name: '--r-color-fg', ownFonts: ['Inter'] }]; }, '`ownFonts` on a target that takes a colour');
refusedProfile('own-fonts-empty', (p) => { p.roles['font.body'] = [{ name: '--r-font-family-sans', ownFonts: [] }]; }, 'An empty `ownFonts`, which would say that the app has no font');

for (const [receiver, app] of [['qml', 'icefin'], ['compose', 'icebreaker']]) {
  const p = { format: 'icetheme-app-profile', spec: SPEC_VERSION, app, version: '0', receiver, capabilities: { color: 1 }, roles: { 'color.background': ['cs.background'], 'color.text': ['cs.text'] }, contexts: { scheme: { source: 'app' } } };
  profile(`ok-${receiver}`, () => {}, { accepts: true, why: `A small profile for the ${receiver} receiver` }, p);
  refusedProfile(`${receiver}-duplicate-target`, (d) => { d.roles['color.text'] = ['cs.background']; }, 'Two roles that write one target', p);
  refusedProfile(`${receiver}-unknown-role`, (d) => { d.roles['color.nope'] = ['cs.nope']; }, 'A role the format does not have', p);
}

// ---------- relative lengths on the web (R4) ----------
const rel = (value, unit, plain) => ({ type: 'dimension', value: px(plain), relative: { value, unit } });
const ROUND = 'app.icerom.radius.round', TRACK = 'app.icerom.size.tracking', HALF = 'app.icerom.size.half', FIELD = 'app.icerom.radius.field';
function lengths(id, { variants, modifiers, profile: more, checks, why }) {
  const doc = mutate2((d) => {
    const base = d.variants.default;
    if (modifiers) d.modifiers = modifiers;
    d.variants = Object.fromEntries(Object.entries(variants).map(([k, tokens]) => [k, { ...base, ...tokens }]));
  });
  const p = { format: 'icetheme-app-profile', spec: SPEC_VERSION, app: 'icerom', version: '0', receiver: 'web', capabilities: { color: 1, shape: 1 }, ...more };
  const dir = path.join(OUT, 'lengths', id);
  emit(id, minimal, { doc, dir, expect: { receiver: 'web', since: '0.2', checks, why } });
  write(dir, 'profile.json', `${JSON.stringify(p, null, 1)}\n`);
}
lengths('as-given', {
  variants: { default: { 'radius.card': rel(50, '%', 9999), [TRACK]: rel(1.1, 'em', 18), [HALF]: rel(0.5, 'em', 8), 'radius.small': { type: 'dimension', value: px(4) } } },
  profile: { roles: { 'radius.card': ['--card'], 'radius.small': ['--small'] }, appTokens: [{ path: TRACK, type: 'dimension', targets: ['--track'] }, { path: HALF, type: 'dimension', targets: ['--half'] }] },
  checks: [{ contexts: {}, lengths: { '--card': '50%', '--small': '4px', '--track': '1.1em', '--half': '0.5em' } }],
  why: 'A relative length is written as the pack gives it, and its pixel value is ignored; a plain length stays plain',
});
lengths('relative-false-target', {
  variants: { default: { 'radius.card': rel(50, '%', 9999), [TRACK]: rel(1.1, 'em', 18) } },
  profile: { roles: { 'radius.card': ['--card', { name: '--card-script', relative: false }] }, appTokens: [{ path: TRACK, type: 'dimension', targets: [{ name: '--track-script', relative: false }, '--track'] }] },
  checks: [{ contexts: {}, lengths: { '--card': '50%', '--card-script': '9999px', '--track': '1.1em', '--track-script': '18px' } }],
  why: "`relative: false` belongs to one target: it takes the token's plain value, and the same token's other targets take the relative length",
});
const scheme = { contexts: ['dark', 'light'], default: 'dark' };
lengths('relative-false-pin', {
  modifiers: { scheme },
  variants: {
    default: { [ROUND]: rel(50, '%', 100), [FIELD]: rel(1, 'em', 16) },
    'scheme=light': { [ROUND]: rel(40, '%', 80), [FIELD]: rel(2, 'em', 32) },
  },
  profile: {
    roles: { 'color.text': ['--text'] },
    appTokens: [{ path: ROUND, type: 'dimension', targets: ['--round', { name: '--round-script', relative: false }, '--box', { name: '--box-script', relative: false }] }, { path: FIELD, type: 'dimension' }],
    contexts: { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } } },
    pins: [{ selector: '.signin', contexts: { scheme: 'dark' }, targets: ['--round', '--round-script', '--box', '--box-script'], values: { '--box': FIELD, '--box-script': FIELD }, why: 'a sign-in screen that is always dark, whose fields follow the mode' }],
  },
  checks: [
    { contexts: { scheme: 'light' }, lengths: { '--round': '40%', '--round-script': '80px', '--box': '40%', '--box-script': '80px' } },
    { contexts: { scheme: 'light' }, pin: 0, lengths: { '--round': '50%', '--round-script': '100px', '--box': '2em', '--box-script': '32px' } },
    { contexts: { scheme: 'dark' }, pin: 0, lengths: { '--round': '50%', '--round-script': '100px', '--box': '1em', '--box-script': '16px' } },
  ],
  why: "`relative: false` holds inside a pin too: for the pinned context's own values, and for a value the pin takes from an app token",
});

const PLAIN = 'app.icerom.size.own', BACKED = 'app.icerom.size.backed', LATE = 'app.icerom.size.late', long = (n) => ({ type: 'dimension', value: px(n) });
lengths('app-token-in-one-mode', {
  modifiers: { scheme },
  variants: { default: { [PLAIN]: long(10), [BACKED]: long(20) }, 'scheme=light': { [LATE]: long(30) } },
  profile: {
    roles: { 'color.text': ['--text'] },
    appTokens: [{ path: PLAIN, type: 'dimension', targets: ['--own'] }, { path: BACKED, type: 'dimension', targets: ['--backed'], fallback: { value: px(2) } }, { path: LATE, type: 'dimension', targets: ['--late'] }],
    contexts: { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } } },
  },
  checks: [
    { contexts: { scheme: 'dark' }, lengths: { '--own': '10px', '--backed': '20px' } },
    { contexts: { scheme: 'light' }, lengths: { '--own': '10px', '--backed': '2px', '--late': '30px' } },
  ],
  why: "An app token that the active variant lacks takes the profile's `fallback`, else the value in the pack's `default` variant, else the app's own, which is not written",
});

// ---------- the colours drawn (R4), for every receiver ----------
const srgb = (...components) => ({ colorSpace: 'srgb', components });
const color = (value) => ({ type: 'color', value });
function colors(id, doc, checks, why, more = {}) {
  emit(id, minimal, { doc, dir: path.join(OUT, 'colors', id), expect: { ...more, since: '0.2', checks, why } });
}
const SHADES = { default: srgb(0, 0, 0), 'scheme=light': srgb(1, 1, 1), 'preset=high-contrast': srgb(0, 0, 1), 'scheme=light,preset=high-contrast': srgb(1, 0, 0) };
const background = (contexts, value) => ({ contexts, colors: { 'color.background': value } });
colors('modifier-order', modes({ preset: P, scheme: S }, KEYS, (k) => ({ 'color.background': color(SHADES[k]) })), [
  background({}, '#000000'), background({ scheme: 'light' }, '#ffffff'), background({ preset: 'high-contrast' }, '#0000ff'),
  background({ scheme: 'light', preset: 'high-contrast' }, '#ff0000'), background({ preset: 'high-contrast', scheme: 'light' }, '#ff0000'),
  background({ scheme: 'sepia', preset: 'high-contrast' }, '#0000ff'), background({ scheme: 'dark', preset: 'high-contrast' }, '#0000ff'), background({ scheme: 'light', preset: 'default' }, '#ffffff'),
], 'A variant is found by its set of contexts, whatever the order in `modifiers`, in the key or in the request; a context the pack does not have counts as the default, and no key names a context at its default');
const DRAWN = { a: [{ ...srgb(0, 0.2, 1), hex: '#ff0000' }, '#0033ff'], b: [srgb(0, 0.2, 1), '#0033ff'], c: [{ ...srgb('none', 0.2, 1), hex: '#ff0000' }, '#0033ff'],
  d: [{ colorSpace: 'srgb-linear', components: [1, 0, 0], hex: '#0000ff' }, '#ff0000'], e: [{ colorSpace: 'display-p3', components: [1, 1, 1], hex: '#ff0000' }, '#ffffff'], f: [{ colorSpace: 'hsl', components: [120, 100, 50], hex: '#ff0000' }, '#00ff00'] };
colors('components-decide', mutate((d) => { for (const [k, [value]] of Object.entries(DRAWN)) d.variants.default[`app.icerom.${k}`] = color(value); }),
  [{ contexts: {}, colors: Object.fromEntries(Object.entries(DRAWN).map(([k, [, hex]]) => [`app.icerom.${k}`, hex])) }],
  "A colour's components are drawn, never its `hex`, which here names another colour or is missing; a component of `none` is 0");
// converted, a channel of each is far outside 0 to 1, and a mapping that keeps the hue would move the others too
const WIDE = { a: [{ colorSpace: 'display-p3', components: [0.2, 0.9, 0.3] }, '#00ea24'], b: [{ colorSpace: 'a98-rgb', components: [0.1, 0.8, 0.4] }, '#00cd5e'], c: [{ colorSpace: 'oklch', components: [0.7, 0.3, 150] }, '#00cb00'], d: [{ colorSpace: 'prophoto-rgb', components: [0.2, 0.6, 0.3] }, '#00b84c'] };
colors('outside-srgb', mutate((d) => { for (const [k, [value]] of Object.entries(WIDE)) d.variants.default[`app.icerom.${k}`] = color(value); }),
  [{ contexts: {}, colors: Object.fromEntries(Object.entries(WIDE).map(([k, [, hex]]) => [`app.icerom.${k}`, hex])) }],
  'A colour outside sRGB is converted, then each channel is limited to 0 to 1 on its own', { receiver: ['qml', 'compose'] });

colors('app-token-in-one-mode', mutate((d) => {
  const base = d.variants.default;
  d.modifiers = { scheme: S };
  d.variants = { default: { ...base, 'app.icerom.a': color(srgb(1, 0, 0)), 'app.icerom.b': color(srgb(0, 1, 0)) }, 'scheme=light': { ...base, 'app.icerom.b': color(srgb(0, 0, 1)) } };
}), [{ contexts: {}, colors: { 'app.icerom.a': '#ff0000', 'app.icerom.b': '#00ff00' } }, { contexts: { scheme: 'light' }, colors: { 'app.icerom.a': '#ff0000', 'app.icerom.b': '#0000ff' } }],
"An app token that the active variant lacks takes the value of the pack's `default` variant, where no profile gives a `fallback`");

// each receiver has its own overlay here. One that never reads overlays, or reads another's, draws another colour
const OVERLAID = { web: [srgb(1, 0, 0), '#ff0000'], qml: [srgb(0, 1, 0), '#00ff00'], compose: [srgb(0, 0, 1), '#0000ff'] };
colors('overlay', mutate((d) => {
  const base = d.variants.default;
  d.modifiers = { scheme: S };
  d.variants = { default: { ...base, 'color.background': color(srgb(0, 0, 0)), 'color.text': color(srgb(1, 1, 1)) }, 'scheme=light': { ...base, 'color.background': color(srgb(1, 1, 1)), 'color.text': color(srgb(0, 0, 0)) } };
  d.overlays = Object.fromEntries(Object.entries(OVERLAID).map(([r, [value]]) => [r, { default: { 'color.background': color(value) } }]));
}), [
  ...Object.entries(OVERLAID).map(([receiver, [, hex]]) => ({ receiver, contexts: {}, colors: { 'color.background': hex, 'color.text': '#ffffff' } })),
  background({ scheme: 'light' }, '#ffffff'),
], "The receiver's own overlay lies over the variant, token by token; a variant it has no overlay for stays as it is");

// ---------- what an SVG and extension CSS may contain (R7) ----------
/**
 * One pack with many small files, numbered in the order given, so that a name says nothing. Each is wrong in one way, or
 * in none (`null` in front), and is a result of its own. A fourth part names what a file needs a yes for beside the
 * `style-sheet` that every sheet of an untrusted pack needs, and `{ untrusted: why }` in front refuses it only there.
 * An SVG with one of the four things that make it move needs `animations` in an untrusted pack, and stands still under
 * reduced motion, in low-power mode and under the note.
 * The pack is asked about once for each of `requests`, in this order.
 */
const asked = (trust, ...needs) => ({ trust, ...(needs.length ? { yes: needs } : {}) });
const MEDIA = { '.css': 'text/css', '.svg': 'image/svg+xml', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp' };
function sanitize(id, { files, at, place, why, receiver, stamp = SPEC_VERSION, requests = [asked('untrusted', 'animations')] }) {
  const extra = files.map(([, text], i) => [at(i + 1, text), Buffer.from(text, 'utf8')]);
  const doc = (stamp === SPEC_VERSION ? mutate2 : mutate)((d) => place(d, extra.map(([p, buf], i) => ({ path: p, hash: `sha256:${sha(buf)}`, bytes: buf.length, ...(files[i][1].unnamed ? {} : { media: MEDIA[path.extname(p)] }) }))));
  const listed = Object.fromEntries(files.map(([bad, , good], i) => [extra[i][0], bad?.untrusted ?? bad ?? good]));
  // what each request must bring, from what is written beside each file and not from any receiver
  const expected = (d) => requests.map(({ trust, yes, no = [], raw, hash, reducedMotion, lowPower, note, why: about }) => {
    const consent = raw ? { pack: hash ?? d.hash, ...raw } : yes ? { pack: hash ?? d.hash, ...Object.fromEntries(NEEDS.filter((n) => [...yes, ...no].includes(n)).map((n) => [n, yes.includes(n)])) } : null;
    const out = { refused: [], consent: {}, used: [] };
    files.forEach(([bad, data, , more = []], i) => {
      const f = extra[i][0], sheet = f.endsWith('.css'), moves = f.endsWith('.svg') && /<(?:\w+:)?(?:animate|animateTransform|set)\b|@(?:-webkit-)?keyframes/.test(data), needs = NEEDS.filter((n) => more.includes(n) || (n === 'animations' && trust === 'untrusted' && moves) || (n === 'style-sheet' && trust === 'untrusted' && f.endsWith('.css')));
      if (bad?.untrusted ? trust === 'untrusted' : bad !== null) { out.refused.push(f); return; }
      if (needs.length) out.consent[f] = needs;
      if (needs.every((n) => consent?.pack === d.hash && consent[n] === true && !(n === 'motion' && reducedMotion)) && !(moves && (reducedMotion || lowPower || note)) && !(sheet && note)) out.used.push(f);
    });
    return { ...(about ? { why: about } : {}), ask: { trust, ...(consent ? { consent } : {}), ...(reducedMotion ? { reducedMotion } : {}), ...(lowPower ? { lowPower } : {}), ...(note ? { note } : {}) }, answer: out };
  });
  emit(id, minimal, { doc, extra, dir: path.join(OUT, 'sanitize', id), expect: (d) => ({ ...(receiver ? { receiver } : {}), since: '0.2', files: listed, requests: expected(d), why }) });
}
const NEEDS = ['style-sheet', 'motion', 'animations'];
const ELSEWHERE = 'https://example.com/x', SVG_NS = 'xmlns="http://www.w3.org/2000/svg"', XLINK = 'xmlns:xlink="http://www.w3.org/1999/xlink"', XHTML = 'xmlns:h="http://www.w3.org/1999/xhtml"';
const svg = (body, more = '') => `<svg ${SVG_NS} viewBox="0 0 9 9"${more ? ` ${more}` : ''}>${body}</svg>\n`;
const drawings = (id, files, why, requests) => sanitize(id, { files, why, requests, at: (n) => `assets/a${n}.svg`, place: (d, assets) => { d.slots = Object.fromEntries(assets.map((a, i) => [`app.icerom.a${i + 1}`, a])); } });
drawings('svg-addresses', [
  [null, svg('<defs><linearGradient id="a"><stop offset="0"/></linearGradient></defs><rect fill="url(#a)" style="stroke:url( \'#a\' )"/><use href="#a"/><use xlink:href="#a"/>', XLINK), 'Every address is `#id`'],
  ['An address in `href`', svg(`<use href="${ELSEWHERE}#a"/>`)],
  ['`xlink:href`', svg(`<use xlink:href="${ELSEWHERE}#a"/>`, XLINK)],
  ['The XLink namespace under another prefix', svg(`<use x:href="${ELSEWHERE}#a"/>`, 'xmlns:x="http://www.w3.org/1999/xlink"')],
  ['An `href` that a search for `href=` misses, since one stands in the attribute before it', svg(`<use id="href='#" href="${ELSEWHERE}#a" class="'"/>`)],
  ['Backslashes, which a browser reads as slashes; `\\23` is no `#` here, since `href` is not CSS', svg('<use href="\\\\23.example.com/x#a"/>')],
  ['A character reference inside an address', svg('<use href="&#104;ttps://example.com/x#a"/>')],
  ['An animation that sets `href`', svg(`<use href="#a"><set attributeName="href" to="${ELSEWHERE}#a"/></use>`)],
  ['An animation whose value is an address between two quotes: its values are split at `;` first', svg(`<rect><animate attributeName="fill" values="';url(${ELSEWHERE}#a);'"/></rect>`)],
  ['`url()` in an attribute', svg(`<rect fill="url(${ELSEWHERE}#a)"/>`)],
  ['`url()` never closed, which CSS closes at the end of the value', svg(`<rect fill="url(${ELSEWHERE}#a"/>`)],
  ['`url` with a CSS escape that a CR LF ends, as one line end', svg(`<rect fill="\\75&#13;&#10;rl(${ELSEWHERE}#a)"/>`)],
  ['`image-set()` in a style, whose address is a string', svg('', `style="background:image-set('${ELSEWHERE}' 1x)"`)],
  ['`url` in a style sheet, with a comment of the XML in the middle', svg(`<style>a{fill:ur<!-- -->l(${ELSEWHERE})}</style>`)],
  ['The same with CDATA', svg(`<style>a{fill:ur<![CDATA[l(${ELSEWHERE})}]]></style>`)],
  ['`@import` in a style sheet, with an escape', svg(`<style>@\\69mport "${ELSEWHERE}";</style>`)],
  ['`xml:base`, which moves every address', svg('<use href="#a"/>', `xml:base="${ELSEWHERE}"`)],
  [null, svg('<style><![CDATA[ .a > .b { fill: url("#a") } ]]>@media (prefers-reduced-motion: reduce) { .a { animation: none } }</style><!-- https://example.com/x --><title>https://example.com/x</title><path id="a" class="a" d="M0 0h9v9z"/>'), 'An address in a comment or a title is text'],
  // browsers don't follow CSS Syntax Level 3 to the letter, so each of these is read in two ways
  ['`u+a` before `url(`: a unicode range to some, and part of a name to browsers', svg(`<rect style="fill:u+aurl(#a/*)'*/);stroke:url(${ELSEWHERE}#a);--y:'"/>`)],
  ['`×` before `url(`, which browsers count to a name', svg(`<rect style="fill:×url(#a/*)'*/);stroke:url(${ELSEWHERE}#a);--y:'"/>`)],
  ['A line end written as a reference beside a real one, which XML alone turns into a space', svg(`<rect style="--x:\\&#10;url(#a/*)&quot;*/&quot;\\\nurl(#b/*)'*/);fill:url(${ELSEWHERE}#a);--y:'"/>`)],
  // each of these breaks one rule only
  ['`/*` in an unquoted `url()`', svg('<rect fill="url(#a/*b)"/>')],
  ['`×` outside a string', svg('<rect style="--x:×"/>')],
  ['A unicode range with an escape right after it', svg('<rect style="--x:u+a\\62(x)"/>')],
  ['A string in a function nobody listed', svg('', `style="background:some-new-image('${ELSEWHERE}')"`)],
], 'An SVG may only point into itself, however an address is written');
drawings('svg-elements', [
  [null, svg('<g color-rendering="auto"/>', 'xmlns:svg="http://www.w3.org/2000/svg"'), "The SVG namespace under a prefix that nothing uses, as Inkscape's plain export has it"],
  ['An element under that prefix', svg('<svg:script>x()</svg:script>', 'xmlns:svg="http://www.w3.org/2000/svg"')],
  [null, svg('<title>A &amp; B</title><desc>Plain</desc><filter id="f"><feGaussianBlur stdDeviation="1"/></filter><g filter="url(#f)"><circle r="2"><animate attributeName="opacity" values="0;1" dur="4s"/></circle><text x="1" y="2" font-family="serif">a</text></g>'), 'Shapes, text, a filter and an animation'],
  ['`<script>`', svg('<script>x()</script>')],
  ['An event attribute', svg('<rect onclick="x()"/>')],
  ['`<foreignObject>`, which holds HTML', svg('<foreignObject><p xmlns="http://www.w3.org/1999/xhtml">x</p></foreignObject>')],
  ['`<image>`', svg(`<image href="${ELSEWHERE}"/>`)],
  ['An HTML element under a prefix', svg(`<h:img src="${ELSEWHERE}"/>`, XHTML)],
  ['An HTML element that reloads the page', svg(`<h:meta http-equiv="refresh" content="0;url=${ELSEWHERE}"/>`, XHTML)],
  ['An element nobody listed', svg(`<audio src="${ELSEWHERE}"/>`)],
  ['An attribute nobody listed', svg(`<rect src="${ELSEWHERE}"/>`)],
  ['Not an SVG: the root has another namespace', '<svg xmlns="http://www.w3.org/1999/xhtml"><rect/></svg>\n'],
  [null, svg('<text font-family="O\'Reilly" aria-label="a) b×c: (\'">a</text><text font-family="D’Nealian">b</text>'), 'Attributes that are no CSS: only text, or without a bracket, a backslash and a colon'],
], 'Only the elements, attributes and namespaces the policy lists');
drawings('svg-xml', [
  [null, `\ufeff<?xml version="1.0" encoding="UTF-8"?>\n${svg('<rect/>')}`, 'A byte-order mark and a declaration are XML'],
  ['A DTD with an entity', `<!DOCTYPE svg [<!ENTITY x "${ELSEWHERE}">]>\n${svg('<text>&x;</text>')}`],
  ['An XML style sheet', `<?xml-stylesheet href="${ELSEWHERE}"?>\n${svg('')}`],
  ['An encoding other than UTF-8', `<?xml version="1.0" encoding="utf-7"?>\n${svg('')}`],
  ['An entity that only HTML knows', svg(`<style>&commat;import "${ELSEWHERE}";</style>`)],
  ['A comment that HTML ends at once and XML does not', svg('<!--><script>x()</script>-->')],
  ['A comment that HTML ends at `--!>`', svg('<!-- --!><script>x()</script>-->')],
  ['A reference that HTML reads as another character', svg('<text>&#131;</text>')],
  ['Not well formed: an element never closed', `<svg ${SVG_NS}><rect>`],
  ['Not well formed: an attribute twice', svg(`<use href="#a" href="${ELSEWHERE}"/>`)],
], 'Well-formed XML that an HTML parser reads the same way');
const blink = '@keyframes a{50%{opacity:0}}', moves = (rules, frames = blink) => svg(`<style>${frames}${rules}</style><rect class="a"/>`), smil = (...parts) => svg(`<rect>${parts.join('')}</rect>`);
/** Keyframes that hold a hundred times `n` angles. */
const angles = (n) => moves('.a{animation:a 9s}', `@keyframes a{${Array.from({ length: n }, (_, i) => `${i / 2}%`).join()}{${Array.from({ length: 100 }, (_, i) => `--x${i}:1`).join(';')}}}`);
drawings('svg-flashes', [
  [null, moves('.a{animation:a 2s ease-in-out -.5s infinite}'), 'One flash in two seconds'],
  ['Five flashes a second', moves('.a{animation:a .2s infinite}')],
  ['The same, with escapes and a comment', moves('.a{\\61nimation/**/:200ms \\61  infinite}')],
  ['The duration from another rule', moves('.a{animation:a 5s infinite}rect{animation-duration:.2s}')],
  ['Five flashes in the first second of a slow cycle', moves('.a{animation:a 9s infinite}', `@keyframes a{${[1, 3, 5, 7, 9].map((n) => `${n}%{opacity:0}${n + 1}%{opacity:1}`).join('')}}`)],
  ['A property that is no opacity', moves('.a{animation:a .2s infinite}', '@keyframes a{50%{fill:#fff}}')],
  ['A duration behind `var()`', moves('.a{--t:.2s;animation:a var(--t) infinite}')],
  ['A curve that swings on its own', moves('.a{animation:a 2s linear(0,1,0,1,0,1,0,1,0,1,0,1,0,1,0,1,0) infinite}')],
  ['A style attribute', svg(`<style>${blink}</style><rect style="animation:a .2s infinite"/>`)],
  [null, smil('<animate attributeName="opacity" values="1;0;1" dur="4s" repeatCount="indefinite"/><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="6s" repeatCount="indefinite"/>'), 'Two slow animations of the drawing itself'],
  ['`<animate>` with a short `dur`', smil('<animate attributeName="opacity" values="1;0;1" dur=".2s" repeatCount="indefinite"/>')],
  ['`<animate>` with many values', smil(`<animate attributeName="opacity" values="${'1;0;'.repeat(6)}1" dur="1s"/>`)],
  ['Values that `keyTimes` push together', smil('<animate attributeName="opacity" values="1;0;1;0;1;0;1;0;1" keyTimes="0;.01;.02;.03;.04;.05;.06;.07;1" dur="9s"/>')],
  ['Five short `<set>`, each after the other', smil(...[0, 1, 2, 3, 4].map((n) => `<set attributeName="opacity" to="0" begin="${n / 5}s" dur=".1s"/>`))],
  ['One that starts itself again', smil('<set id="b" attributeName="opacity" to="0" begin="0s;b.end+.1s" dur=".1s"/>')],
  ['Motion along a path', smil('<animateMotion path="M0 0h9" dur="9s"/>')],
  ['The same keyframes five times on one element, each a little later', moves(`.a{animation:${[0, 2, 4, 6, 8].map((n) => `a .1s .${n}s`).join()}}`)],
  ['A negative time can only be the delay, so the second one is the duration', moves('.a{animation:-.1s a .1s infinite}')],
  [null, smil('<animate attributeName="opacity" values="0;1;0;1;0;1" dur=".9s"/>'), 'Seven swings within a second are three flashes, as many as may be'],
  ['Eight swings within a second are four flashes', smil('<animate attributeName="opacity" values="0;1;0;1;0;1;0" dur=".9s"/>')],
  ['A curve that leaves 0 to 1 swings three times on each way', moves('.a{animation:a .6s cubic-bezier(.5,-9,.5,9) infinite}')],
  ['`alternate` puts the fast ends of two cycles beside each other', moves('.a{animation:a 3s infinite alternate}', '@keyframes a{90%{opacity:0}92%{opacity:1}94%{opacity:0}96%{opacity:1}}')],
  ['The jump back at each repeat', moves('.a{animation:a .24s infinite}', '@keyframes a{to{opacity:0}}')],
  ['The count from another rule', moves('.a{animation:a .2s}rect{animation-iteration-count:9}')],
  ['Two that repeat for long but not for ever, and meet after 40 seconds', smil(...['0s', '40.25s'].map((begin) => `<animate attributeName="opacity" values="1;0;1" dur=".5s" begin="${begin}" repeatCount="99"/>`))],
  ['Eight in steps without `keyTimes`: value `i` of `n` shows at `i/n`, where all eight meet', smil(...Array.from({ length: 8 }, (_, i) => `<animate attributeName="x" additive="sum" calcMode="discrete" values="0;${i % 2 ? -99 : 99}" dur="${4 + 2 * i}s" begin="${58 - 0.95 * i}s"/>`))],
  ['CSS and SMIL on one element', svg(`<style>${blink}.a{animation:a .5s infinite}</style><rect class="a"><animate attributeName="visibility" values="visible;hidden;visible" dur=".5s" begin=".25s" repeatCount="indefinite"/></rect>`)],
  ['A group that flashes around a shape that does', svg(`<style>${blink}.g{animation:a .5s infinite}.a{animation:a .5s .25s infinite}</style><g class="g"><g><rect class="a"/></g></g>`)],
  ['The same by way of `<use>`', svg(`<style>${blink}.a{animation:a .5s infinite}</style><g class="a"><use href="#x"/></g><g id="x"><rect class="a"/></g>`)],
  [null, svg(`<style>${blink}rect{animation:a .5s infinite}</style>${'<rect/>'.repeat(9)}`), 'Neighbours are not counted together'],
  ['A colour that goes round a hundred times', moves('.a{animation:a 5s linear infinite}', '@keyframes a{to{filter:hue-rotate(36000deg)}}')],
  ['The same as a turn in space, in another unit', moves('.a{animation:a 5s linear infinite}', '@keyframes a{to{transform:rotateY(100turn)}}')],
  ['The same in SMIL', smil('<animateTransform attributeName="transform" type="rotate" from="0" to="36000" dur="5s" repeatCount="indefinite"/>')],
  [null, moves('.a{animation:a 1s linear infinite}', '@keyframes a{to{transform:rotate(360deg)}}'), 'One turn a second'],
  ['An animated `seed`, of which each whole number is another picture', svg('<filter id="f"><feTurbulence><animate attributeName="seed" from="0" to="9" dur="9s"/></feTurbulence></filter>')],
  [null, moves('.a{animation:a 1s linear infinite}', '@keyframes a{to{transform:rotate(1080deg)}}'), 'Six half turns a second and the jump back: seven swings'],
  ['Seven half turns a second and the jump back: eight', moves('.a{animation:a 1s linear infinite}', '@keyframes a{to{transform:rotate(1260deg)}}')],
  ['The same as a skew', moves('.a{animation:a 1s linear infinite}', '@keyframes a{to{transform:skewX(1260deg)}}')],
  ['Three turns a second in space, each edge-on twice', moves('.a{animation:a 1s linear infinite alternate}', '@keyframes a{from{transform:rotateY(0deg)}to{transform:rotateY(1080deg)}}')],
  ['The same with `rotate` and an axis', moves('.a{animation:a 1s linear infinite alternate}', '@keyframes a{from{rotate:y 0deg}to{rotate:y 1080deg}}')],
  ['An angle behind `calc()` in a keyframe', moves('.a{animation:a 5s infinite}', '@keyframes a{to{transform:rotate(calc(1deg * 9))}}')],
  [null, moves('.a{transform:rotate(calc(360deg / 7))}.a:hover{transform:rotate(99turn)}', ''), 'Without keyframes no angle counts'],
  ['A transition, which runs each time the app changes the size of the picture', svg('<style>rect{width:50vw;transition:width 9s}</style><rect height="9"/>')],
  ['The same by a longhand, with a prefix and an escape, in `style`', svg('<rect height="9" style="width:50vw;-webkit-tr\\61nsition-duration:9s"/>')],
  ['Many turns back to where the shape stands', moves('.a{transform:rotate(36000deg);animation:a 5s linear infinite}', '@keyframes a{to{transform:none}}')],
  ['A small angle, and a curve that goes a thousand times as far', moves('.a{animation:a 5s cubic-bezier(.5,999,.5,1) infinite}', '@keyframes a{to{transform:rotate(9deg)}}')],
  [null, moves('.a{transform:rotate(190deg);animation:a 1s linear infinite alternate}', '@keyframes a{from{transform:rotate(0deg) skewX(0deg) rotate(0deg) skewX(0deg)}to{transform:rotate(190deg) skewX(190deg) rotate(190deg) skewX(190deg)}}'), 'Four angles that change by 760 degrees together: five half turns, not two for each'],
  ['Two turns in space, which count twice, back to where the shape stands', moves('.a{transform:rotateY(720deg);animation:a 1s linear infinite}', '@keyframes a{to{transform:none}}')],
  ['`offset-distance`, which goes round without an angle', moves('.a{offset-path:circle(9px);animation:a 5s linear infinite}', '@keyframes a{to{offset-distance:36000%}}')],
  [null, angles(100), 'Ten thousand angles in keyframes, as many as may be'],
  ['Ten thousand and one hundred', angles(101)],
  [null, smil(...['0s', '5s'].map((begin) => `<animate attributeName="opacity" values="1;0;1" dur=".6s" begin="${begin}" repeatCount="3"/>`)), 'Two that repeat for 1.8 seconds count when they play, and these never meet'],
  ['Two that repeat for three seconds count as if they met', smil(...['0s', '9s'].map((begin) => `<animate attributeName="opacity" values="1;0;1" dur=".6s" begin="${begin}" repeatCount="5"/>`))],
  ...['end="99s"', 'min="1s"', 'max="9s"', 'repeatDur="9s"'].map((more) => [`Two with \`${more.replace(/=.*/, '')}\` count as if they met`, smil(...['0s', '20s'].map((begin) => `<animate attributeName="opacity" values="1;0;1;0;1" dur=".9s" begin="${begin}" ${more}/>`))]),
  ['A gradient that flashes on a shape that does', svg(`<style>${blink}.a{animation:a .5s infinite}</style><linearGradient id="g"><stop class="a"/></linearGradient><rect class="a" fill="url(#g)"/>`)],
  ['Two parts of one filter', svg(`<style>${blink}.a{animation:a .5s infinite}</style><filter id="f"><feFlood class="a"/><feFlood class="a"/></filter><rect filter="url(#f)"/>`)],
  [null, moves('.a{animation:a .5s infinite}@media (min-width:1px){.a{animation:a .4s infinite}}'), 'Two rules for one element: one of them wins, so they don\'t add up'],
  ['One that starts only when a link or a script says so', smil('<animate attributeName="opacity" values="1;0;1" dur=".2s" begin="indefinite" repeatCount="indefinite"/>')],
], 'No animation in an SVG flashes more than three times a second, or hides how often it does');
/** Seven steps, each drawing the one before ten times. */
const steps = (tag, draw, rules = '') => svg(`${rules}<${tag} id="s0"><rect/></${tag}>${[1, 2, 3, 4, 5, 6].map((n) => `<${tag} id="s${n}">${draw(n - 1).repeat(10)}</${tag}>`).join('')}${draw(6)}`);
/** The same with names that end in `id`, referred to by `ref`. */
const named = (id, ref) => svg(`<g id="s0${id}"><rect/></g>${[1, 2, 3, 4, 5, 6].map((n) => `<g id="s${n}${id}">${`<use href="#s${n - 1}${ref}"/>`.repeat(10)}</g>`).join('')}<use href="#s6${ref}"/>`);
/** The root, a group of 99 and 99 times 100 more. */
const hundreds = (more) => svg(`<g id="a">${'<rect/>'.repeat(98)}</g>${'<use href="#a"/>'.repeat(99)}${more}`);
drawings('svg-references', [
  [null, svg('<defs><clipPath id="c"><use href="#p"/></clipPath><path id="p" d="M0 0h9v9z"/><linearGradient id="g" href="#h"/><linearGradient id="h"><stop offset="0"/></linearGradient><pattern id="t" width="1" height="1"><rect/></pattern></defs><g clip-path="url(#c)"><rect fill="url(#g)"/><rect fill="url(#t)"/></g>'), 'A clip of a used shape, a gradient after another, and a pattern'],
  ['`<use>` in `<use>`: a million elements', steps('g', (n) => `<use href="#s${n}"/>`)],
  ['Masks in masks', steps('mask', (n) => `<rect mask="url(#s${n})"/>`)],
  ['Patterns in patterns', steps('pattern', (n) => `<rect style="fill:url('#s${n}')"/>`)],
  ['The same from a style sheet', steps('mask', (n) => `<rect class="s${n}"/>`, `<style>${[0, 1, 2, 3, 4, 5, 6].map((n) => `.s${n}{mask:url(#s${n})}`).join('')}</style>`)],
  ['A percent sign in the name', steps('g', (n) => `<use href="#%73${n}"/>`)],
  ['A chain that doubles thirty times', svg(`<g id="d0"><rect/></g>${Array.from({ length: 30 }, (_, i) => `<g id="d${i + 1}">${`<use href="#d${i}"/>`.repeat(2)}</g>`).join('')}`)],
  [null, hundreds(''), 'Ten thousand elements, as many as may be'],
  ['Ten thousand and one', hundreds('<rect/>')],
  ['A pattern that takes the content of another', svg(`<pattern id="s0"><rect/></pattern>${[1, 2, 3, 4, 5, 6].map((n) => `<pattern id="p${n}">${`<rect fill="url(#s${n - 1})"/>`.repeat(10)}</pattern><pattern id="s${n}" href="#p${n}"/>`).join('')}<rect fill="url(#s6)"/>`)],
  ['A fill that `<set>` gives a group, for each of the hundred inside', svg(`<pattern id="p">${'<rect/>'.repeat(100)}</pattern><g><set attributeName="fill" to="url(#p)"/>${'<rect/>'.repeat(100)}</g>`)],
  ['A mask that keyframes set', steps('mask', (n) => `<rect class="s${n}"/>`, `<style>${[0, 1, 2, 3, 4, 5, 6].map((n) => `@keyframes k${n}{to{mask:url(#s${n})}}.s${n}{animation:k${n} 99s}`).join('')}</style>`)],
  ['A class after a CR, which separates classes too', steps('mask', (n) => `<rect class="x&#13;s${n}"/>`, `<style>${[0, 1, 2, 3, 4, 5, 6].map((n) => `.s${n}{mask:url(#s${n})}`).join('')}</style>`)],
  ['A no-break space is part of a name', named('\u00a0', '\u00a0')],
  ['A percent sign that starts no escape, beside one that does', named('%zzs', '%zz%73')],
  ['Bytes that are no UTF-8, which become U+FFFD', named('\ufffds', '%ff%73')],
  ['A marker at each of a hundred points, on a hundred lines', svg(`<marker id="m"><rect/></marker>${`<path d="M0 0${'h1'.repeat(99)}" marker-mid="url(#m)"/>`.repeat(100)}`)],
  ['A marker that takes the pattern of its line: a hundred times a hundred', svg(`<pattern id="p">${'<rect/>'.repeat(100)}</pattern><marker id="m">${'<rect fill="context-fill"/>'.repeat(100)}</marker><path d="M0 0h1" fill="url(#p)" marker-end="url(#m)"/>`)],
  [null, svg('<style>.a:hover{mask:url(#m)}.a:nth-child(2){clip-path:url(#c)}g .a{fill:url(#p)}</style><mask id="m"><rect/></mask><clipPath id="c"><rect/></clipPath><pattern id="p"><rect/></pattern><g><rect class="a"/></g>'), 'A rule means only what the last part of its selector names, so nothing here leads back to itself'],
  ['A path in CSS behind a variable, which hides its points', svg('<style>.a{--d:path("M0 0h9");d:var(--d)}</style><path class="a"/>')],
  [null, svg('<style>.a{d:path("M0 0h9")}</style><path class="a"/>'), 'A path in CSS as it is'],
  ['A pattern that draws itself', svg('<pattern id="a" width="1" height="1"><rect fill="url(#a)"/></pattern><rect fill="url(#a)"/>')],
], 'A small drawing stays small once its references are followed');
// asked as a trusted pack's: what is refused there is refused everywhere
const inCss = (id, files, why) => sanitize(id, { files, why, requests: [asked('trusted')], receiver: 'web', at: (n) => `extensions/web/a${n}.css`, place: (d, assets) => { d.extensions = { web: assets }; } });
const OWN = '../../preview/layout.svg';
inCss('css-addresses', [
  [null, `a{background:url(${OWN})}b{background:image-set("${OWN}" 1x);content:"https://example.com/x"}`, "The pack's own file, and an address that is only text"],
  ['An address', `a{background:url(${ELSEWHERE})}`],
  ['An address in an open `url(`', `a{background:url(${ELSEWHERE}`],
  ['`/*` inside an unquoted `url()` starts no comment', `a{background:url(${OWN}/*)}b{background:url(${ELSEWHERE})}/**/)}`],
  ['A CR ends a string', `a{--x:"\r}b{background:url(${ELSEWHERE})}c{--y:"}`],
  ['A form feed ends a string', `a{--x:"\f}b{background:url(${ELSEWHERE})}c{--y:"}`],
  // the lone CR in the comment makes git take the file as it is; without one it would turn CR LF into LF
  ['An escaped CR LF is one line end', `/*\r*/a{content:"\\\r\n";background:url(${ELSEWHERE});--y:""}`],
  ['A string as an address, in a function of its own', `a{background:image-set("${ELSEWHERE}" 1x)}`],
  ['An address in a custom property, put in with `var()`', `a{--u:"${ELSEWHERE}";background:image-set(var(--u) 1x)}`],
  ['Escaped brackets are part of a name and close nothing', `a{background:image-set(var(--\\)\\),"${ELSEWHERE}") 1x)}`],
  ['Backslashes, which a browser reads as slashes', `a{background:url("\\\\\\\\example.com/../${OWN}")}`],
  ['A percent sign, which hides a step up', `a{background:url(%2e%2e/${OWN})}`],
  ['`@import` with an escape', `@\\69mport "${ELSEWHERE}";`],
  ['A `data:` SVG that fails the SVG rules', `a{background:url("data:image/svg+xml,${encodeURIComponent(svg('<script>x()</script>').trim())}")}`],
  [null, `a{background:url("data:image/svg+xml,${encodeURIComponent(svg('<rect/>').trim())}")}`, 'A `data:` SVG that passes them'],
  [null, `a{background:image-set("${OWN}" type("image/svg+xml"));mask:url(${OWN}#a)}b{background:url("data:image/svg+xml;utf8,${svg('<rect/>').trim().replaceAll('"', "'")}")}`, 'A format in `type()`, a name after the path, and `;utf8` in a `data:` address'],
  ['A CR in a `data:` address, which a browser drops', `a{background:url("data:image/svg+xml,${svg('<!-- -\\d -><script>x()</script>-->').trim().replaceAll('"', "'")}")}`],
  ['`u+a` before `url(`: a unicode range to some, and part of a name to browsers', `a{--x:u+aurl(${OWN}/*)"*/);background:url(${ELSEWHERE});--y:"}`],
  ['`×` before `url(`, which browsers count to a name', `a{--x:×url(${OWN}/*)"*/);background:url(${ELSEWHERE});--y:"}`],
  ['A selector that reads what a user types', 'input[value^=a]{color:red}'],
  ['The same behind a `;` in brackets', 'input[value]:not(:is(;)){color:red}'],
  ['`-moz-image-rect()`, which Firefox knew up to 119', `a{background-image:-moz-image-rect("${ELSEWHERE}",0,9,9,0)}`],
  ['The same with the address from a custom property', `a{--u:"${ELSEWHERE}";background-image:-moz-image-rect(var(--u),0,9,9,0)}`],
  ['A string in a function nobody listed', `a{background:some-new-image("${ELSEWHERE}")}`],
  ['A harmless function inside one that takes addresses', `a{--u:"${ELSEWHERE}";background:image-set(calc(var(--u)) 1x)}`],
  [null, 'a{content:counter(x,"a") attr(data-x,"b");clip-path:path("M0 0h9v9z");width:calc(1px + var(--w));background:-webkit-linear-gradient(top,red,blue)}a:not([data-x="y"]){color:rgb(var(--c))}', 'Strings and `var()` in functions that take no address, and an unlisted function without either'],
  ['`×` outside a string', 'a{--x:×}'],
  ['A unicode range with an escape right after it', 'a{--x:u+a\\62(x)}'],
  ["A file of the pack that is neither a picture nor a font by its name, so nobody checked what it shows", 'a{background:url(a1.css)}'],
], "A style sheet's addresses may only be the pack's own files, read as a browser reads them");
inCss('css-edges', [
  [null, '\ufeff@media (min-width:1px){a{content:"} </ style> ×"}}/* } */', 'Balanced, with a byte-order mark, and brackets only in a string and a comment'],
  ['A `}` that closes nothing, and would leave whatever stands around the sheet', 'a{color:red}}b{color:red}'],
  ['A block never closed', 'a{color:red'],
  ['A string never closed', 'a{color:red}b{content:"x}'],
  ['A `(` never closed', 'a{color:red}b{color:rgb(1,2,3'],
  ['A `url(` never closed', `a{background:url(${OWN}`],
  ['A backslash at the end', 'a{color:red}\\'],
  ['A comment never closed, which would swallow what follows the sheet', 'a{color:red}/*'],
  ['`</style`, even in a string', 'a{content:"</style><b>"}'],
  ['A byte-order mark before `@font-face` with a font of the system', '\ufeff@font-face{font-family:x;src:local(Arial)}'],
  ['A declaration outside every rule, which means nothing in a sheet of its own but counts inside `@scope`', '@keyframes b{50%{opacity:0}}animation:b .1s infinite;'],
  ['The same at the end, without its `;`', 'a{color:red}color:red'],
  ['The same inside `@media`', '@media (min-width:1px){a{color:red}color:red}'],
  ['A `;` outside every rule, which swallows the next rule in one reading only', 'a{color:red};@keyframes b{50%{opacity:0}}'],
  ['A custom property with a block, which is a rule to one reading', '--x:{color:red}a{color:red}'],
  [null, '@layer a,b;@layer a{@media (min-width:1px){a{color:red;&:hover{color:blue};color:green}}}@supports (color:red){}', 'At-rules that end in `;`, and declarations between nested rules'],
  [null, '\ufeff\ufeff@font-face{font-family:x;src:local(Arial)}', 'Two byte-order marks: only the first is dropped, and the second makes the rule one that means nothing'],
], 'A style sheet ends where it began, and nothing in it reaches out');
// what moves in a style sheet needs the `motion` answer, at every trust level; beside the sheets stands a drawing that moves, in a slot, where it may
const mixed = { receiver: 'web', at: (n, data) => (data.kind ? `assets/a${n}.svg` : `extensions/web/a${n}.css`), place: (d, assets) => { const svgs = assets.filter((a) => a.path.endsWith('.svg')); d.slots = Object.fromEntries(svgs.map((a, i) => [`app.icerom.a${i + 1}`, a])); d.extensions = { web: assets.filter((a) => !svgs.includes(a)) }; } };
const stirs = (why, css) => [null, css, why, ['motion']];
sanitize('css-animations', { ...mixed, files: [
  [null, Object.assign(Buffer.from(smil('<animate attributeName="opacity" values="1;0;1" dur="4s" repeatCount="indefinite"/>')), { kind: 'svg' }), 'A drawing that moves, in a slot'],
  [null, `.a{animation:none!important;-webkit-animation:unset}.b{animation-name:none!important;transition:opacity .15s cubic-bezier(.34,1.56,.64,1),color var(--ice-motion-fast) var(--e)}.b:hover{transition-duration:1s}.b:focus{--quick:.2s;--pad:calc(1rem + 2px)}.c{all:revert}.d{transform:rotate(var(--tilt)) rotate(calc(360deg / 7))}.d:hover{transform:rotate(360deg)}.e{--stops:red 0deg 180deg,blue 180deg 360deg;background:conic-gradient(red 9turn,blue)}`, 'What only ends an animation, transitions of up to a second and with `var()`, angles up to one turn, and a list of them for a gradient'],
  stirs('`@keyframes`, though nothing uses them', '@keyframes pack-minimal__a{50%{opacity:0}}'),
  stirs('The same with an escape and a prefix', '@-webkit-\\6b eyframes a{50%{opacity:0}}'),
  stirs("An animation of the app's", '.a{animation:spin 2s infinite}'),
  stirs('The same behind `var()`', '.a{animation:var(--a)}'),
  stirs('`inherit`, which copies an animation', '.a{animation:inherit}'),
  stirs('`all: inherit`, which copies it too', '.a{all:inherit}'),
  stirs('A duration on its own', '.a{animation-duration:.1s}'),
  stirs('A timeline on its own', '.a{animation-timeline:auto}'),
  stirs('An animated SVG of the pack', '.a{background:url(../../assets/a1.svg)}'),
  stirs('An animated SVG in a `data:` address', `.a{background:url("data:image/svg+xml,${encodeURIComponent(moves('.a{animation:a 4s infinite}').trim())}")}`),
  stirs('`linear()` in a transition, which swings as often as it likes', '.a{transition:opacity 5s linear(0,1,0,1,0,1,0,1,0)}'),
  stirs('`linear()` in a custom property, from which the app may take its easing', ':root{--ease:linear(0,1,0,1,0,1,0,1,0)}'),
  stirs('`all: revert-layer`, which can undo what the app sets for reduced motion', '.a{all:revert-layer}'),
  stirs('More than one turn, which a transition plays in a moment', '.a:hover{transform:rotate(361deg)}'),
  stirs('The same in two parts', '.a:hover{transform:rotate(200deg) rotate(200deg)}'),
  stirs('The same in a custom property', ':root{--tilt:720deg}'),
  stirs('`offset-distance`, which goes round without an angle', '.a{offset-distance:36000%}'),
  ['An SVG that is no XML', Object.assign(Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><animate>'), { kind: 'svg' })],
  [null, '.a{background:url(../../assets/a20.svg)}', 'Names the SVG that is no XML: only that one is declined'],
  stirs('An animated SVG as a string in `image-set()`', '.a{background-image:image-set("../../assets/a1.svg" 1x)}'),
  stirs('An animation in capitals', '.a{ANIMATION:spin 2s infinite}'),
  stirs('An animation with an escape in its name', '.a{\\61nimation:spin 2s infinite}'),
  stirs('A transition of ten seconds over stripes, which starts when the sheet loads', 'body{background:repeating-linear-gradient(90deg,#000 0 2000px,#fff 2000px 4000px);background-position:400000px 0;transition:background-position 10s linear}'),
  stirs('A millisecond over a second, with a prefix', '.a{-webkit-transition-duration:1001ms}'),
  stirs('Maths in a transition, which may give any time', '.a{transition:opacity calc(1s / 9)}'),
  stirs('A long time in the other half of `var()`', '.a{transition:opacity var(--none,9s)}'),
  stirs('A long time in a custom property, from which a transition may take it', ':root{--slow:9s}'),
  stirs('The same by maths with a variable', ':root{--slow:calc(var(--ice-motion-slow) * 30)}'),
  stirs('An escape in the unit of a time', '.a{transition:opacity 9\\73}'),
], requests: [asked('trusted'), asked('trusted', 'motion'), { ...asked('trusted', 'motion'), reducedMotion: true, why: 'Reduced motion wins over a yes' }], why: 'What moves in a style sheet needs a yes, in a trusted pack too' });
const strobe = (how, frames = '50%{opacity:0}') => `@keyframes a{${frames}}.a{${how}}`, ALL = ['style-sheet', 'motion'];
sanitize('css-too-fast', { ...mixed, files: [
  ['Gone ten times a second', strobe('animation:a .1s infinite')],
  ['The same with its name and its time apart', strobe('animation-name:a;animation-duration:100ms;animation-iteration-count:infinite')],
  ['The same by `visibility`', strobe('animation:a .1s infinite', '50%{visibility:hidden}')],
  ['The same by a filter', strobe('animation:a .1s infinite', '50%{filter:brightness(0)}')],
  ['Black and white, there and back in a quarter of a second', strobe('animation:a .25s infinite', '0%{background-color:#fff}to{background-color:rgb(0 0 0)}')],
  ['Once, but ten times within its second', strobe('animation:a 1s', Array.from({ length: 21 }, (_, i) => `${i * 5}%{opacity:${i % 2}}`).join(''))],
  ['A start that the rule itself gives', strobe('color:#000;animation:a .2s infinite', '50%{color:#fff}')],
  ['Inside `@media`, with a prefix', '@media (min-width:1px){@-webkit-keyframes a{50%{opacity:0}}.a{-webkit-animation:a .1s infinite}}'],
  stirs('A flicker that is hardly seen', strobe('animation:a .15s infinite', '0%{opacity:.97}to{opacity:1}')),
  stirs('A soft pulse whose easing overshoots', strobe('animation:a .8s cubic-bezier(.3,1.6,.6,1) infinite', '50%{opacity:.6}')),
  stirs('Two pulses in step, each slow enough', '@keyframes a{50%{opacity:.6}}@keyframes b{50%{opacity:.6}}.a{animation:a .4s infinite,b .4s infinite}'),
  stirs('From white to white', strobe('animation:a .2s infinite', '0%{color:#fff}to{color:white}')),
  stirs('A spinner', strobe('animation:a .2s linear infinite', 'to{transform:rotate(360deg)}')),
  stirs('Three times a second', strobe('animation:a 334ms infinite')),
  stirs('Fast, but once', strobe('animation:a .1s')),
  stirs('A time that a variable hides', strobe('animation:a var(--t) infinite')),
  stirs('A time that another rule gives', strobe('animation-name:a;animation-iteration-count:infinite}.a{animation-duration:.1s')),
  stirs('Keyframes whose name stands twice: nobody says which ones count', '@keyframes a{50%{opacity:0}}@keyframes a{50%{opacity:0}}.a{animation:a .1s infinite}'),
  stirs('White and nearly white, which WCAG counts as no flash', strobe('animation:a .1s infinite', '0%{color:#fff}to{color:#f2f2f2}')),
  ['White and a grey just below 0.80 of luminance', strobe('animation:a .1s infinite', '0%{color:#fff}to{color:#e5e5e5}')],
  stirs('Red and green of much the same luminance, which are only asked about', strobe('animation:a .1s infinite', '0%{color:#f00}to{color:green}')),
  stirs('A start that nobody can see here', strobe('animation:a .2s infinite', '50%{color:#fff}')),
], requests: [asked('trusted'), { ...asked('untrusted', ...ALL), why: 'What is refused stays refused, whatever anyone answers' }], why: 'What plainly flashes more than three times a second is refused; what may not is asked about' });
// one untrusted pack, asked in turn: every answer replaces the one before
sanitize('css-consent', { ...mixed, files: [
  [null, Object.assign(Buffer.from(svg('<path d="M0 0h1v1z"/>')), { kind: 'svg' }), 'A drawing in a slot, which needs nothing'],
  [null, '.a{color:var(--ice-color-accent)}', 'A harmless style sheet, which needs a yes all the same'],
  stirs('One that moves, which needs both', '@keyframes pack-minimal__a{50%{opacity:.5}}.a{animation:pack-minimal__a 4s infinite}'),
  ['One that reaches out', `.a{background:url(${ELSEWHERE})}`],
], requests: [
  { ...asked('untrusted'), why: 'Without an answer' },
  { ...asked('untrusted', 'style-sheet'), no: ['motion'], why: 'A yes and a no' },
  { ...asked('untrusted', 'motion'), why: 'A yes to the other one alone; what an answer leaves out is a no' },
  { ...asked('untrusted', ...ALL), why: 'Both' },
  { ...asked('untrusted', ...ALL), reducedMotion: true, why: 'Both, under reduced motion' },
  { ...asked('untrusted', ...ALL), hash: `sha256:${'0'.repeat(64)}`, why: 'Both, for another pack' },
  { ...asked('untrusted', ...ALL), why: 'Both again' },
  { ...asked('untrusted'), raw: { 'style-sheet': 1, motion: 'no' }, why: 'Values that are no `true`, so each is a no' },
  { ...asked('untrusted', 'style-sheet'), raw: { 'style-sheet': true, motion: 'true' }, why: 'The same for one of the two' },
  { ...asked('untrusted', ...ALL), why: 'Both once more' },
  { ...asked('untrusted'), why: 'Taken back' },
], why: 'A style sheet is used after a yes to everything it needs, and not a moment longer' });
// the same pack at two trust levels
sanitize('css-trust', { ...mixed, files: [
  [null, Object.assign(Buffer.from(svg('<path d="M0 0h1v1z"/>')), { kind: 'svg' }), 'A drawing in a slot'],
  [null, '.a{color:var(--ice-color-accent)}', 'A harmless style sheet'],
  [{ untrusted: '`@property`, which only trusted packs may use' }, "@property --a{syntax:'<color>';inherits:true;initial-value:red}.a{color:var(--a)}"],
], requests: [{ ...asked('untrusted', 'style-sheet'), why: 'A yes, before anyone trusted the pack' }, { ...asked('trusted'), why: 'Trusted, without an answer' }, { ...asked('untrusted'), why: 'Trust taken back: the old yes is gone too' }], why: 'Trust stands in for the yes to a style sheet, and ends with it' });
// pictures that move by themselves are the pack's own animations too: in a slot they wait and stand still like the others
const turning = '<rect width="4" height="4"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="4s" repeatCount="indefinite"/></rect>';
const living = [
  [null, svg('<path d="M0 0h1v1z"/>'), 'A still drawing'],
  [null, svg(turning), 'A drawing that turns'],
  [null, svg('<rect width="4" height="4"><animate attributeName="opacity" values="1;0.5;1" dur="4s" repeatCount="indefinite"/></rect>'), 'A slow pulse'],
  [null, svg('<rect width="4" height="4"><set attributeName="x" to="3" begin="1s"/></rect>'), 'One jump to the side'],
  [null, svg('<style>@keyframes a{50%{opacity:.5}}rect{animation:a 4s infinite}</style><rect width="4" height="4"/>'), 'A slow pulse by CSS'],
  ['A drawing that flashes', svg('<rect width="9" height="9"><animate attributeName="opacity" values="1;0;1" dur="0.1s" repeatCount="indefinite"/></rect>')],
];
drawings('moving-pictures', living, "A stranger's picture that moves waits for a yes to `animations`; under reduced motion and in low-power mode and while the note stands, anyone's stands still", [
  { ...asked('untrusted'), why: 'No answer is a no' }, asked('untrusted', 'animations'), { ...asked('untrusted', 'motion'), why: 'A yes to something else' },
  { ...asked('untrusted', 'animations'), reducedMotion: true, why: 'Reduced motion wins over a yes' }, { ...asked('untrusted', 'animations'), note: true, why: 'The note wins over a yes' },
  asked('trusted'), { ...asked('trusted'), reducedMotion: true, why: 'Trust does not win over reduced motion' }, { ...asked('built-in'), note: true, why: 'Nor over the note' },
  { ...asked('untrusted', 'animations'), lowPower: true, why: 'In low-power mode it stands still after a yes too, and the question stays the same' }, { ...asked('trusted'), lowPower: true, why: 'At every trust level' }, { ...asked('untrusted'), why: 'The yes is taken back' },
]);
sanitize('note', { ...mixed, files: [
  [null, Object.assign(Buffer.from(svg(turning)), { kind: 'svg' }), 'A drawing that turns, in a slot'],
  [null, '.a{color:var(--ice-color-accent)}', 'A harmless style sheet'],
  stirs('A sheet that moves', '@keyframes pack-minimal__a{50%{opacity:.5}}.a{animation:pack-minimal__a 4s infinite}'),
], requests: [
  { ...asked('untrusted', ...NEEDS), why: 'Every yes' }, { ...asked('untrusted', ...NEEDS), note: true, why: 'Every yes, and the note' }, { ...asked('untrusted', ...NEEDS), why: 'The note is lifted: the answers still hold' },
  { ...asked('untrusted', 'animations'), why: 'Animations without the sheets' }, { ...asked('untrusted', 'style-sheet', 'motion'), why: 'The sheets without the pictures that move' }, { ...asked('trusted', 'motion'), note: true, why: 'Trusted, and the note' },
], why: 'While the note of R8 stands no style sheet is used and nothing of the pack moves, whatever was answered' });
// a time that the sheet only names, and the pack's own tokens hold
const overSecond = { transition: { type: 'transition', value: { duration: { value: 200, unit: 'ms' }, delay: { value: 1.001, unit: 's' }, timingFunction: [0, 0, 1, 1] } }, duration: { type: 'duration', value: { value: 30, unit: 's' } } };
const byToken = [
  [null, '.a{transition:opacity .2s;color:var(--ice-color-accent)}', 'A plain time, and a variable that no transition takes'],
  stirs('A transition that takes its time from a variable', 'body{background:repeating-linear-gradient(90deg,#000 0 2000px,#fff 2000px 4000px);background-position:400000px 0;transition:background-position var(--ice-motion-duration-long) linear}'),
  stirs('A custom property that takes its value from one', ':root{--slow:VAR(--ice-motion-duration-long)}'),
];
sanitize('css-long-duration', { ...mixed, files: byToken, place: (d, assets) => { mixed.place(d, assets); d.variants.default['motion.duration.long'] = overSecond.duration; }, requests: [asked('trusted'), asked('trusted', 'motion')], why: 'A `duration` token of the pack is longer than a second, so a transition with a variable may be too' });
sanitize('css-long-transition', { ...mixed, files: byToken, place: (d, assets) => { mixed.place(d, assets); ((d.overlays.web ??= {}).default ??= {})['app.icerom.slide'] = overSecond.transition; }, requests: [asked('trusted')], why: 'The same for the delay of a `transition` token, in an overlay' });
const START = { png: [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 13], jpg: [0xff, 0xd8, 0xff, 0xe0], webp: [...Buffer.from('RIFF\0\0\0\0WEBP')] };
/** Only the first bytes: whether a receiver can decode the rest is not asked here. */
const picture = (kind) => Object.assign(Buffer.from(START[kind]), { kind });
const as = (kind, data) => Object.assign(Buffer.from(data), { kind });
const u32 = (n, big) => { const b = Buffer.alloc(4); if (big) b.writeUInt32BE(n); else b.writeUInt32LE(n); return b; };
const png = (...names) => as('png', Buffer.concat([Buffer.from(START.png.slice(0, 8)), ...names.map((n) => Buffer.concat([u32(13, true), Buffer.from(n), Buffer.alloc(17)]))]));
const webp = (...chunks) => as('webp', Buffer.concat([Buffer.from(START.webp), ...chunks.map(([name, data]) => Buffer.concat([Buffer.from(name), u32(data.length), Buffer.from(data), Buffer.alloc(data.length % 2)]))]));
sanitize('pictures', { files: [
  [null, picture('png'), 'A PNG'], [null, picture('jpg'), 'A JPEG'], [null, picture('webp'), 'A WebP'],
  ['An SVG that calls itself a PNG', as('png', svg('<script>x()</script>'))],
  ['An SVG that calls itself a JPEG', as('jpg', svg('<script>x()</script>'))],
  ['An SVG that calls itself a WebP', as('webp', svg('<script>x()</script>'))],
  ['A WAV, which starts with `RIFF` too', as('webp', 'RIFF\0\0\0\0WAVE')],
  [null, png('IHDR', 'gAMA', 'IDAT', 'acTL'), 'A still PNG: `acTL` after the picture means nothing'],
  ['An animated PNG', png('IHDR', 'gAMA', 'acTL', 'IDAT')],
  [null, webp(['VP8X', [0x3c, 0, 0, 0]], ['VP8L', [...Buffer.from('ANIM')]]), 'A still WebP with every other flag'],
  ['A WebP with the animation flag', webp(['VP8X', [2, 0, 0, 0]])],
  ['A WebP with a chunk of an animation, after one of an odd length', webp(['VP8X', [0, 0, 0, 0]], ['ICCP', [1, 2, 3]], ['ANIM', [0, 0]])],
  ['An SVG without `media`, which its name makes one', Object.assign(as('svg', svg('<script>x()</script>')), { unnamed: true })],
  ['An SVG that calls itself a PNG, without `media`', Object.assign(as('png', svg('<script>x()</script>')), { unnamed: true })],
], at: (n, data) => `assets/a${n}.${data.kind}`, place: (d, assets) => { d.slots = Object.fromEntries(assets.map((a, i) => [`app.icerom.a${i + 1}`, a])); }, why: 'A picture starts as its type says and does not move' });

// ---------- pictures that may not move (R7, R8), from the cases that test/still.test.ts asks the reference ----------
const STILLS = JSON.parse(fs.readFileSync(path.join(ROOT, 'test/stills.json'), 'utf8')), plainly = (body, more = '') => `<svg ${SVG_NS} viewBox="0 0 9 9">${body}${more}</svg>\n`;
/** @param slots a file for each slot; `expect` gives the requests from the pack's hash and the path of each file */
function pictures(id, { slots, drawings: all, why, more = {}, requests }) {
  const names = Object.keys(all), at = (name) => `assets/a${names.indexOf(name) + 1}.svg`, extra = names.map((n) => [at(n), Buffer.from(all[n], 'utf8')]);
  const doc = mutate2((d) => { d.slots = Object.fromEntries(Object.entries(slots).map(([slot, n]) => [slot, { path: at(n), hash: `sha256:${sha(all[n])}`, bytes: Buffer.byteLength(all[n]), media: MEDIA['.svg'] }])); });
  emit(id, minimal, { doc, extra, dir: path.join(OUT, 'pictures', id), expect: (d) => ({ since: '0.2', ...more, requests: requests(d.hash, at), why }) });
}
// how a drawing is cut, each in a slot of its own. Only a receiver that cuts the text is asked
const CUTS = [...STILLS.cuts.map((c) => ({ ...c, moves: true })), ...STILLS.refused.map((c) => ({ ...c, to: null })), { why: 'A byte-order mark before the drawing, which counts as nothing', from: STILLS.cuts[0].from, to: STILLS.cuts[0].to, mark: true }];
pictures('cutting', { why: 'What exactly is cut out of a drawing that may not move, and that what is left has to pass the SVG rules again', more: { stills: 'cut', slots: Object.fromEntries(CUTS.map((c, i) => [`app.icerom.a${i + 1}`, c.why])) },
  slots: Object.fromEntries(CUTS.map((_, i) => [`app.icerom.a${i + 1}`, String(i)])), drawings: Object.fromEntries(CUTS.map(({ from, mark }, i) => [String(i), (mark ? '\ufeff' : '') + plainly(from)])),
  requests: (_, at) => [{ ask: { trust: 'untrusted' }, answer: Object.fromEntries(CUTS.map(({ to }, i) => [`app.icerom.a${i + 1}`, to === null ? null : { file: at(String(i)), still: true, text: plainly(to) }])) }] });
/** Every request of an order, and whether what moves may move then. */
const MOMENTS = [
  [{ trust: 'untrusted' }, false, 'No answer is a no'], [{ trust: 'untrusted', yes: true }, true], [{ trust: 'untrusted', yes: true, marked: true }, false, 'On a marked element nothing moves, after a yes either'],
  [{ trust: 'untrusted', yes: true, reducedMotion: true }, false, 'Reduced motion wins over a yes'], [{ trust: 'untrusted', yes: true, lowPower: true }, false, 'So does low-power mode'], [{ trust: 'untrusted', yes: true, note: true }, false, 'So does the note'],
  [{ trust: 'trusted' }, true], [{ trust: 'trusted', marked: true }, false], [{ trust: 'built-in', reducedMotion: true }, false, 'Trust does not win over reduced motion'], [{ trust: 'untrusted' }, false, 'The yes is taken back'],
];
for (const { id, why, slots, moving: moves, uncut = [], declined = [], lists } of STILLS.orders) {
  // each file is another drawing, so that a picture that stands in the wrong slot shows
  const body = (n) => `<path d="M${n.length} ${n.charCodeAt(0) % 9}h1v1z"/>`, cut = Object.fromEntries(moves.map((n) => [n, plainly(body(n), '<style></style>')]));
  const all = Object.fromEntries([...new Set(Object.values(slots))].map((n) => [n, declined.includes(n) ? plainly(`${body(n)}<script>x()</script>`) : uncut.includes(n) ? plainly(body(n), `<style>${/<style>(.*)<\/style>/.exec(STILLS.cuts.find((c) => c.to === null).from)[1]}</style>`) : moves.includes(n) ? plainly(body(n), '<style>@keyframes a{50%{opacity:.5}}</style>') : plainly(body(n))]));
  /** The first of a list that this receiver can show. One that moves needs another that can stand in its place at once. */
  const first = (list, how, at) => {
    const rests = list.filter((x) => (x.startsWith('still ') ? how === 'drawn' || (how === 'cut' && !uncut.includes(x.slice(6))) : !moves.includes(x)));
    const x = list.find((y) => rests.includes(y) || (moves.includes(y) && rests.length)); if (x === undefined) return null;
    const name = x.replace('still ', ''); return { file: at(name), ...(name === x ? {} : { still: true, ...(how === 'cut' ? { text: cut[name] } : {}) }) };
  };
  pictures(id, { why, slots, drawings: all, more: { slots: Object.fromEntries(Object.keys(lists).map((s) => [s, lists[s].may.length ? `In this order: ${lists[s].may.join(', ')}` : 'The pack has nothing for it'])) }, requests: (hash, at) => MOMENTS.map(([{ yes, ...ask }, may, about]) => {
    const of = (how) => Object.fromEntries(Object.entries(lists).map(([slot, l]) => [slot, first(l[may ? 'may' : 'not'], how, at)]));
    return { ...(about ? { why: about } : {}), ask: { ...ask, ...(yes ? { consent: { pack: hash, animations: true } } : {}) }, answer: of('cut'), drawn: of('drawn'), none: of('none') };
  }) });
}

// most packs need nothing new and carry 0.1's stamp; a receiver of 0.2 checks their files all the same
sanitize('stamped-0.1', { stamp: M.spec, files: [
  [null, as('svg', svg('<path d="M0 0h1v1z"/>')), 'A drawing'],
  ['A drawing with a script', as('svg', svg('<script>x()</script>'))],
  ['A drawing that flashes', as('svg', svg('<rect width="9" height="9"><animate attributeName="opacity" values="1;0;1" dur="0.1s" repeatCount="indefinite"/></rect>'))],
  ['An animated PNG', png('IHDR', 'acTL', 'IDAT')],
], at: (n, data) => `assets/a${n}.${data.kind}`, place: (d, assets) => { d.slots = Object.fromEntries(assets.map((a, i) => [`app.icerom.a${i + 1}`, a])); }, why: 'A pack stamped 0.1.0-draft is held to the rules marked 0.2 too (receiver standard, section 2)' });

sanitize('stamped-0.1-css', { ...mixed, stamp: M.spec, files: [
  [null, as('svg', svg('<path d="M0 0h1v1z"/>')), 'A drawing in a slot'],
  [null, '.card{border-radius:4px}\n', 'A plain style sheet'],
], requests: [asked('untrusted'), asked('untrusted', 'style-sheet')], why: 'A style sheet needs nothing new, so most packs with one are stamped 0.1; it needs a yes there too' });

// ---------- the suite's version and files ----------
// ---------- a pack's own animations (R6, R7) ----------
/**
 * One pack with many animations, numbered in the order given. Of each: how often it flashes, worked out by hand from the
 * standard's text, what it is about, its data, and `FAR` where it goes too far from its place, for too long, to be played. Unless it says otherwise, one takes 200 ms, never ends and is linear,
 * so that what goes there and back in one pass flashes five times a second.
 */
const MOVES = (id) => `motion.animation.${id}`, FAR = true, MOST = 64;
/** @param hooks by name: what it is about, how often its animations flash together, and the numbers of those that play with every yes, under full motion, under reduced motion, and in low-power mode where that is different */
function animations(id, { list: all, hooks = {}, requests, why }) {
  const doc = mutate2((d) => { d.animations = Object.fromEntries(all.map(([, , a], i) => [MOVES(`a${i + 1}`), { duration: 200, delay: 0, timingFunction: [0, 0, 1, 1], iterations: 'infinite', cost: 'light', ...a, reduced: a.reduced ? MOVES(a.reduced) : 'none' }])); });
  const names = all.map((_, i) => MOVES(`a${i + 1}`)), many = all.length > MOST, flashes = many ? {} : Object.fromEntries(all.map(([n], i) => [names[i], n])), refused = names.filter((n, i) => many || flashes[n] > 3 || all[i][3]);
  const mode = (h, { reducedMotion, lowPower }) => { const [, full, reduced, low = full] = hooks[h]; return reducedMotion ? reduced : lowPower ? low : full; };
  // a person is asked about what could play: by its id, as the alternative of such a one, or from a hook in one of the three settings
  const asked = (of, n, i) => !of[n].trigger || Object.values(of).some((a) => !a.trigger && a.reduced === n) || Object.values(hooks).some(([, ...modes]) => modes.some(([f, ...plays]) => f <= 3 && plays.includes(i + 1)));
  emit(id, minimal, { doc, dir: path.join(OUT, 'animations', id), expect: (d) => ({
    since: '0.2', animations: Object.fromEntries(all.map(([, about], i) => [names[i], about])), hooks: Object.fromEntries(Object.entries(hooks).map(([h, [about]]) => [h, about])),
    requests: requests.map(({ trust, yes, raw, hash, reducedMotion, lowPower, note, why: about }) => {
      const consent = raw ?? yes ? { pack: hash ?? d.hash, ...(raw ?? Object.fromEntries(yes.map((n) => [n, true]))) } : null, waits = trust === 'untrusted', may = !note && (!waits || (consent?.pack === d.hash && consent.animations === true)), now = { reducedMotion, lowPower };
      const plays = names.flatMap((n) => { const a = d.animations[n], x = reducedMotion || (lowPower && a.cost === 'heavy') ? a.reduced : n, hook = a.trigger; return (hook && mode(hook, now)[0] > 3) || x === 'none' || refused.includes(x) || !may ? [] : [[n, x]]; });
      return { ...(about ? { why: about } : {}), ask: { trust, ...(consent ? { consent } : {}), ...(reducedMotion ? { reducedMotion } : {}), ...(lowPower ? { lowPower } : {}), ...(note ? { note } : {}) }, answer: { flashes, refused, consent: waits ? names.filter((n, i) => !refused.includes(n) && asked(d.animations, n, i)) : [], plays: Object.fromEntries(plays), hooks: Object.fromEntries(Object.keys(hooks).map((h) => { const [n, ...of] = mode(h, now); return [h, { flashes: n, plays: may && n <= 3 ? of.map((i) => names[i - 1]) : [] }]; })) } };
    }), why }) });
}
const grey = (v, alpha) => ({ ...srgb(v, v, v), ...(alpha === undefined ? {} : { alpha }) });
/** Keyframes with these values of one member, evenly over the time. */
const frames = (name, ...values) => ({ keyframes: values.map((v, i) => ({ offset: i / (values.length - 1), [name]: v })) });
const WILD = [0.3, 4, 0.7, -3]; // goes far beyond 1, far below 0 and then to 1
const SLOW_THEN_QUICK = { duration: 4000, iterations: 1, keyframes: [{ offset: 0, opacity: 0 }, ...Array.from({ length: 8 }, (_, i) => ({ offset: (25 + i) / 50, opacity: 1 - (i % 2) })), { offset: 1, opacity: 0 }] };
// 1 at once, then quick changes: the burst is odd, and the last change comes by itself three seconds in
const BURST = { duration: 5000, keyframes: [...Array.from({ length: 8 }, (_, i) => ({ offset: i / 50, opacity: i % 2 })), { offset: 0.6, opacity: 0 }, { offset: 1, opacity: 0 }] };
const HELD = { ...frames('brightness', 0.3, 0.3), iterations: 1 };
animations('flashes', { list: [
  [5, 'Opacity, from nothing to full and back', frames('opacity', 0, 1, 0)],
  [5, 'Less than half of the opacity', frames('opacity', 1, 0.6, 1)],
  [5, 'The same change in many small steps', frames('opacity', 0, 0.24, 0.48, 0.72, 0.96, 0.72, 0.48, 0.24, 0)],
  [0, 'A change of opacity that is too small to count', frames('opacity', 1, 0.94, 1)],
  [5, 'One way only: the jump back at each repeat is the other change', frames('opacity', 1, 0)],
  [2, 'There in one pass and back in the next', { ...frames('opacity', 1, 0), direction: 'alternate' }],
  [5, 'Brightness that falls', frames('brightness', 1, 0.4, 1)],
  [5, 'Brightness that rises: what is grey gets white', frames('brightness', 1, 3, 1)],
  [5, 'Opacity and brightness, each too small to count, together', { keyframes: [0, 0.5, 1].map((offset) => ({ offset, opacity: offset === 0.5 ? 0.93 : 1, brightness: offset === 0.5 ? 0.93 : 1 })) }],
  [5, 'Brightness that a stop with `blur` leaves out is 1 there', { cost: 'heavy', keyframes: [{ offset: 0, brightness: 0.3 }, { offset: 0.5, blur: px(0) }, { offset: 1, brightness: 0.3 }] }],
  [0, 'Brightness that a stop without `blur` leaves out goes on as it was', { keyframes: [{ offset: 0, brightness: 0.3 }, { offset: 0.5, opacity: 1 }, { offset: 1, brightness: 0.3 }] }],
  ...['color', 'backgroundColor', 'borderColor', 'outlineColor'].map((name) => [5, `\`${name}\` between black and white`, frames(name, grey(0), grey(1), grey(0))]),
  [5, 'Black and white written in another colour space', frames('backgroundColor', ...[0, 1, 0].map((l) => ({ colorSpace: 'oklch', components: [l, 0, 0] })))],
  [0, 'Two light colours: the darker one has a luminance above 0.8', frames('backgroundColor', grey(1), grey(0.93), grey(1))],
  [5, 'White and a light grey with a luminance below 0.8', frames('backgroundColor', grey(1), grey(0.85), grey(1))],
  [0, 'Two dark colours: the luminance changes by less than 0.1', frames('backgroundColor', grey(0.1), grey(0.28), grey(0.1))],
  [5, 'A light colour that comes and goes, seen on black', frames('backgroundColor', grey(1, 0), grey(1, 0.8), grey(1, 0))],
  [5, 'A dark one, seen on white', frames('backgroundColor', grey(0, 0), grey(0, 0.8), grey(0, 0))],
  [5, "Nobody knows the element's own colour, so the ground shows", { keyframes: [{ offset: 0, opacity: 1 }, { offset: 0.5, backgroundColor: grey(1) }, { offset: 1, opacity: 1 }] }],
  [5, 'Saturated red and a grey of the same luminance', frames('backgroundColor', srgb(1, 0, 0), grey(0.5), srgb(1, 0, 0))],
  [0, 'Two saturated reds', frames('backgroundColor', srgb(1, 0, 0), srgb(1, 0.1, 0.1), srgb(1, 0, 0))],
  [0, 'Blue and a grey of nearly the same luminance: only red is counted by itself', frames('backgroundColor', srgb(0, 0, 1), grey(0.3), srgb(0, 0, 1))],
  [5, 'A size that goes to nothing', frames('scale', 0, 1, 0)],
  [0, 'Less than a quarter of the area', frames('scale', 1, 0.95, 1)],
  [0, 'A size that fills the screen all the while isn\'t counted, but it grows too much for one without an end', frames('scale', 1, 4, 1), FAR],
  [7, 'An easing that swings beyond its ends: up, down and up again in each pass', { ...frames('opacity', 0.3, 0.7), direction: 'alternate', timingFunction: WILD }],
  [7, "A stop's own easing comes before the animation's", { direction: 'alternate', keyframes: [{ offset: 0, opacity: 0.3, easing: WILD }, { offset: 1, opacity: 0.7 }] }],
  [6, 'The worst second counts, not the average', { duration: 4000, iterations: 1, keyframes: [{ offset: 0, opacity: 1 }, ...Array.from({ length: 12 }, (_, i) => ({ offset: (i + 1) / 64, opacity: i % 2 })), { offset: 1, opacity: 1 }] }],
  [5, 'The stops in another order', { keyframes: [{ offset: 1, opacity: 0 }, { offset: 0.5, opacity: 1 }, { offset: 0, opacity: 0 }] }],
  [4, 'Three passes: six changes, and the jumps in and out', { ...frames('opacity', 0, 1, 0), iterations: 3 }],
  [5, 'Four passes', { ...frames('opacity', 0, 1, 0), iterations: 4 }],
  [3, 'Three times a second may be played', { ...frames('opacity', 0, 1, 0), duration: 320 }],
  [4, 'Four times a second may not', { ...frames('opacity', 0, 1, 0), duration: 250 }],
  [2, 'Opacity and a colour that turn at the same moments count once', { duration: 400, keyframes: [0, 0.5, 1].map((offset) => ({ offset, opacity: offset === 0.5 ? 0.5 : 1, backgroundColor: grey(offset === 0.5 ? 1 : 0) })) }],
  [12, 'Twelve or more', { ...frames('opacity', 0, 1, 0), duration: 10 }],
  [12, 'No time at all', { ...frames('opacity', 0, 1, 0), duration: 0 }],
  [0, 'A size whose area changes by 0.24, just under a quarter', frames('scale', 1, 0.8718, 1)],
  [5, 'A size whose area changes by 0.26, just over a quarter', frames('scale', 1, 0.8602, 1)],
  [5, 'A delay before it changes nothing', { ...frames('opacity', 0, 1, 0), delay: 900 }],
  [5, 'Backwards, one way only: the jump back at each repeat is still there', { ...frames('opacity', 1, 0), direction: 'reverse' }],
  [2, 'There and back, beginning at the end', { ...frames('opacity', 1, 0), direction: 'alternate-reverse' }],
  [4, 'A slow rise and seven quick changes: eight of them end within a second', SLOW_THEN_QUICK],
  [3, 'The same backwards: the slow one ends last, long after the seven', { ...SLOW_THEN_QUICK, direction: 'reverse' }],
  [10, 'Two stops at one offset are a jump, and both of them count', { keyframes: [{ offset: 0, opacity: 0 }, { offset: 0.5, opacity: 1 }, { offset: 0.5, opacity: 0 }, { offset: 1, opacity: 1 }] }],
  [3, 'Two passes: four changes, and the jumps in and out', { ...frames('opacity', 0, 1, 0), iterations: 2 }],
  [1, 'A fade in: at rest the element is there, so it goes at once and comes back', { ...frames('opacity', 0, 1), iterations: 1 }],
  [1, 'A fade out: it comes back at once at the end', { ...frames('opacity', 1, 0), iterations: 1 }],
  [1, 'It never changes, and is darker than at rest', HELD],
  [0, 'The same for longer than a second', { ...HELD, duration: 1200 }],
  [1, 'A size that grows from nothing', { ...frames('scale', 0, 1), iterations: 1 }],
  [1, "A colour that never changes: at rest nobody knows the element's own, so the ground shows", { ...frames('backgroundColor', grey(1), grey(1)), iterations: 1 }],
  [4, 'Without an end: the jump in comes once, before seven quick changes', BURST],
  [4, 'Three passes after a delay, at rest until then', { ...frames('opacity', 0, 1, 0), iterations: 3, delay: 900 }],
  [3, 'With `fill` the first picture stands there from the start, so the jump in comes long before the others', { ...frames('opacity', 0, 1, 0), iterations: 3, delay: 900, fill: 'backwards' }],
  [4, 'The same with a short delay', { ...frames('opacity', 0, 1, 0), iterations: 3, delay: 300, fill: 'both' }],
  [4, 'With `fill` the last picture stays, and can be taken away at once', { ...frames('opacity', 0, 1, 0), iterations: 3, fill: 'forwards' }],
  [0, 'No time at all, and it never changes: it has no jumps', { ...HELD, duration: 0 }],
  [0, 'Movement and turning are not counted', { iterations: 5, keyframes: [{ offset: 0, translateX: px(0), rotate: 0 }, { offset: 0.5, translateX: px(900), rotate: 180 }, { offset: 1, translateX: px(0), rotate: 0 }] }],
], requests: [{ trust: 'trusted' }, { trust: 'built-in' }, { trust: 'untrusted', yes: ['animations'], why: 'A yes lifts no refusal' }], why: 'How often each animation flashes in its worst second; more than three times is never played, whatever the trust or the answer' });

const FADE = { ...frames('opacity', 0, 1), duration: 300, iterations: 1 }, SLIDE = { ...frames('translateY', px(20), px(0)), duration: 300, iterations: 1 }, STROBE = frames('opacity', 0, 1, 0);
const answered = [
  [1, 'A fade without an alternative', FADE], [0, 'Moves; its alternative is the fade', { ...SLIDE, reduced: 'a1' }],
  [5, 'Flashes; its alternative is the fade', { ...STROBE, reduced: 'a1' }], [0, 'Moves; its alternative flashes', { ...SLIDE, reduced: 'a5' }], [5, 'Flashes, without an alternative', STROBE],
];
animations('answers', { list: answered, requests: [
  { trust: 'untrusted', why: 'No answer is a no' },
  { trust: 'untrusted', yes: ['animations'] },
  { trust: 'untrusted', yes: ['style-sheet', 'motion'], why: 'A yes to everything else' },
  { trust: 'untrusted', raw: { animations: 'yes' }, why: 'Only `true` is a yes' },
  { trust: 'untrusted', yes: ['animations'], hash: `sha256:${'0'.repeat(64)}`, why: 'A yes for another pack' },
  { trust: 'untrusted', yes: ['animations'], reducedMotion: true, why: 'Reduced motion wins over a yes: only alternatives play' },
  { trust: 'untrusted', reducedMotion: true, why: 'An alternative needs the yes too' },
  { trust: 'untrusted', why: 'The yes is taken back' },
], why: "A stranger's animations wait for a yes to `animations`, their alternatives too" });
animations('trust', { list: answered, requests: [
  { trust: 'untrusted', yes: ['animations'], why: 'A yes, before anyone trusted the pack' }, { trust: 'trusted', why: 'Trusted, without an answer' }, { trust: 'trusted', reducedMotion: true }, { trust: 'built-in' }, { trust: 'untrusted', why: 'Trust taken back: the old yes is gone too' },
], why: 'Trust stands in for the answer about animations, and never lets one flash' });
animations('note', { list: answered, requests: [
  { trust: 'untrusted', yes: ['animations'] }, { trust: 'untrusted', yes: ['animations'], note: true, why: 'The note wins over a yes' }, { trust: 'untrusted', yes: ['animations'], note: true, reducedMotion: true, why: 'Not even an alternative plays' },
  { trust: 'trusted', note: true, why: 'Nor does trust help' }, { trust: 'untrusted', yes: ['animations'], why: 'The note is lifted: the yes still holds' },
], why: 'While the note of R8 stands none of the pack\'s animations plays' });
// one that flashes three times: a jump in, four changes 200 ms apart, and a jump out with the last
const THRICE = { ...frames('opacity', 0, 1, 0), duration: 400, iterations: 2 }, on = (trigger, a) => ({ ...a, trigger });
animations('together', { list: [
  [3, 'Flashes three times, on a hook with the next', on('card.press', THRICE)], [3, 'The same, at the same time', on('card.press', THRICE)],
  [3, 'Flashes three times', on('card.appear', THRICE)], [3, 'The same, a second later', on('card.appear', { ...THRICE, delay: 1000 })],
  [3, 'Flashes three times', on('screen.enter', THRICE)], [3, 'The same, 0.7 seconds later', on('screen.enter', { ...THRICE, delay: 700 })],
  [5, 'Too fast by itself', on('focus.enter', STROBE)], [1, 'A fade beside it', on('focus.enter', FADE)],
  [0, 'Moves; its alternative flashes three times', on('state.hover', { ...SLIDE, reduced: 'a11' })], [0, 'The same with another alternative', on('state.hover', { ...SLIDE, reduced: 'a12' })], [3, 'An alternative', THRICE], [3, 'Another one', { ...THRICE, duration: 390 }],
  [0, 'Moves; its alternative is the fade', on('list.enter', { ...SLIDE, reduced: 'a8' })], [0, 'Another with the same alternative', on('list.enter', { ...SLIDE, reduced: 'a8' })],
  [2, 'Twice a second without an end', on('state.busy', { ...frames('opacity', 0, 1, 0), duration: 500 })], [3, 'Flashes three times, five seconds later', on('state.busy', { ...THRICE, delay: 5000 })],
], hooks: {
  'card.press': ['Two that flash three times, at the same time', [6], [0]],
  'card.appear': ['Two that flash three times, one after the other: no second holds more than six changes', [3, 3, 4], [0]],
  'screen.enter': ['The second begins before the first is a second old: nine changes lie in one second', [4], [0]],
  'focus.enter': ['One that is too fast by itself is left out, and the other plays', [1, 8], [0]],
  'state.hover': ['Under reduced motion the alternatives are counted together', [0, 9, 10], [6]],
  'list.enter': ['One alternative for both plays once', [0, 13, 14], [1, 8]],
  'state.busy': ['What goes on without an end meets the other, however late that one comes', [5], [0]],
}, requests: [
  { trust: 'trusted' }, { trust: 'trusted', reducedMotion: true }, { trust: 'trusted', note: true }, { trust: 'untrusted', why: 'No answer is a no' }, { trust: 'untrusted', yes: ['animations'], why: 'A yes lifts no refusal' },
], why: 'What one hook starts plays together, so it is counted together, each after its own delay. Too often, and none of it plays' });

// only heavy ones give way in low-power mode (R6), which can leave few enough for the rest to play
const HEAVY = { cost: 'heavy' };
animations('low-power', { list: [
  [3, 'Heavy, flashes three times, on a hook with the next', on('card.press', { ...THRICE, ...HEAVY })], [3, 'Light, so it plays only when the heavy one beside it gives way', on('card.press', THRICE)],
  [0, 'Heavy; its alternative is the fade', { ...SLIDE, ...HEAVY, reduced: 'a5' }], [0, 'Light with the same alternative: it plays itself', { ...SLIDE, reduced: 'a5' }], [1, 'The fade', FADE], [0, 'Heavy, without an alternative', { ...SLIDE, ...HEAVY }],
  [0, 'Heavy; its alternative flashes three times', on('card.appear', { ...SLIDE, ...HEAVY, reduced: 'a9' })], [3, 'Light, flashes three times: too much beside that alternative', on('card.appear', THRICE)], [3, 'The alternative', { ...THRICE, duration: 390 }],
  [3, 'Two heavy ones that flash three times each: together they never play', on('screen.enter', { ...THRICE, ...HEAVY })], [3, 'The other one', on('screen.enter', { ...THRICE, ...HEAVY })],
  [0, 'Moves; its alternative is too much beside the next one', on('state.hover', { ...SLIDE, reduced: 'a14' })], [0, 'The same with the other alternative', on('state.hover', { ...SLIDE, reduced: 'a15' })],
  [3, 'An alternative whose own hook is too much as well: it never plays', on('focus.enter', THRICE)], [3, 'The other one', on('focus.enter', { ...THRICE, duration: 390 })],
], hooks: {
  'card.press': ['Too much together, and few enough when the heavy one gives way', [6], [0], [3, 2]],
  'card.appear': ['Few enough, and too much with the alternative of the heavy one', [3, 7, 8], [3, 9], [6]],
  'screen.enter': ['Too much, and nothing when both give way', [6], [0], [0]],
  'state.hover': ['Under reduced motion the alternatives are too much together', [0, 12, 13], [6]],
  'focus.enter': ['Too much, and nothing under reduced motion', [6], [0]],
}, requests: [
  { trust: 'trusted' }, { trust: 'trusted', lowPower: true }, { trust: 'trusted', lowPower: true, reducedMotion: true, why: 'Reduced motion goes further, so it decides' },
  { trust: 'untrusted', why: 'The question names what plays in any setting, and nothing that never plays' }, { trust: 'untrusted', lowPower: true, why: 'The same question' },
  { trust: 'untrusted', yes: ['animations'], lowPower: true }, { trust: 'untrusted', yes: ['animations'], lowPower: true, note: true, why: 'The note wins' }, { trust: 'untrusted', yes: ['animations'], why: 'Out of low-power mode again' },
], why: "In low-power mode heavy animations give way to their alternatives, and what a hook starts is counted anew. A person is asked about what could play in any setting" });

// what moves or grows far is over within a second and isn't held there, so that no card is carried over a reserved command for longer (R8)
const ENDS = (fill, more) => ({ iterations: 1, fill, ...more }), BEYOND = [0.3, 2, 0.7, 1], rem = (value) => ({ value, unit: 'rem' });
animations('staying', { list: [
  [0, 'Without an end, as far as it may go', frames('translateX', px(0), px(-32), px(0))], [0, 'Without an end, one pixel more', frames('translateX', px(0), px(-33), px(0)), FAR],
  [0, 'Two rem are 32 pixels', frames('translateY', rem(0), rem(2), rem(0))], [0, 'More than two rem', frames('translateY', rem(0), rem(2.1), rem(0)), FAR],
  [0, 'Without an end, as large as it may get', frames('scale', 1, 1.1, 1)], [0, 'Without an end, a little larger', frames('scale', 1, 1.11, 1), FAR],
  [0, 'Smaller is no harm', { ...frames('scale', 1, 0.2, 1), duration: 4000 }], [0, 'A spinner', frames('rotate', 0, 360)],
  [0, 'Far, but over within a second', { ...frames('translateX', px(0), px(900), px(0)), iterations: 5 }], [0, 'The same with its delay takes longer', { ...frames('translateX', px(0), px(900), px(0)), iterations: 5, delay: 1 }, FAR],
  [0, 'From far away to its place, where it is held', ENDS('both', frames('translateX', px(900), px(0)))], [0, 'To far away, and held there', ENDS('forwards', frames('translateX', px(0), px(900))), FAR],
  [0, 'To far away, and back at once', ENDS('none', frames('translateX', px(0), px(900)))], [0, 'The same with its first picture only', ENDS('backwards', frames('translateX', px(0), px(900)))],
  [0, 'Backwards it ends at its first stop', ENDS('forwards', { ...frames('translateX', px(0), px(900)), direction: 'reverse' })], [0, 'Two passes, there and back, end where they began', ENDS('both', { ...frames('translateX', px(0), px(900)), iterations: 2, direction: 'alternate' })],
  [0, 'Three end at the other end', ENDS('both', { ...frames('translateX', px(0), px(900)), iterations: 3, direction: 'alternate' }), FAR], [0, 'Held, and grown', ENDS('forwards', frames('scale', 1, 1.5)), FAR],
  [0, 'An easing counts as far as its handles go: 20 pixels become 40', { ...frames('translateX', px(0), px(20)), timingFunction: BEYOND }, FAR], [0, 'The same of a stop, and 16 pixels', { keyframes: [{ offset: 0, translateX: px(0), easing: BEYOND }, { offset: 1, translateX: px(16) }] }],
  [0, 'Before its first stop it is at rest, and so is one direction at a stop that names only the other', { keyframes: [{ offset: 0.5, translateX: px(30) }, { offset: 0.9, translateY: px(30) }] }],
  [0, 'Far for a moment, without an end', frames('translateX', px(0), px(900), px(0)), FAR], [0, 'One whose alternative is played in its place', { ...frames('translateX', px(0), px(900), px(0)), reduced: 'a24' }, FAR], [1, 'That alternative', FADE],
  [0, 'Beside another of its hook, too far', on('screen.enter', frames('translateX', px(0), px(900), px(0))), FAR], [1, 'The other one still plays', on('screen.enter', FADE)],
  [1, 'An easing that swings a size below zero: mirrored, and by its handles five times as large', { ...frames('scale', 1, 0), duration: 9900, iterations: 1, timingFunction: [0.3, 6, 0.7, 6] }, FAR], [1, 'Mirrored, and no larger than it is', { ...frames('scale', 1, 0), duration: 9900, iterations: 1, timingFunction: [0.3, 2, 0.7, 2] }],
  [0, 'Near its place it may take ten seconds', { ...frames('translateX', px(0), px(32), px(0)), duration: 9900, iterations: 1 }], [0, 'Far, and ten seconds long', { ...frames('translateX', px(0), px(900), px(0)), duration: 9900, iterations: 1 }, FAR],
], hooks: { 'screen.enter': ['One that goes too far is left out, and the other plays', [1, 26], [0]] },
requests: [{ trust: 'trusted' }, { trust: 'trusted', reducedMotion: true }, { trust: 'built-in' }, { trust: 'untrusted' }, { trust: 'untrusted', yes: ['animations'], why: 'A yes lifts no refusal' }], why: 'What moves further than 32 pixels or grows to more than 1.1 times its size is over within a second and not held there, or it is never played' });
const calm = (n) => Array.from({ length: n }, (_, i) => [1, `Number ${i + 1}, a fade`, i ? FADE : on('screen.enter', FADE)]);
animations('most', { list: calm(MOST), hooks: { 'screen.enter': ['The first of them', [1, 1], [0]] }, requests: [{ trust: 'trusted' }], why: '64 animations, the most that a receiver plays' });
animations('too-many', { list: calm(MOST + 1), hooks: { 'screen.enter': ['The first of them', [0], [0]] }, requests: [{ trust: 'trusted' }, { trust: 'built-in' }, { trust: 'untrusted', yes: ['animations'], why: 'A yes lifts no refusal' }], why: '65 animations, one too many: none is counted and none is played, and the rest of the pack is used' });

// ---------- the start, before the check and after it (R9) ----------
const painted = (value) => { const d = mutate((x) => { x.variants.default['color.background'] = color(value); }); d.hash = packHash(d); return d; };
const USED = painted(srgb(1, 0, 0)), CHOSEN = painted(srgb(0, 0, 1)), SPOILT = { ...CHOSEN, hash: USED.hash }, IN_MODES = mutate((x) => { x.modifiers = { scheme: { contexts: ['dark', 'light'], default: 'dark' } }; const { default: d } = x.variants; x.variants = { default: { ...d, 'color.background': color(srgb(1, 0, 0)) }, 'scheme=light': { ...d, 'color.background': color(srgb(0, 1, 0)) } }; x.overlays = {}; }), seen = (hex) => ({ 'color.background': hex });
IN_MODES.hash = packHash(IN_MODES);
for (const [id, change, next, before, after, why, more = {}, doc = USED] of [
  ['same', 'none', null, '#ff0000', '#ff0000', 'Nothing changed, so the values may be drawn before the check, and stay'],
  ['stored-copy-spoilt', 'spoilt', SPOILT, '#ff0000', null, 'The stored copy names the hash it had, and fails the check: everything that was drawn goes'],
  ['after-a-refusal', 'refused', SPOILT, null, '#ff0000', 'What failed the check at the start before is forgotten, so nothing is drawn first, also where the stored copy is whole again'],
  ['value-with-an-address', 'tampered', null, null, '#ff0000', 'Somebody put an address in the place of a stored value, which no receiver writes', { text: 'url(https://example.invalid/a.png)' }],
  ['value-with-a-rule', 'tampered', null, null, '#ff0000', 'Somebody put a second rule behind a stored value', { text: '#00ff00} * {display: none' }],
  ['another-context', 'contexts', null, '#00ff00', '#00ff00', 'The app was dark at the last start and is light now: what is drawn first is light too', { contexts: { scheme: 'light' } }, IN_MODES],
  ['another-pack', 'pack', CHOSEN, null, '#0000ff', 'The app knows at the start that another pack is chosen, so nothing of the old one is drawn'],
  ['another-version', 'version', null, null, '#ff0000', 'Another version of the checker or the profile wrote the values, so the pack is checked first'],
  ['another-person', 'person', null, null, null, 'The values belong to the person who used the pack'],
  ['taken-away', 'removed', null, null, null, 'The person took the pack away, so nothing of it comes back'],
]) emit(id, minimal, { doc, dir: path.join(OUT, 'start', id), extra: next ? [['next/compiled.json', `${JSON.stringify(next, null, 1)}\n`], ...[...minimal.files].map(([rel, buf]) => [`next/${rel}`, buf])] : [],
  expect: { since: '0.2', start: { change, ...(next ? { next: true } : {}), ...more, before: before && seen(before), after: after && seen(after) }, why } });

const list = (dir) => fs.readdirSync(dir, { recursive: true, withFileTypes: true }).filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
const suiteAt = path.join(TARGET, 'suite.json'), committed = path.join(ROOT, 'spec/conformance/suite.json');
const previous = fs.existsSync(suiteAt) ? JSON.parse(fs.readFileSync(suiteAt, 'utf8')) : null;
let { version } = previous ?? JSON.parse(fs.readFileSync(committed, 'utf8'));
const fixed = previous && !version.includes('-') ? previous.files : {};
const caseOf = (f) => f.split('/').slice(0, 3).join('/');
const samples = path.join(ROOT, 'spec/samples/compiled');
const taken = new Set(Object.keys(fixed).map(caseOf));
const frozen = Object.keys(fixed).length > 0;
// what decides whether a receiver passes, by its path in the repository: held under the suite's version too
const rules = Object.fromEntries(['spec/harness-protocol.md', 'scripts/conformance.mjs', 'scripts/lines.mjs'].map((f) => [f, sha(fs.readFileSync(path.join(ROOT, f)))]));
if (frozen) { // what joins a frozen suite raises its version, and new vectors get a file of their own
  const known = new Set(Object.keys(fixed).filter((f) => /^conformance\/jcs-[^/]*\.json$/.test(f)).flatMap((f) => JSON.parse(fs.readFileSync(path.join(TARGET, f.slice('conformance/'.length)), 'utf8')).vectors.map((v) => v.id)));
  const fresh = vectors.filter((v) => !known.has(v.id)), [major, minor, patch] = version.split('.');
  if (fresh.length || list(OUT).some((f) => !taken.has(caseOf(`conformance/${f}`))) || list(samples).some((f) => !fixed[`samples/compiled/${f}`])) version = `${major}.${Number(minor) + 1}.0`;
  else if (JSON.stringify(rules) !== JSON.stringify(previous.rules)) version = `${major}.${minor}.${Number(patch) + 1}`; // the same cases, judged another way
  if (fresh.length) writeVectors(`jcs-vectors-${version}.json`, fresh);
} else {
  writeVectors('jcs-vectors.json', vectors);
  // the folder is emptied, so it must be a suite
  if (fs.existsSync(TARGET) && fs.readdirSync(TARGET).length && previous?.format !== 'icetheme-conformance-suite') { fs.rmSync(OUT, { recursive: true }); console.error(`make-conformance: ${TARGET} is not empty and holds no suite, so nothing was written there`); process.exit(2); }
  fs.rmSync(TARGET, { recursive: true, force: true });
}
const made = list(OUT).filter((f) => !taken.has(caseOf(`conformance/${f}`)));
for (const f of made) { fs.mkdirSync(path.dirname(path.join(TARGET, f)), { recursive: true }); fs.copyFileSync(path.join(OUT, f), path.join(TARGET, f)); }
const hashes = { ...Object.fromEntries([...made.map((f) => [`conformance/${f}`, path.join(TARGET, f)]), ...list(samples).map((f) => [`samples/compiled/${f}`, path.join(samples, f)])].map(([f, at]) => [f, sha(fs.readFileSync(at))])), ...fixed };
write(TARGET, 'suite.json', `${JSON.stringify({ format: 'icetheme-conformance-suite', version, spec: '0.2', protocol: 1, note: 'The version is the suite\'s own. `files` holds the SHA-256 of every file, by its path in spec/; once the version is no draft, none of them changes, and cases that are added raise it. A case found wrong is named in `withdrawn` with the reason, and nobody is asked it any more. `rules` holds the same for the protocol and the runner, by their path in the repository: a change to them raises the version too.', rules, ...(previous?.withdrawn ? { withdrawn: previous.withdrawn } : {}), files: Object.fromEntries(Object.entries(hashes).sort(([a], [b]) => (a < b ? -1 : 1))) }, null, 1)}\n`);
fs.rmSync(OUT, { recursive: true, force: true });
const count = (kind) => new Set(Object.keys(hashes).filter((f) => f.startsWith(`conformance/${kind}/`)).map(caseOf)).size;
console.log(`conformance suite ${version}: ${vectors.length} JCS vectors, ${count('load')} load, ${count('profile')} profile, ${count('lengths')} length, ${count('colors')} colour, ${count('sanitize')} sanitizing, ${count('animations')} animation, ${count('start')} start and ${count('pictures')} picture cases -> ${path.relative(ROOT, TARGET) || TARGET}${frozen ? ` (${new Set(made.map((f) => caseOf(`conformance/${f}`))).size} added)` : ''}`);
