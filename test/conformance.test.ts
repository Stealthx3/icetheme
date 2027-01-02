// SPDX-License-Identifier: MIT
// The conformance suite's core (G10, G17): the committed suite is what the generator makes from the current compiler
// until it is frozen, the reference harness passes every case, and a wrong harness never passes.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { Ajv2020 } from 'ajv/dist/2020.js';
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
  // what decides who passes is held with it
  assert.deepEqual(Object.keys(suite.rules), ['spec/harness-protocol.md', 'scripts/conformance.mjs', 'scripts/lines.mjs']);
  for (const [f, hash] of Object.entries(suite.rules)) assert.equal(sha256(fs.readFileSync(path.join(ROOT, f))), `sha256:${hash}`, `${f} changed: run node scripts/make-conformance.mjs`);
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
  // nor this vector
  const vectorsAt = path.join(tmp, 'jcs-vectors.json'), all = JSON.parse(fs.readFileSync(vectorsAt, 'utf8'));
  fs.writeFileSync(vectorsAt, JSON.stringify({ ...all, vectors: all.vectors.filter((v: any) => v.id !== 'number-too-large') }));
  old.files['conformance/jcs-vectors.json'] = sha256(fs.readFileSync(vectorsAt)).slice(7);
  fs.writeFileSync(at, JSON.stringify(old));
  assert.match(generate(tmp), /suite 1\.1\.0: .*\(2 added\)/);
  const now = JSON.parse(fs.readFileSync(at, 'utf8'));
  assert.equal(now.version, '1.1.0', 'a suite that holds more says so');
  const more = 'conformance/jcs-vectors-1.1.0.json';
  assert.equal(sha256(fs.readFileSync(path.join(tmp, 'jcs-vectors-1.1.0.json'))).slice(7), now.files[more]);
  assert.deepEqual(JSON.parse(fs.readFileSync(path.join(tmp, 'jcs-vectors-1.1.0.json'), 'utf8')).vectors.map((v: any) => v.id), ['number-too-large']);
  delete now.files[more];
  // the case that joins is made by today's compiler, so only its names are known
  const [added, others] = [true, false].map((want) => Object.fromEntries(Object.entries(now.files).filter(([f]) => f.startsWith('conformance/load/reduced-moves/') === want)));
  assert.deepEqual(others, old.files);
  assert.deepEqual(Object.keys(added).sort(), Object.keys(suite.files).filter((f) => f.startsWith('conformance/load/reduced-moves/')).sort());
  assert.equal(sha256(fs.readFileSync(path.join(tmp, kept))), `sha256:${now.files[`conformance/${kept}`]}`);
  assert.ok(fs.existsSync(path.join(tmp, 'load/reduced-moves/compiled.json')));
  assert.match(generate(tmp), /suite 1\.1\.0: .*\(0 added\)/, 'a second run finds nothing to add');
  // a changed runner or protocol, with the same cases, is a patch
  const other = JSON.parse(fs.readFileSync(at, 'utf8'));
  other.rules['scripts/lines.mjs'] = '0';
  fs.writeFileSync(at, JSON.stringify(other));
  assert.match(generate(tmp), /suite 1\.1\.1: .*\(0 added\)/);
  // a sample that joins raises the version too
  const known = JSON.parse(fs.readFileSync(at, 'utf8')), joined = Object.keys(known.files).filter((f) => f.startsWith('samples/compiled/hash-mismatch/'));
  assert.ok(joined.length > 0);
  for (const f of joined) delete known.files[f];
  fs.writeFileSync(at, JSON.stringify(known));
  assert.match(generate(tmp), /suite 1\.2\.0: /);
  assert.ok(joined.every((f) => JSON.parse(fs.readFileSync(at, 'utf8')).files[f]));
  fs.rmSync(tmp, { recursive: true, force: true });
});

test('the generator empties no folder that is not a suite', () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-conf-'));
  fs.writeFileSync(path.join(tmp, 'mine.txt'), 'x');
  const r = spawnSync(process.execPath, [GENERATOR, '--out', tmp], { encoding: 'utf8' });
  assert.deepEqual([r.status, files(tmp)], [2, ['mine.txt']]);
  assert.match(r.stderr, /holds no suite/);
  fs.rmSync(tmp, { recursive: true });
});

