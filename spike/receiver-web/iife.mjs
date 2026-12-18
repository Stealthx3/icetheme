#!/usr/bin/env node
// SPDX-License-Identifier: MIT
// Phase 3 spike: wrap ice-receiver.mjs as a classic script (window.IceReceiver) for pages where it is
// injected rather than imported (IceFin Player's WebEngine page over CDP, IceRom's loader).
// Usage: node spike/receiver-web/iife.mjs > ice-receiver.iife.js
import fs from 'node:fs';
const src = fs.readFileSync(new URL('./ice-receiver.mjs', import.meta.url), 'utf8');
const names = [...src.matchAll(/^export (?:async )?(?:function|const) ([A-Za-z0-9_]+)/gm)].map((m) => m[1]);
const body = src.replace(/^export /gm, '');
process.stdout.write(`// Generated from ice-receiver.mjs by iife.mjs.\nwindow.IceReceiver = (() => {\n${body}\nreturn { ${names.join(', ')} };\n})();\n`);
