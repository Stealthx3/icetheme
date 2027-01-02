// SPDX-License-Identifier: MIT
// The web receiver against what it is for: packs made to do harm, switches that break off halfway, and answers that come
// late, for another pack, or are taken back. None of it comes from the conformance suite, which sees none of this.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WebReceiver, type Answer, type LoadResult, type Options } from '../receivers/web/src/receiver.ts';
import { entriesOf } from '../receivers/web/src/pack.ts';
import { httpSource } from '../receivers/web/src/source.ts';
import { policy, type Trust } from '../src/spec.ts';
import { compiledBytes } from '../src/compile.ts';
import { sha256 } from '../src/hash.ts';
import { addFile, built, FakePage, iceRom, STYLES, MemorySource, type Built } from './web-page.ts';

const PLAIN = 'extensions/web/pack.css', MOVES = 'extensions/web/moves.css', LOGO = 'assets/brand/logo.svg';
const SPIN = '@keyframes pack-full__turn{to{transform:rotate(360deg)}}.ice-card{animation:pack-full__turn 4s infinite}';
const full = (change?: (doc: any, files: Map<string, Uint8Array>) => void) => built('spec/samples/full', { moves: SPIN }, change);
const yes = (b: Built, more: object = {}): Answer => ({ pack: b.doc.hash, 'style-sheet': true, motion: true, ...more });
function start(trust?: Options['trustOf']) { const page = new FakePage(); return { page, r: new WebReceiver({ page, profile: iceRom(), trustOf: trust, styleSheets: STYLES }) }; }
const refused = (r: LoadResult) => { assert.equal(r.outcome, 'refused', JSON.stringify(r)); return (r as Extract<LoadResult, { outcome: 'refused' }>).refusals[0]; };
const applied = (r: LoadResult) => { assert.equal(r.outcome, 'applied', JSON.stringify(r)); return r as Extract<LoadResult, { outcome: 'applied' }>; };
const later = () => { let go!: () => void; const wait = new Promise<void>((done) => { go = done; }); return { wait, go }; };
const settle = () => new Promise((done) => { setImmediate(done); });
/** What a page with this pack holds and nothing more: one sheet of values, those of the pack that are shown, and the files they name. */
const holds = (page: FakePage, sheets: number) => { assert.equal(page.shown.length, sheets ? 1 + sheets : page.shown.length); assert.equal(page.sheets.size, page.shown.length, 'no sheet is kept that is not shown'); };

/** What the sample pack's own animations ask of a person, with their counts. */
const OWN = [{ id: 'motion.animation.card-rise', flashes: 1 }, { id: 'motion.animation.fade-in', flashes: 1 }, { id: 'motion.animation.focus-pulse', flashes: 0 }];
test('a good pack is applied whole, each file is read once, and what needs a yes stays out', async () => {
  const { page, r } = start(), b = full(), got = applied(await r.load(b.source));
  assert.deepEqual([...b.source.asked].sort(), ['compiled.json', ...b.files.keys()].sort());
  assert.equal(page.history.length, 1, 'the page changed once');
  assert.match(page.shown[0].text, /--r-color-canvas-bg: /);
  assert.equal(page.attributes['data-ice-pack'], `${b.doc.pack.id}@${b.doc.pack.version}`);
  assert.deepEqual(got.waiting, [{ for: 'style-sheet', files: [PLAIN, MOVES], reasons: ['untrusted'] }, { for: 'motion', files: [MOVES], reasons: ['animation'] }, { for: 'animations', files: [], reasons: ['pack-animation'], animations: OWN }]);
  assert.deepEqual(r.state().sheets, []); holds(page, 0);
  assert.ok(!r.usable().includes(PLAIN) && r.usable().includes(LOGO));
  assert.equal(page.addresses.size, 0);
});

