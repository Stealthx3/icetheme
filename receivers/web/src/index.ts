// SPDX-License-Identifier: MIT
// The web receiver's core. What it does and what it doesn't yet: receivers/web/README.md.
export { WebReceiver, type Answer, type Declined, type Undecodable, type LoadResult, type Options, type PackName, type SheetsOff, type State, type StyleSheets, type Withheld } from './receiver.ts';
export { browserPage, type BrowserDocument, type Page } from './page.ts';
export { httpSource } from './source.ts';
export { MissingFile, SPEC, type PackSource, type Refusal } from './pack.ts';
