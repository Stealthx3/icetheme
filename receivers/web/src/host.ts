// SPDX-License-Identifier: MIT
// For an app's own server (R9): the file of values that a page draws before it checks the pack. It runs the receiver's own
// check and writer, so a server uses it from the same build as the page that it serves. Nothing here needs a browser.
import type { ReceiverLike } from '../../../src/contexts.ts';
import { selectableContexts } from '../../../src/contexts.ts';
import { checkPack, type PackSource } from './pack.ts';
import { schemaProblem } from './schema.ts';
import { LINK, PACK, writeBlocks, writtenBy, type ContextPlan } from './start.ts';
import { contextPlan, startBlocks } from './values.ts';
import { targetsOf } from '../../../src/targets.ts';

/** What the web receiver reads of the system (standard §5). */
export const SELF: ReceiverLike = { id: 'web', platformSettings: { 'reduced-motion': '(prefers-reduced-motion: reduce)', contrast: '(prefers-contrast: more), (forced-colors: active)' } };

export interface StartFile {
  /** The name to serve it by. It holds the pack's hash and what wrote the file, so it may lie in any cache for good. */
  name: string;
  css: string;
  /** What goes on the page's `<link rel="stylesheet">` to it. Write each value as an attribute, escaped. */
  link: Record<string, string>;
  /** What goes on the root element, for a page that runs no early script: the pack, and the contexts that the app chooses itself. */
  root(contexts?: Record<string, string>): Record<string, string>;
}
/** Checks a pack (R2) and writes its values for the start of a page. Throws with the reason for a pack that is refused. A file is good for this pack and this build only: after an update of either it is made anew. */
export async function startFile(source: PackSource, { profile, build }: { profile: any; build: string }): Promise<StartFile> {
  const problem = schemaProblem('app-profile', profile) ?? (profile.receiver === 'web' ? null : `is for the ${profile.receiver} receiver`);
  if (problem) throw new Error(`the app's profile can't be used: ${problem}`);
  if (typeof build !== 'string' || !build) throw new Error('a file of values needs the `build`');
  const { doc } = await checkPack(source, new AbortController().signal), by = writtenBy(build), name = `${doc.pack.id}@${doc.pack.version}`;
  const targets = new Set(targetsOf(profile).map((t) => t.name)); // what the app itself holds there only its page knows
  const plan: ContextPlan[] = contextPlan(doc, profile, selectableContexts(doc, profile, SELF));
  return {
    name: `${doc.hash.slice('sha256:'.length)}.${encodeURIComponent(by).replace(/%/g, '_')}.css`,
    css: writeBlocks(startBlocks(doc, profile, SELF, (t) => (targets.has(t) ? null : ''))),
    link: { [LINK.by]: by, [LINK.pack]: doc.hash, [LINK.name]: name, [LINK.plan]: JSON.stringify(plan) },
    root: (contexts = {}) => ({ [PACK]: name, ...Object.fromEntries(plan.flatMap(({ modifier: m, attribute, app, fixed }) => (fixed !== undefined ? [[attribute, fixed]] : Object.hasOwn(contexts, m) && app.includes(contexts[m]) ? [[attribute, contexts[m]]] : []))) }),
  };
}