// ---- packs made to do harm ----
const text = (b: Built) => Buffer.from(b.source.compiled).toString('utf8');
const bytes = (b: Built, s: string | Uint8Array) => { b.source.compiled = Buffer.from(s as string); return b; };
const asset = (doc: any) => doc.extensions.web[0];
const BROKEN: [string, 'schema' | 'integrity', () => Built][] = [
  ['nothing at all', 'schema', () => bytes(full(), '')],
  ['cut off', 'schema', () => { const b = full(); return bytes(b, text(b).slice(0, -20)); }],
  ['something after the end', 'schema', () => { const b = full(); return bytes(b, `${text(b)}{}`); }],
  ['a byte-order mark', 'schema', () => { const b = full(); return bytes(b, `\ufeff${text(b)}`); }],
  ['not UTF-8', 'schema', () => { const b = full(); return bytes(b, Buffer.concat([Buffer.from('{"a":"'), Buffer.from([0xc3, 0x28]), Buffer.from('"}')])); }],
  ['a member named twice, the second with other tokens', 'schema', () => { const b = full(); return bytes(b, text(b).replace(/\}\s*$/, ',"variants":{}}')); }],
  ['nested a hundred thousand deep', 'schema', () => bytes(full(), '['.repeat(1e5))],
  ['larger than a document may be', 'schema', () => { const b = full(); return bytes(b, text(b) + ' '.repeat(policy.receiver.maxCompiledBytes)); }],
  ['`null`', 'schema', () => bytes(full(), 'null')],
  ['made for a later version', 'integrity', () => full((d) => { d.spec = '0.3.0'; })],
  ['changed after it was sealed', 'integrity', () => { const b = full(); b.doc.pack.name = 'Another'; return bytes(b, compiledBytes(b.doc)); }],
  ['a member named __proto__', 'schema', () => { const b = full(); return bytes(b, text(b).replace('{', '{"__proto__":{"spec":"0.2.0"},')); }],
  ['a modifier without its default', 'schema', () => full((d) => { const m = Object.values<any>(d.modifiers)[0]; m.default = 'nowhere'; })],
  ['a variant too few', 'schema', () => full((d) => { delete d.variants[Object.keys(d.variants).at(-1)!]; })],
  ['a file that is missing', 'integrity', () => { const b = full(); b.files.delete(LOGO); return b; }],
  ['a file with another letter in it', 'integrity', () => { const b = full(), f = Uint8Array.from(b.files.get(LOGO)!); f[40] ^= 1; b.files.set(LOGO, f); return b; }],
  ['a file that is longer', 'integrity', () => { const b = full(); b.files.set(LOGO, Buffer.concat([b.files.get(LOGO)!, Buffer.from(' ')])); return b; }],
  ['a file that is shorter', 'integrity', () => { const b = full(); b.files.set(LOGO, b.files.get(LOGO)!.subarray(1)); return b; }],
  ['one file with two hashes', 'integrity', () => full((d) => { d.extensions.web.push({ ...asset(d), hash: sha256('another') }); })],
  ['one file with two sizes', 'integrity', () => full((d) => { d.extensions.web.push({ ...asset(d), bytes: asset(d).bytes + 1 }); })],
  ['a file larger than any may be', 'integrity', () => full((d) => { asset(d).bytes = policy.receiver.maxAssetBytes + 1; })],
  ['files larger together than they may be', 'integrity', () => full((d) => { d.licenseFiles = Array.from({ length: 9 }, (_, i) => ({ path: `licenses/l${i}.txt`, hash: sha256(''), bytes: policy.receiver.maxAssetBytes })); })],
];
for (const [what, rule, make] of BROKEN) test(`refused, and the page stays as it was: ${what}`, async () => {
  const { page, r } = start(), good = built('spec/samples/minimal');
  applied(await r.load(good.source));
  const before = page.all(), state = JSON.stringify(r.state());
  assert.equal(refused(await r.load(make().source)).rule, rule);
  assert.equal(page.all(), before); assert.equal(JSON.stringify(r.state()), state); assert.equal(page.history.length, 1); holds(page, 0);
});

test('a path that leaves the pack is refused before anything is asked for', async () => {
  for (const path of ['../secret.css', '/etc/passwd', 'extensions/web/../../../secret.css', 'extensions/web/%2e%2e/%2e%2e/x.css', 'extensions/web/..\\x.css', 'https://evil.invalid/x.css', '//evil.invalid/x.css', 'extensions/web/.hidden/x.css', 'extensions/web/x.css?y.css', 'extensions/web/x.css\n', 'extensions/web/con/x.css']) {
    const b = full((d) => { asset(d).path = path; });
    assert.equal(refused(await start().r.load(b.source)).rule, 'schema', path);
    assert.deepEqual(b.source.asked, ['compiled.json'], path);
  }
});

test('the limits on files hold before any file is asked for', async () => {
  for (const change of [(d: any) => { asset(d).bytes = policy.receiver.maxAssetBytes + 1; }, (d: any) => { for (let i = 0; i < 200; i++) d.slots[`app.demo.art-${i}`] = Array(8).fill(d.slots['brand.logo']); }]) {
    const b = full(change);
    assert.equal(refused(await start().r.load(b.source)).rule, 'integrity');
    assert.deepEqual(b.source.asked, ['compiled.json']);
  }
});

// ---- where the bytes come from ----
/** A `fetch` over a pack; an answer without an end says how much of it was taken. */
function served(b: Built, other: Record<string, () => Response> = {}) {
  const asked: [string, RequestInit][] = [];
  const request = (async (url: string, init: RequestInit) => {
    asked.push([url, init]);
    const p = url.slice('https://app.invalid/themes/x/'.length);
    const bytes = p === 'compiled.json' ? b.source.compiled : b.files.get(p);
    return other[p]?.() ?? (bytes ? new Response(Uint8Array.from(bytes)) : new Response('no', { status: 404 }));
  }) as typeof fetch;
  return { asked, source: httpSource('https://app.invalid/themes/x', request) };
}
function endless() {
  const taken = { bytes: 0, stopped: false };
  return { taken, answer: () => new Response(new ReadableStream({ pull(c) { taken.bytes += 65536; c.enqueue(new Uint8Array(65536).fill(32)); }, cancel() { taken.stopped = true; } })) };
}

