// SPDX-License-Identifier: MIT
// DTCG 2025.10 token trees: flattening, aliases, and resolution of one variant's tokens,
// including the shared roles' fallbacks and derivations from spec/roles.json.
import { derive, type Color } from './color.ts';
import { roles, type Role } from './data.ts';

export interface TokenDef {
  path: string;                       // dotted, `$root` dropped
  type?: string;                      // own or inherited `$type`
  value: unknown;
  ext: Record<string, any>;
  file: string;
}
/** `relative`: a dimension's length in em or % of the element that uses it (exchange row 9); `value` is what others draw. */
export interface Resolved { type: string; value: unknown; relative?: unknown }
export type Provenance = 'set' | 'fallback' | 'derived';

const ALIAS = /^\{([^{}]+)\}$/;
/** The token path an alias names, or null; `{color.text.$root}` and `{color.text}` both name `color.text`. */
export function aliasTarget(v: unknown): string | null {
  if (typeof v !== 'string') return null;
  const m = ALIAS.exec(v);
  return m ? m[1].replace(/\.\$root$/, '') : null;
}
/** Every alias anywhere inside a value. */
export function aliasesIn(v: unknown, acc: string[] = []): string[] {
  const t = aliasTarget(v);
  if (t) acc.push(t);
  else if (Array.isArray(v)) v.forEach((x) => aliasesIn(x, acc));
  else if (v && typeof v === 'object') Object.values(v).forEach((x) => aliasesIn(x, acc));
  return acc;
}

const FILE = Symbol('file');

/**
 * Merge token trees in order: groups merge member by member, a token replaces the token before it whole.
 * Each token remembers the file it came from (for messages); a later group `$type` replaces an earlier one.
 */
export function mergeTrees(trees: readonly (readonly [string, any])[]): Record<string, any> {
  const into = (dst: Record<string, any>, src: Record<string, any>, file: string) => {
    for (const [k, v] of Object.entries(src)) {
      if (v && typeof v === 'object' && !Array.isArray(v) && (!k.startsWith('$') || k === '$root')) {
        if (v && typeof v === 'object' && '$value' in v) { dst[k] = { ...v, [FILE]: file }; continue; }
        if (!dst[k] || typeof dst[k] !== 'object' || '$value' in dst[k]) dst[k] = {};
        into(dst[k], v, file);
      } else dst[k] = v;
    }
  };
  const out: Record<string, any> = {};
  for (const [file, tree] of trees) if (tree && typeof tree === 'object') into(out, tree, file);
  return out;
}

/** Flatten a token tree into defs keyed by dotted path, with `$type` inherited from groups. */
export function flatten(tree: Record<string, any>, file: string, prefix = '', inherited?: string, out = new Map<string, TokenDef>()): Map<string, TokenDef> {
  const type = (typeof tree.$type === 'string' ? tree.$type : undefined) ?? inherited;
  for (const [k, v] of Object.entries(tree)) {
    if ((k.startsWith('$') && k !== '$root') || !v || typeof v !== 'object' || Array.isArray(v)) continue;
    const p = k === '$root' ? prefix : prefix ? `${prefix}.${k}` : k;
    if ('$value' in v) out.set(p, { path: p, type: typeof v.$type === 'string' ? v.$type : type, value: v.$value, ext: v.$extensions && typeof v.$extensions === 'object' ? v.$extensions : {}, file: v[FILE] ?? file });
    else flatten(v, file, p, type, out);
  }
  return out;
}

const clone = <T>(v: T): T => (v === undefined ? v : JSON.parse(JSON.stringify(v)));
export const roleById = new Map<string, Role>(roles.roles.map((r) => [r.id, r]));

export class RefError extends Error {
  path: string;
  constructor(path: string, message: string) { super(message); this.path = path; }
}

/**
 * Resolves one variant: the pack's merged token defs plus the shared roles' fallbacks.
 * Every alias is followed (cycles and missing targets are RefErrors); colour derivations are computed.
 */
