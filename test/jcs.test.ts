// SPDX-License-Identifier: MIT
import { test } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { ROOT } from '../src/spec.ts';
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

// Typed from the RFC's table, the column "JSON Representation"; the suite's vectors must say the same
const APPENDIX_B: Record<string, string> = {
  '0000000000000000': '0',
  '8000000000000000': '0',
  '0000000000000001': '5e-324',
  '8000000000000001': '-5e-324',
  '7fefffffffffffff': '1.7976931348623157e+308',
  'ffefffffffffffff': '-1.7976931348623157e+308',
  '4340000000000000': '9007199254740992',
  'c340000000000000': '-9007199254740992',
  '4430000000000000': '295147905179352830000',
  '44b52d02c7e14af5': '9.999999999999997e+22',
  '44b52d02c7e14af6': '1e+23',
  '44b52d02c7e14af7': '1.0000000000000001e+23',
  '444b1ae4d6e2ef4e': '999999999999999700000',
  '444b1ae4d6e2ef4f': '999999999999999900000',
  '444b1ae4d6e2ef50': '1e+21',
  '3eb0c6f7a0b5ed8c': '9.999999999999997e-7',
  '3eb0c6f7a0b5ed8d': '0.000001',
  '41b3de4355555553': '333333333.3333332',
  '41b3de4355555554': '333333333.33333325',
  '41b3de4355555555': '333333333.3333333',
  '41b3de4355555556': '333333333.3333334',
  '41b3de4355555557': '333333333.33333343',
  'becbf647612f3696': '-0.0000033333333333333333',
  '43143ff3c1cb0959': '1424953923781206.2',
};
test("RFC 8785 Appendix B: this reader, and the suite's vectors, write its numbers as the RFC does", () => {
  const { vectors } = JSON.parse(fs.readFileSync(path.join(ROOT, 'spec/conformance/jcs-vectors.json'), 'utf8'));
  const inSuite = Object.fromEntries(vectors.filter((v: any) => /^number-[0-9a-f]{16}$/.test(v.id)).map((v: any) => [v.id.slice(7), v]));
  assert.deepEqual(Object.keys(inSuite).sort(), Object.keys(APPENDIX_B).sort());
  for (const [bits, want] of Object.entries(APPENDIX_B)) {
    assert.equal(canonicalize(Buffer.from(bits, 'hex').readDoubleBE(0)), want, bits);
    assert.equal(inSuite[bits].canonical, want, bits);
    const read = Buffer.alloc(8); read.writeDoubleBE(JSON.parse(inSuite[bits].json));
    assert.equal(read.toString('hex'), bits, `${bits}: the vector's input is this number`);
  }
  const canonical = (id: string) => vectors.find((v: any) => v.id === id);
  assert.equal(canonical('number-beyond-2-53').canonical, '9007199254740992');
  assert.equal(canonical('number-too-large').refuse, true);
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