test('over HTTP each file is fetched once, no redirect is followed, and an answer without an end is cut off', async () => {
  const b = full(), s = served(b);
  applied(await start().r.load(s.source));
  assert.equal(new Set(s.asked.map(([u]) => u)).size, s.asked.length); assert.equal(s.asked.length, 1 + b.files.size);
  assert.ok(s.asked.every(([u, i]) => u.startsWith('https://app.invalid/themes/x/') && i.redirect === 'manual'));
  const doc = endless(), file = endless();
  assert.equal(refused(await start().r.load(served(full(), { 'compiled.json': doc.answer }).source)).rule, 'schema');
  assert.ok(doc.taken.stopped && doc.taken.bytes < policy.receiver.maxCompiledBytes + 3 * 65536, String(doc.taken.bytes));
  assert.equal(refused(await start().r.load(served(full(), { [LOGO]: file.answer }).source)).rule, 'integrity');
  assert.ok(file.taken.stopped && file.taken.bytes < 4 * 65536);
});

test('what is no fault of the pack is not reported as one', async () => {
  assert.equal(refused(await start().r.load(served(full(), { [LOGO]: () => new Response('', { status: 404 }) }).source)).rule, 'integrity');
  for (const other of [() => new Response('', { status: 503 }), () => { throw new TypeError('Failed to fetch'); }]) for (const at of ['compiled.json', LOGO]) {
    const why = refused(await start().r.load(served(full(), { [at]: other }).source));
    assert.equal(why.rule, 'apply'); assert.match(why.message, /nothing is wrong with the theme itself/);
  }
  const html = refused(await start().r.load(httpSource('https://app.invalid/x/', (async () => { throw new TypeError('redirected'); }) as typeof fetch)));
  assert.equal(html.rule, 'apply');
  assert.throws(() => httpSource('themes/x'), 'the address of the folder is a whole one');
});

