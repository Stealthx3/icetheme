// SPDX-License-Identifier: MIT
// Which of a pack's contexts an app can select through its profile (receiver standard R4 and §5).
import { modifiersOf } from './compiled.ts';
import { vocabulary } from './data.ts';

export const PLATFORM_SETTINGS: any[] = vocabulary.platformSettings ?? [];
/** How a receiver reads a platform setting (vocabulary `platformSettings`): yes, conditional, no or unchecked. */
/** A receiver: its declaration, or just its id (then it reads no platform setting). */
export type ReceiverLike = string | { id: string; platformSettings?: Record<string, string> };
export const declarationOf = (r: ReceiverLike) => (typeof r === 'string' ? { id: r } as { id: string; platformSettings?: Record<string, string> } : r);

export function platformReads(setting: string, receiver: string, declared?: Record<string, string>): string {
  if (!declared || !(setting in declared)) return 'no'; // only what this receiver build declares it reads (review of #7)
  return PLATFORM_SETTINGS.find((s) => s.id === setting)?.receivers?.[receiver]?.reads ?? 'no';
}

/**
 * The contexts the app can select for each of the pack's modifiers, through this profile on this receiver.
 * The pack's default is always selectable: the receiver writes an unconditional default block (R4.1).
 */
export function selectableContexts(doc: any, profile: any, receiverLike: ReceiverLike): Record<string, string[]> {
  const { id: receiver, platformSettings: declared } = declarationOf(receiverLike);
  const out: Record<string, string[]> = {};
  for (const [m, def] of modifiersOf(doc)) {
    const all: string[] = def.contexts, c = profile?.contexts?.[m];
    const pages = !!profile && 'preference-pages' in (profile.capabilities ?? {}) && (doc.preferences ?? []).some((p: any) => p.controls?.modifier === m);
    let sel: string[];
    if (!profile) sel = all;
    else if (!c) sel = m === 'motion' || pages ? all : [def.default]; // R6: every receiver follows reduced motion
    else if (c.source === 'fixed') sel = [all.includes(c.value) ? c.value : def.default];
    else if (c.source === 'preference') sel = pages ? all : [def.default];
    else if (c.source === 'platform' && !['yes', 'conditional'].includes(platformReads(c.platform, receiver, declared))) sel = [def.default];
    else {
      // a platform setting selects only the contexts it stands for (contrast: high-contrast), whatever else the pack has
      const selects: string[] | null = c.source === 'platform' ? PLATFORM_SETTINGS.find((x) => x.id === c.platform)?.selects ?? [] : null;
      sel = (c.values ? all.filter((x) => x in c.values) : receiver === 'web' ? [] : all).filter((x) => !selects || selects.includes(x));
    }
    // R6: the app's own switch selects reduced motion whatever the profile's source for `motion` can't show
    if (m === 'motion' && profile && c?.source !== 'fixed' && all.includes('reduced')) sel = all.filter((x) => x === 'reduced' || sel.includes(x));
    // A fixed context is the only one the app ever shows; otherwise the default block (R4.1) is always there too.
    out[m] = c?.source === 'fixed' ? sel : [...new Set([def.default, ...sel])];
  }
  return out;
}
