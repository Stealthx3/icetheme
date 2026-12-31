// SPDX-License-Identifier: MIT
// `icetheme preview`: draws a first layout preview (plan §7) from the pack's layout preset, options and
// default-variant tokens. The SVG has a viewBox, a <title> and a <desc>, and no text, images or animation,
// so it passes rule `preview-layout`; the creator may correct or replace it.
import type { PackModel } from './model.ts';
import { srgbColor, toSrgb, type Color } from './color.ts';
import { vocabulary } from './spec.ts';

const W = 640, H = 360;
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);
const r1 = (n: number) => Math.round(n * 10) / 10;

export interface PreviewOptions { app?: string }

export function drawPreview(model: PackModel, opts: PreviewOptions = {}): string {
  const m = model.manifest ?? {};
  const v = model.variants.find((x) => x.key === 'default') ?? model.variants[0];
  if (!v) throw new Error('the pack has no variants to draw (check it first)');
  const r = v.resolution;
  // hex is always recomputed from the components: a pack's own `hex` string never reaches the SVG
  const color = (id: string) => { const t = r.get(id); if (t?.type !== 'color') return null; try { const c = t.value as Color; return srgbColor(toSrgb(c), typeof c.alpha === 'number' ? c.alpha : 1); } catch { return null; } };
  const fill = (id: string) => { const c = color(id); return c ? `fill="${c.hex}"${c.alpha !== undefined && c.alpha < 1 ? ` fill-opacity="${c.alpha}"` : ''}` : 'fill="#808080"'; };
  const px = (id: string, fb: number) => { const t = r.get(id)?.value as any; return t && typeof t.value === 'number' ? (t.unit === 'rem' ? t.value * 16 : t.value) : fb; };

  const layout = (opts.app && m.layout?.byApp?.[opts.app]) || m.layout || { preset: 'shelf' };
  const presetId: string = layout.preset?.startsWith('app.') ? 'shelf' : layout.preset ?? 'shelf';
  const preset = vocabulary.layoutPresets.find((p: any) => p.id === presetId) ?? vocabulary.layoutPresets[0];
  const param = (k: string) => layout.parameters?.[k] ?? preset.parameters[k]?.default;
  const opt = (k: string) => m.options?.[k] ?? vocabulary.componentOptions.find((o: any) => o.id === k)?.default;

  const radius = Math.min(16, px('radius.card', 8)), ring = Math.max(2, Math.min(6, px('size.focus.width', 2)));
  const nav = opt('navigation.position') as string;
  const aspect = ({ portrait: 4 / 3, square: 1, landscape: 9 / 16, native: 4 / 3 } as Record<string, number>)[opt('card.shape') as string] ?? 4 / 3;
  const focusFx = opt('focus.effect') as string;

  const parts: string[] = [];
  parts.push(`<rect width="${W}" height="${H}" ${fill('color.background')}/>`);
  // navigation
  let x0 = 24, y0 = 24, x1 = W - 24, y1 = H - 24;
  const icons = (xs: number[], ys: number[]) => xs.map((x, i) => `<rect x="${x}" y="${ys[i]}" width="24" height="24" rx="6"/>`).join('');
  if (nav === 'side') { parts.push(`<rect width="72" height="${H}" ${fill('color.surface')}/>`, `<g ${fill('color.text.muted')}>${icons([24, 24, 24, 24], [40, 88, 136, 184])}</g>`); x0 = 96; }
  else if (nav === 'top') { parts.push(`<rect width="${W}" height="56" ${fill('color.surface')}/>`, `<g ${fill('color.text.muted')}>${icons([24, 72, 120, 168], [16, 16, 16, 16])}</g>`); y0 = 80; }
  else if (nav === 'bottom') { parts.push(`<rect y="${H - 56}" width="${W}" height="56" ${fill('color.surface')}/>`, `<g ${fill('color.text.muted')}>${icons([224, 280, 336, 392], [H - 40, H - 40, H - 40, H - 40])}</g>`); y1 = H - 72; }
  // back affordance (always drawn: every screen keeps a way back): in the top bar, or in a strip above the content
  if (nav === 'top') parts.push(`<path d="M${W - 44} 28 l10 -8 v16 z" ${fill('color.text.muted')}/>`);
  else { parts.push(`<path d="M${x0} 32 l10 -8 v16 z" ${fill('color.text.muted')}/>`); y0 = 52; }

  const cards: { x: number; y: number; w: number; h: number }[] = [];
  // a drawing this small can't show six rows: only as many as leave a card at least 24 units high
  const shelf = (top: number, asked: number, avail: number) => {
    const rows = Math.min(asked, Math.max(1, Math.floor((avail + 16) / (24 + 12 + 16))));
    const rowH = rows ? Math.min(140, (avail - (rows - 1) * 16) / rows) : 0;
    const ch = rowH - 12, cw = ch / aspect;
    for (let row = 0; row < rows; row++) {
      const y = top + row * (rowH + 16);
      parts.push(`<rect x="${x0}" y="${y}" width="${r1(Math.min(120, (x1 - x0) / 4))}" height="6" rx="3" ${fill('color.text.subtle')}/>`);
      for (let cx = x0; cx + cw <= x1; cx += cw + 14) cards.push({ x: cx, y: y + 12, w: cw, h: ch });
    }
  };
  if (presetId === 'grid') {
    const cols = param('columns') === 'auto' ? 5 : Number(param('columns'));
    if (param('sidebar')) { parts.push(`<rect x="${x0}" y="${y0}" width="120" height="${y1 - y0}" rx="${radius}" ${fill('color.surface')}/>`); x0 += 136; }
    const cw = (x1 - x0 - (cols - 1) * 14) / cols, ch = cw * aspect;
    for (let y = y0; y + ch <= y1; y += ch + 14) for (let c = 0; c < cols; c++) cards.push({ x: x0 + c * (cw + 14), y, w: cw, h: ch });
  } else if (presetId === 'hero' || (presetId === 'shelf' && param('hero'))) {
    const frac = presetId === 'hero' ? ({ third: 1 / 3, half: 1 / 2, full: 1 } as Record<string, number>)[param('hero.height') as string] ?? 0.5 : 0.4;
    const hh = (y1 - y0) * frac;
    parts.push(`<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${r1(hh)}" rx="${radius}" ${fill('color.surface.raised')}/>`);
    parts.push(`<rect x="${x0 + 20}" y="${r1(y0 + hh - 52)}" width="160" height="10" rx="5" ${fill('color.text')}/>`, `<rect x="${x0 + 20}" y="${r1(y0 + hh - 32)}" width="96" height="16" rx="8" ${fill('color.accent')}/>`);
    const rows = presetId === 'hero' ? Number(param('rows.visible')) : Math.max(1, Number(param('rows.visible')) - 1);
    if (frac < 1) shelf(y0 + hh + 16, rows, y1 - y0 - hh - 16);
  } else if (presetId === 'detail') {
    const pos = param('art.position') as string;
    const aw = (y1 - y0) / aspect;
    if (pos === 'background') parts.push(`<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${radius}" ${fill('color.surface.raised')}/>`, `<rect x="${x0}" y="${y0}" width="${x1 - x0}" height="${y1 - y0}" rx="${radius}" ${fill('color.scrim')}/>`);
    else cards.push({ x: pos === 'right' ? x1 - aw : x0, y: y0, w: aw, h: y1 - y0 });
    const tx = pos === 'left' ? x0 + aw + 24 : x0 + 24;
    parts.push(`<rect x="${tx}" y="${y0 + 16}" width="200" height="14" rx="7" ${fill('color.text')}/>`);
    for (let i = 0; i < 4; i++) parts.push(`<rect x="${tx}" y="${y0 + 48 + i * 18}" width="${220 - i * 24}" height="8" rx="4" ${fill('color.text.muted')}/>`);
    parts.push(`<rect x="${tx}" y="${y0 + 140}" width="104" height="28" rx="${Math.min(radius, 14)}" ${fill('color.accent')}/>`);
  } else shelf(y0, Number(param('rows.visible') ?? 3), y1 - y0);

  // cards, then the focus treatment on the first one
  parts.push(`<g ${fill('color.surface.raised')}>${cards.map((c) => `<rect x="${r1(c.x)}" y="${r1(c.y)}" width="${r1(c.w)}" height="${r1(c.h)}" rx="${radius}"/>`).join('')}</g>`);
  const f = cards[0], focus = color('color.focus') ?? color('color.accent');
  if (f && focus) {
    const g = ring + 2;
    if (focusFx === 'glow') parts.push(`<rect x="${r1(f.x - g * 2)}" y="${r1(f.y - g * 2)}" width="${r1(f.w + g * 4)}" height="${r1(f.h + g * 4)}" rx="${radius + g * 2}" fill="${focus.hex}" fill-opacity="0.25"/>`);
    if (focusFx === 'fill') parts.push(`<rect x="${r1(f.x)}" y="${r1(f.y)}" width="${r1(f.w)}" height="${r1(f.h)}" rx="${radius}" fill="${focus.hex}" fill-opacity="0.35"/>`);
    else parts.push(`<rect x="${r1(f.x - g)}" y="${r1(f.y - g)}" width="${r1(f.w + 2 * g)}" height="${r1(f.h + 2 * g)}" rx="${radius + g}" fill="none" stroke="${focus.hex}" stroke-width="${ring}"/>`);
  }

  const name = String(m.name ?? m.id ?? 'Pack');
  const desc = `The ${presetId} layout${presetId === 'shelf' && param('hero') ? ' with a hero' : ''} with ${nav === 'hidden' ? 'hidden' : `${nav}`} navigation, ${cards.length} placeholder cards and the focus treatment (${focusFx}) on the first card, in the pack's default colours.`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${W} ${H}" width="${W}" height="${H}">\n  <title>${esc(name)}: layout preview</title>\n  <desc>${esc(desc)}</desc>\n  ${parts.join('\n  ')}\n</svg>\n`;
}