test('a pack that changes between the check and the use is used as it was checked', async () => {
  const b = full(), { page, r } = start(), given = new Map([...b.files].map(([p, f]) => [p, Uint8Array.from(f)]));
  // whoever gave the bytes writes over them as soon as it can: after each answer, while the rest is checked, and once more before the switch
  const spoil = () => { for (const f of given.values()) f.fill(0x20); };
  const source = { document: async () => b.source.compiled, async file(p: string) { const f = given.get(p)!; setImmediate(() => { f.fill(0x20); }); return f; } };
  page.on.sheet = spoil;
  applied(await r.load(source, { answer: yes(b) }));
  assert.deepEqual(r.state().sheets, [PLAIN, MOVES]);
  assert.equal(page.shown[2].text, SPIN);
  assert.deepEqual([...page.addresses.values()].map((x) => sha256(Buffer.from(x))), [sha256(Buffer.from(b.files.get(LOGO)!))]);
  assert.match(page.shown[1].text, /url\("blob:page\/1"\)/); assert.doesNotMatch(page.shown[1].text, /assets\//, 'no file is fetched again by its path');
});

test('a file that nobody can allow gets no address, even where a sheet that passed names it', async () => {
  const bad = Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"><script>x</script></svg>');
  const b = full((d, files) => { files.set(LOGO, bad); for (const e of entriesOf(d)) if (e.path === LOGO) Object.assign(e, { hash: sha256(bad), bytes: bad.length }); }), { page, r } = start();
  const got = applied(await r.load(b.source, { answer: yes(b) }));
  assert.deepEqual(got.declined.map((d) => d.path), [LOGO]); assert.ok(!r.usable().includes(LOGO));
  assert.match(page.shown[1].text, /url\("about:invalid"\)/); assert.equal(page.addresses.size, 0);
});

test('a picture with more pixels than this app decodes is left out, and the pack applies', async () => {
  const png = (w: number, h: number) => { const p = Buffer.alloc(33); Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(p); p.writeUInt32BE(w, 16); p.writeUInt32BE(h, 20); return p; };
  const at = 'assets/brand/big.png', sheet = `.ice-brand { background-image: url("../../${at}"); }`;
  for (const [w, h, fits] of [[4096, 4096, true], [4097, 4096, false], [8193, 1, false], [8192, 1, true], [0, 1, false]] as const) {
    const b = built('spec/samples/full', { big: sheet }, (d, files) => addFile(files, d.slots['app.demo.big'] = [] as any[], at, png(w, h), { media: 'image/png' })), { page, r } = start();
    const got = applied(await r.load(b.source, { answer: yes(b) }));
    assert.deepEqual(got.undecodable.map((u) => u.path), fits ? [] : [at], `${w} × ${h}`);
    assert.equal(/blob:/.test(page.shown[2].text), fits, `${w} × ${h}`);
  }
});

test('a picture or drawing without `media` is what its name says: too large a one is left out, and a drawing gets its type', async () => {
  const png = Buffer.alloc(33), at = 'assets/brand/big.png', svg = 'assets/brand/plain.svg'; Buffer.from('89504e470d0a1a0a0000000d49484452', 'hex').copy(png); png.writeUInt32BE(60000, 16); png.writeUInt32BE(60000, 20);
  const b = built('spec/samples/full', { x: `.a{background:url("../../${at}")}.b{background:url("../../${svg}")}` }, (d, files) => { const list: any[] = d.slots['app.demo.big'] = []; addFile(files, list, at, png); addFile(files, list, svg, Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>')); }), { page, r } = start();
  const got = applied(await r.load(b.source, { answer: yes(b) }));
  assert.deepEqual(got.undecodable.map((u) => u.path), [at]);
  const [, address] = /\.a\{background:url\("about:invalid"\)\}\.b\{background:url\("(blob:[^"]+)"\)\}/.exec(page.shown[2].text)!;
  assert.equal(page.media[address], 'image/svg+xml');
});

test('the page reads the text that was checked: one byte-order mark is dropped and never a second', async () => {
  const flash = '@keyframes pack-full__f{50%{opacity:0}}body{animation:pack-full__f .2s infinite}', EXT = 'extensions/web/x.css';
  for (const [marks, refusedToo] of [['', true], ['\ufeff', true], ['\ufeff\ufeff', false]] as const) {
    const b = built('spec/samples/full', { x: marks + flash }), { page, r } = start(), got = applied(await r.load(b.source, { answer: yes(b) }));
    assert.deepEqual(got.declined.map((d) => d.path), refusedToo ? [EXT] : [], `${marks.length} marks`);
    if (!refusedToo) assert.equal(page.shown[2].text, '\ufeff' + flash, 'the second mark makes the first rule one that means nothing, for the check and the page alike');
  }
});

// ---- a switch that breaks off ----
test('wherever a switch fails, the last good pack stays whole, and nothing of the new one is kept', async () => {
  const fontPack = built('packs/glacier'); // has fonts of its own
  let failures = 0;
  for (const method of ['sheet', 'extension', 'font', 'address', 'control', 'follow', 'show'] as const) for (let nth = 1; nth < 20; nth++) {
    const { page, r } = start(), old = full();
    applied(await r.load(old.source, { answer: yes(old) }));
    const before = page.all(), state = JSON.stringify(r.state());
    page.failAt = { [method]: nth };
    const next = built('packs/glacier', { a: '.ice-card{color:red}', b: '.ice-brand{color:blue}' });
    const got = await r.load(next.source, { answer: yes(next) });
    if (page.failAt[method] !== undefined) { applied(got); break; }
    if (method === 'font') { assert.ok(applied(got).undecodable.length, 'one font less, as R2 says of what cannot be decoded'); continue; }
    failures++;
    assert.equal(refused(got).rule, 'apply');
    assert.equal(page.all(), before, `${method} ${nth}`); assert.equal(JSON.stringify(r.state()), state);
    r.answer({ pack: old.doc.hash }); assert.deepEqual(r.state().sheets, [], 'the old pack still follows its answers');
    applied(await r.load(fontPack.source)); // and the next try works
  }
  assert.ok(failures >= 4, String(failures));
});

test('a new pack brings its own and leaves nothing of the old one', async () => {
  const { page, r } = start(), a = built('packs/glacier'), b = full();
  applied(await r.load(a.source)); const fonts = [...page.fonts.values()];
  assert.ok(fonts.length && fonts.every((f) => f.startsWith('ice-glacier-')));
  applied(await r.load(a.source)); assert.equal(page.fonts.size, fonts.length); assert.ok(![...page.fonts.values()].some((f) => fonts.includes(f)), 'a pack loaded again meets none of its own earlier fonts');
  applied(await r.load(b.source, { answer: yes(b) })); assert.ok(![...page.fonts.values()].some((f) => f.startsWith('ice-glacier'))); holds(page, 2);
  r.remove();
  assert.deepEqual([page.shown.length, page.attributes, page.sheets.size, page.fonts.size, page.addresses.size], [0, {}, 0, 0, 0]);
  assert.equal(r.state().pack, null);
});

// ---- a second switch during the first ----
for (const at of ['compiled.json', LOGO]) for (const deaf of [false, true]) test(`the last switch wins, whenever the first one's ${at} comes${deaf ? ', if it ever does' : ''}`, async () => {
  const { page, r } = start(), a = full(), b = built('spec/samples/minimal'), wait = later();
  a.source.hold = (p) => (p === at ? wait.wait : null);
  const first = r.load(a.source, { answer: yes(a) }); await settle();
  applied(await r.load(b.source));
  if (!deaf) wait.go();
  assert.equal((await first).outcome, 'superseded'); await settle();
  assert.equal(r.state().pack!.hash, b.doc.hash); assert.equal(page.history.length, 1); assert.equal(page.sheets.size, 1);
});

test('a second switch that is refused does not bring the first one back', async () => {
  const { page, r } = start(), old = built('spec/samples/minimal'), a = full(), wait = later(), bad = full(); bad.files.delete(LOGO);
  applied(await r.load(old.source)); const before = page.all();
  a.source.hold = () => wait.wait;
  const first = r.load(a.source); refused(await r.load(bad.source)); wait.go();
  assert.equal((await first).outcome, 'superseded'); assert.equal(page.all(), before);
});

test('a second switch while the first one loads its fonts', async () => {
  const { page, r } = start(), a = built('packs/glacier'), b = built('spec/samples/minimal');
  let second: Promise<LoadResult> | undefined;
  page.on.font = () => { second ??= r.load(b.source); };
  assert.equal((await r.load(a.source)).outcome, 'superseded'); applied(await second!);
  assert.equal(r.state().pack!.hash, b.doc.hash); assert.equal(page.fonts.size, 0, 'the fonts of the first are let go');
});

test('taking the pack away also gives up one that is on its way', async () => {
  const { page, r } = start(), a = full(), wait = later();
  a.source.hold = () => wait.wait;
  const first = r.load(a.source); await settle(); r.remove(); wait.go();
  assert.equal((await first).outcome, 'superseded'); await settle(); assert.equal(page.shown.length, 0); assert.equal(r.state().pack, null);
});

test('the page fails while a pack is taken away: its sheets are empty, and another call takes the rest', async () => {
  const { page, r } = start(), b = full();
  applied(await r.load(b.source, { answer: yes(b) })); const all = [...page.shown];
  page.failAt = { show: 1 };
  assert.throws(() => r.remove());
  assert.ok(page.attributes['data-ice-pack'] && all.every((s) => s.text === '')); assert.deepEqual([r.state().pack, r.state().sheets, page.addresses.size], [null, [], 0]);
  r.remove(); assert.deepEqual([page.attributes, page.shown], [{}, []]);
  const n = page.history.length; r.remove(); assert.equal(page.history.length, n, 'nothing is left to do');
  applied(await r.load(b.source)); page.failAt = { show: 1 }; assert.throws(() => r.remove());
  applied(await r.load(b.source)); r.remove(); assert.deepEqual([page.attributes, page.shown], [{}, []], 'also with another pack in between');
});

// ---- the two answers ----
test('only a yes for this very pack counts, each for itself', async () => {
  const b = full(), none = `sha256:${'0'.repeat(64)}`;
  const cases: [unknown, string[]][] = [[yes(b), [PLAIN, MOVES]], [{ pack: b.doc.hash, 'style-sheet': true }, [PLAIN]],
    ...[undefined, null, {}, 'yes', true, [], { pack: b.doc.hash }, { pack: b.doc.hash, motion: true }, yes(b, { pack: none }), yes(b, { pack: undefined }), yes(b, { pack: [b.doc.hash] }), { pack: b.doc.hash, 'style-sheet': 'true', motion: 1 }].map((a): [unknown, string[]] => [a, []])];
  for (const [answer, want] of cases) for (const how of ['with', 'after'] as const) {
    const { page, r } = start();
    applied(await r.load(b.source, how === 'with' ? { answer: answer as Answer } : {}));
    if (how === 'after') r.answer(answer as Answer);
    assert.deepEqual(r.state().sheets, want, `${how} ${JSON.stringify(answer)}`); holds(page, want.length);
  }
});

test('an answer for another pack changes nothing, and never waits for that pack', async () => {
  const { page, r } = start(), a = full(), b = built('spec/samples/full');
  applied(await r.load(a.source, { answer: yes(b) })); const before = page.all();
  r.answer(yes(b)); assert.equal(page.all(), before);
  applied(await r.load(b.source)); assert.deepEqual(r.state().sheets, [], 'a pack loaded without an answer has none');
});

test('a yes is taken back while its sheet is in use: it is gone at once, and a new yes brings it in again', async () => {
  const { page, r } = start(), b = full();
  applied(await r.load(b.source, { answer: yes(b) })); const [, plain, moves] = page.shown, address = [...page.addresses.keys()][0];
  r.answer({ pack: b.doc.hash, 'style-sheet': true });
  assert.deepEqual(r.state().sheets, [PLAIN]); assert.equal(moves.text, '', 'whoever still holds the sheet holds an empty one'); assert.equal(page.shown[1], plain);
  r.answer({ pack: b.doc.hash, motion: true });
  assert.deepEqual([r.state().sheets, plain.text, page.addresses.size], [[], '', 0]); holds(page, 0);
  r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]); assert.ok(!page.addresses.has(address)); holds(page, 2);
  applied(await r.load(b.source)); assert.deepEqual(r.state().sheets, [], 'loaded again without an answer, it is a no to everything');
});

test('a yes is taken back and the page fails: the sheet is gone all the same', async () => {
  const { page, r } = start(), b = full();
  applied(await r.load(b.source, { answer: yes(b) })); const [values, plain, moves] = page.shown, was = values.text;
  page.failAt = { show: 1 };
  assert.throws(() => r.answer({ pack: b.doc.hash }));
  assert.deepEqual([values.text === was, plain.text, moves.text, r.state().sheets, page.addresses.size], [true, '', '', [], 0]);
  r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]); assert.ok(page.shown[1].text && page.shown[2].text);
});

