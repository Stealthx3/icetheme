// SPDX-License-Identifier: MIT
// The spec's own data, loaded once: policy, roles, vocabulary, capability registry and JSON Schemas.
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import Ajv2020Module from 'ajv/dist/2020.js';
import addFormatsModule from 'ajv-formats';

/** The repository (or installed package) root: the nearest folder above this file with a package.json. */
export const ROOT = (() => {
  let dir = path.dirname(fileURLToPath(import.meta.url));
  while (!fs.existsSync(path.join(dir, 'package.json'))) {
    const up = path.dirname(dir);
    if (up === dir) throw new Error('icetheme: package root not found');
    dir = up;
  }
  return dir;
})();
const readJson = (rel: string) => JSON.parse(fs.readFileSync(path.join(ROOT, rel), 'utf8'));

const SCHEMAS = 'https://icetheme.invalid/schema/';
export const SCHEMA_BASE = `${SCHEMAS}0.2/`;
/** What a pack that needs 0.2 is stamped with. A patch of the spec (0.2.1) changes nothing a pack needs, so this stays. */
export const SPEC_VERSION = '0.2.0';
/** The stamp of a compiled pack that needs nothing from 0.2, so 0.1 receivers load it. 0.1's packs always said `-draft`. */
export const SPEC_0_1 = '0.1.0-draft';
/** Spec minor versions this compiler reads packs for and receivers may declare. 0.2 only adds to 0.1. */
export const SPEC_MINORS = ['0.1', '0.2'];
export const COMPILER = { name: 'icetheme', version: (readJson('package.json') as { version: string }).version };

export type Trust = 'untrusted' | 'trusted' | 'built-in';
export type State = 'draft' | 'submitted' | 'published' | 'built-in';
export const TRUST_LEVELS: Trust[] = ['untrusted', 'trusted', 'built-in'];
export const STATES: State[] = ['draft', 'submitted', 'published', 'built-in'];

export interface Rule { id: string; meaning: string; fix: string; severity: Record<State, 'error' | 'warning'> }
export interface Role { id: string; group: string; type: string; meaning: string; required?: boolean; fallback?: Record<string, any> }
export interface Family { id: string; version: number; minTrust: Trust; covers: string; fallback: string; expected: string[]; optional?: boolean; optionalFor?: string[]; provisional?: true }

export const policy = readJson('policy/icetheme-policy.json');
export const roles: { roles: Role[]; derivations: Record<string, string> } = readJson('spec/roles.json');
export const vocabulary = readJson('spec/vocabulary.json');
/** The apps there are. The list isn't frozen, so an app joins it without a new version of the spec. */
export const apps: string[] = readJson('spec/apps.json').apps;
export const registry: { families: Family[] } = readJson('spec/registry/capabilities.json');
export const rules: Rule[] = policy.checker.rules;
export const ruleById = (id: string): Rule => {
  const r = rules.find((x) => x.id === id);
  if (!r) throw new Error(`unknown checker rule ${id}`);
  return r;
};

/** Every capability family a trust level allows (`*level` includes another level's list). */
export function capabilitiesOf(level: Trust): Set<string> {
  const out = new Set<string>();
  for (const c of policy.trustLevels[level].capabilities as string[]) {
    if (c.startsWith('*')) capabilitiesOf(c.slice(1) as Trust).forEach((x) => out.add(x));
    else out.add(c);
  }
  return out;
}
export const trustAtLeast = (have: Trust, need: Trust) => TRUST_LEVELS.indexOf(have) >= TRUST_LEVELS.indexOf(need);

// ---- schemas ----
const Ajv2020 = ((Ajv2020Module as any).default ?? Ajv2020Module) as any;
const addFormats = ((addFormatsModule as any).default ?? addFormatsModule) as any;
export const ajv = new Ajv2020({ strict: true, allErrors: true, allowUnionTypes: true, strictRequired: false });
addFormats(ajv);
const schemaDir = path.join(ROOT, 'spec/schema');
for (const f of fs.readdirSync(schemaDir).filter((f) => f.endsWith('.json')).sort()) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(schemaDir, f), 'utf8')));
// one compiled-pack schema per spec minor a receiver may declare: older minors are kept frozen (spec 0.2)
for (const f of fs.readdirSync(path.join(schemaDir, 'frozen')).filter((f) => f.endsWith('.json')).sort()) ajv.addSchema(JSON.parse(fs.readFileSync(path.join(schemaDir, 'frozen', f), 'utf8')));
/** The compiled-pack schema for a receiver declaring `minors`: its newest minor's (spec 0.2 only restricts 0.1). */
export const compiledSchemaFor = (minors: string[]) => (minors.includes('0.2') ? 'compiled-pack.schema.json' : 'frozen/compiled-pack.0.1.schema.json');

/** Validate `data` against one of the spec's schemas; returns readable errors (empty when valid). */
export function validate(schema: string, data: unknown): string[] {
  const old = /^frozen\/.*\.(\d+\.\d+)\.schema\.json/.exec(schema); // a frozen schema keeps the address its own version gave it
  const v = ajv.getSchema(old ? `${SCHEMAS}${old[1]}/${schema}` : SCHEMA_BASE + schema);
  if (!v) throw new Error(`schema ${schema} not found`);
  if (v(data)) return [];
  // An `anyOf` reports every alternative that didn't fit, the likely one among them. The deepest place is where the
  // mistake is, so it comes first, and the lines that only say that no alternative fitted come last.
  const depth = (e: any) => e.instancePath.split('/').length, vague = (e: any) => Number(['anyOf', 'oneOf', 'not', 'if'].includes(e.keyword));
  return [...new Set([...(v.errors as any[])].sort((a, b) => depth(b) - depth(a) || vague(a) - vague(b)).map(readable))];
}

const REFERENCE = '^\\{[^{}]+\\}$';
function readable(e: any): string {
  const p = e.params ?? {}, where = e.instancePath || '/';
  if (e.keyword === 'pattern' && p.pattern === REFERENCE) return `${where} must be a reference in braces, such as {color.accent}`;
  return `${where} ${e.message}${p.additionalProperty ? ` (${p.additionalProperty})` : p.allowedValues ? ` (${p.allowedValues.join(', ')})` : 'allowedValue' in p ? ` (${JSON.stringify(p.allowedValue)})` : ''}`;
}
