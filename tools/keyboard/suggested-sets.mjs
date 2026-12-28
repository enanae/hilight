/** The sets of keys that better-keys.mjs suggested on 27 December 2026, beside the keys of that day. Ane chose A and D. */
import { addedTo } from './better-keys.mjs';
import { keysWith } from './whole-app.mjs';

export const SETS = [
  keysWith({ id: 'today', name: 'The keys before', marking: 'levelThenNext' }),
  keysWith({ id: 'setting', name: '1. The same keys, going on by itself', marking: 'levelGoesOn' }),
  // E and D came out a little easier, but nothing about them says which one goes back. A and D lie as ← and → do.
  addedTo({ forward: 'D', back: 'A' }, { id: 'a-and-d', name: '2. Set 1, with A and D added', marking: 'levelGoesOn' }),
];
