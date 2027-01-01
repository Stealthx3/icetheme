// SPDX-License-Identifier: MIT
// Colour pairs of IceBreaker's and IceFin's packs that are too weak, and the closest colours found that fix them.
// A proposal only: nothing reads these values but the page that shows them (docs/themes/contrast-proposals.md).
// A colour is a hex value, or `#rrggbb@strength` over its ground. A pair is measured on every ground listed.

/** `finds`: the checker's findings this row answers, as [role, ground, variant]. `floor`: the closest that only clears the checker. `mark`: a ring, line or dot, so 3:1 is enough. `inner`: a ring that stays inside the proposed one. */
const row = (pair, mode, before, after, change, more = {}) => ({ pair, mode, need: more.mark ? 3 : 4.5, before: { fg: before[0], on: before[1] }, after: { fg: after[0], on: after[1] }, change, ...more });
const find = (fg, bg, variant = 'default') => [`color.${fg}`, `color.${bg}`, variant];

const ibD = ['#13141a', '#050507', '#1c1e26'], ibL = ['#f3f4f8', '#fbfbfd', '#e9ebf0'];
const plL = ['#ffffff', '#ececec', '#f7f8f9'], plD = ['#2a2d31', '#1c1e21', '#33373c'];
// Where Plaza also draws a focus ring in light mode: the field's own stripes (text at 3.5%), an empty channel and the bottom bar.
const plRing = [...plL, '#e6e6e6', '#e3e6e9', '#d0d1d8'];
const acL = ['#171d25', '#0c1117', '#23262e'], acD = ['#0e141b', '#06090d', '#171d25'];
const blL = ['#202020', '#101010'], blD = ['#121212', '#000000', '#181818'];
const msD = ['#1f2326', '#111315', '#2a2f33'];
// Mosaic's light field from the top to 82% of the height, and its white panels.
const msTiles = ['#dedee0', '#c4c4c6', '#a2a1a4', '#9d9c9f']; // the field behind the home tiles, 25% to 86% of the height
const msRing = ['#ffffff', '#ececee', '#dcdcde', '#c4c4c6', '#a2a1a4'];

