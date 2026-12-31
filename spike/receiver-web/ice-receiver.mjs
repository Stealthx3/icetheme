// SPDX-License-Identifier: MIT
// Phase 3 spike: a throwaway web receiver. It loads a compiled pack, checks it (R2: format, spec minor,
// hash), picks a variant (R4.1), lays the receiver overlay on it (R4.2), maps roles onto an app's own
// variables through an app profile (R4.4), lays the user's overrides on top (R4.5) and applies the result
// atomically as one stylesheet (R9). It runs unchanged in a browser and in Node 22 (Web Crypto in both).
//
// Not done here, on purpose (Phase 4 work, listed in spike/GAPS.md): schema validation (R2.1 needs a
// validator small enough for a page), asset hashes, run-time fit reports, reduced motion, sanitizing
// extension CSS, reserved-command checks.

export const SPEC_MINORS = ['0.1', '0.2'];

/** RFC 8785 canonical JSON, the same rules as src/jcs.ts. */
export function canonicalize(value) {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean': return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('JCS: numbers must be finite');
      return JSON.stringify(value);
    case 'string': return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) return `[${value.map(canonicalize).join(',')}]`;
      const keys = Object.keys(value).filter((k) => value[k] !== undefined).sort();
      return `{${keys.map((k) => `${JSON.stringify(k)}:${canonicalize(value[k])}`).join(',')}}`;
    }
    default: throw new TypeError(`JCS: cannot serialise a ${typeof value}`);
  }
}

