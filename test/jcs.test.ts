// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canonicalize } from '../src/jcs.ts';
import { packHash } from '../src/hash.ts';

const ch = (...cps: number[]) => String.fromCodePoint(...cps);
const BS = ch(92), Q = ch(34);

test('RFC 8785 §3.2.3: members sorted by UTF-16 code units', () => {
  const names = [ch(0x20ac), ch(13), ch(0xfb33), '1', ch(0x1f600), ch(0x80), ch(0xf6)];
  const input = Object.fromEntries(names.map((n, i) => [n, i]));
  const order = [ch(13), '1', ch(0x80), ch(0xf6), ch(0x20ac), ch(0x1f600), ch(0xfb33)];
  assert.equal(canonicalize(input), `{${order.map((n) => `${JSON.stringify(n)}:${names.indexOf(n)}`).join(',')}}`);
  assert.ok(canonicalize(input).startsWith(`{${Q}${BS}r${Q}:1,${Q}1${Q}:3,`));
});

test('RFC 8785: numbers use ECMAScript serialisation', () => {
  const cases: [number, string][] = [[0, '0'], [-0, '0'], [1e21, '1e+21'], [1e-7, '1e-7'], [4.5, '4.5'], [2e-3, '0.002'], [0.000001, '0.000001'], [333333333.3333333, '333333333.3333333'], [-1.7976931348623157e308, '-1.7976931348623157e+308'], [9007199254740992, '9007199254740992'], [295147905179352830000, '295147905179352830000']];
  for (const [n, s] of cases) assert.equal(canonicalize(n), s);
});

test('RFC 8785 §3.2.4 example', () => {
  const str = `${ch(0x20ac)}$${ch(15)}${ch(10)}A'B${Q}${BS}${BS}${Q}/`;
  const input = { numbers: [333333333.33333329, 1e30, 4.5, 2e-3, 0.000000000000000000000000001], string: str, literals: [null, true, false] };
  const want = `{"literals":[null,true,false],"numbers":[333333333.3333333,1e+30,4.5,0.002,1e-27],"string":${Q}${ch(0x20ac)}$${BS}u000f${BS}nA'B${BS}${Q}${BS}${BS}${BS}${BS}${BS}${Q}/${Q}}`;
  assert.equal(canonicalize(input), want);
});

test('rejects what JCS cannot represent', () => {
  assert.throws(() => canonicalize(NaN));
  assert.throws(() => canonicalize('\ud800'));
  assert.throws(() => canonicalize([undefined]));
});

test('pack hash ignores the hash field and member order', () => {
  const a = packHash({ b: 1, a: [1, 2], hash: 'x' }), b = packHash({ a: [1, 2], b: 1, hash: 'y' });
  assert.equal(a, b);
  assert.match(a, /^sha256:[0-9a-f]{64}$/);
});
