// SPDX-License-Identifier: MIT
// Where an app reads its values: the targets an app profile writes.

export interface Target { name: string; part?: string; format?: string; angle?: number; relative?: false; ownFonts?: string[]; from: string; path: string; kind: 'role' | 'appToken' | 'derive' | 'alias' }
/** A target that isn't a style: the receiver sets it by script, never in CSS (exchange row 6). */
export const isDocumentTarget = (name: string) => name.startsWith('meta:');

const asTarget = (t: any): { name: string; part?: string; format?: string; angle?: number; relative?: false; ownFonts?: string[] } => (typeof t === 'string' ? { name: t } : t);

/** Every target the profile writes, with the role, app token, derivation or alias it comes from. */
export function targetsOf(profile: any): Target[] {
  const out: Target[] = [];
  for (const [role, list] of Object.entries<any[]>(profile.roles ?? {})) list.forEach((t, i) => out.push({ ...asTarget(t), from: role, path: `/roles/${role}/${i}`, kind: 'role' }));
  (profile.appTokens ?? []).forEach((a: any, j: number) => (a.targets ?? []).forEach((t: any, i: number) => out.push({ ...asTarget(t), from: a.path, path: `/appTokens/${j}/targets/${i}`, kind: 'appToken' })));
  (profile.derive ?? []).forEach((d: any, j: number) => out.push({ ...asTarget(d.target), from: `derive ${j}`, path: `/derive/${j}/target`, kind: 'derive' }));
  for (const alias of Object.keys(profile.aliases ?? {})) out.push({ name: alias, from: `alias of ${profile.aliases[alias]}`, path: `/aliases/${alias}`, kind: 'alias' });
  return out;
}

/** CSS generic families: always available, so a pack may name one first without shipping a file. */
export const GENERIC_FAMILIES = new Set(['serif', 'sans-serif', 'monospace', 'cursive', 'fantasy', 'system-ui', 'ui-serif', 'ui-sans-serif', 'ui-monospace', 'ui-rounded', 'math', 'emoji', 'fangsong']);
/** CSS generic family names are matched without regard to case. */
export const isGeneric = (f: string) => GENERIC_FAMILIES.has(f.toLowerCase());
