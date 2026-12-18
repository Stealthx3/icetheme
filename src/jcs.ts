// SPDX-License-Identifier: MIT
// RFC 8785 JSON Canonicalization Scheme (JCS).
// Numbers use ECMAScript's Number serialisation (what JSON.stringify does), strings use JSON.stringify's
// escaping, and object members are sorted by their names' UTF-16 code units (what Array.prototype.sort does).

export function canonicalize(value: unknown): string {
  if (value === null) return 'null';
  switch (typeof value) {
    case 'boolean':
      return value ? 'true' : 'false';
    case 'number':
      if (!Number.isFinite(value)) throw new TypeError('JCS: numbers must be finite');
      return JSON.stringify(value);
    case 'string':
      if (!value.isWellFormed()) throw new TypeError('JCS: strings must not contain lone surrogates');
      return JSON.stringify(value);
    case 'object': {
      if (Array.isArray(value)) {
        return `[${value.map((v) => {
          if (v === undefined) throw new TypeError('JCS: arrays must not hold undefined');
          return canonicalize(v);
        }).join(',')}]`;
      }
      const obj = value as Record<string, unknown>;
      const keys = Object.keys(obj).filter((k) => obj[k] !== undefined).sort();
      return `{${keys.map((k) => `${canonicalize(k)}:${canonicalize(obj[k])}`).join(',')}}`;
    }
    default:
      throw new TypeError(`JCS: cannot serialise a ${typeof value}`);
  }
}
