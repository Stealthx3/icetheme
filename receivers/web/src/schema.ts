// SPDX-License-Identifier: MIT
// Holds a document against the spec's own JSON Schemas (R2: a receiver refuses whatever the schema refuses). It knows the
// keywords these schemas use and no others; one it doesn't know throws, so a new one can't go unread. Each part of a schema
// is read once, when it is first needed, into a plan that the walk then follows: a pack has thousands of values, and it is
// checked anew at every start of a page. A plan is data and no code, so this works under a policy without `unsafe-eval`.
// It stops at the first fault.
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

/** A string's length in characters, as JSON Schema counts it. */
const length = (s: string) => { let n = 0; for (const _ of s) n++; return n; };

/** One part of a schema, read. */
interface Plan {
  /** Sizes and plain values, in the schema's order, each with what it says when it fails. */
  plain: [check: string, x: any, why: string][];
  ref: Later | null; unique: boolean; first: Later[]; items: Later | null;
  /** Whether it says anything about the members of an object. */
  members: boolean; names: Later | null; own: Map<string, Later> | null; some: [RegExp, Later][]; others: Later | null;
  all: Later[]; any: Later[] | null; one: Later[] | null; not: Later | null; if: Later | null; /** A member and its one value, without which `if` can't hold: most are decided by that. */ needs: [string, unknown] | null; then: Later | null; else: Later | null;
}
/** A part that is read when a value first gets there. `plan` is a schema of `true` or `false` as it stands. */
interface Later { schema: Schema; base: string; plan: Plan | boolean | null }
/** What is wrong, and under which members, from the outermost one on. */
type Fault = string | { under: string; fault: Fault };

const places = new Map<string, Later>();
function follow(ref: string, base: string): Later {
  const url = new URL(ref, base), key = url.href, known = places.get(key);
  if (known) return known;
  const at = url.hash.slice(1), file = key.slice(0, key.length - url.hash.length);
  let schema = documents.get(file);
  for (const part of at.split('/').slice(1)) schema = schema?.[decodeURIComponent(part).replace(/~1/g, '/').replace(/~0/g, '~')];
  if (schema === undefined) throw new Error(`schema ${ref} not found`);
  const place: Later = { schema, base: file, plan: null };
  places.set(key, place);
  return place;
}

function needed(s: Schema | undefined): Plan['needs'] {
  if (typeof s !== 'object') return null;
  for (const [n, m] of Object.entries<any>(s.properties ?? {})) if (typeof m?.const === 'string') return [n, m.const];
  return null;
}

function read(schema: Schema, base: string): Plan | boolean {
  if (typeof schema === 'boolean') return schema;
  const later = (s: Schema | undefined): Later | null => (s === undefined ? null : { schema: s, base, plan: null }), list = (l: Schema[] | undefined) => (l ?? []).map((s) => later(s)!);
  const plain: Plan['plain'] = [];
  for (const [k, x] of Object.entries(schema)) switch (k) {
    case 'type': plain.push([k, [x].flat().map((t: string) => TYPES[t]), `must be ${[x].flat().join(' or ')}`]); break;
    case 'required': plain.push([k, x.map((n: string) => [n, `lacks ${n}`]), '']); break;
    case 'pattern': plain.push([k, new RegExp(x, 'u'), 'breaks pattern']); break;
    case 'const': case 'enum': case 'minimum': case 'maximum': case 'exclusiveMinimum': case 'minLength': case 'maxLength': case 'minItems': case 'maxItems': case 'minProperties': case 'maxProperties':
      plain.push([k, x, `breaks ${k}${typeof x === 'object' ? '' : ` ${x}`}`]); break;
    case '$ref': case 'allOf': case 'anyOf': case 'oneOf': case 'not': case 'if': case 'then': case 'else': break;
    case 'properties': case 'patternProperties': case 'additionalProperties': case 'propertyNames': case 'items': case 'prefixItems': case 'uniqueItems': break;
    default: if (!SILENT.has(k)) throw new Error(`schema keyword ${k} is not known here`);
  }
  const own = schema.properties ? new Map(Object.entries<Schema>(schema.properties).map(([n, s]) => [n, later(s)!])) : null, some = Object.entries<Schema>(schema.patternProperties ?? {}).map(([p, s]): [RegExp, Later] => [new RegExp(p, 'u'), later(s)!]), names = later(schema.propertyNames), others = later(schema.additionalProperties);
  return {
    plain, ref: schema.$ref ? follow(schema.$ref, base) : null, unique: !!schema.uniqueItems, first: list(schema.prefixItems), items: later(schema.items),
    members: !!(own || some.length || names || others), names, own, some, others,
    all: list(schema.allOf), any: schema.anyOf ? list(schema.anyOf) : null, one: schema.oneOf ? list(schema.oneOf) : null, not: later(schema.not), if: later(schema.if), needs: needed(schema.if), then: later(schema.then), else: later(schema.else),
  };
}

