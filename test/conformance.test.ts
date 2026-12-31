// SPDX-License-Identifier: MIT
// The conformance suite's core (G10, G17): the committed suite is what the generator makes from the current compiler
// until it is frozen, the reference harness passes every case, and a wrong harness never passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { ROOT } from '../src/spec.ts';
import { strictJson } from '../src/json.ts';
import { packHash, sha256 } from '../src/hash.ts';
import { verifyCompiled } from '../src/fit.ts';

const files = (dir: string): string[] => fs.readdirSync(dir, { recursive: true, withFileTypes: true })
  .filter((e) => e.isFile()).map((e) => path.relative(dir, path.join(e.parentPath, e.name)).split(path.sep).join('/')).sort();
const SUITE = path.join(ROOT, 'spec/conformance'), GENERATOR = path.join(ROOT, 'scripts/make-conformance.mjs'), RUNNER = path.join(ROOT, 'scripts/conformance.mjs');
const suite = JSON.parse(fs.readFileSync(path.join(SUITE, 'suite.json'), 'utf8'));
const generate = (out: string) => { const r = spawnSync(process.execPath, [GENERATOR, '--out', out], { encoding: 'utf8' }); assert.equal(r.status, 0, r.stderr); return r.stdout; };

test('suite.json lists every file of the suite with its SHA-256, and no other', () => {
  const have = [...files(SUITE).filter((f) => f !== 'suite.json').map((f) => `conformance/${f}`), ...files(path.join(ROOT, 'spec/samples/compiled')).map((f) => `samples/compiled/${f}`)].sort();
  assert.deepEqual(Object.keys(suite.files).sort(), have);
  for (const f of have) assert.equal(sha256(fs.readFileSync(path.join(ROOT, 'spec', f))), `sha256:${suite.files[f]}`, `${f} changed: once the suite's version is no draft, its files never do`);
});

