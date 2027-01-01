// SPDX-License-Identifier: MIT
// Holds a document against the spec's own JSON Schemas (R2: a receiver refuses whatever the schema refuses). It knows the
// keywords these schemas use and no others; one it doesn't know throws, so a new one can't go unread. Nothing is
// compiled to code, so it works under a policy without `unsafe-eval`. It stops at the first fault.
import { canonicalJson } from './json.ts';
import actions from '../../../spec/schema/actions.schema.json' with { type: 'json' };
import appProfile from '../../../spec/schema/app-profile.schema.json' with { type: 'json' };
import compiledPack from '../../../spec/schema/compiled-pack.schema.json' with { type: 'json' };
import names from '../../../spec/schema/names.schema.json' with { type: 'json' };
import theme from '../../../spec/schema/theme.schema.json' with { type: 'json' };
import tokens from '../../../spec/schema/tokens.schema.json' with { type: 'json' };

type Schema = boolean | Record<string, any>;
const documents = new Map<string, any>([actions, appProfile, compiledPack, names, theme, tokens].map((s: any) => [s.$id as string, s]));
/** Members that say nothing about what is valid. */
const SILENT = new Set(['$schema', '$id', '$comment', '$defs', 'title', 'description', 'default']);

const isObject = (v: unknown): v is Record<string, unknown> => v !== null && typeof v === 'object' && !Array.isArray(v);
const TYPES: Record<string, (v: unknown) => boolean> = {
  object: isObject, array: Array.isArray, string: (v) => typeof v === 'string', number: (v) => typeof v === 'number',
  integer: (v) => Number.isInteger(v), boolean: (v) => typeof v === 'boolean', null: (v) => v === null,
};
const same = (a: unknown, b: unknown) => a === b || (typeof a === 'object' && typeof b === 'object' && canonicalJson(a) === canonicalJson(b));

const patterns = new Map<string, RegExp>();
const matches = (pattern: string, text: string) => { let r = patterns.get(pattern); if (!r) patterns.set(pattern, r = new RegExp(pattern, 'u')); return r.test(text); };
/** A string's length in characters, as JSON Schema counts it. */
const length = (s: string) => { let n = 0; for (const _ of s) n++; return n; };

interface Place { schema: Schema; base: string }
const places = new Map<string, Place>();
function follow(ref: string, base: string): Place {
  const url = new URL(ref, base), key = url.href, known = places.get(key);
  if (known) return known;
  const at = url.hash.slice(1), file = key.slice(0, key.length - url.hash.length);
  let schema = documents.get(file);
  for (const part of at.split('/').slice(1)) schema = schema?.[decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~')];
  if (schema === undefined) throw new Error(`schema ${ref} not found`);
  const place = { schema, base: file };
  places.set(key, place);
  return place;
}

/** What is wrong with a value, with its place; null when nothing is. */
function fault(schema: Schema, v: unknown, base: string, at: string): string | null {
  if (schema === true) return null;
  const no = (why: string) => `${at || 'the document'} ${why}`;
  if (schema === false) return no('may not be there');
  const inner = (s: Schema, x: unknown, where: string) => fault(s, x, base, where), good = (s: Schema) => inner(s, v, at) === null;
  const number = typeof v === 'number', string = typeof v === 'string', list = Array.isArray(v), object = isObject(v), names = object ? Object.keys(v) : [];
  // sizes and plain values first, so nothing large is walked that is refused for its size
  for (const [k, x] of Object.entries(schema)) {
    let bad = false;
    switch (k) {
      case 'type': if (![x].flat().some((t: string) => TYPES[t](v))) return no(`must be ${[x].flat().join(' or ')}`); break;
      case 'const': bad = !same(v, x); break;
      case 'enum': bad = !x.some((e: unknown) => same(v, e)); break;
      case 'minimum': bad = number && v < x; break;
      case 'maximum': bad = number && v > x; break;
      case 'exclusiveMinimum': bad = number && v <= x; break;
      case 'minLength': bad = string && length(v) < x; break;
      case 'maxLength': bad = string && v.length > x && length(v) > x; break;
      case 'pattern': bad = string && !matches(x, v); break;
      case 'minItems': bad = list && v.length < x; break;
      case 'maxItems': bad = list && v.length > x; break;
      case 'minProperties': bad = object && names.length < x; break;
      case 'maxProperties': bad = object && names.length > x; break;
      case 'required': { const missing = object && x.find((n: string) => !Object.hasOwn(v, n)); if (missing) return no(`lacks ${missing}`); break; }
      case '$ref': case 'allOf': case 'anyOf': case 'oneOf': case 'not': case 'if': case 'then': case 'else': break;
      case 'properties': case 'patternProperties': case 'additionalProperties': case 'propertyNames': case 'items': case 'prefixItems': case 'uniqueItems': break;
      default: if (!SILENT.has(k)) throw new Error(`schema keyword ${k} is not known here`);
    }
    if (bad) return no(`breaks ${k}${typeof x === 'object' || k === 'pattern' ? '' : ` ${x}`}`);
  }
  if (schema.$ref) { const to = follow(schema.$ref, base), f = fault(to.schema, v, to.base, at); if (f) return f; }
  if (list) {
    if (schema.uniqueItems && new Set(v.map(canonicalJson)).size < v.length) return no('names one entry twice');
    const first: Schema[] = schema.prefixItems ?? [];
    for (const [i, x] of v.entries()) { const s = first[i] ?? schema.items; if (s !== undefined) { const f = inner(s, x, `${at}/${i}`); if (f) return f; } }
  }
  if (object) {
    const some = Object.entries<Schema>(schema.patternProperties ?? {});
    for (const n of names) {
      const where = `${at}/${n.slice(0, 80)}`, own = schema.properties && Object.hasOwn(schema.properties, n), fit = some.filter(([p]) => matches(p, n));
      if (schema.propertyNames !== undefined && inner(schema.propertyNames, n, where)) return `${where} is no name that may stand here`;
      for (const s of [...(own ? [schema.properties[n]] : []), ...fit.map(([, x]) => x), ...(!own && !fit.length && schema.additionalProperties !== undefined ? [schema.additionalProperties] : [])]) { const f = inner(s, v[n], where); if (f) return f; }
    }
  }
  for (const s of schema.allOf ?? []) { const f = inner(s, v, at); if (f) return f; }
  if (schema.anyOf && !schema.anyOf.some(good)) return no('is none of the forms it may have');
  if (schema.oneOf && schema.oneOf.filter(good).length !== 1) return no('is not exactly one of the forms it may have');
  if (schema.not !== undefined && good(schema.not)) return no('is what it may not be');
  if (schema.if !== undefined) { const then = good(schema.if) ? schema.then : schema.else; if (then !== undefined) return inner(then, v, at); }
  return null;
}

/** What is wrong with a document by the schema of this name (`compiled-pack`, `app-profile`), or null. */
export function schemaProblem(name: 'compiled-pack' | 'app-profile', value: unknown): string | null {
  const { schema, base } = follow(`${name}.schema.json`, compiledPack.$id);
  return fault(schema, value, base, '');
}