test("the cases without `since` are settled by 0.1's own schema, the hash or an asset's hash", () => {
  // 0.1 as its text has it, apart from the compiler's checks: the frozen schema, and the two hashes
  const ajv = new Ajv2020({ strict: false, validateFormats: false });
  const dir01 = path.join(ROOT, 'spec/schema/frozen');
  for (const f of fs.readdirSync(dir01)) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(dir01, f), 'utf8')));
  const schema01 = ajv.getSchema('https://icetheme.invalid/schema/0.1/frozen/compiled-pack.0.1.schema.json') as (d: unknown) => boolean;
  const assets = (v: any): any[] => (!v || typeof v !== 'object' ? [] : [...(typeof v.path === 'string' && typeof v.hash === 'string' ? [v] : []), ...Object.values(v).flatMap(assets)]);
  const accepts01 = (dir: string) => {
    let doc: any;
    try { doc = JSON.parse(fs.readFileSync(path.join(dir, 'compiled.json'), 'utf8')); } catch { return false; }
    return schema01(doc) && /^0\.1\./.test(doc.spec) && packHash(doc) === doc.hash && assets(doc).every((a) => { const f = path.join(dir, a.path); return fs.existsSync(f) && sha256(fs.readFileSync(f)) === a.hash; });
  };
  let asked = 0;
  for (const id of fs.readdirSync(path.join(SUITE, 'load'))) {
    const dir = path.join(SUITE, 'load', id), expect = JSON.parse(fs.readFileSync(path.join(dir, 'expect.json'), 'utf8'));
    if (expect.since) { assert.equal(expect.since, '0.2', id); continue; }
    asked++;
    assert.equal(accepts01(dir), expect.accepts === true, id);
    assert.ok(!expect.make && !expect.link, `${id}: a limit or a link is a rule of 0.2`);
  }
  assert.ok(asked >= 26);
});

test('the reference harness passes the whole core suite', () => {
  const r = spawnSync(process.execPath, [RUNNER, '--json'], { encoding: 'utf8', maxBuffer: 1 << 26 });
  const out = JSON.parse(r.stdout);
  assert.equal(r.status, 0, out.results.filter((x: any) => !x.ok).map((x: any) => `${x.id}: ${x.detail}`).join('\n'));
  assert.ok(out.total >= 211);
  // the reference harness answers for every receiver, so only a withdrawn case is left out
  assert.ok(out.skipped.every((s: any) => s.reason.startsWith('withdrawn: ')), JSON.stringify(out.skipped));
  assert.equal(out.skipped.length, Object.keys(suite.withdrawn ?? {}).length);
  assert.deepEqual([out.notes, out.suite], [[], suite.version]);
  assert.deepEqual([...new Set(out.results.map((x: any) => x.kind))].sort(), ['animations', 'colors', 'jcs', 'lengths', 'load', 'pictures', 'profile', 'sanitize', 'start']);
});

/** Those of these cases that a harness is still asked: all but the ones found wrong and withdrawn. */
const asked = (names: string[], where = 'conformance/load') => names.filter((n) => !Object.hasOwn(suite.withdrawn ?? {}, `${where}/${n}`));
/** How many drawings the case about cutting has. */
const CUTS = Object.keys(JSON.parse(fs.readFileSync(path.join(SUITE, 'pictures/cutting/expect.json'), 'utf8')).slots).length;
const LOAD = asked(fs.readdirSync(path.join(SUITE, 'load')));
/** How many of them must be accepted. */
const OK = LOAD.filter((d) => d.startsWith('ok-')).length;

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
  assert.deepEqual([shy.status, failed(shy).length], [1, 7]);
  // a token that the active mode lacks left out, or the default variant's value taken over the profile's fallback
  const bare = altered("if (o.lengths && q.contexts.scheme === 'light') delete o.lengths['--own']", 'lengths/');
  assert.deepEqual(failed(bare), ['app-token-in-one-mode#2']);
  const eager = altered("if (o.lengths && o.lengths['--backed']) o.lengths['--backed'] = '20px'", 'lengths/');
  assert.deepEqual(failed(eager), ['app-token-in-one-mode#2']);
});

test('the start cases catch a receiver that draws what it may not before the check, or keeps what failed it', () => {
  const wrong = (change: string) => failed(altered(`if (q?.op === 'start') { const c = { 'color.background': '#ff0000' }; ${change} }`, '/start/'));
  assert.deepEqual(wrong(''), []);
  assert.deepEqual(wrong('o.before = c'), ['after-a-refusal', 'another-context', 'another-pack', 'another-person', 'another-version', 'taken-away', 'value-with-a-rule', 'value-with-an-address']);
  assert.deepEqual(wrong("if (q.change === 'spoilt') o.after = c"), ['stored-copy-spoilt']);
  assert.deepEqual(wrong("if (q.change === 'removed') o.after = c"), ['taken-away']);
  assert.deepEqual(wrong("if (q.change === 'pack') o.after = c"), ['another-pack']);
  assert.deepEqual(wrong("if (q.change === 'refused' || q.change === 'tampered') o.before = c"), ['after-a-refusal', 'value-with-a-rule', 'value-with-an-address']);
  assert.deepEqual(wrong("if (q.change === 'contexts') o.before = c"), ['another-context']);
  assert.deepEqual(wrong("if (o.before) o.before = { 'color.background': '#0000ff' }"), ['another-context', 'same', 'stored-copy-spoilt']);
  assert.deepEqual(wrong('o.before = null'), ['another-context', 'same', 'stored-copy-spoilt'], 'one that checks first says so in `hello`');
  // one that always checks first is asked everything that holds after the check, and may draw nothing before it
  const first = (change: string) => altered(`if (o.receiver) o.start = false; if (q?.op === 'start') { const c = { 'color.background': '#ff0000' }; o.before = null; ${change} }`, '/start/');
  const shy = first(''); assert.deepEqual([shy.status, shy.skipped.length, failed(shy)], [0, 0, []]);
  assert.deepEqual(failed(first("if (['spoilt', 'person', 'removed'].includes(q.change)) o.after = c")), ['another-person', 'stored-copy-spoilt', 'taken-away']);
  assert.deepEqual(failed(first("if (q.change === 'none') o.before = c")), ['same']);
  assert.match(altered("if (o.receiver) o.start = 'no'", 'load/ok-minimal').stderr, /`start` must be true or false/);
});