test('the latest answer counts at the moment of the switch, also when it came while the pack was loading', async () => {
  const b = full();
  for (const [first, then, want] of [[undefined, yes(b), [PLAIN, MOVES]], [yes(b), { pack: b.doc.hash }, []], [yes(b), { pack: b.doc.hash, 'style-sheet': true }, [PLAIN]], [yes(b), yes(b, { pack: 'sha256:x' }), [PLAIN, MOVES]]] as [Answer | undefined, Answer, string[]][]) {
    const { page, r } = start(), wait = later(), source = new MemorySource(b.source.compiled, b.files);
    source.hold = () => wait.wait;
    const done = r.load(source, { answer: first }); await settle(); r.answer(then); wait.go(); applied(await done);
    assert.deepEqual(r.state().sheets, want); assert.equal(page.history.length, 1, 'never shown in between');
  }
});

test('when a new pack is refused, the old one stays with the answers that came meanwhile', async () => {
  const { r } = start(), old = full(), bad = built('spec/samples/minimal', {}, () => {}), wait = later(); bad.source.compiled = Buffer.from('{}');
  applied(await r.load(old.source, { answer: yes(old) }));
  bad.source.hold = () => wait.wait;
  const done = r.load(bad.source); r.answer({ pack: old.doc.hash, 'style-sheet': true }); wait.go(); refused(await done);
  assert.deepEqual(r.state().sheets, [PLAIN]);
});