test('while its version is a draft, the suite is what scripts/make-conformance.mjs makes from the current compiler', { skip: !suite.version.includes('-') && 'the suite is frozen' }, () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-conf-'));
  generate(tmp);
  assert.deepEqual(files(tmp), files(SUITE));
  for (const f of files(tmp)) assert.ok(fs.readFileSync(path.join(tmp, f)).equals(fs.readFileSync(path.join(SUITE, f))), `${f} differs: run node scripts/make-conformance.mjs`);
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('once the version is no draft, the generator adds cases and changes none', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-conf-')), at = path.join(tmp, 'suite.json');
  fs.cpSync(SUITE, tmp, { recursive: true });
  const old = structuredClone(suite), kept = 'load/ok-minimal/compiled.json';
  old.version = '1.0.0';
  // as an earlier compiler wrote it
  fs.appendFileSync(path.join(tmp, kept), '\n');
  old.files[`conformance/${kept}`] = sha256(fs.readFileSync(path.join(tmp, kept))).slice(7);
  // and before this case existed
  for (const f of Object.keys(old.files)) if (f.startsWith('conformance/load/reduced-moves/')) delete old.files[f];
  fs.rmSync(path.join(tmp, 'load/reduced-moves'), { recursive: true });
  fs.writeFileSync(at, JSON.stringify(old));
  assert.match(generate(tmp), /suite 1\.0\.0: .*\(1 added\)/);
  const now = JSON.parse(fs.readFileSync(at, 'utf8'));
  assert.equal(now.version, '1.0.0');
  assert.deepEqual(now.files, { ...suite.files, [`conformance/${kept}`]: old.files[`conformance/${kept}`] });
  assert.equal(sha256(fs.readFileSync(path.join(tmp, kept))), `sha256:${now.files[`conformance/${kept}`]}`);
  assert.ok(fs.existsSync(path.join(tmp, 'load/reduced-moves/compiled.json')));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('the reference harness passes the whole core suite', () => {
  const r = spawnSync(process.execPath, [RUNNER, '--json'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = JSON.parse(r.stdout);
  assert.equal(r.status, 0, out.results.filter((x: any) => !x.ok).map((x: any) => `${x.id}: ${x.detail}`).join('\n'));
  assert.ok(out.total >= 196);
  assert.deepEqual([out.skipped, out.notes, out.suite], [[], [], suite.version]);
  assert.deepEqual([...new Set(out.results.map((x: any) => x.kind))].sort(), ['colors', 'jcs', 'lengths', 'load', 'profile', 'sanitize']);
});

/** How many load cases must be accepted. */
const OK = fs.readdirSync(path.join(SUITE, 'load')).filter((d) => d.startsWith('ok-')).length;

/** The runner's result for the reference harness with its answers changed by `change`, a function body over `o` (the answer) and `q` (the request), run on part of the suite. */
function altered(change: string, only?: string, more: string[] = []) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-harness-')), file = path.join(dir, 'harness.mjs');
  const reference = JSON.stringify(path.join(ROOT, 'scripts/harness-reference.mjs'));
  fs.writeFileSync(file, `import fs from 'node:fs';
const requests = {}, parse = JSON.parse, write = process.stdout.write.bind(process.stdout);
JSON.parse = (s, ...a) => { const v = parse(s, ...a); if (v && v.op) requests[v.id] = v; return v; };
process.stdout.write = (s) => { let o = parse(s); const q = requests[o.id]; const marker = ${JSON.stringify(path.join(dir, 'once'))}; ${change}; return write(typeof o === 'string' ? o : JSON.stringify(o) + '\\n'); };
await import(${reference});`);
  const r = spawnSync(process.execPath, [RUNNER, '--json', '--harness', `"${process.execPath}" "${file}"`, ...(only ? ['--only', only] : []), ...more], { encoding: 'utf8', maxBuffer: 1 << 26 });
  fs.rmSync(dir, { recursive: true, force: true });
  return { status: r.status, stderr: r.stderr, ...(r.stdout ? JSON.parse(r.stdout) : { results: [], skipped: [], notes: [] }) };
}
const failed = (o: any) => o.results.filter((x: any) => !x.ok).map((x: any) => path.basename(x.id));

test('the length cases catch a receiver that gets relative lengths wrong, and are skipped with a reason off the web', () => {
  // `relative: false` ignored on the targets that have it
  const ignored = altered("if (o.lengths) for (const k in o.lengths) if (k.endsWith('-script')) o.lengths[k] = o.lengths[k.slice(0, -7)]", 'lengths/');
  assert.equal(ignored.status, 1);
  assert.deepEqual(failed(ignored), ['relative-false-pin#1', 'relative-false-pin#2', 'relative-false-pin#3', 'relative-false-target#1']);
  // the plain value written everywhere, as a receiver that doesn't know relative lengths would
  const plain = altered("if (o.lengths) for (const k in o.lengths) if (/%|em$/.test(o.lengths[k])) o.lengths[k] = '16px'", 'lengths/');
  assert.equal(failed(plain).length, 5);
  // nobody but the runner can skip a case
  const shy = altered("if (o.lengths) { delete o.lengths; o.skipped = 'not today' }", 'lengths/');
  assert.deepEqual([shy.status, failed(shy).length], [1, 5]);
});

test('the sanitizing cases name each file a receiver gets wrong, in both directions', () => {
  const total = altered('', 'sanitize/').results.length;
  const none = altered('if (o.declined) o.declined = []', 'sanitize/'), all = altered("if (o.declined) o.declined = fs.readdirSync(q.compiled.replace('compiled.json', ''), { recursive: true }).map(String).filter((f) => /a\\d+\\.(svg|css)$/.test(f))", 'sanitize/');
  const good = ['a1.css', 'a1.svg', 'a1.svg', 'a1.svg', 'a15.css', 'a18.svg'], names = (o: any) => failed(o).map((x: string) => x.replace(/.*\//, '')).sort();
  assert.deepEqual(names(all), good);
  assert.equal(names(none).length, total - good.length - 4, 'every file to decline, and not the four "no others"');
  assert.deepEqual(failed(altered("if (o.declined) o.declined.push('preview/layout.svg')", 'sanitize/svg-xml')), ['svg-xml#others']);
  assert.equal(failed(altered("if (o.declined) delete o.declined", 'sanitize/')).length, total);
});

test('the runner asks each receiver only what applies to it, and says why it skips the rest', () => {
  const reasons = (o: any) => Object.fromEntries(o.skipped.map((s: any) => [path.basename(s.id), s.reason]));
  const qml = altered("if (o.receiver) { o.receiver = 'qml'; o.files = false }", 'conformance/', ['--receiver', 'qml']), why = reasons(qml);
  assert.equal(qml.status, 0, JSON.stringify(qml.stderr));
  for (const c of ['as-given', 'ok-icerom', 'css-scope']) assert.equal(why[c], 'for the web receiver; this harness is qml');
  assert.equal(why['ok-compose'], 'for the compose receiver; this harness is qml');
  assert.equal(why['outside-srgb'], undefined, 'QML is asked for colours outside sRGB');
  assert.equal(reasons(altered("if (o.receiver) o.receiver = 'web'", 'colors/', ['--receiver', 'web']))['outside-srgb'], 'for the qml and compose receivers; this harness is web');
  assert.match(why['asset-linked'], /reads no file system/);
  assert.ok(qml.results.some((x: any) => x.id.endsWith('/ok-qml')) && qml.results.some((x: any) => x.kind === 'colors'));
  // a receiver that declares only 0.1 isn't asked about 0.2's rules
  const old = altered("if (o.spec) o.spec = ['0.1']", 'load/');
  assert.equal(old.status, 0);
  assert.equal(reasons(old)['ok-0.2'], 'a rule of spec 0.2; this harness declares 0.1');
  assert.ok(old.results.some((x: any) => x.id.endsWith('/hash-mismatch')) && !('hash-mismatch' in reasons(old)));
});

test('each refusal case fails a receiver that lacks just the check it names', () => {
  // accept whatever only this check refused: a case with another fault as well would still be refused
  const lacks = (check: RegExp, only: string) => failed(altered(`if (o.outcome === 'refused' && o.detail.every((d) => ${check}.test(d))) o = { id: o.id, outcome: 'accepted', refusals: [] }`, only)).sort();
  assert.deepEqual(lacks(/does not match its hash/, 'asset'), ['asset-changed', 'asset-mismatch']);
  assert.deepEqual(lacks(/bytes, not the/, 'load/asset'), ['asset-size-wrong']);
  assert.deepEqual(lacks(/bytes, over the 16777216-byte/, 'load/asset'), ['asset-too-large']);
  assert.deepEqual(lacks(/add up to/, 'load/asset'), ['assets-total-one-file', 'assets-total-too-large']);
  assert.deepEqual(lacks(/assets, over the limit/, 'load/asset'), ['assets-too-many', 'assets-too-many-one-file']);
  assert.deepEqual(lacks(/must NOT have more than/, 'load/cap-'), ['cap-animations', 'cap-coverage-given', 'cap-effects', 'cap-modifiers', 'cap-variants']);
  assert.deepEqual(lacks(/symbolic link/, 'load/asset'), ['asset-linked']);
  assert.deepEqual(lacks(/^compiled pack: (?!\/).*(is not one of|moves|circle|variant)/, 'load/'),
    ['action-animation-missing', 'default-not-a-context', 'fallback-circular', 'fallback-missing', 'overlay-without-variant', 'reduced-missing', 'reduced-moves', 'variant-default-spelled-out', 'variant-extra', 'variant-missing', 'variant-order-mixed']);
});

test('what a lenient reader makes of the malformed documents is a good pack, so only the check itself refuses them', () => {
  const read = (id: string) => fs.readFileSync(path.join(SUITE, 'load', id, 'compiled.json'));
  const lenient = JSON.parse(read('not-utf8').toString('utf8'));
  assert.equal(lenient.pack.name, 'x\ufffd');
  assert.deepEqual(verifyCompiled(lenient), []);
  assert.deepEqual(verifyCompiled(JSON.parse(read('duplicate-name').toString('utf8'))), []);
  assert.deepEqual(verifyCompiled(JSON.parse(read('byte-order-mark').subarray(3).toString('utf8'))), []);
  // a pattern whose `$` lets a final line feed through finds nothing wrong with these
  for (const id of ['newline-pack-id', 'newline-token-path', 'newline-context-name', 'newline-asset-path']) { const d = JSON.parse(read(id).toString('utf8')); assert.equal(packHash(d), d.hash, id); assert.match(JSON.stringify(d), /\\n"/); }
});

test('the runner fails a harness that answers beside the question', () => {
  // an answer that carries no refusal, or both
  assert.deepEqual(failed(altered('if (o.refused) o.refused = false', 'jcs/lone-')), ['lone-high-surrogate', 'lone-low-surrogate', 'lone-surrogate-name']);
  assert.deepEqual(failed(altered("if (o.outcome === 'accepted') o.refusals = ['schema']", 'load/ok-minimal')), ['ok-minimal']);
  assert.deepEqual(failed(altered("if (o.outcome === 'accepted') o.outcome = 'applied'", 'load/ok-minimal')), ['ok-minimal']);
  assert.deepEqual(failed(altered("if (o.refusals) o.refusals = ['trust']", 'load/not-json')), ['not-json']);
  // more rules than the expected one are fine: a receiver may report every problem
  assert.equal(altered("if (o.refusals?.length) o.refusals = ['integrity', 'schema']", 'load/not-json').status, 0);
  // the harness never sees which case it has, nor what is expected
  const seen = altered("if (q?.compiled) { const d = q.compiled.replace(/compiled\\.json$/, ''); if (/ok|minimal|load/.test(d.split('/').at(-2)) || fs.existsSync(d + 'expect.json')) o = { id: o.id, error: 'told ' + d } }", 'load/ok-');
  assert.equal(seen.status, 0, JSON.stringify(seen.results));
});

test('a crash, a hang or nonsense fails that case, and the run goes on', () => {
  const once = (what: string) => altered(`if (q?.op === 'load' && !fs.existsSync(marker)) { fs.writeFileSync(marker, ''); ${what} }`, 'load/ok-', ['--timeout', '3']);
  for (const [what, said] of [['process.exit(3)', /the harness stopped \(exit code 3\)/], ['return true', /no answer within 3 seconds/], ["o = 'oops\\n'", /not JSON: oops/], ['o.id = 99', /answered request 99, not/]] as [string, RegExp][]) {
    const r = once(what);
    assert.equal(r.status, 1, what);
    assert.equal(r.total, OK);
    assert.equal(failed(r).length, 1, `${what}: only the case it happened in`);
    assert.match(r.results.find((x: any) => !x.ok).detail, said);
  }
  // one that never starts again fails every case left, and the run still ends with a result
  const dead = altered("if (q?.op === 'load') { fs.writeFileSync(marker, ''); process.exit(1) } if (fs.existsSync(marker)) process.exit(1)", 'load/ok-');
  assert.deepEqual([dead.status, failed(dead).length], [1, OK]);
  assert.match(dead.results[1].detail, /could not be started again/);
});

test('the runner refuses to test nothing, or something else than was asked for', () => {
  const run = (...args: string[]) => { const r = spawnSync(process.execPath, [RUNNER, ...args], { encoding: 'utf8' }); return [r.status, r.stdout, r.stderr] as const; };
  for (const args of [['--harness', ''], ['--harness', ' '], ['--harness'], ['--harness', '--json'], ['--receiver', 'Web'], ['--timeout', 'x'], ['--only', 'no such case'], ['--harnes', 'x'], ['x']]) {
    const [status, out, err] = run(...args);
    assert.deepEqual([status, out], [2, ''], args.join(' '));
    assert.match(err, /^conformance: /);
  }
  for (const [change, said] of [["if (o.receiver) o.receiver = 'Web'", /it says it is "Web"/], ['if (o.receiver) delete o.receiver', /it says it is undefined/], ['if (o.protocol) o.protocol = 2', /speaks protocol 2/], ["if (o.spec) o.spec = []", /declares spec \[\]/], ["if (o.spec) o.spec = ['0.2']", /declares spec/], ['process.exit(1)', /no `hello`: the harness stopped/]] as [string, RegExp][]) {
    const r = altered(change, 'load/ok-');
    assert.equal(r.status, 2, change);
    assert.match(r.stderr, said);
  }
  const other = altered("if (o.receiver) o.receiver = 'web'", 'load/ok-', ['--receiver', 'qml']);
  assert.deepEqual([other.status, /it says it is web, not qml/.test(other.stderr)], [2, true]);
});

test('the colour cases catch a reader that builds the key from the member order, and one that draws `hex`', () => {
  const byMember = altered("if (q?.op === 'colors') { const d = parse(fs.readFileSync(q.compiled, 'utf8')); const key = Object.entries(d.modifiers).filter(([m, x]) => x.contexts.includes(q.contexts[m]) && q.contexts[m] !== x.default).map(([m]) => m + '=' + q.contexts[m]).join(',') || 'default'; if (!d.variants[key]) o.colors = { 'color.background': '#000000' } }", 'colors/');
  assert.deepEqual(failed(byMember), ['modifier-order#4', 'modifier-order#5']);
  const byHex = altered("if (q?.op === 'colors') { const v = parse(fs.readFileSync(q.compiled, 'utf8')).variants.default; for (const t of q.tokens) if (v[t].value.hex) o.colors[t] = v[t].value.hex }", 'colors/components');
  assert.deepEqual(failed(byHex), ['components-decide#1']);
  // one step of a channel is another way to round, two are another colour; and the form is fixed
  const step = (n: number) => altered(`if (o.colors) for (const t in o.colors) { const v = parseInt(o.colors[t].slice(5), 16); o.colors[t] = o.colors[t].slice(0, 5) + (v < 128 ? v + ${n} : v - ${n}).toString(16).padStart(2, '0') }`, 'colors/components');
  assert.deepEqual([failed(step(1)), failed(step(2))], [[], ['components-decide#1']]);
  assert.deepEqual(failed(altered('if (o.colors) for (const t in o.colors) o.colors[t] = o.colors[t].toUpperCase()', 'colors/components')), ['components-decide#1']);
});

test('a receiver that refuses more than R2 lists fails the packs that must be accepted', () => {
  // braces kept in an action's reference, a missing sound or modifier refused, a fallback that moves refused, a cap one too low
  const strict = altered("if (q?.op === 'load') { const d = parse(fs.readFileSync(q.compiled, 'utf8')), refs = (d.actions ?? []).flatMap((a) => a.steps); const n = (x) => Object.keys(x ?? {}).length; if (refs.some((s) => s['play-animation'] && !d.animations[s['play-animation'].animation] || s['play-sound'] && !d.sounds?.[s['play-sound'].event] || s['play-music'] && !d.slots?.[s['play-music'].slot]) || (d.preferences ?? []).some((p) => p.controls.modifier && !d.modifiers[p.controls.modifier]) || n(d.modifiers) >= 64 || n(d.variants) >= 64 || n(d.animations) >= 1024 || n(d.effects) >= 1024) o = { id: o.id, outcome: 'refused', refusals: ['schema'] } }", 'load/ok-');
  assert.deepEqual(failed(strict).sort(), ['ok-action-animation', 'ok-action-animation-root', 'ok-action-music-missing', 'ok-action-sound-missing', 'ok-cap-animations', 'ok-cap-effects', 'ok-cap-modifiers', 'ok-cap-variants', 'ok-full', 'ok-preference-without-modifier']);
});

test('strict JSON refuses duplicate names (escaped or not), lone surrogates and deep nesting; accepts ordinary JSON', () => {
  assert.ok(strictJson('{"a":1,"b":{"a":2},"c":[{"a":3}]}').ok);
  assert.ok(strictJson('{"s":"a \\"quoted\\" {brace}","t":"x"}').ok);
  for (const bad of ['{"a":1,"a":2}', '{"a":1,"\\u0061":2}', '{"x":{"k":1,"k":1}}', '["\\ud800"]', '[' .repeat(40) + ']'.repeat(40)]) assert.equal(strictJson(bad).ok, false, bad);
});
