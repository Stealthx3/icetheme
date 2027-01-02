// SPDX-License-Identifier: MIT
// The web receiver's core. What it does and what it doesn't yet: receivers/web/README.md.
export { WebReceiver, type Answer, type Declined, type Undecodable, type LoadResult, type Options, type PackAnimations, type PackName, type Played, type Shown, type SheetsOff, type Starting, type State, type StyleSheets, type Withheld } from './receiver.ts';
export type { Asked } from './animations.ts';
export { browserPage, type BrowserDocument, type Page } from './page.ts';
export { httpSource } from './source.ts';
export { startKey } from './key.ts';
export { CHECKER, drawStart, type StartDocument, type StartKey, type StartOptions } from './start.ts';
export { startFile, type StartFile } from './host.ts';
export { MissingFile, SPEC, type PackSource, type Refusal } from './pack.ts';
export type { Colors } from './values.ts';
