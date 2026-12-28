/**
 * The word panel's keys as they were on 27 December 2026 (src/app/popup-keys.ts), in the five ways a reader can go
 * through the words with them. With the usual three levels, 1 is Unknown, 2 Learning and 3 Known.
 */
// The app's own rule (givesLevel in src/app/popup-keys.ts). Shift with 1 does nothing that 1 does not, so a sign there is free.
const LEVELS = ['Digit1', 'Digit2', 'Digit3', 'Shift+Digit2', 'Shift+Digit3'];

const PRESSES = [
  { move: 'open (Enter)', keys: ['Enter'] },
  { move: 'next', keys: ['ArrowRight'] },
  { move: 'previous', keys: ['ArrowLeft'] },
  { move: 'next (N)', keys: ['N'] },
  { move: 'previous (P)', keys: ['P'] },
  { move: 'next (D)', keys: ['D'] },
  { move: 'previous (A)', keys: ['A'] },
  { move: 'learning', keys: ['Digit2'] },
  { move: 'known', keys: ['Digit3'] },
  { move: 'learning and go on', keys: ['Digit2'], shift: true },
  { move: 'known and go on', keys: ['Digit3'], shift: true },
  { move: 'translate', keys: ['T'] },
  { move: 'listen', keys: ['L'] },
  { move: 'ignore', keys: ['I'] },
  { move: 'whole phrase', keys: ['W'] },
  { move: 'whole sentence', keys: ['S'] },
  { move: 'fix', keys: ['F'] },
  { move: 'vocabulary', keys: ['V'] },
  { move: 'every word', keys: ['M'] },
  { move: 'undo', keys: ['Z'] },
  { move: 'add to lists', keys: ['+', '=', 'C'] },
  { move: 'close', keys: ['Escape'] },
];

const PANEL = { claimed: LEVELS, presses: PRESSES };

const STEPS = { sentence: ['translate'], listen: ['listen'], ignore: ['ignore'], close: ['close'] };
/** The keys that open the first word, go on and go back. */
const steppingWith = (open, next, previous) => ({ ...STEPS, open: [open], skip: [next], wrongNext: [next, previous] });
const WITH_ARROWS = steppingWith('next', 'next', 'previous');
const WITH_LETTERS = steppingWith('open (Enter)', 'next (N)', 'previous (P)');
const WITH_LEFT_HAND = steppingWith('open (Enter)', 'next (D)', 'previous (A)');

export const DESIGNS = [
  { id: 'arrows', name: 'Arrow keys, and 2 or 3 for the level', ...PANEL, steps: { ...WITH_ARROWS, markAndGoOn: ['learning', 'next'], markKnownAndGoOn: ['known', 'next'], wrongLevel: ['learning'] } },
  { id: 'letters', name: 'N and P, and 2 or 3 for the level', ...PANEL, steps: { ...WITH_LETTERS, markAndGoOn: ['learning', 'next (N)'], markKnownAndGoOn: ['known', 'next (N)'], wrongLevel: ['learning'] } },
  { id: 'left-hand', name: 'A and D, and 2 or 3 for the level', ...PANEL, steps: { ...WITH_LEFT_HAND, markAndGoOn: ['learning', 'next (D)'], markKnownAndGoOn: ['known', 'next (D)'], wrongLevel: ['learning'] } },
  { id: 'shift', name: 'Shift with 2 or 3, which also goes on', ...PANEL, steps: { ...WITH_ARROWS, markAndGoOn: ['learning and go on'], markKnownAndGoOn: ['known and go on'], wrongLevel: ['previous', 'learning'] } },
  { id: 'on', name: '2 or 3 goes on by itself (a setting)', ...PANEL, steps: { ...WITH_ARROWS, markAndGoOn: ['learning'], markKnownAndGoOn: ['known'], wrongLevel: ['previous', 'learning'] } },
];
