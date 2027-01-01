/**
 * The most used sequences of keys in the whole app, and today's keys for them, for the search in better-keys.mjs. How
 * often each one is done is assumed: nothing in HiLight counts what readers press.
 */
import { FIFTY_WORDS, jobsInOrder } from '../thumb/session.mjs';

/** A stretch of work in each place. `share` is how much of a reader's time at the keyboard is spent there. */
export const PLACES = {
  reading: { name: 'Reading, 50 words', share: 0.6, session: { words: 50, often: { ...FIFTY_WORDS.often, wholePhrase: 2, sentenceSelected: 1, fix: 1, vocabulary: 1, lists: 1 } } },
  practice: { name: 'Practice, 20 cards', share: 0.2, session: { words: 20, often: { pickFirst: 4, pickSecond: 3, pickThird: 3, knewIt: 8, didNotKnow: 2, hint: 3, previousCard: 1, fix: 1 } } },
  sort: { name: 'Sort, 20 words', share: 0.1, session: { words: 20, often: { knowIt: 11, notSure: 5, ignoreInSort: 2, lookThenNotSure: 4, undo: 1 } } },
  vocabulary: { name: 'Vocabulary, 10 words', share: 0.1, session: { words: 10, often: { nextRow: 14, openRow: 4, levelInList: 3, back: 4 } } },
};

/** What each key press means, with the keys that do it today. */
export const TODAY = {
  open: ['Enter', 'ArrowRight'],
  forward: ['ArrowRight'],
  back: ['ArrowLeft'],
  next: ['ArrowRight', 'N'],
  previous: ['ArrowLeft', 'P'],
  learning: ['Digit2'],
  known: ['Digit3'],
  learningAndOn: [],
  knownAndOn: [],
  sameLevelAndOn: ['Space'],
  translate: ['T'],
  listen: ['L'],
  ignore: ['I'],
  wholePhrase: ['W'],
  sentence: ['S'],
  fix: ['F'],
  vocabulary: ['V'],
  lists: ['+', '='],
  undo: ['Z'],
  close: ['Escape'],
  show: ['Space', 'Enter'],
  knew: ['ArrowRight', 'Digit2'],
  missed: ['ArrowLeft', 'Digit1'],
  first: ['Digit1'],
  second: ['Digit2'],
  third: ['Digit3'],
  down: ['ArrowDown'],
  enter: ['Enter'],
};

/** For every mark of the fifty words in turn, whether the one before it gave the same level. */
function repeatedMarks() {
  const marks = jobsInOrder(PLACES.reading.session).filter((job) => job === 'markAndGoOn' || job === 'markKnownAndGoOn');
  return (job) => marks.flatMap((mark, i) => (mark === job ? [marks[i - 1] === mark] : []));
}
const repeats = repeatedMarks();

/** The ways of giving a level and going on to the next word. */
export const MARKING = {
  levelThenNext: { markAndGoOn: ['learning', 'next'], markKnownAndGoOn: ['known', 'next'] },
  spaceForTheSame: {
    markAndGoOn: repeats('markAndGoOn').map((same) => (same ? ['sameLevelAndOn'] : ['learning', 'next'])),
    markKnownAndGoOn: repeats('markKnownAndGoOn').map((same) => (same ? ['sameLevelAndOn'] : ['known', 'next'])),
  },
  levelGoesOn: { markAndGoOn: ['learning'], markKnownAndGoOn: ['known'] },
  oneKey: { markAndGoOn: ['learningAndOn'], markKnownAndGoOn: ['knownAndOn'] },
};

const STEPS = {
  open: ['open'], skip: ['next'], wrongNext: ['next', 'previous'], wrongLevel: ['previous', 'learning'],
  sentence: ['translate'], listen: ['listen'], ignore: ['ignore'], close: ['close'],
  wholePhrase: ['wholePhrase'], sentenceSelected: ['sentence'], fix: ['fix'], vocabulary: ['vocabulary'], lists: ['lists'],
  pickFirst: ['first', 'show'], pickSecond: ['second', 'show'], pickThird: ['third', 'show'],
  knewIt: ['show', 'knew'], didNotKnow: ['show', 'missed'], hint: ['translate'], previousCard: ['previous'],
  knowIt: ['forward'], notSure: ['learning'], ignoreInSort: ['ignore'], lookThenNotSure: ['show', 'learning'], undo: ['undo'],
  nextRow: ['down'], openRow: ['enter'], levelInList: ['learning'], back: ['close'],
};

const LEVELS = ['Digit1', 'Digit2', 'Digit3', 'Shift+Digit2', 'Shift+Digit3'];

/**
 * A design of the whole app: `added` gives keys beside today's by what they mean, `instead` gives keys in place of
 * today's, and `marking` is one of MARKING.
 */
export function keysWith({ id, name, marking, added = {}, instead = {} }) {
  const keysOf = (move) => [...(instead[move] ?? TODAY[move]), ...(added[move] ?? [])];
  const presses = Object.keys(TODAY).map((move) => ({ move, keys: keysOf(move) })).filter((p) => p.keys.length > 0);
  return { id, name, claimed: LEVELS, presses, steps: { ...STEPS, ...MARKING[marking] } };
}
