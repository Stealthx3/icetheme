// SPDX-License-Identifier: MIT
// What an app knows of its own early values (R9): who may have written them, and under which names and places the writer can
// write for this profile. The app makes it when it is built and puts it beside the early script, which has no profile.
import { roles } from '../../../src/data.ts';
import { isDocumentTarget, targetsOf } from '../../../src/targets.ts';
import { blockPlan } from '../../../src/webplan.ts';
import { canonicalJson } from './json.ts';
import { sha256 } from './sha256.ts';
import { bare, CHECKER, type How, type StartKey } from './start.ts';

/** @param build the app's build, which changes with every release */
export function startKey(profile: any, build: string): StartKey {
  if (typeof build !== 'string' || !build) throw new Error('early values need the `build`');
  const prefix: string = profile.targetPrefix ?? '--ice-', conditions = Object.values<any>(profile.contexts ?? {}).flatMap((c) => Object.values<any>(c.values ?? {}).flatMap((h) => h.condition ?? []));
  const parts = [...new Set<string>(conditions)].sort((a, b) => b.length - a.length || (a < b ? -1 : 1)); // the longer first, which may hold a shorter one
  // a pack without modifiers: every scope, and every pinned place in it, before any context is written into them
  const plan = blockPlan({ modifiers: {}, variants: { default: {} }, overlays: {} }, { ...profile, pins: (profile.pins ?? []).filter((p: any) => p.selector).map(({ selector }: any) => ({ selector })) });
  return {
    by: `${CHECKER} ${profile.app} ${sha256(new TextEncoder().encode(canonicalJson(profile))).slice(0, 16)} ${build}`,
    names: [...new Set([...roles.roles.map((r) => prefix + r.id.replace(/\./g, '-')), ...targetsOf(profile).map((t) => t.name).filter((n) => !isDocumentTarget(n))])],
    modifiers: Object.fromEntries(Object.entries<any>(profile.contexts ?? {}).map(([m, c]): [string, Record<string, How>] => [m, c.source === 'fixed' ? {} : structuredClone(c.values ?? {})])),
    places: [...new Set(plan.flatMap((b) => b.selectors).map((s) => bare(s, parts)))], conditions: parts,
  };
}