export class Resolution {
  private memo = new Map<string, Resolved>();
  private stack: string[] = [];
  readonly errors: RefError[] = [];
  readonly provenance = new Map<string, Provenance>();
  readonly defs: Map<string, TokenDef>;

  constructor(defs: Map<string, TokenDef>) { this.defs = defs; }

  has(path: string): boolean { return this.defs.has(path) || roleById.has(path); }

  /** Resolve a token or role; undefined (with an error recorded) when it cannot be resolved. */
  get(path: string): Resolved | undefined {
    try { return this.resolve(path); } catch (e) {
      if (e instanceof RefError) { if (!this.errors.some((x) => x.message === e.message)) this.errors.push(e); return undefined; }
      throw e;
    }
  }

  private resolve(path: string): Resolved {
    const hit = this.memo.get(path);
    if (hit) return hit;
    if (this.stack.includes(path)) throw new RefError(this.stack[0], `cycle ${[...this.stack.slice(this.stack.indexOf(path)), path].join(' → ')}`);
    this.stack.push(path);
    try {
      let out: Resolved;
      const def = this.defs.get(path);
      if (def) {
        const target = aliasTarget(def.value);
        const own = def.ext['org.icesuite.relative'];
        if (target) {
          const t = this.ref(target, path);
          if (def.type && def.type !== t.type) throw new RefError(path, `{${target}} is a ${t.type}, not a ${def.type}`);
          const relative = own ?? t.relative;
          out = { type: def.type ?? t.type, value: clone(t.value), ...(relative ? { relative: clone(relative) } : {}) };
        } else {
          if (!def.type) throw new RefError(path, 'no $type (on the token or a parent group)');
          out = { type: def.type, value: this.value(def.value, path, def.type), ...(own ? { relative: clone(own) } : {}) };
        }
        this.provenance.set(path, 'set');
      } else {
        const role = roleById.get(path);
        if (!role) throw new RefError(path, `unresolved {${path}}`);
        out = this.fallback(role);
      }
      this.memo.set(path, out);
      return out;
    } finally { this.stack.pop(); }
  }

  private ref(target: string, from: string): Resolved {
    if (!this.has(target)) throw new RefError(from, `unresolved {${target}}`);
    return this.resolve(target);
  }

  /** Resolve aliases inside a composite value; shadow lists are flattened. */
  private value(v: unknown, from: string, type?: string): unknown {
    const target = aliasTarget(v);
    if (target) return clone(this.ref(target, from).value);
    if (Array.isArray(v)) {
      const items = v.map((x) => this.value(x, from));
      return type === 'shadow' ? items.flat() : items;
    }
    if (v && typeof v === 'object') return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, this.value(x, from)]));
    return v;
  }

  private fallback(role: Role): Resolved {
    const f = role.fallback;
    if (!f) throw new RefError(role.id, `required role ${role.id} is not set`);
    const col = (id: string) => this.ref(id, role.id).value as Color;
    let value: unknown, relative: unknown;
    let prov: Provenance = 'derived';
    if ('value' in f) { value = this.value(f.value, role.id, role.type); prov = 'fallback'; }
    else switch (f.derive) {
      case 'copy': { const t = this.ref(f.of, role.id); value = clone(t.value); relative = t.relative; prov = 'fallback'; break; }
      case 'alpha': value = derive.alpha(col(f.of), f.amount); break;
      case 'over': value = derive.over(col(f.of), col(f.base), f.amount); break;
      case 'mix': value = derive.mix(col(f.of), col(f.toward), f.amount); break;
      case 'contrast-pick': value = clone(derive.contrastPick(col(f.against), f.candidates)); break;
      default: throw new RefError(role.id, `unknown derivation ${f.derive}`);
    }
    this.provenance.set(role.id, prov);
    return { type: role.type, value, ...(relative ? { relative: clone(relative) } : {}) };
  }
}
