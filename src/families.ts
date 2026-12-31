// SPDX-License-Identifier: MIT
// Which capability families (spec/registry/capabilities.json) a pack uses, and why.
import type { PackModel } from './model.ts';
import { registry, TRUST_LEVELS, type Trust } from './spec.ts';

export function familiesUsed(model: PackModel): Map<string, string[]> {
  const out = new Map<string, string[]>();
  const use = (fam: string, why: string) => { const l = out.get(fam) ?? []; if (!l.includes(why)) l.push(why); out.set(fam, l); };
  const m = model.manifest ?? {};
  for (const d of model.union.values()) {
    const t = d.type;
    if (t === 'color') use('color', d.path);
    else if (t === 'typography' || t === 'fontFamily' || t === 'fontWeight') use('typography', d.path);
    else if (t === 'shadow') use('elevation', d.path);
    else if (t === 'duration' || t === 'cubicBezier' || t === 'transition') use('motion-basics', d.path);
    else if (t === 'dimension' || /^(radius|size|opacity)\./.test(d.path)) use('shape', d.path);
    if (d.ext['org.icesuite.animation']) use('animations', d.path);
    if (d.ext['org.icesuite.effect']) use('effects', d.path);
  }
  if (Array.isArray(m.fonts) && m.fonts.length) use('fonts', 'fonts');
  for (const [k, v] of Object.entries<any>(m.options ?? {})) {
    if (k === 'density') use('density', 'options.density');
    else if (k === 'focus.effect') use('focus-effects', 'options.focus.effect');
    else use('component-options', `options.${k}`);
    void v;
  }
  if (m.layout) use('layout-presets', 'layout');
  for (const k of Object.keys(m.slots ?? {})) {
    if (/^(background\.|wallpaper$)/.test(k)) use('backgrounds', `slots.${k}`);
    else if (/^music\.|^app\.[a-z0-9-]+\.music\./.test(k)) use('music', `slots.${k}`);
    else if (k === 'font.files') use('fonts', `slots.${k}`);
    else use('image-slots', `slots.${k}`);
  }
  if (Object.keys(m.sounds ?? {}).length) use('sounds', 'sounds');
  if (Object.keys(m.haptics ?? {}).length) use('haptics', 'haptics');
  if (model.plan.modifiers.some((x) => x.name === 'input')) use('input-contexts', 'resolver: input');
  if (m.actions) use('scripted-actions', 'actions');
  if (m.extensions?.web?.length) use('web-css', 'extensions.web');
  if (m.extensions?.qml?.length) use('qml-extensions', 'extensions.qml');
  if (m.extensions?.shaders?.length) use('shaders', 'extensions.shaders');
  if (Array.isArray(m.preferences) && m.preferences.length) use('preference-pages', 'preferences');
  return out;
}

/** The lowest trust level whose capabilities cover every family used. */
export function minTrust(families: Iterable<string>): Trust {
  let level = 0;
  for (const f of families) {
    const fam = registry.families.find((x) => x.id === f);
    if (fam) level = Math.max(level, TRUST_LEVELS.indexOf(fam.minTrust));
  }
  return TRUST_LEVELS[level];
}

export const familyVersion = (id: string) => registry.families.find((f) => f.id === id)?.version ?? 1;
