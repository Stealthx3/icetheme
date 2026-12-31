// SPDX-License-Identifier: MIT
// A small selector matcher for the block-plan tests: types, classes, ids, attributes, :root, :not(#id), :is() and the
// descendant and child combinators, on a chain of elements from the root down. scripts/browser-pins.mjs checks the
// same cases in a real browser.
import { specificity, atLeast, type Block } from '../src/webplan.ts';

export interface El { root: boolean; tag: string; id: string; classes: string[]; attrs: Record<string, string> }
const memo = <T>(fn: (s: string) => T) => { const seen = new Map<string, T>(); return (s: string) => { if (!seen.has(s)) seen.set(s, fn(s)); return seen.get(s)!; }; };

/** One compound of a selector or scope template, as an element that just matches it. */
export function element(compound: string): El {
  const attrs = Object.fromEntries([...compound.matchAll(/\[([\w-]+)(?:="([^"]*)")?\]/g)].map((m) => [m[1], m[2] ?? '']));
  const plain = compound.replace(/\[[^\]]*\]/g, '');
  return { root: /^(:root|html)/.test(compound), tag: /^[a-z][a-z0-9]*/.exec(plain)?.[0] ?? '', id: /#([\w-]+)/.exec(plain)?.[1] ?? '', classes: [...plain.matchAll(/\.([\w-]+)/g)].map((m) => m[1]), attrs };
}

interface Compound { by: '' | ' ' | '>'; want: El; tests: [string, boolean][]; is: string[][] }
/** A selector as compounds, each with the combinator before it. */
const parse = memo((selector: string): Compound[] => {
  const out: Compound[] = [];
  let by: Compound['by'] = '', text = '', depth = 0, quoted = false;
  const flush = () => {
    if (!text) return;
    const is: string[][] = [];
    const rest = text.replace(/:not\(#ice-none\)/g, '').replace(/:is\(((?:[^()"]|"[^"]*")*)\)/g, (_, list: string) => { is.push(list.split(',').map((x) => x.trim())); return ''; });
    if (/[()]|:(?!root)/.test(rest.replace(/"[^"]*"/g, ''))) throw new Error(`the matcher doesn't know ${text}`);
    out.push({ by, want: element(rest), tests: [...rest.matchAll(/\[([\w-]+)(="[^"]*")?\]/g)].map((m) => [m[1], !!m[2]]), is });
    text = ''; by = ' ';
  };
  for (const ch of selector.trim()) {
    if (ch === '"') quoted = !quoted;
    else if (!quoted && '[('.includes(ch)) depth++;
    else if (!quoted && '])'.includes(ch)) depth--;
    if (quoted || depth || !/[\s>+~]/.test(ch)) { text += ch; continue; }
    flush();
    if (ch === '>') by = '>';
    else if (ch !== ' ') throw new Error(`the matcher doesn't know ${ch}`);
  }
  flush();
  return out;
});
const one = (chain: El[], at: number, { want, tests, is }: Compound): boolean => {
  const el = chain[at];
  return (!want.root || el.root) && (!want.tag || want.tag === el.tag) && (!want.id || want.id === el.id) && want.classes.every((c) => el.classes.includes(c))
    && tests.every(([a, valued]) => a in el.attrs && (!valued || el.attrs[a] === want.attrs[a])) && is.every((list) => list.some((s) => matches(chain.slice(0, at + 1), s)));
};
/** Whether a selector matches the last element of a chain. */
export function matches(chain: El[], selector: string): boolean {
  const parts = parse(selector);
  const from = (at: number, k: number): boolean => {
    if (at < 0 || !one(chain, at, parts[k])) return false;
    if (k === 0) return true;
    if (parts[k].by === '>') return from(at - 1, k - 1);
    for (let i = at - 1; i >= 0; i--) if (from(i, k - 1)) return true;
    return false;
  };
  return from(chain.length - 1, parts.length - 1);
}
const weight = memo(specificity);
/** The block that wins on the last element of a chain: highest specificity, then written last. */
export function winner(blocks: Block[], chain: El[], media: string[] = []): Block | undefined {
  let best: { block: Block; spec: [number, number, number] } | undefined;
  for (const block of blocks) {
    if (!block.media.every((group) => group.some((q) => media.includes(q)))) continue;
    for (const s of block.selectors) if ((!best || atLeast(weight(s), best.spec)) && matches(chain, s)) best = { block, spec: weight(s) };
  }
  return best?.block;
}
/** What the last element of a chain draws: the winner on it, or what it inherits from the nearest element above that has one. */
export function drawn(blocks: Block[], chain: El[], media: string[] = []): Block | undefined {
  for (let n = chain.length; n; n--) { const w = winner(blocks, chain.slice(0, n), media); if (w) return w; }
  return undefined;
}