test('an answer is what it was when it was given', async () => {
  const { r } = start(), b = full(), mine = { pack: b.doc.hash, 'style-sheet': false, motion: false };
  applied(await r.load(b.source, { answer: mine })); mine['style-sheet'] = mine.motion = true;
  r.setReducedMotion(true); r.setReducedMotion(false); assert.deepEqual(r.state().sheets, []);
  const state = r.state(); state.sheets.push(PLAIN); state.waiting[0].files.length = 0; (state.answers as any).motion = true;
  assert.equal(r.state().waiting[0].files.length, 2); assert.equal(r.state().answers.motion, false);
});

test('another person has no answers, also when they come while a pack is loading', async () => {
  const { r } = start(), b = full(), wait = later(), again = full();
  applied(await r.load(b.source, { answer: yes(b) }));
  again.source.hold = () => wait.wait;
  const done = r.load(again.source, { answer: yes(b) }); r.newPerson(); assert.deepEqual(r.state().sheets, []);
  wait.go(); applied(await done); assert.deepEqual(r.state().sheets, []);
  r.newPerson({ pack: b.doc.hash, 'style-sheet': true }); assert.deepEqual(r.state().sheets, [PLAIN]);
});

test('reduced motion, from the system or the app, takes out what moves at once and wins over every yes', async () => {
  const { page, r } = start(), b = full();
  applied(await r.load(b.source, { answer: yes(b) })); const moves = page.shown[2];
  page.system.reduced = true; page.watched!(); assert.deepEqual([r.state().sheets, moves.text], [[PLAIN], '']);
  r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN]);
  page.system.reduced = false; r.setReducedMotion(true); assert.deepEqual(r.state().sheets, [PLAIN]);
  r.setReducedMotion(false); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]);
  r.close(); assert.equal(page.watched, null);
});

test('reduced motion counts where the profile shows it by a class or fixes it, whether or not the pack knows it', async () => {
  const run = async (motion: object) => { const page = new FakePage(), p = iceRom(); p.contexts.motion = motion; const r = new WebReceiver({ page, profile: p, styleSheets: STYLES }), b = full(); applied(await r.load(b.source, { answer: yes(b) })); return { page, r }; };
  const { page, r } = await run({ source: 'app', values: { reduced: { condition: '.calm' } } });
  assert.deepEqual(r.state().sheets, [PLAIN, MOVES]);
  page.conditions = ['.calm']; page.watched!(); assert.deepEqual([r.state().sheets, r.state().reducedMotion], [[PLAIN], true]);
  assert.deepEqual((await run({ source: 'fixed', value: 'reduced' })).r.state().sheets, [PLAIN]);
});

test('reduced motion that the app passes as a context takes out moving sheets like its own switch', async () => {
  for (const knows of [true, false]) {
    const page = new FakePage(), p = iceRom(); delete p.contexts.motion;
    const r = new WebReceiver({ page, profile: p, styleSheets: STYLES }), b = full((d) => { if (!knows) return; d.modifiers.motion = { contexts: ['full', 'reduced'], default: 'full' }; for (const k of Object.keys(d.variants)) d.variants[k === 'default' ? 'motion=reduced' : `${k},motion=reduced`] = d.variants[k]; });
    applied(await r.load(b.source, { answer: yes(b) })); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]);
    r.setContexts({ motion: 'reduced' });
    assert.deepEqual([r.state().sheets, r.state().reducedMotion, page.attributes['data-ice-context-motion']], [[PLAIN], true, knows ? 'reduced' : undefined]);
    r.setContexts({}); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]);
  }
});

