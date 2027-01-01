// SPDX-License-Identifier: MIT
// Animations and effects as the compiled pack holds them, built from one variant's tokens. The compiler writes the
// default variant's; the checker builds every mode's and refuses a pack where they differ (rule `motion-modes`).
import { policy } from './spec.ts';
import { aliasTarget, type Resolution, type TokenDef } from './tokens.ts';

export const ANIMATION = 'org.icesuite.animation', EFFECT = 'org.icesuite.effect';
export const durationMs = (d: any): number | null => (d && typeof d.value === 'number' ? (d.unit === 's' ? d.value * 1000 : d.value) : null);

/**
 * The first token that holds a time longer than a transition may take without an answer (R7, policy `css.motion`): a
 * `duration`, or the duration or delay of a `transition`. A style sheet names such a token only as a variable.
 */
export function longToken(maps: Iterable<Iterable<[string, { type: string; value: any }]>>): string | null {
  const over = (d: unknown) => (durationMs(d) ?? 0) > policy.css.motion.maxTransition;
  for (const tokens of maps) for (const [path, { type, value }] of tokens) if (type === 'duration' ? over(value) : type === 'transition' && (over(value?.duration) || over(value?.delay))) return path;
  return null;
}

function resolveInline(r: Resolution, v: unknown): unknown {
  const t = aliasTarget(v);
  return t ? r.get(t)?.value : v;
}

export function animationOf(r: Resolution, d: TokenDef): Record<string, any> {
  const an = d.ext[ANIMATION], t = r.get(d.path)!.value as any;
  return {
    duration: durationMs(t.duration) ?? 0,
    delay: durationMs(t.delay) ?? 0,
    timingFunction: t.timingFunction,
    keyframes: an.keyframes.map((k: any) => Object.fromEntries(Object.entries(k).map(([kk, vv]) => [kk, resolveInline(r, vv)]))),
    ...(an.iterations !== undefined ? { iterations: an.iterations } : {}),
    ...(an.direction ? { direction: an.direction } : {}),
    ...(an.fill ? { fill: an.fill } : {}),
    cost: an.cost,
    reduced: an.reduced === 'none' ? 'none' : aliasTarget(an.reduced)!,
    ...(an.trigger ? { trigger: an.trigger } : {}),
  };
}

export function effectOf(r: Resolution, d: TokenDef): Record<string, any> {
  const ef = d.ext[EFFECT];
  return {
    use: ef.use,
    intensity: r.get(d.path)!.value as number,
    // a reference stays the token's path, so the receiver takes the active variant's value
    ...(ef.parameters ? { parameters: Object.fromEntries(Object.entries(ef.parameters).map(([k, v]) => [k, aliasTarget(v) ?? v])) } : {}),
    fallback: ef.fallback === 'none' ? 'none' : aliasTarget(ef.fallback)!,
    ...(ef.cost ? { cost: ef.cost } : {}),
  };
}

export interface Mode { name: string; resolution: Resolution }

/** Where an animation or effect isn't the same in every mode: one line for each token, saying what differs and where. */
export function motionDifferences(modes: Mode[]): { path: string; file: string; message: string }[] {
  const out: { path: string; file: string; message: string }[] = [];
  const kindOf = (d?: TokenDef) => (d?.ext[ANIMATION] ? 'animation' : d?.ext[EFFECT] ? 'effect' : null);
  const first = new Map<string, TokenDef>();
  for (const { resolution } of modes) for (const d of resolution.defs.values()) if (kindOf(d) && !first.has(d.path)) first.set(d.path, d);
  const some = (names: string[]) => (names.length > 2 ? `${names[0]} and ${names.length - 1} more modes` : names.join(' and '));
  for (const [path, def] of first) {
    const kind = kindOf(def)!, without: string[] = [], bare: string[] = [], other: string[] = [], fields = new Set<string>(), refs = new Set<string>();
    let base: { mode: Mode; def: TokenDef; made: Record<string, any> } | null = null, broken = false;
    for (const mode of modes) {
      const d = mode.resolution.defs.get(path);
      if (!d) { without.push(mode.name); continue; }
      if (kindOf(d) !== kind) { bare.push(mode.name); continue; }
      let made: Record<string, any>;
      try { made = kind === 'animation' ? animationOf(mode.resolution, d) : effectOf(mode.resolution, d); } catch { broken = true; break; } // malformed: `schema` and `refs` say why
      if (!base) { base = { mode, def: d, made }; continue; }
      const differs = [...new Set([...Object.keys(base.made), ...Object.keys(made)])].filter((k) => JSON.stringify(base!.made[k]) !== JSON.stringify(made[k]));
      if (!differs.length) continue;
      other.push(mode.name);
      for (const k of differs) fields.add(k);
      if (differs.includes('keyframes')) for (const frame of d.ext[ANIMATION].keyframes) for (const v of Object.values(frame)) {
        const t = aliasTarget(v);
        if (t && JSON.stringify(base.mode.resolution.get(t)?.value) !== JSON.stringify(mode.resolution.get(t)?.value)) refs.add(`{${t}}`);
      }
    }
    if (broken) continue;
    const said: string[] = [];
    if (other.length) said.push(`its ${[...fields].join(', ')} ${fields.size > 1 || /s$/.test([...fields][0]) ? 'are' : 'is'} different in ${some(other)} than in ${base!.mode.name}${refs.size ? `, because ${[...refs].join(', ')} changes there` : ''}`);
    if (without.length) said.push(`it doesn't exist in ${some(without)}`);
    if (bare.length) said.push(`it is no ${kind} in ${some(bare)}, where the token is set again without its \`$extensions\``);
    if (said.length) out.push({ path, file: def.file, message: `the ${kind} isn't the same in every mode: ${said.join('; ')}` });
  }
  return out;
}
