// SPDX-License-Identifier: MIT
// What the plan and the fixtures say about one theme, without a browser: its screens, its loud control, and the
// corrections its pack is ahead of the app by. test/screens.test.ts checks it in npm test.

/** One theme's run: the app's common part with the theme's own on top, and its parts filled into the steps. */
export function pickTheme(plan, app, theme) {
  const common = plan.apps[app]; if (!common) throw new Error(`the plan has no app ${app}: ${Object.keys(plan.apps).join(', ')}`);
  const own = common.themes[theme]; if (!own) throw new Error(`the plan has no theme ${theme} for ${app}: ${Object.keys(common.themes).join(', ')}`);
  const { themes, screens, ...rest } = common, { parts = {}, skip = [], ...mine } = own;
  const part = (s) => s?.replace(/<(\w+)>/g, (_, k) => { if (!parts[k]) throw new Error(`${theme} has no part ${k}`); return parts[k]; });
  return {
    ...rest, theme, ...mine,
    screens: screens.filter((s) => !skip.includes(s.id)).map((s) => {
      const steps = typeof s.steps === 'string' ? parts[s.steps.slice(1, -1)] : s.steps;
      if (s.steps && !steps) throw new Error(`${theme} has no steps for ${s.id}`);
      // a theme that names no sign of a finished screen only gets the usual wait
      const wait = s.wait && (/^<(\w+)>$/.exec(s.wait) && !parts[s.wait.slice(1, -1)] ? undefined : part(s.wait));
      return { ...s, ...(s.wait ? { wait } : {}), ...(steps ? { steps: steps.map((x) => ({ ...x, ...(x.click ? { click: part(x.click) } : {}), ...(x.wait ? { wait: part(x.wait) } : {}) })) } : {}) };
    }),
  };
}

/** A loud value for one of IceRom's targets, or null when its kind can't be made loud. */
export function loudValue(t) {
  const n = t.target.name;
  if (t.type === 'color') return t.target.format?.startsWith('rgb-channels') ? '255,0,255' : '#ff00ff';
  return { dimension: '37px', typography: '37px', gradient: 'linear-gradient(#ff00ff, #ff00ff)', shadow: '0 0 0 9px #ff00ff', fontFamily: 'monospace' }[t.type] ?? (n.endsWith('-opacity') ? '0.1' : null);
}
/**
 * IceRom's stock look with every value turned loud that the pack has to set. The selectors are as strong as the app's own
 * and come after them; the pack's are stronger, since they also name data-ice-pack. What the pack leaves to the app (no
 * value in the fixture) stays as it is.
 */
export function loudSheet(targets, mode) {
  const set = [], left = [];
  for (const t of targets) { if (!t.target.name.startsWith('--') || t.values[mode] === null) continue; const v = loudValue(t); if (v === null) left.push(t.target.name); else set.push([t.target.name, v]); }
  const rule = (sel, some) => `${sel} {${some.map(([n, v]) => `${n}:${v}`).join(';')}}`, vuetify = ([n]) => n.startsWith('--v-');
  return { css: [rule(`.r-v2.r-v2-${mode}, .r-v2-${mode} .r-v2`, set.filter((x) => !vuetify(x))), rule(`:root .v-theme--${mode}`, set.filter(vuetify))].join('\n'), count: set.length, left };
}

/** The corrections a pack carries ahead of its app (fixture.ahead), as a sheet for the app's own look. */
export function aheadSheet(ahead, mode) {
  const rgb = (hex) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16)).join(',');
  const all = [...Object.entries(ahead.vuetify).map(([n, v]) => [`--v-theme-${n}`, rgb(v)]), ['--v-medium-emphasis-opacity', ahead.mediumEmphasis[mode]]];
  return `.v-theme--${mode} {${all.map(([n, v]) => `${n}:${v} !important`).join(';')}}`;
}

/** The colours a named-colours patch adds to its theme's tokens.json; a line that only gains a comma isn't one. */
export function patchNames(patch) {
  const part = patch.slice(patch.search(/^diff --git a\/\S+tokens\.json/m)), names = (sign) => [...part.matchAll(new RegExp(`^\\${sign}\\s+"(\\w+)": "`, 'gm'))].map((m) => m[1]);
  const before = new Set(names('-'));
  return names('+').filter((n) => !before.has(n));
}
