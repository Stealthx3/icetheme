// SPDX-License-Identifier: MIT
// Pages with a pinned part, and what each must draw (review of #15, findings 2 and 3). Two tests read them:
// test/review15.test.ts with its own matcher, and scripts/browser-pins.mjs in a real browser.
import { blockPlan, type Block } from '../src/webplan.ts';

const pack = { modifiers: { scheme: { contexts: ['dark', 'light'], default: 'dark' } }, variants: { default: {}, 'scheme=light': {} } };
const contexts = { scheme: { source: 'app', values: { dark: { condition: '.dark' }, light: { condition: '.light' } } } };
const DARK = 'default', LIGHT = 'scheme=light';

/** `page`: the elements from the root element to the one that is looked at. */
export interface PinCase { name: string; scopes: string[]; pins: [selector: string, scheme: string][]; page: string[]; draws: string }
export const pinCases: PinCase[] = [
  ...['body.login', 'body'].map((pin) => ({ name: `the scope's element is ${pin}`, scopes: [':root& body'], pins: [[pin, 'dark']], page: ['html.light', 'body.login'], draws: DARK } as PinCase)),
  ...[['.auth', '.theme--light'], ['.auth.theme--light']].map((end) => ({ name: `the scope and the pin share an ancestor: ${end.join(' ')}`, scopes: [':root& .shell .theme--{scheme}'], pins: [['.shell .auth', 'dark']], page: ['html.light', 'body', 'div.shell', ...end.map((e) => `div${e}`)], draws: DARK } as PinCase)),
  { name: 'the pin\'s ancestor is outside the scope\'s', scopes: [':root& #app .theme--{scheme}'], pins: [['.layout .auth', 'dark']], page: ['html.light', 'body', 'div.layout', 'div#app', 'div.auth', 'div.theme--light'], draws: DARK },
  { name: 'a child combinator, and the theme element is the pinned one', scopes: [':root& main > .theme--{scheme}'], pins: [['.page .auth', 'dark']], page: ['html.light', 'body', 'div.page', 'main', 'div.theme--light.auth'], draws: DARK },
  { name: 'the pinned element is the root', scopes: [':root&'], pins: [['.is-login', 'dark']], page: ['html.light.is-login'], draws: DARK },
  { name: 'the root is pinned, seen from inside', scopes: [':root&'], pins: [['.is-login', 'dark']], page: ['html.light.is-login', 'body', 'p'], draws: DARK },
  { name: 'outside the pin nothing changes', scopes: [':root&', ':root& .theme--{scheme}'], pins: [['.auth', 'dark']], page: ['html.light', 'body', 'div.theme--light'], draws: LIGHT },
  // nested and overlapping pins: the later one wins, however strong the earlier one's selector is
  ...([[':root&'], [':root&', ':root& .theme--{scheme}']] as string[][]).flatMap((scopes) => [['div.inner', 'p'], ['div.inner', 'div.theme--light'], ['div.inner.theme--light'], ['div.inner', 'div.theme--dark']].map((end) => ({
    name: `a pin in a pin, ${scopes.length} scopes: ${end.join(' ')}`, scopes, pins: [['#outer .panel', 'dark'], ['.inner', 'light']], page: ['html.light', 'body', 'div#outer', 'div.panel', ...end], draws: LIGHT } as PinCase))),
  { name: 'two pins on one element', scopes: [':root&'], pins: [['#a.x', 'light'], ['.x', 'dark']], page: ['html.light', 'body', 'div#a.x'], draws: DARK },
];

export const planOf = (c: PinCase, user?: string[]): Block[] => blockPlan(pack, { contexts, web: { scopes: c.scopes }, pins: c.pins.map(([selector, scheme]) => ({ selector, contexts: { scheme } })) }, 'web', user);