// ---- trust ----
test('trust is withdrawn and the page fails: the sheet is gone, and the state says what is true', async () => {
  const b = full(), level = { now: 'trusted' as Trust }, { page, r } = start(() => level.now);
  applied(await r.load(b.source, { answer: yes(b) })); const old = [...page.shown];
  level.now = 'untrusted'; page.failAt = { show: 1 };
  assert.throws(() => r.trustChanged());
  assert.deepEqual(old.slice(1).map((s) => s.text), ['', '']);
  const { trust, sheets, waiting } = r.state();
  assert.deepEqual([trust, sheets, waiting.map((w) => [w.for, w.files])], ['untrusted', [], [['style-sheet', [PLAIN, MOVES]], ['motion', [MOVES]], ['animations', []]]]);
  r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]); assert.ok(page.shown[1].text && page.shown[2].text); holds(page, 2);
});

test('trust stands in for the first answer only; withdrawn, it takes the sheet and every answer with it', async () => {
  const b = full(), level = { now: 'trusted' as Trust | undefined }, { page, r } = start((hash) => (hash === b.doc.hash ? level.now : undefined));
  applied(await r.load(b.source)); assert.deepEqual(r.state().sheets, [PLAIN]);
  r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN, MOVES]); const old = [...page.shown];
  level.now = undefined; r.trustChanged();
  assert.deepEqual([r.state().trust, r.state().sheets, r.state().answers], ['untrusted', [], { 'style-sheet': false, motion: false, animations: false }]); assert.deepEqual(old.slice(1).map((s) => s.text), ['', '']);
  level.now = 'trusted'; r.trustChanged(); assert.deepEqual(r.state().sheets, [PLAIN], 'the yes to what moves is gone too');
  level.now = 'untrusted'; r.trustChanged(); r.answer(yes(b)); assert.deepEqual(r.state().sheets, [PLAIN, MOVES], 'this person was asked anew');
});

test('a picture that moves waits for its own answer, and stands still under reduced motion and after the way out', async () => {
  const b = built('spec/samples/full', {}, (doc, files) => { const list: any[] = []; addFile(files, list, 'assets/turns.svg', Buffer.from('<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 9 9"><path d="M0 0h1v1z"><animateTransform attributeName="transform" type="rotate" from="0" to="360" dur="9s"/></path></svg>'), { media: 'image/svg+xml' }); doc.slots['background.app'] = list[0]; });
  const at = 'assets/turns.svg', { r } = start(), moves = () => r.usable().includes(at), ok = { pack: b.doc.hash, animations: true };
  const got = applied(await r.load(b.source)); assert.deepEqual([got.waiting.at(-1), moves()], [{ for: 'animations', files: [at], reasons: ['moving-picture', 'pack-animation'], animations: OWN }, false]);
  r.answer(yes(b)); assert.equal(moves(), false, 'a yes to the sheets is none to this');
  r.answer(ok); assert.deepEqual([moves(), r.state().answers.animations, r.state().sheets], [true, true, []]);
  r.setReducedMotion(true); assert.equal(moves(), false); r.setReducedMotion(false); assert.equal(moves(), true);
  r.sheetsOff(); assert.equal(moves(), false); r.sheetsAgain(); assert.equal(moves(), true);
  r.newPerson(); assert.equal(moves(), false);
});

test('trust that is withdrawn while the pack loads is gone when it is drawn, and so is the answer', async () => {
  const b = full(), level = { now: 'trusted' as Trust }, { r } = start(() => level.now), wait = later();
  b.source.hold = () => wait.wait;
  const done = r.load(b.source, { answer: yes(b) }); await settle(); level.now = 'untrusted'; r.trustChanged(); wait.go();
  applied(await done); assert.deepEqual([r.state().trust, r.state().sheets], ['untrusted', []]);
});

test('a sheet that only a trusted pack may have is declined the moment trust ends, and an app that does not know says no', async () => {
  const sheet = '@property --x { syntax: "<length>"; inherits: false; initial-value: 0px; }', make = () => built('spec/samples/full', { ext: sheet });
  const level = { now: 'trusted' as unknown }, b = make(), { r } = start(() => level.now as Trust), EXT = 'extensions/web/ext.css';
  applied(await r.load(b.source)); assert.deepEqual(r.state().sheets, [PLAIN, EXT]);
  level.now = 'untrusted'; r.trustChanged(); r.answer(yes(b)); assert.deepEqual([r.state().sheets, r.state().declined.map((d) => d.path)], [[PLAIN], [EXT]]);
  for (const junk of ['Trusted', true, 2, null, { trust: 'trusted' }, 'admin']) { const x = start(() => junk as Trust); applied(await x.r.load(make().source)); assert.equal(x.r.state().trust, 'untrusted'); }
  const x = start(() => { throw new Error('no answer from the server'); }); applied(await x.r.load(make().source)); assert.equal(x.r.state().trust, 'untrusted');
});

