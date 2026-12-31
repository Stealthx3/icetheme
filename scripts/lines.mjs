// SPDX-License-Identifier: MIT
// Lines of the harness protocol: UTF-8, ended by a line feed (0x0A) and nothing else. Node's readline also ends a
// line at U+2028 and U+2029 (seen in Node 24), which JSON may hold unescaped, so a request would arrive in halves.
export async function* lines(stream) {
  let rest = Buffer.alloc(0);
  for await (const chunk of stream) {
    rest = Buffer.concat([rest, chunk]);
    for (let i; (i = rest.indexOf(0x0a)) >= 0; rest = rest.subarray(i + 1)) yield rest.subarray(0, i).toString('utf8');
  }
  if (rest.length) yield rest.toString('utf8');
}