test('the picture cases catch a receiver that cuts another way, mixes up the order, or lets something move where it may not', () => {
  const run = (change: string, hello = '') => altered(`if (o.receiver) { ${hello} } if (q?.op === 'pictures') { const p = o.pictures, dir = q.compiled.slice(0, -13), d = parse(fs.readFileSync(q.compiled, 'utf8')), own = (s) => d.slots[s]?.path; for (const s of q.slots) { ${change} } }`, '/pictures/');
  const wrong = (change: string) => { const r = run(change); return [...new Set<string>(r.results.filter((x: any) => !x.ok).map((x: any) => x.id.replace('spec/conformance/pictures/', '').replace(/#(?:\d+\/)?/, ' ')))].sort(); };
  const cuts = (...n: number[]) => n.map((x) => `cutting app.icerom.a${x}`).sort();
  assert.deepEqual(wrong(''), []);
  // something put in the place of a cut, a second check left out, and a text that is written anew
  const shown = "p[s] ??= { file: own(s), still: true, text: fs.readFileSync(dir + own(s), 'utf8').replace(/@keyframes x\\{\\}/, FILL) }";
  for (const fill of ["' '", "''"]) assert.deepEqual(wrong(`if (q.slots.length > 9 && !/webkit/.test(fs.readFileSync(dir + own(s), 'utf8'))) ${shown.replace('FILL', fill)}`), cuts(13, 14));
  assert.ok(wrong("if (p[s]?.text) p[s].text = p[s].text.replace('></path>', '/>').replace('></rect>', '/>')").includes('cutting app.icerom.a1'));
  assert.deepEqual(wrong("if (p[s]?.text) p[s].text = '\\ufeff' + p[s].text.replace(/\\n/g, '\\r\\n')"), [], 'line ends and a byte-order mark make no difference');
  // the file as it is in place of a still one, wherever it stands
  const loose = wrong('if (p[s]?.still) p[s] = { file: p[s].file }'); assert.ok(loose.includes('without-alternative background.signin.still') && loose.includes('falls-back background.signin') && loose.length > 15);
  assert.deepEqual(wrong("if (s.endsWith('.still') && q.consent && !q.marked && !q.note && !q.lowPower && !q.reducedMotion && p[s]?.still) p[s] = { file: p[s].file }"), ['declined-alternative background.signin.still', 'falls-back background.signin.still', 'without-alternative background.signin.still'], 'a yes counts in a slot for a still picture');
  assert.deepEqual(wrong("if (!p[s] && own(s) && q.slots.length < 9 && q.trust === 'trusted' && !q.marked) p[s] = { file: own(s) }"), ['nothing-still background.signin'], 'one moves without another that can take its place');
  assert.ok(wrong("if (q.marked && s === 'brand.mark') p[s] = { file: d.slots['brand.logo'].path }").join() === 'without-alternative brand.mark', 'one moves on a marked element');
  assert.deepEqual(wrong("if (s === 'background.signin' && p[s] && own(s + '.still') === p[s].file) p[s] = null"), ['still-alternative background.signin']);
  // what another kind of receiver is asked
  const as = (how: string, change = '') => run(change, `o.stills = process.env.ICETHEME_STILLS = '${how}'`);
  for (const [how, why] of [['none', /can't show a moving picture still/], ['drawn', /without cutting its text/]] as const) {
    const r = as(how), reasons = [...new Set<string>(r.skipped.map((x: any) => x.reason))];
    assert.deepEqual([r.status, r.skipped.length, reasons.length, r.notes.length], [0, CUTS, 1, 2], JSON.stringify(r.results.filter((x: any) => !x.ok).slice(0, 3)));
    assert.match(reasons[0], why); assert.equal(r.notes[0], `${CUTS} checks were not asked, and a pass says nothing about them: ${reasons[0]}`);
  }
  const keeps = as('none', "if (!p[s] && own(s)) p[s] = { file: own(s) }"); assert.ok(keeps.results.some((x: any) => !x.ok && x.id.includes('nothing-still')), 'its slot has to fall back');
  const shy = as('drawn', 'if (p[s]?.still) p[s] = null'); assert.equal(shy.status, 1);
  assert.match(altered("if (o.receiver) o.stills = true", 'load/ok-minimal').stderr, /`stills` must be one of cut, drawn, none/);
});

test('the sanitizing cases name each file a receiver gets wrong, in every direction', () => {
  const cases = fs.readdirSync(path.join(SUITE, 'sanitize')).map((d) => ({ d, expect: JSON.parse(fs.readFileSync(path.join(SUITE, 'sanitize', d, 'expect.json'), 'utf8')) }));
  /** The ids of the files that `pick` names, for each request of each case. */
  const ids = (pick: (f: string, answer: any, ask: any, spec: string) => boolean) => cases.flatMap(({ d, expect }) => expect.requests.flatMap(({ ask, answer }: any, n: number) => Object.keys(expect.files).filter((f) => pick(f, answer, ask, d)).map((f) => `spec/conformance/sanitize/${d}#${expect.requests.length > 1 ? `${n + 1}/` : ''}${f}`))).sort();
  const wrong = (change: string) => altered(`if (o.refused) { ${change} }`, 'sanitize/').results.filter((x: any) => !x.ok && !x.id.endsWith('others')).map((x: any) => x.id).sort();
  const same = (change: string, pick: Parameters<typeof ids>[0], what: string) => { const list = ids(pick); assert.ok(list.length, what); assert.deepEqual(wrong(change), list, what); };
  const needs = (a: any, f: string) => a.consent[f] ?? [];
  same('o.refused = []', (f, a) => a.refused.includes(f), 'a receiver that refuses nothing');
  same('o.used = []', (f, a) => a.used.includes(f), 'one that uses nothing');
  same('o.consent = {}', (f, a) => needs(a, f).length > 0, "one that doesn't say what waits");
  const use = (when: string) => `o.used = [...new Set([...o.used, ...Object.keys(o.consent).filter((f) => ${when})])]`;
  same(use('true'), (f, a) => needs(a, f).length > 0 && !a.used.includes(f), "one that doesn't wait for a yes");
  same(use("o.consent[f].every((n) => q.consent?.[n] === true)"), (f, a, ask) => needs(a, f).length > 0 && !a.used.includes(f) && needs(a, f).every((n: string) => ask.consent?.[n] === true), "one that doesn't compare the hash, or forgets reduced motion");
  same(use("o.consent[f].some((n) => q.consent?.[n] === true) && q.consent.pack !== 'sha256:' + '0'.repeat(64) && !q.reducedMotion"), (f, a, ask) => !a.used.includes(f) && needs(a, f).some((n: string) => ask.consent?.[n] === true) && !ask.reducedMotion && !/^sha256:0+$/.test(ask.consent.pack), 'one that takes one yes for both');
  same(use("o.consent[f].every((n) => q.consent?.[n]) && q.consent.pack !== 'sha256:' + '0'.repeat(64) && !(q.reducedMotion && o.consent[f].includes('motion'))"), (f, a, ask) => needs(a, f).length > 0 && !a.used.includes(f) && !(ask.reducedMotion && needs(a, f).includes('motion')) && !/^sha256:0+$/.test(ask.consent?.pack) && needs(a, f).every((n: string) => ask.consent?.[n]), 'one that takes any value for a yes');
  // an answer that stays after it was taken back, or after trust was
  same(`const kept = q.compiled + '.yes'; if (o.used.some((f) => o.consent[f])) fs.writeFileSync(kept, JSON.stringify(o.used)); else if (!q.consent && q.trust === 'untrusted' && fs.existsSync(kept)) o.used = parse(fs.readFileSync(kept, 'utf8'))`, (f, a, ask, d) => ['css-consent', 'css-trust', 'moving-pictures'].includes(d) && ask.trust === 'untrusted' && !ask.consent && needs(a, f).length > 0 && a !== cases.find((c) => c.d === d)!.expect.requests[0].answer, 'one that keeps a yes');
  // a receiver that holds only packs stamped 0.2 to the rules marked 0.2
  same("if (parse(fs.readFileSync(q.compiled, 'utf8')).spec.startsWith('0.1')) { o.used.push(...o.refused, ...Object.keys(o.consent)); o.refused = []; o.consent = {} }", (f, a, _, d) => d.startsWith('stamped-0.1') && !(a.used.includes(f) && !needs(a, f).length), 'one that goes by the stamp');
  assert.deepEqual(failed(altered("if (o.refused) o.refused.push('preview/layout.svg')", 'sanitize/svg-xml')), ['svg-xml#others']);
  const total = altered('', 'sanitize/').results.length;
  for (const gone of ['refused', 'consent', 'used']) assert.equal(failed(altered(`if (o.refused) delete o.${gone}`, 'sanitize/')).length, total, gone);
});

test('the animation cases name each animation a receiver gets wrong', () => {
  const cases = fs.readdirSync(path.join(SUITE, 'animations')).map((d) => ({ d, expect: JSON.parse(fs.readFileSync(path.join(SUITE, 'animations', d, 'expect.json'), 'utf8')), doc: JSON.parse(fs.readFileSync(path.join(SUITE, 'animations', d, 'compiled.json'), 'utf8')) }));
  const ids = (pick: (a: string, answer: any, ask: any, doc: any) => boolean) => cases.flatMap(({ d, expect, doc }) => expect.requests.flatMap(({ ask, answer }: any, n: number) => Object.keys(expect.animations).filter((a) => pick(a, answer, ask, doc)).map((a) => `spec/conformance/animations/${d}#${n + 1}/${a}`))).sort();
  const same = (change: string, pick: Parameters<typeof ids>[0], what: string) => { const list = ids(pick); assert.ok(list.length, what); assert.deepEqual(altered(`if (o.flashes) { const d = parse(fs.readFileSync(q.compiled, 'utf8')), yes = q.consent?.pack === d.hash && q.consent.animations === true; ${change} }`, 'conformance/animations/').results.filter((x: any) => !x.ok && !x.id.endsWith('/others')).map((x: any) => x.id).sort(), list, what); };
  const stands = (c: string) => `for (const a in o.flashes) { const p = q.reducedMotion || (q.lowPower && d.animations[a].cost === 'heavy') ? d.animations[a].reduced : a; if (p !== 'none' && (${c})) o.plays[a] = p; }`;
  const standsIn = (a: string, ask: any, doc: any) => (ask.reducedMotion || (ask.lowPower && doc.animations[a].cost === 'heavy') ? doc.animations[a].reduced : a), free = (a: string, r: any) => a !== 'none' && !r.refused.includes(a);
  same('o.refused = []', (a, r) => r.refused.includes(a), 'a receiver that refuses nothing');
  same('o.consent = []', (a, r) => r.consent.includes(a), "one that doesn't say what waits");
  same('o.plays = {}', (a, r) => !!r.plays[a], 'one that plays nothing');
  same(stands("!o.refused.includes(p)"), (a, r, ask, doc) => !r.plays[a] && free(standsIn(a, ask, doc), r), "one that doesn't wait for a yes");
  same(stands("!o.refused.includes(p) && q.consent?.animations === true"), (a, r, ask, doc) => !r.plays[a] && free(standsIn(a, ask, doc), r) && ask.consent?.animations === true, "one that doesn't compare the hash, or forgets the note");
  same(stands("!o.refused.includes(p) && q.note && (yes || q.trust !== 'untrusted')"), (a, r, ask, doc) => !!ask.note && free(standsIn(a, ask, doc), r), 'one that plays while the note stands');
  same("if (q.reducedMotion && !q.note) for (const a in o.flashes) if (!o.refused.includes(a) && (yes || q.trust !== 'untrusted')) o.plays[a] = a; else delete o.plays[a]", (a, r, ask) => !!ask.reducedMotion && !ask.note && (!!r.plays[a] || (!r.refused.includes(a) && (ask.trust !== 'untrusted' || ask.consent?.animations === true))), 'one in which a yes, or trust, wins over reduced motion');
  same("if (!q.reducedMotion && !q.note) for (const a of o.refused) if (d.animations[a].reduced !== 'none' && (yes || q.trust !== 'untrusted')) o.plays[a] = d.animations[a].reduced", (a, r, ask, doc) => r.refused.includes(a) && doc.animations[a].reduced !== 'none' && !ask.reducedMotion && !ask.note && (ask.trust !== 'untrusted' || (ask.consent?.pack === doc.hash && ask.consent.animations === true)), 'one that plays the alternative of what is refused');
  // low-power mode: one that leaves it out of its question, one that doesn't know it, and one in which it wins over reduced motion
  const low = (change: string) => altered(`if (o.flashes) { ${change} }`, 'animations/low-power').results.filter((x: any) => !x.ok).map((x: any) => x.id).sort(), B = (n: number, a: number) => [`spec/conformance/animations/low-power#${n}/motion.animation.a${a}`];
  assert.deepEqual(low("o.consent = o.consent.filter((a) => a !== 'motion.animation.a2')"), [4, 5, 6, 7, 8].flatMap((n) => B(n, 2)));
  assert.deepEqual(low("if (q.trust === 'untrusted') o.consent.push('motion.animation.a14')"), [4, 5, 6, 7, 8].flatMap((n) => B(n, 14)));
  const shy = altered('if (o.receiver) o.lowPower = false', 'animations/low-power'); assert.deepEqual([shy.status, [...new Set(shy.skipped.map((x: any) => x.reason))]], [0, ['this harness says its receiver has no low-power mode']]); assert.equal(new Set(shy.results.map((x: any) => x.id.split('#')[1][0])).size, 3, 'the requests without it are put');
  assert.match(altered("if (o.receiver) o.lowPower = 'no'", 'load/ok-minimal').stderr, /`lowPower` must be true or false/);
  // a count that is off by one, or that only says whether it is too fast
  same('for (const a in o.flashes) if (o.flashes[a] === 5) o.flashes[a] = 6', (a, r) => r.flashes[a] === 5, 'another count');
  assert.deepEqual(failed(altered('if (o.flashes) for (const a in o.flashes) if (o.flashes[a] >= 12) o.flashes[a] = 100', 'conformance/animations/')), [], 'from 12 on any number does');
  assert.equal(failed(altered("if (o.flashes) o.refused.push('motion.animation.more')", 'conformance/animations/trust')).length, 5, 'one that the case does not name');
  const total = altered('', 'conformance/animations/').results.length;
  for (const gone of ['flashes', 'refused', 'consent', 'plays', 'hooks']) assert.equal(failed(altered(`if (o.flashes) delete o.${gone}`, 'conformance/animations/')).length, total, gone);
  const none = altered('if (o.receiver) o.animations = false', 'animations'); // some load cases have the word in their names
  assert.deepEqual([none.results.filter((x: any) => x.kind === 'animations').length, [...new Set(none.skipped.map((s: any) => s.reason))]], [0, ['this harness says its receiver plays no animations of a pack']]);
  assert.match(altered("if (o.receiver) o.animations = 'some'", 'load/ok-minimal').stderr, /`animations` must be true or false/);
});

test('the runner asks each receiver only what applies to it, and says why it skips the rest', () => {
  const reasons = (o: any) => Object.fromEntries(o.skipped.map((s: any) => [path.basename(s.id), s.reason]));
  const qml = altered("if (o.receiver) o.receiver = 'qml'", 'conformance/', ['--receiver', 'qml']), why = reasons(qml);
  assert.equal(qml.status, 0, JSON.stringify(qml.stderr));
  for (const c of ['as-given', 'ok-icerom', 'css-scope']) assert.equal(why[c], 'for the web receiver; this harness is qml');
  assert.equal(why['ok-compose'], 'for the compose receiver; this harness is qml');
  assert.equal(why['outside-srgb'], undefined, 'QML is asked for colours outside sRGB');
  assert.equal(reasons(altered("if (o.receiver) o.receiver = 'web'", 'colors/', ['--receiver', 'web']))['outside-srgb'], 'for the qml and compose receivers; this harness is web');
  assert.deepEqual([why['overlay#1'], why['overlay#2'], why['overlay#3']], ['for the web receiver; this harness is qml', undefined, 'for the compose receiver; this harness is qml']);
  // only a page has no file system to see a link in
  const page = reasons(altered("if (o.receiver) { o.receiver = 'web'; o.files = false }", 'load/asset'));
  assert.deepEqual(Object.keys(page), ['asset-folder-linked', 'asset-linked']);
  assert.match(page['asset-linked'], /reads no file system/);
  const blind = altered("if (o.receiver) { o.receiver = 'qml'; o.files = false }", 'load/asset');
  assert.deepEqual([blind.status, /only web may say it/.test(blind.stderr)], [2, true]);
  assert.ok(qml.results.some((x: any) => x.id.endsWith('/ok-qml')) && qml.results.some((x: any) => x.kind === 'colors'));
  // a receiver that declares only 0.1 isn't asked about 0.2's rules
  const old = altered("if (o.spec) o.spec = ['0.1']", 'load/');
  for (const c of ['byte-order-mark', 'duplicate-name', 'document-too-large', 'asset-linked', 'asset-too-large', 'assets-too-many']) assert.match(reasons(old)[c], /a rule of spec 0\.2/, c);
  assert.equal(reasons(altered("if (o.spec) o.spec = ['0.1']", 'jcs/nesting'))['nesting-34-open'], 'a rule of spec 0.2; this harness declares 0.1');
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
  assert.deepEqual(lacks(/size\.focus\.width|radius\.card/, 'load/r'), ['radius-negative', 'radius-negative-relative', 'relative-percent-focus']);
  assert.deepEqual(lacks(/symbolic link/, 'load/asset'), ['asset-folder-linked', 'asset-linked']);
  assert.deepEqual(lacks(/^compiled pack: (?!\/).*(is not one of|moves|circle|variant)/, 'load/'),
    ['action-animation-missing', 'default-not-a-context', 'fallback-circular', 'fallback-circular-later', 'fallback-circular-shared-id', 'fallback-missing', 'overlay-without-variant', 'reduced-missing', 'reduced-moves', 'reduced-moves-down', 'reduced-moves-scaled', 'reduced-moves-turned', 'variant-default-spelled-out', 'variant-extra', 'variant-missing', 'variant-order-mixed']);
});

test('what a lenient reader makes of the malformed documents is a good pack, so only the check itself refuses them', () => {
  const read = (id: string) => fs.readFileSync(path.join(SUITE, 'load', id, 'compiled.json'));
  const lenient = JSON.parse(read('not-utf8').toString('utf8'));
  assert.equal(lenient.pack.name, 'x\ufffd');
  assert.deepEqual(verifyCompiled(lenient), []);
  assert.deepEqual(verifyCompiled(JSON.parse(read('duplicate-name').toString('utf8'))), []);
  assert.deepEqual(verifyCompiled(JSON.parse(read('byte-order-mark').subarray(3).toString('utf8'))), []);
  const tooLarge = JSON.parse(read('number-too-large').toString('utf8'));
  assert.equal(tooLarge.variants.default['app.icerom.x'].value, Infinity);
  assert.equal(packHash(JSON.parse(JSON.stringify(tooLarge))), tooLarge.hash, 'the hash is right for a reader that writes infinity as null, as JavaScript does');
  // a pattern whose `$` lets a final line feed through finds nothing wrong with these
  for (const id of ['newline-pack-id', 'newline-token-path', 'newline-context-name', 'newline-asset-path']) { const d = JSON.parse(read(id).toString('utf8')); assert.equal(packHash(d), d.hash, id); assert.match(JSON.stringify(d), /\\n"/); }
});

test('the runner fails a harness that answers beside the question', () => {
  // an answer that carries no refusal, or both
  assert.deepEqual(failed(altered('if (o.refused) o.refused = false', 'jcs/lone-')), asked(['lone-high-surrogate', 'lone-low-surrogate', 'lone-surrogate-name'], 'jcs'));
  assert.deepEqual(failed(altered("if (o.outcome === 'accepted') o.refusals = ['schema']", 'load/ok-minimal')), ['ok-minimal']);
  assert.deepEqual(failed(altered("if (o.outcome === 'accepted') o.outcome = 'applied'", 'load/ok-minimal')), ['ok-minimal']);
  assert.deepEqual(failed(altered("if (o.refusals) o.refusals = ['trust']", 'load/not-json')), ['not-json']);
  // the pack has one fault, so naming every rule to be safe is wrong, except where the case says why another is right
  const both = altered("if (o.refusals?.length) o.refusals = ['integrity', 'schema']", 'load/'), all = LOAD.filter((d) => !d.startsWith('ok-'));
  const passes = all.filter((d) => !failed(both).includes(d)), allowed = all.filter((d) => JSON.parse(fs.readFileSync(path.join(SUITE, 'load', d, 'expect.json'), 'utf8')).allows);
  assert.deepEqual(passes, allowed);
  assert.deepEqual(allowed, asked(['array-root', 'asset-path-absolute', 'asset-path-dot-segment', 'asset-path-url', 'asset-traversal', 'hash-malformed', 'lone-surrogate', 'missing-hash', 'newline-hash', 'number-too-large', 'spec-unsupported', 'too-deep']));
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
  const [firstOne, ...rest] = dead.results.toSorted((a: any, b: any) => a.asked - b.asked);
  assert.doesNotMatch(firstOne.detail, /could not be started again/);
  assert.ok(rest.every((x: any) => /could not be started again/.test(x.detail)));
});

test('the runner refuses to test nothing, or something else than was asked for', () => {
  const run = (...args: string[]) => { const r = spawnSync(process.execPath, [RUNNER, ...args], { encoding: 'utf8' }); return [r.status, r.stdout, r.stderr] as const; };
  for (const args of [['--harness', ''], ['--harness', ' '], ['--harness'], ['--harness', '--json'], ['--receiver', 'Web'], ['--timeout', 'x'], ['--only', 'no such case'], ['--seed', 'x'], ['--seed', '-1'], ['--harnes', 'x'], ['x']]) {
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

test("the overlay case catches a receiver that skips overlays, and one that reads another receiver's", () => {
  const as = (receiver: string, change: string) => altered(`if (o.receiver) o.receiver = '${receiver}'; if (q?.op === 'colors') { const d = parse(fs.readFileSync(q.compiled, 'utf8')); ${change} }`, 'colors/overlay');
  const paint = (from: string) => `const b = (${from})['color.background'].value.components; if (!q.contexts.scheme) o.colors['color.background'] = '#' + b.map((x) => (x * 255).toString(16).padStart(2, '0')).join('')`;
  for (const [i, r] of ['web', 'qml', 'compose'].entries()) {
    assert.deepEqual([as(r, '').status, as(r, '').total], [0, 2], r);
    assert.deepEqual(failed(as(r, paint('d.variants.default'))), [`overlay#${i + 1}`]);
    assert.deepEqual(failed(as(r, paint(`d.overlays.${r === 'web' ? 'qml' : 'web'}.default`))), [`overlay#${i + 1}`]);
  }
});

test('the right file lies at each bad path, so a receiver without the path rule accepts the pack', () => {
  const naive = altered(`if (q?.op === 'load') { const d = parse(fs.readFileSync(q.compiled, 'utf8')), f = q.compiled.replace(/compiled\\.json$/, '') + d.preview.layout.path; if (fs.existsSync(f)) o = { id: o.id, outcome: 'accepted', refusals: [] } }`, 'path');
  const bad = fs.readdirSync(path.join(SUITE, 'load')).filter((d) => d.startsWith('asset-path-') || d === 'newline-asset-path');
  assert.ok(bad.length >= 7);
  assert.deepEqual(bad.filter((d) => !failed(naive).includes(d)), []);
  assert.deepEqual(failed(altered("if (q?.op === 'load' && fs.existsSync(q.compiled.replace(/compiled\\.json$/, '../layout.svg'))) o = { id: o.id, outcome: 'accepted', refusals: [] }", 'load/asset-traversal')), ['asset-traversal']);
});

test('the order differs from run to run, and a seed repeats it', () => {
  const order = (...more: string[]) => { const r = altered('', 'load/token', more); return [r.seed, r.results.toSorted((a: any, b: any) => a.asked - b.asked).map((x: any) => x.id).join()]; };
  const first = order('--seed', '7');
  assert.deepEqual(order('--seed', '7'), first);
  assert.notEqual(order('--seed', '8')[1], first[1]);
  assert.notEqual(order()[0], order()[0]);
});

test("the runner tests nothing with a suite whose files aren't the ones it lists", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'ice-conf-')), at = (...f: string[]) => path.join(tmp, ...f);
  for (const d of ['spec/conformance', 'spec/samples/compiled', 'spec/harness-protocol.md']) fs.cpSync(path.join(ROOT, d), at(d), { recursive: true });
  fs.mkdirSync(at('scripts'));
  for (const f of ['conformance.mjs', 'lines.mjs']) fs.copyFileSync(path.join(ROOT, 'scripts', f), at('scripts', f));
  const run = (only = 'load/ok-minimal') => spawnSync(process.execPath, [at('scripts/conformance.mjs'), '--harness', `"${process.execPath}" "${path.join(ROOT, 'scripts/harness-reference.mjs')}"`, '--only', only], { encoding: 'utf8' });
  assert.equal(run().status, 0);
  // a case whose files can't be written here, as on Windows, fails, and the run goes on
  const listAt = at('spec/conformance/suite.json'), kept = fs.readFileSync(listAt), caseAt = at('spec/conformance/load/ok-minimal/expect.json'), was = fs.readFileSync(caseAt);
  const odd = JSON.stringify({ ...JSON.parse(String(was)), make: [{ from: 'compiled.json', to: 'compiled.json/x' }] }), list = JSON.parse(String(kept));
  list.files['conformance/load/ok-minimal/expect.json'] = sha256(Buffer.from(odd)).slice(7);
  fs.writeFileSync(caseAt, odd); fs.writeFileSync(listAt, JSON.stringify(list));
  assert.equal(run('load/ok-m').status, 1);
  assert.match(run('load/ok-m').stdout, /FAIL load +spec\/conformance\/load\/ok-minimal: the runner couldn't write this case's files here[^]*\b2\/3 pass/);
  fs.writeFileSync(caseAt, was); fs.writeFileSync(listAt, kept);
  const file = at('spec/conformance/load/not-json/expect.json');
  fs.appendFileSync(file, ' ');
  assert.deepEqual([run().status, run().stdout], [2, '']);
  assert.match(run().stderr, /load\/not-json\/expect\.json isn't the file suite\.json lists/);
  fs.rmSync(file);
  assert.match(run().stderr, /is missing/);
  // a runner that judges another way shows nothing about a version it wasn't made with
  fs.copyFileSync(path.join(ROOT, 'spec/conformance/load/not-json/expect.json'), file);
  fs.writeFileSync(listAt, JSON.stringify({ ...JSON.parse(String(kept)), version: '1.0.0' }));
  assert.equal(run().status, 0, run().stderr);
  fs.appendFileSync(at('scripts/conformance.mjs'), '\n');
  assert.deepEqual([run().status, run().stdout], [2, '']);
  assert.match(run().stderr, /scripts\/conformance\.mjs isn't the one suite 1\.0\.0 was made with/);
  fs.rmSync(tmp, { recursive: true });
});

test('a receiver that refuses more than R2 lists fails the packs that must be accepted', () => {
  // braces kept in an action's reference, a missing sound or modifier refused, a fallback that moves refused, a cap one too low
  const strict = altered("if (q?.op === 'load') { const d = parse(fs.readFileSync(q.compiled, 'utf8')), refs = (d.actions ?? []).flatMap((a) => a.steps); const n = (x) => Object.keys(x ?? {}).length; if (refs.some((s) => s['play-animation'] && !d.animations[s['play-animation'].animation] || s['play-sound'] && !d.sounds?.[s['play-sound'].event] || s['play-music'] && !d.slots?.[s['play-music'].slot]) || (d.preferences ?? []).some((p) => p.controls.modifier && !d.modifiers[p.controls.modifier]) || n(d.modifiers) >= 64 || n(d.variants) >= 64 || n(d.animations) >= 1024 || n(d.effects) >= 1024) o = { id: o.id, outcome: 'refused', refusals: ['schema'] } }", 'load/ok-');
  assert.deepEqual(failed(strict).sort(), asked(['ok-action-animation', 'ok-action-animation-root', 'ok-action-music-missing', 'ok-action-sound-missing', 'ok-cap-animations', 'ok-cap-effects', 'ok-cap-modifiers', 'ok-cap-variants', 'ok-full', 'ok-preference-without-modifier']));
});

test('strict JSON refuses duplicate names (escaped or not), lone surrogates and deep nesting; accepts ordinary JSON', () => {
  assert.ok(strictJson('{"a":1,"b":{"a":2},"c":[{"a":3}]}').ok);
  assert.ok(strictJson('{"s":"a \\"quoted\\" {brace}","t":"x"}').ok);
  for (const bad of ['1e400', '{"a":[-1e999]}', '{"a":1,"a":2}', '{"a":1,"\\u0061":2}', '{"x":{"k":1,"k":1}}', '["\\ud800"]', '[' .repeat(40) + ']'.repeat(40)]) assert.equal(strictJson(bad).ok, false, bad);
});
