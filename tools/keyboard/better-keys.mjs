/**
 * Searches for the keys that strain the hands least over the most used sequences in the app (whole-app.mjs), for every
 * way of using the hands, and measures what a set of keys gains. It suggests keys, and changes nothing in the app.
 */
import { againstTheFirst, movedNumbers } from '../strain/doubt.mjs';
import { KEYBOARDS } from './keyboards.mjs';
import { NUMBERS } from './numbers.mjs';
import { WAYS } from './readers.mjs';
import { outOfReach, simulate } from './simulate.mjs';
import { strokesFor } from './strokes.mjs';
import { keysWith, PLACES, TODAY } from './whole-app.mjs';

/** Layouts that put letters in different places, which stand for all: the others have the letters where one of these has. */
export const DIFFERENT_LAYOUTS = ['us', 'de', 'fr'];

/** The readers a set of keys is searched for: every way of using the hands, on keyboards that differ most, in those layouts. */
const SEARCHED = Object.keys(WAYS).flatMap((way) => ['laptop', 'small', 'full'].flatMap((keyboard) => DIFFERENT_LAYOUTS.map((layout) => ({ way, keyboard, layout }))));

const mean = (numbers) => numbers.reduce((sum, n) => sum + n, 0) / numbers.length;

/** Vocabulary's list has only keys that every program uses (arrows, Enter, Esc), so no letter is searched for it. */
const strainsOf = (design, reader, changed) => Object.fromEntries(Object.entries(PLACES).map(([place, { session }]) => [place, simulate(design, reader, { session, changed }).builtUp]));

/** The strain of a set over the whole app for one reader, as a share of the first set's: the places weighed by their share of the time. */
const overall = (strains, first) => Object.entries(PLACES).reduce((sum, [place, { share }]) => sum + (share * strains[place]) / first[place], 0);

/** The mean over all searched readers of a set's strain, 1 being the first set's. */
export function scorer(first) {
  const known = SEARCHED.map((reader) => strainsOf(first, reader));
  return (design) => mean(SEARCHED.map((reader, i) => overall(strainsOf(design, reader), known[i])));
}

/** How far apart two keys have to be so that a finger that slips from one does not hit the other: more than to any neighbour. */
const BESIDE = 1.3;
const MOVES_ONLY = ['next', 'previous', 'forward', 'back'];
const CHANGES_A_WORD = ['learningAndOn', 'knownAndOn', 'ignore'];

/** Pairs of keys, one that only moves and one that changes the word, that lie side by side in one of the layouts. */
export function riskyNeighbours(design) {
  const keyboard = KEYBOARDS.laptop;
  const placesOf = (moves, layout) => design.presses.filter((p) => moves.includes(p.move)).flatMap((p) => p.keys.flatMap((key) => strokesFor({ keys: [key] }, { keyboard, layout }).strokes.map((s) => ({ key, at: keyboard.places.get(s.pressed) }))));
  return DIFFERENT_LAYOUTS.flatMap((layout) =>
    placesOf(MOVES_ONLY, layout).flatMap((a) => placesOf(CHANGES_A_WORD, layout).filter((b) => Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) < BESIDE * keyboard.keyMm).map((b) => `${a.key} and ${b.key} (${layout})`)),
  );
}

/** The actions a set can give letters to. The arrows' twins do what the arrows do in the word panel, Practice and Sort. */
const GROUPS = { forward: ['forward', 'next', 'knew'], back: ['back', 'previous', 'missed'] };
export const movesFor = (letters) => Object.entries(letters).flatMap(([group, key]) => (GROUPS[group] ?? [group]).map((move) => [move, [key]]));

/** The set of keys in which `letters` ({ forward: 'D', ... }) are added to today's. */
export const addedTo = (letters, { id = 'added', name = 'Added', marking = 'oneKey' } = {}) => keysWith({ id, name, marking, added: Object.fromEntries(movesFor(letters)) });

/** The set in which `letters` take the place of today's letters. The arrows, digits, Space, Enter and Esc stay as they are. */
export function insteadOf(letters, { id = 'instead', name = 'Instead', marking = 'oneKey' } = {}) {
  const stay = (move) => TODAY[move].filter((key) => key.length > 1);
  return keysWith({ id, name, marking, instead: Object.fromEntries(movesFor(letters).map(([move, keys]) => [move, [...stay(move), ...keys]])) });
}

/**
 * Tries one letter at a time for every action, and two actions' letters swapped, and keeps what is easier, until nothing
 * is. `build` makes a design of the letters. The start is random, so it is run from several.
 */
export function search({ actions, letters, build, score, random }) {
  const allowed = (choice) => riskyNeighbours(build(choice)).length === 0;
  const shuffled = () => [...letters].map((l) => [random(), l]).sort(([a], [b]) => a - b).map(([, l]) => l);
  let best;
  do best = Object.fromEntries(shuffled().slice(0, actions.length).map((l, i) => [actions[i], l]));
  while (!allowed(best));
  let least = score(build(best));
  for (let better = true; better; ) {
    better = false;
    for (const action of actions) for (const letter of letters) {
      if (best[action] === letter) continue;
      const holder = actions.find((a) => best[a] === letter);
      const choice = { ...best, ...(holder && { [holder]: best[action] }), [action]: letter };
      if (!allowed(choice)) continue;
      const strain = score(build(choice));
      if (strain < least - 1e-4) [best, least, better] = [choice, strain, true];
    }
  }
  return { letters: best, strain: least };
}

/** What each set strains for each way of using the hands, the first set being 100, with how sure that is. */
export function whatIsGained(designs, { keyboard = 'laptop', layout = 'us', tries = 100 } = {}) {
  const moved = movedNumbers(NUMBERS, tries);
  return Object.entries(WAYS).map(([way, { name }]) => {
    const reader = { way, keyboard, layout };
    const relative = (changed) => {
      const all = designs.map((d) => strainsOf(d, reader, changed));
      return all.map((s) => overall(s, all[0]));
    };
    const usual = relative({});
    const doubts = againstTheFirst(moved.map(relative));
    return { way, name, cells: designs.map((d, i) => ({ id: d.id, strain: Math.round(100 * usual[i]), ...doubts[i], cannotDo: outOfReach(d, reader) })) };
  });
}