export const packs = [
  { id: 'icebreaker-default', name: 'IceBreaker, default look', rows: [
    row('Text on the accent', 'dark', ['#ffffff', ['#40c6d6']], ['#050507', ['#40c6d6']], 'The text takes the page\'s own near-black; the accent stays', { finds: [find('text.on-accent', 'accent')] }),
    row('Info', 'dark', ['#5c6bc0', ibD], ['#6e81d1', ibD], 'info', { finds: [find('status.info', 'surface')], floor: '#6579ce' }),
    row('Success', 'light', ['#388e3c', ibL], ['#2e792b', ibL], 'success', { finds: [find('status.success', 'surface', 'scheme=light')], floor: '#337f2f' }),
    row('Destructive', 'light', ['#e53935', ibL], ['#d40f1e', ibL], 'difficulty', { finds: [find('status.error', 'surface', 'scheme=light')], floor: '#d92325' }),
    row('Accent as text', 'light', ['#007c91', ibL], ['#107489', ibL], 'primary', { floor: '#087a90' }),
    row('Faint text', 'dark', ['#e6e8ec@0.45', ibD], ['#e6e8ec@0.52', ibD], 'textMute: 52% instead of 45%'),
    row('Faint text', 'light', ['#1c1b1f@0.55', ibL], ['#1c1b1f@0.63', ibL], 'textMute: 63% instead of 55%'),
  ] },
  { id: 'icefin-plaza', name: 'IceFin: Plaza', rows: [
    row('Focus ring', 'light', ['#34bdf2', plRing], ['#027ea8', plRing], 'focus, in light mode only', { mark: true, finds: [find('focus', 'background'), find('focus', 'surface')], floor: '#1292c2' }),
    row('Text on the accent', 'light', ['#ffffff', ['#34bdf2']], ['#062433', ['#34bdf2']], 'onAccent takes the dark mode\'s own value; the accent stays', { finds: [find('text.on-accent', 'accent')] }),
    row('Text on the focus colour', 'light', ['#ffffff', ['#34bdf2']], ['#ffffff', ['#027ea8']], 'nothing more: the text stays white'),
    row('Ring of a focused round button', 'light', ['#34bdf2@0.35', plRing], ['#027ea8', plRing], 'lines 130, 451, 562, 927 and 1051 (and 79, at 50%): the ring at full strength', { mark: true }),
    row('Ring of a focused round button', 'dark', ['#34bdf2@0.35', plD], ['#34bdf2', plD], 'the same lines; the colour stays', { mark: true }),
    row('Ring of a focused or hovered pill, tab or row', 'light', ['#34bdf2', ['#ffffff', '#f7f8f9']], ['#027ea8', ['#ffffff', '#f7f8f9']], 'lines 170, 294, 544, 561, 866, 1127, 1181 and 1402: focus instead of accent', { mark: true }),
    row('Error', 'light', ['#e0514a', plL], ['#c83031', plL], 'error', { finds: [find('status.error', 'surface')], floor: '#d5403f' }),
    row('Error', 'dark', ['#e0514a', plD], ['#fb7768', plD], 'error, a value of its own for dark', { finds: [find('status.error', 'surface', 'scheme=dark')], floor: '#f1685d' }),
    row('Secondary text', 'light', ['#3a4148@0.66', plL], ['#3a4148@0.76', plL], 'textSecondary: 76% instead of 66%'),
    row('Strong accent', 'light', ['#1b8fd6', plL], ['#0270ad', plL], 'accentStrong', { floor: '#007cbf' }),
    row('Strong accent', 'dark', ['#1b8fd6', plD], ['#3aa7ee', plD], 'accentStrong, a value of its own for dark', { floor: '#2b9be1' }),
  ] },
  { id: 'icefin-almanac', name: 'IceFin: Almanac', rows: [
    row('Time on the "now" colour', 'light', ['#ffffff', ['#ff5a3c']], ['#0a1a33', ['#ff704f']], 'line 241: the theme\'s own dark text'),
    row('Now line, recording dot', 'light', ['#ff5a3c', ['#1e4c96']], ['#ff704f', ['#1e4c96']], 'nowLine; dark mode passes with either', { mark: true }),
    row('Lyrics not yet sung', 'light', ['#eef3ff@0.45', ['#071a3d']], ['#eef3ff@0.5', ['#071a3d']], 'line 203: 50% instead of 45%'),
    row('Lyrics not yet sung', 'dark', ['#eef3ff@0.45', ['#02081a']], ['#eef3ff@0.5', ['#02081a']], 'the same line'),
    row('Second line of a played song', 'light', ['#657695', ['#112e60']], ['#929cb1', ['#112e60']], 'lines 213 and 214: full text colour in a played row, which stays at 60%'),
    row('Second line of a played song', 'dark', ['#606b81', ['#091c42']], ['#9095a3', ['#091c42']], 'lines 213 and 214: full text colour in a played row, which stays at 60%'),
  ] },
  { id: 'icefin-arcade', name: 'IceFin: Arcade', rows: [
    row('Text on the accent', 'light', ['#ffffff', ['#1a9fff']], ['#04121f', ['#1a9fff']], 'onAccent and onFocus take the dark mode\'s own value, in lines 627, 689, 876 and 908 too; the accent stays', { finds: [find('text.on-accent', 'accent')] }),
    row('Focused button, stock pages', 'dark', ['#04121f', ['#3d4450']], ['#ffffff', ['#3d4450']], 'lines 269, 451, 488, 493 and 518: white in both modes, as light mode has it today'),
    row('First button of the details page', 'both', ['#ffffff', ['#59bf40', '#2f9a2a', '#6bd150', '#36ad30']], ['#04121f', ['#59bf40', '#2f9a2a', '#6bd150', '#36ad30']], 'line 727: the same dark text; the green stays'),
    row('Error', 'light', ['#e0453a', acL], ['#f15a47', acL], 'error', { finds: [find('status.error', 'surface')], floor: '#e75040' }),
    row('Error', 'dark', ['#e0453a', acD], ['#f15a47', acD], 'the same value', { finds: [find('status.error', 'surface', 'scheme=dark')], floor: '#e1463b' }),
  ] },
  { id: 'icefin-baseline', name: 'IceFin: Baseline', rows: [
    row('Text on the accent', 'both', ['#ffffff', ['#00a4dc']], ['#000000@0.87', ['#00a4dc']], 'lines 120, 222, 279 and 309: the theme\'s own text on the accent'),
    row('Error', 'light', ['#c62828', blL], ['#e7564e', blL], 'error', { finds: [find('status.error', 'surface')], floor: '#e7564e' }),
    row('Error', 'dark', ['#c62828', blD], ['#e7564e', blD], 'the same value', { finds: [find('status.error', 'surface', 'scheme=dark')], floor: '#de473f' }),
    row('Lyrics not yet sung', 'both', ['#ffffff@0.35', ['#101010']], ['#ffffff@0.45', ['#101010']], 'line 338: 45% instead of 35%'),
    row('Button under the pointer', 'both', ['#ffffff@0.7', ['#616161']], ['#ffffff@0.7', ['#575757']], 'line 81: a slightly darker ground'),
    row('Large white letters on a card', 'both', ['#ffffff', ['#44bae1']], ['#ffffff', ['#22a0c8']], 'kit.js line 234, second colour', { mark: true, large: true }),
    row('Large white letters on a card', 'both', ['#ffffff', ['#00a4db']], ['#ffffff', ['#009fd6']], 'kit.js line 234, third colour', { mark: true, large: true }),
  ] },
  { id: 'icefin-harbor', name: 'IceFin: Harbor', rows: [
    row('White on the accent and focus', 'both', ['#ffffff', ['#0f85a5']], ['#ffffff', ['#1480a1']], 'cyan, a shade darker', { finds: [find('text.on-accent', 'accent'), find('text.on-accent', 'accent', 'scheme=dark')] }),
    row('Focus on the middle of the backdrop', 'light', ['#0f85a5', ['#083c51']], ['#1480a1', ['#023145']], 'glow and backdropTop, darker, as the cyan can\'t get lighter', { mark: true }),
  ] },
  { id: 'icefin-mosaic', name: 'IceFin: Mosaic', rows: [
    row('Text on the white panels', 'dark', ['#f2f3f3', ['#ffffff']], ['#f2f3f3', ['#1f2326']], 'mosaicPanel takes the dark mode\'s own surface (22 places)'),
    row('White on green', 'both', ['#ffffff', ['#009a00']], ['#ffffff', ['#008a00']], 'green', { finds: [find('text.on-accent', 'accent'), find('text.on-accent', 'accent', 'scheme=dark')] }),
    row('Text on the focus colour', 'dark', ['#ffffff', ['#009a00']], ['#111315', ['#009a00']], 'onFocus takes the page\'s own near-black; focus keeps #009a00, as a value of its own'),
    row('Focus ring', 'light', ['#009a00', msRing], ['#106000', msRing], 'focus, in light mode; the rings read focus instead of tile', { mark: true }),
    row('Ring of a focused home tile', 'light', ['#ffffff', msTiles], ['#1f2326', msTiles], 'line 543: the white ring stays, with a thin line in the theme\'s own charcoal outside it', { mark: true, inner: '#ffffff' }),
    row('Error', 'dark', ['#c8372d', msD], ['#f16c5b', msD], 'error, a value of its own for dark', { finds: [find('status.error', 'surface', 'scheme=dark')], floor: '#e45e4e' }),
  ] },
  { id: 'icefin-orbit', name: 'IceFin: Orbit', rows: [
    row('Text straight on the sky', 'light', ['#fbfef9', ['#cce18a', '#a1a8b6']], ['#fbfef9', ['#353d45']], 'lines 489, 548 and 591: the text gets the theme\'s own panel under it; the sky stays'),
    row('Initials on their tile', 'both', ['#16300a', ['#3f6e0c']], ['#16300a', ['#63a03a']], 'lines 107 and 330: a lighter dark end'),
    row('Recording mark on what is on now', 'both', ['#ff7a6b', ['#5f6b74', '#48525a']], ['#ffac9e', ['#5f6b74', '#48525a']], 'line 624', { mark: true }),
    row('Error', 'light', ['#d64541', ['#353d45']], ['#ff8173', ['#353d45']], 'error', { finds: [find('status.error', 'surface')], floor: '#ff8173' }),
    row('Error', 'dark', ['#d64541', ['#1d2227']], ['#e7594e', ['#1d2227']], 'error, a value of its own for dark', { finds: [find('status.error', 'surface', 'scheme=dark')], floor: '#e7594e' }),
  ] },
];

/** IceRom's stock status colours in light mode, which eight of its themes use: one new set for seven, one for Handheld. */
export const icerom = {
  themes: ['default', 'aurora', 'phosphor', 'cabinet', 'ember', 'neon', 'carbon', 'handheld'],
  today: { success: '#15a34a', warning: '#ca8a04', error: '#dc2626', info: '#2563eb' },
  stock: { success: '#09752b', warning: '#8a5b00', error: '#cc0316', info: '#2458e4' },
  handheld: { success: '#125924', warning: '#694600', error: '#9f000d', info: '#1038ce' },
  floor: { stock: { success: '#12792f', warning: '#8f5f00', error: '#d20b1c', info: '#235de8' }, handheld: { success: '#045d21', warning: '#6e4800', error: '#a4020e', info: '#123cd1' } },
};
