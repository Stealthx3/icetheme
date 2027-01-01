// SPDX-License-Identifier: MIT
// When the trial lets a frame without the way out pass: one in a whole run, and only in Firefox. A rule of the trial, not of the standard, which says that the way
// out is always there: an app that sees this in its own window should treat it as a fault.

/** The steps in which the browser itself changes to or from full screen. */
export const SWITCHES = ['a press opens full screen', 'and it closes', 'a press opens full screen for the whole page', 'and it closes too'];

/**
 * What to say of each step of the focus trial in which the way out was missing: a fault, or a note for the one frame that passes. More than one in a run, and none passes.
 * @param steps what `page.mjs` saw in each step: `on` at the end, `missing` frames, `gaps` with one entry for each of these, `turns` how often full screen changed
 * @param steady whether no sheet made the browser change full screen by itself, or again and again; else one frame would be a flicker
 */
export function missingFrames(name, version, steps, steady) {
  const faults = [], passed = [];
  for (const [step, v] of Object.entries(steps)) {
    if (v.on && !v.missing) continue;
    const [gap] = v.gaps ?? [], one = [
      [v.on, 'gone at the end'], [v.missing === 1, `${v.missing} frames`], [name === 'firefox', `in ${name}`], [SWITCHES.includes(step) && v.turns === 1, 'not in one change of full screen'], [steady, 'a sheet can change full screen'],
      [gap?.near, 'not directly at the change'], [gap?.next, 'not back in the next frame'], [gap?.key, 'the keyboard could not reach it'],
    ].flatMap(([right, why]) => (right ? [] : [why]));
    if (one.length) faults.push(`the way out isn't on top: ${step} (${one.join(', ')})`); else passed.push(step);
  }
  if (passed.length > 1) { for (const step of passed) faults.push(`the way out isn't on top: ${step} (one of ${passed.length} frames in this run)`); passed.length = 0; }
  const notes = passed.length ? [`NOTE ${name}, ${version}: in one of ${SWITCHES.length} changes of full screen, one frame was drawn without the way out on top (${passed[0]}). The keyboard could still focus it then; whether a key pressed in that very frame arrives can't be tried. The cause isn't known. A guess: Firefox draws once before the page hears of the change.`] : [];
  return { faults, notes };
}