async function sha256Hex(text) {
  const digest = await globalThis.crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(digest)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

/** R2 without the schema step: format, spec minor and hash. Returns a list of problems (empty: usable). */
export async function verify(doc, specs = SPEC_MINORS) {
  const problems = [];
  if (!doc || doc.format !== 'icetheme-compiled') return [{ rule: 'schema', message: 'not a compiled pack' }];
  const minor = /^(\d+)\.(\d+)/.exec(String(doc.spec))?.slice(1, 3).join('.');
  if (!specs.includes(minor)) problems.push({ rule: 'integrity', message: `spec ${doc.spec} is not supported` });
  const { hash, ...rest } = doc;
  const want = `sha256:${await sha256Hex(canonicalize(rest))}`;
  if (want !== hash) problems.push({ rule: 'integrity', message: 'hash does not match' });
  return problems;
}

/** The variant key for the active contexts, as the compiler writes it (src/resolver.ts variantKey). */
export function variantKey(doc, contexts = {}) {
  const parts = [];
  for (const [name, m] of Object.entries(doc.modifiers ?? {})) {
    const c = contexts[name];
    if (c && c !== m.default && m.contexts.includes(c)) parts.push(`${name}=${c}`);
  }
  return parts.length ? parts.join(',') : 'default';
}

// ---------- values to CSS ----------
const num = (n) => String(Math.round(n * 10000) / 10000);
const dim = (d) => (typeof d === 'number' ? `${num(d)}px` : `${num(d.value)}${d.unit}`);
export function cssColor(c) {
  if (c.colorSpace === 'srgb' && (c.alpha ?? 1) === 1 && c.hex) return c.hex;
  const a = c.alpha ?? 1;
  if (c.colorSpace === 'srgb') return `rgb(${c.components.map((x) => num(x * 255)).join(' ')}${a !== 1 ? ` / ${num(a)}` : ''})`;
  return `color(${c.colorSpace} ${c.components.map(num).join(' ')}${a !== 1 ? ` / ${num(a)}` : ''})`;
}
const fam = (f) => [f].flat().map((x) => (/^[a-z-]+$/.test(x) ? x : `"${x.replace(/"/g, '')}"`)).join(', ');

/** One token as CSS custom properties: name → value. Composites get one property per part. */
export function cssEntries(name, tok) {
  const v = tok.value;
  switch (tok.type) {
    case 'color': return [[name, cssColor(v)]];
    case 'dimension': return [[name, dim(v)]];
    case 'duration': return [[name, `${num(v.value)}${v.unit}`]];
    case 'number': return [[name, num(v)]];
    case 'cubicBezier': return [[name, `cubic-bezier(${v.map(num).join(', ')})`]];
    case 'fontFamily': return [[name, fam(v)]];
    case 'fontWeight': return [[name, String(v)]];
    case 'transition': return [[name, `${num(v.duration.value)}${v.duration.unit} cubic-bezier(${v.timingFunction.map(num).join(', ')}) ${num(v.delay.value)}${v.delay.unit}`]];
    case 'shadow': {
      const one = (s) => `${s.inset ? 'inset ' : ''}${dim(s.offsetX)} ${dim(s.offsetY)} ${dim(s.blur)} ${dim(s.spread)} ${cssColor(s.color)}`;
      return [[name, [v].flat().map(one).join(', ')]];
    }
    case 'typography': return [
      [`${name}-font-family`, fam(v.fontFamily)],
      [`${name}-font-size`, dim(v.fontSize)],
      [`${name}-font-weight`, String(v.fontWeight)],
      [`${name}-line-height`, num(v.lineHeight)],
      [`${name}-letter-spacing`, dim(v.letterSpacing)],
      [name, `${v.fontWeight} ${dim(v.fontSize)}/${num(v.lineHeight)} ${fam(v.fontFamily)}`],
    ];
    default: return [];
  }
}

export const iceName = (path, prefix = '--ice-') => prefix + path.replace(/\./g, '-');

/** One token as the value for one target. A target `name|part` takes one part of a composite (`fontSize`). */
function targetEntries(target, tok) {
  const [name, part] = target.split('|');
  if (part && tok.type === 'typography') {
    const m = { fontFamily: 'font-family', fontSize: 'font-size', fontWeight: 'font-weight', lineHeight: 'line-height', letterSpacing: 'letter-spacing' }[part];
    const hit = cssEntries('x', tok).find(([n]) => n === `x-${m}`);
    return hit ? [[name, hit[1]]] : [];
  }
  return cssEntries(name, tok).filter(([n]) => n === name);
}

/** The flat token map for one variant: variant → receiver overlay → user overrides (R4 layers 1, 2, 5). */
export function tokensFor(doc, key, receiver = 'web', user = {}) {
  const tokens = { ...(doc.variants[key] ?? doc.variants.default) };
  Object.assign(tokens, doc.overlays?.[receiver]?.[key] ?? {});
  for (const [path, value] of Object.entries(user)) if (tokens[path]) tokens[path] = { ...tokens[path], value };
  return tokens;
}

/**
 * The custom properties for one variant: every token under the profile's prefix (`--ice-`), then the
 * profile's role targets, app tokens, derivations and aliases (R4 layer 4). Returns { vars, unmapped }.
 */
export function varsFor(tokens, profile) {
  const prefix = profile?.targetPrefix ?? '--ice-';
  const vars = new Map();
  for (const [path, tok] of Object.entries(tokens)) {
    if (path.startsWith('app.') && profile && !path.startsWith(`app.${profile.app}.`)) continue;
    for (const [n, v] of cssEntries(iceName(path, prefix), tok)) vars.set(n, v);
  }
  const unmapped = [];
  if (profile) {
    for (const [role, targets] of Object.entries(profile.roles ?? {})) {
      if (!tokens[role]) { unmapped.push(role); continue; }
      for (const t of targets) for (const [n, v] of targetEntries(t, tokens[role])) vars.set(n, v);
    }
    for (const at of profile.appTokens ?? []) {
      const tok = tokens[at.path] ?? (at.fallback?.role ? tokens[at.fallback.role] : at.fallback?.value !== undefined ? { type: at.type, value: at.fallback.value } : null);
      if (tok) for (const t of at.targets ?? []) for (const [n, v] of targetEntries(t, tok)) vars.set(n, v);
    }
    for (const d of profile.derive ?? []) {
      const v = derive(tokens, d.from);
      if (v != null) vars.set(d.target, v);
    }
    for (const [alias, target] of Object.entries(profile.aliases ?? {})) if (!vars.has(alias)) vars.set(alias, `var(${target})`);
  }
  return { vars, unmapped };
}

/**
 * The whole stylesheet. With `profile.contextSelectors` (spike extension: variant key → selectors) every
 * listed variant gets its own block, so the app's own mode switch picks among them with no script; without
 * it, one block for the variant the active contexts select.
 */
export function buildSheet(doc, { receiver = 'web', contexts = {}, profile, user = {}, selector = ':root' } = {}) {
  const blocks = [];
  let unmapped = [];
  const keys = profile?.contextSelectors ? Object.keys(profile.contextSelectors).filter((k) => doc.variants[k]) : [variantKey(doc, contexts)];
  for (const key of keys) {
    const built = varsFor(tokensFor(doc, key, receiver, user), profile);
    unmapped = built.unmapped;
    const sel = profile?.contextSelectors ? [profile.contextSelectors[key]].flat().join(',\n') : selector;
    blocks.push(toCss(built.vars, sel));
  }
  return { css: blocks.join('\n'), keys, unmapped };
}

/** Kept for callers that want one variant's values only. */
export function buildValues(doc, { receiver = 'web', contexts = {}, profile, user = {} } = {}) {
  const key = variantKey(doc, contexts);
  return { key, ...varsFor(tokensFor(doc, key, receiver, user), profile) };
}

// ---------- the few derivations app profiles need (OKLab mix, alpha), enough for the spike ----------
const lin = (c) => (c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4);
const gam = (c) => (c <= 0.0031308 ? 12.92 * c : 1.055 * c ** (1 / 2.4) - 0.055);
function toOklab([r, g, b]) {
  [r, g, b] = [r, g, b].map(lin);
  const l = Math.cbrt(0.4122214708 * r + 0.5363325363 * g + 0.0514459929 * b);
  const m = Math.cbrt(0.2119034982 * r + 0.6806995451 * g + 0.1073969566 * b);
  const s = Math.cbrt(0.0883024619 * r + 0.2817188376 * g + 0.6299787005 * b);
  return [0.2104542553 * l + 0.793617785 * m - 0.0040720468 * s, 1.9779984951 * l - 2.428592205 * m + 0.4505937099 * s, 0.0259040371 * l + 0.7827717662 * m - 0.808675766 * s];
}
function fromOklab([L, a, b]) {
  const l = (L + 0.3963377774 * a + 0.2158037573 * b) ** 3, m = (L - 0.1055613458 * a - 0.0638541728 * b) ** 3, s = (L - 0.0894841775 * a - 1.291485548 * b) ** 3;
  return [4.0767416621 * l - 3.3077115913 * m + 0.2309699292 * s, -1.2684380046 * l + 2.6097574011 * m - 0.3413193965 * s, -0.0041960863 * l - 0.7034186147 * m + 1.707614701 * s].map((c) => Math.min(1, Math.max(0, gam(c))));
}
function derive(tokens, from) {
  const col = (id) => tokens[id]?.type === 'color' ? tokens[id].value : null;
  if (from.role && !from.derive) return tokens[from.role] ? cssEntries('x', tokens[from.role])[0]?.[1] : null;
  if (from.value !== undefined) return String(from.value);
  if (from.derive === 'mix') {
    const a = col(from.of), b = col(from.toward);
    if (!a || !b) return null;
    const A = toOklab(a.components), B = toOklab(b.components), t = from.amount;
    return cssColor({ colorSpace: 'srgb', components: fromOklab(A.map((x, i) => x + (B[i] - x) * t)) });
  }
  if (from.derive === 'contrast-pick') {
    const bg = col(from.against);
    if (!bg) return null;
    const lum = (rgb) => { const [r, g, b] = rgb.map(lin); return 0.2126 * r + 0.7152 * g + 0.0722 * b; };
    const ratio = (a, b) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    const hex = (h) => [1, 3, 5].map((i) => parseInt(h.slice(i, i + 2), 16) / 255);
    const cands = from.candidates ?? ['#ffffff', '#000000'];
    return cands.reduce((best, c) => (ratio(lum(hex(c)), lum(bg.components)) > ratio(lum(hex(best)), lum(bg.components)) ? c : best), cands[0]);
  }
  if (from.derive === 'channels') { // spike extension: "R G B" (IceFin's -channel) or "R,G,B" (Vuetify's --v-theme-*)
    const a = col(from.of);
    return a ? a.components.map((x) => Math.round(x * 255)).join(from.separator ?? ' ') : null;
  }
  if (from.derive === 'alpha') {
    const a = col(from.of);
    return a ? cssColor({ ...a, alpha: from.amount }) : null;
  }
  return null;
}

export function toCss(vars, selector = ':root') {
  return `${selector} {\n${[...vars].map(([n, v]) => `  ${n}: ${v};`).join('\n')}\n}\n`;
}

/**
 * Loads, checks and applies a compiled pack in a page (R2, R4, R9). The stylesheet is built in full
 * first, then swapped in with one assignment; on any failure the previous stylesheet stays.
 * Returns { ok, problems, key, ms }.
 */
export async function applyCompiled(doc, { document: d = globalThis.document, id = 'ice-theme', selector = ':root', ...opts } = {}) {
  const t0 = globalThis.performance?.now?.() ?? Date.now();
  const problems = await verify(doc);
  if (problems.length) return { ok: false, problems };
  let css, key;
  try {
    const built = buildSheet(doc, { ...opts, selector });
    key = built.keys.join(' ');
    css = built.css;
  } catch (e) {
    return { ok: false, problems: [{ rule: 'apply', message: String(e) }] };
  }
  let el = d.getElementById(id);
  if (!el) { el = d.createElement('style'); el.id = id; }
  d.head.appendChild(el); // last in <head>, so it wins over the app's own token sheet
  el.textContent = css;
  d.documentElement.dataset.icePack = `${doc.pack.id}@${doc.pack.version}`;
  d.documentElement.dataset.iceVariant = key;
  const ms = (globalThis.performance?.now?.() ?? Date.now()) - t0;
  return { ok: true, problems: [], key, ms };
}
