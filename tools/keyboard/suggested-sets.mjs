/** The sets of keys that better-keys.mjs suggested on 27 December 2026, beside today's. None of them is in the app. */
import { addedTo, insteadOf } from './better-keys.mjs';
import { keysWith } from './whole-app.mjs';

export const SETS = [
  keysWith({ id: 'today', name: 'Today’s keys', marking: 'levelThenNext' }),
  keysWith({ id: 'setting', name: '1. Today’s keys, going on by itself', marking: 'levelGoesOn' }),
  // E and D came out a little easier, but nothing about them says which one goes back. A and D lie as ← and → do.
  addedTo({ forward: 'D', back: 'A' }, { id: 'a-and-d', name: '2. The same, with A and D added', marking: 'levelGoesOn' }),
  insteadOf({ forward: 'D', back: 'X', learningAndOn: 'U', knownAndOn: 'T', translate: 'R', listen: 'G', ignore: 'Q' }, { id: 'easiest', name: '3. The easiest keys found' }),
];