/** What is wrong with a value; null when nothing is. */
function fault(part: Later, v: unknown): Fault | null {
  const plan = part.plan ??= read(part.schema, part.base);
  if (plan === true) return null;
  if (plan === false) return 'may not be there';
  const list = Array.isArray(v), object = !list && v !== null && typeof v === 'object';
  // sizes and plain values first, so nothing large is walked that is refused for its size
  for (const [k, x, why] of plan.plain) {
    let bad = false;
    switch (k) {
      case 'type': bad = !x.some((is: (v: unknown) => boolean) => is(v)); break;
      case 'const': bad = !same(v, x); break;
      case 'enum': bad = !x.some((e: unknown) => same(v, e)); break;
      case 'required': if (object) for (const [n, lacks] of x) if (!Object.hasOwn(v, n)) return lacks; break;
      case 'pattern': bad = typeof v === 'string' && !x.test(v); break;
      case 'minimum': bad = typeof v === 'number' && v < x; break;
      case 'maximum': bad = typeof v === 'number' && v > x; break;
      case 'exclusiveMinimum': bad = typeof v === 'number' && v <= x; break;
      case 'minLength': bad = typeof v === 'string' && length(v) < x; break;
      case 'maxLength': bad = typeof v === 'string' && v.length > x && length(v) > x; break;
      case 'minItems': bad = list && v.length < x; break;
      case 'maxItems': bad = list && v.length > x; break;
      case 'minProperties': bad = object && Object.keys(v).length < x; break;
      case 'maxProperties': bad = object && Object.keys(v).length > x; break;
    }
    if (bad) return why;
  }
  if (plan.ref) { const f = fault(plan.ref, v); if (f !== null) return f; }
  if (list) {
    if (plan.unique && new Set(v.map(canonicalJson)).size < v.length) return 'names one entry twice';
    if (plan.items || plan.first.length) for (let i = 0; i < v.length; i++) { const s = plan.first[i] ?? plan.items; if (s) { const f = fault(s, v[i]); if (f !== null) return { under: `${i}`, fault: f }; } }
  }
  if (object && plan.members) for (const n of Object.keys(v)) {
    if (plan.names && fault(plan.names, n) !== null) return { under: n, fault: 'is no name that may stand here' };
    const x = (v as Record<string, unknown>)[n], own = plan.own?.get(n);
    let known = false;
    if (own) { known = true; const f = fault(own, x); if (f !== null) return { under: n, fault: f }; }
    for (const [fits, s] of plan.some) if (fits.test(n)) { known = true; const f = fault(s, x); if (f !== null) return { under: n, fault: f }; }
    if (!known && plan.others) { const f = fault(plan.others, x); if (f !== null) return { under: n, fault: f }; }
  }
  for (const s of plan.all) { const f = fault(s, v); if (f !== null) return f; }
  if (plan.any && !plan.any.some((s) => fault(s, v) === null)) return 'is none of the forms it may have';
  if (plan.one && plan.one.filter((s) => fault(s, v) === null).length !== 1) return 'is not exactly one of the forms it may have';
  if (plan.not && fault(plan.not, v) === null) return 'is what it may not be';
  if (plan.if) { const no = plan.needs && object && Object.hasOwn(v, plan.needs[0]) && (v as Record<string, unknown>)[plan.needs[0]] !== plan.needs[1], then = !no && fault(plan.if, v) === null ? plan.then : plan.else; if (then) return fault(then, v); }
  return null;
}

/** What is wrong with a document by the schema of this name (`compiled-pack`, `app-profile`), or null. */
export function schemaProblem(name: 'compiled-pack' | 'app-profile', value: unknown): string | null {
  let f = fault(follow(`${name}.schema.json`, compiledPack.$id), value), at = '';
  for (; f !== null && typeof f !== 'string'; f = f.fault) at += `/${f.under.slice(0, 80)}`;
  return f === null ? null : `${at || 'the document'} ${f}`;
}
