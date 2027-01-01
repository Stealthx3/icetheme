// SPDX-License-Identifier: MIT
// The spec's data that a receiver needs too, as modules: nothing here or below reads a file, so the code that uses it runs
// in a page as well as in Node. `spec.ts` has the rest (the schemas, the registry, the rules), which only tools need.
import policyData from '../policy/icetheme-policy.json' with { type: 'json' };
import rolesData from '../spec/roles.json' with { type: 'json' };
import vocabularyData from '../spec/vocabulary.json' with { type: 'json' };

export type Trust = 'untrusted' | 'trusted' | 'built-in';
export interface Role { id: string; group: string; type: string; meaning: string; required?: boolean; fallback?: Record<string, any> }

export const policy: any = policyData;
export const roles: { roles: Role[]; derivations: Record<string, string> } = rolesData as any;
export const vocabulary: any = vocabularyData;