// ---- contexts ----
test('the root element always names the active contexts, as the page and the app have them', async () => {
  const { page, r } = start(), b = built('packs/glacier'); applied(await r.load(b.source));
  const of = () => [page.attributes['data-ice-context-scheme'], page.attributes['data-ice-context-preset']];
  assert.deepEqual(of(), ['dark', b.doc.modifiers.preset.default]);
  page.system.media = ['(prefers-contrast: more)']; page.watched!(); assert.deepEqual(of(), ['dark', 'high-contrast']);
  r.setContexts({ scheme: 'light', preset: 'standard', constructor: 'x' }); assert.deepEqual(of(), ['dark', 'high-contrast'], 'the page decides what the profile ties to it');
  page.conditions = ['.r-v2-light']; page.watched!(); assert.deepEqual(of(), ['light', 'high-contrast']);
  const n = page.history.length; page.watched!(); assert.equal(page.history.length, n, 'nothing new, nothing drawn');
});

test('a context that the profile can\'t select is not named: the page would draw another', async () => {
  const page = new FakePage(), p = iceRom(), b = built('packs/glacier'); delete p.contexts.preset; delete p.capabilities['preference-pages'];
  const r = new WebReceiver({ page, profile: p, styleSheets: STYLES }); r.setContexts({ preset: 'high-contrast' });
  applied(await r.load(b.source));
  assert.deepEqual([page.attributes['data-ice-context-preset'], r.state().contexts.preset], ['default', 'default']);
  const shown = { source: 'preference' }, q = iceRom(); q.contexts.preset = shown; q.capabilities['preference-pages'] = 1;
  const pages = built('packs/glacier', {}, (d) => { d.preferences = [{ id: 'contrast', label: 'Contrast', controls: { modifier: 'preset' } }]; }), other = new WebReceiver({ page: new FakePage(), profile: q }), got = await other.load(pages.source);
  if (got.outcome === 'applied') { other.setContexts({ preset: 'high-contrast' }); assert.equal(other.state().contexts.preset, 'high-contrast', 'where the app offers the choice it counts'); } else assert.fail(JSON.stringify(got));
});

test('a pack that two failures left on the page does not pass for the app\'s own fonts', async () => {
  const { page, r } = start(), b = full(), p = iceRom(); p.roles['font.body'] = ['--body'];
  const own = new WebReceiver({ page, profile: p, styleSheets: STYLES }); page.values = { '--body': 'AppFont' };
  applied(await own.load(b.source)); page.values = { '--body': 'PackFont' }; // the root element shows the pack's now
  page.failAt = { show: 1, empty: 1 }; assert.throws(() => own.remove());
  applied(await own.load(b.source)); assert.match(page.shown[0].text, /--body: .*AppFont/); assert.doesNotMatch(page.shown[0].text, /PackFont/);
  page.failAt = {}; own.remove(); page.values = { '--body': 'NewFont' };
  applied(await own.load(b.source)); assert.match(page.shown[0].text, /--body: .*NewFont/, 'taken away whole, the page is asked again'); assert.equal(r.state().pack, null);
});

test('the attribute of an app\'s own modifier is the one that the blocks ask for', async () => {
  const M = 'app.icerom.reader-x', { page, r } = start(), b = built('spec/samples/minimal', {}, (d) => { d.modifiers[M] = { contexts: ['a', 'b'], default: 'a' }; for (const k of Object.keys(d.variants)) d.variants[k === 'default' ? `${M}=b` : `${k},${M}=b`] = d.variants[k]; });
  applied(await r.load(b.source)); assert.equal(page.attributes['data-ice-context-app_icerom_reader-x'], 'a');
});

test('the app hears which of its font lists nobody knows', async () => {
  const p = iceRom(), page = new FakePage(), b = full();
  p.roles['font.body'] = ['--body']; p.roles['type.title'] = [...p.roles['type.title'], '--title', { name: '--title-font', part: 'fontFamily' }]; p.aliases = { ...p.aliases, '--old-font': '--ice-font-body' };
  page.values = { '--title-font': 'Georgia, serif' };
  const r = new WebReceiver({ page, profile: p, styleSheets: STYLES });
  assert.deepEqual(r.state().unknownFonts, [], 'not known before a pack is loaded');
  applied(await r.load(b.source)); assert.deepEqual(r.state().unknownFonts.sort(), ['--body', '--old-font', '--title']);
  const { page: own, r: whole } = start(); applied(await whole.load(b.source)); assert.deepEqual(whole.state().unknownFonts, []);
  assert.match(own.shown[0].text, /--r-font-family-sans: .*"Inter", "Roboto", sans-serif;/);
});

test('an app whose profile is no profile, or another receiver\'s, gets no receiver', () => {
  for (const change of [(p: any) => { p.receiver = 'qml'; }, (p: any) => { p.web.scopes = [':root{}x{']; }, (p: any) => { p.pins[0].selector = '.a, .b'; }]) {
    const profile = iceRom(); change(profile);
    assert.throws(() => new WebReceiver({ page: new FakePage(), profile }), /profile/);
  }
});
