// SPDX-License-Identifier: MIT
// Pages with a pinned part, and what each must draw (review of #15, findings 2 and 3, and row 17). Two tests read them:
// test/review15.test.ts with its own matcher, and scripts/browser-pins.mjs in a real browser.
import { blockPlan, type Block } from '../src/webplan.ts';

const pack = { modifiers: { scheme: { contexts: ['dark', 'light'], default: 'dark' } }, variants: { default: {}, 'scheme=light': {} } };
const contexts = { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } } };
const DARK = 'default', LIGHT = 'scheme=light';

/** `page`: the elements from the root element to the one that is looked at. `mode`: what that one shows itself, when not the page's light mode. */
export interface PinCase { name: string; scopes: string[]; pins: [selector: string, scheme: string][]; page: string[]; draws: string; outside?: true; mode?: 'dark' }
export const pinCases: PinCase[] = [
  ...['body.login', 'body'].map((pin) => ({ name: `the scope's element is ${pin}`, scopes: [':root& body'], pins: [[pin, 'dark']], page: ['html.light', 'body.login'], draws: DARK } as PinCase)),
  ...[['.auth', '.theme--light'], ['.auth.theme--light']].map((end) => ({ name: `the scope and the pin share an ancestor: ${end.join(' ')}`, scopes: [':root& .shell .theme--{scheme}'], pins: [['.shell .auth', 'dark']], page: ['html.light', 'body', 'div.shell', ...end.map((e) => `div${e}`)], draws: DARK } as PinCase)),
  { name: 'the pin\'s ancestor is outside the scope\'s', scopes: [':root& #app .theme--{scheme}'], pins: [['.layout .auth', 'dark']], page: ['html.light', 'body', 'div.layout', 'div#app', 'div.auth', 'div.theme--light'], draws: DARK },
  { name: 'a child combinator, and the theme element is the pinned one', scopes: [':root& main > .theme--{scheme}'], pins: [['.page .auth', 'dark']], page: ['html.light', 'body', 'div.page', 'main', 'div.theme--light.auth'], draws: DARK },
  { name: 'the pinned element is the root', scopes: [':root&'], pins: [['.is-login', 'dark']], page: ['html.light.is-login'], draws: DARK },
  { name: 'the root is pinned, seen from inside', scopes: [':root&'], pins: [['.is-login', 'dark']], page: ['html.light.is-login', 'body', 'p'], draws: DARK },
  // the pin's selector names something at or above the scope's own element
  ...['.is-login .auth', 'html .auth', ':root .auth'].map((pin) => ({ name: `the pin names the root: ${pin}`, scopes: [':root&'], pins: [[pin, 'dark']], page: ['html.light.is-login', 'body', 'div.auth'], draws: DARK } as PinCase)),
  { name: 'the scope\'s element is between the pin\'s two', scopes: [':root& .shell .theme--{scheme}'], pins: [['.shell .auth', 'dark']], page: ['html.light', 'body', 'div.shell', 'div.theme--light', 'div.auth'], draws: DARK },
  { name: 'the pin names the scope\'s own element', scopes: [':root& .theme--{scheme}'], pins: [['.theme--light > .auth', 'dark']], page: ['html.light', 'body', 'div.theme--light', 'div.auth'], draws: DARK },
  { name: 'the second pin names the root, over a stronger first one', scopes: [':root&'], pins: [['#outer .panel', 'light'], ['html .inner', 'dark']], page: ['html.light', 'body', 'div#outer', 'div.panel.inner', 'p'], draws: DARK },
  { name: 'outside the pin nothing changes', scopes: [':root&', ':root& .theme--{scheme}'], pins: [['.auth', 'dark']], page: ['html.light', 'body', 'div.theme--light'], draws: LIGHT, outside: true },
  // nested and overlapping pins: the later one wins, however strong the earlier one's selector is
  ...([[':root&'], [':root&', ':root& .theme--{scheme}']] as string[][]).flatMap((scopes) => [['div.inner', 'p'], ['div.inner', 'div.theme--light'], ['div.inner.theme--light'], ['div.inner', 'div.theme--dark']].map((end) => ({
    name: `a pin in a pin, ${scopes.length} scopes: ${end.join(' ')}`, scopes, pins: [['#outer .panel', 'dark'], ['.inner', 'light']], page: ['html.light', 'body', 'div#outer', 'div.panel', ...end], draws: LIGHT, ...(scopes.length > 1 && end[1] === 'div.theme--dark' ? { mode: 'dark' } : {}) } as PinCase))),
  { name: 'two pins on one element', scopes: [':root&'], pins: [['#a.x', 'light'], ['.x', 'dark']], page: ['html.light', 'body', 'div#a.x'], draws: DARK },
];

const TOKEN = 'app.demo.color.field', TARGETS = ['--accent', '--other', '--field'];
/** With `token`, every pin takes `--field` from an app token (row 17) that the pack sets only in the `dark` or `light` variant. */
export function planOf(c: PinCase, user?: string[], token?: 'dark' | 'light'): Block[] {
  const set = { [TOKEN]: {} }, doc = { ...pack, variants: { [DARK]: token === 'dark' ? set : {}, [LIGHT]: token === 'light' ? set : {} } };
  const row17 = token ? { targets: TARGETS, values: { '--field': TOKEN } } : {};
  return blockPlan(doc, { contexts, web: { scopes: c.scopes }, pins: c.pins.map(([selector, scheme]) => ({ selector, contexts: { scheme }, ...row17 })) }, 'web', user);
}

/** What a block writes for each target: the user's value, the app token's, or the target's own role in the block's variant. */
export const written = (b: Block): Record<string, string> => Object.fromEntries(TARGETS.filter((t) => !b.targets || b.targets.includes(t)).map((t) => [t, b.kind === 'user' ? 'user' : b.values?.[t] ? `${b.values[t]} in ${b.key}` : b.key]));
/** What `--field` must be: the token follows the mode the page shows there (a scope's own element may say another), and where the pack doesn't set it there, the pinned context's value stands in. */
export const fieldOf = (c: PinCase, token?: 'dark' | 'light') => (token === (c.mode ?? 'light') && !c.outside ? `${TOKEN} in ${token === 'dark' ? DARK : LIGHT}` : c.draws);
