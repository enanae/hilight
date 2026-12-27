/**
 * Every number the keyboard simulation uses, in one place, with where it comes from. The kinds, "measured" and
 * "assumed", mean the same as in tools/thumb/numbers.mjs. None is fitted: no published experiment was found in which
 * people pressed single keys until a finger was tired.
 */
import { NUMBERS as THUMB_NUMBERS, SOURCES as THUMB_SOURCES } from '../thumb/numbers.mjs';

export const SOURCES = {
  freyLaw2012: THUMB_SOURCES.freyLaw2012,
  looft2018: THUMB_SOURCES.looft2018,
  martin1996: { cite: 'Martin et al. 1996', doi: '10.1518/001872096778827288', read: 'abstract' },
  qin2011: { cite: 'Qin et al. 2011', doi: '10.1016/j.jelekin.2010.12.002', read: 'summary' },
  card1980: { cite: 'Card, Moran & Newell 1980', doi: '10.1145/358886.358895', read: 'not read: its times are from a teaching page about it' },
};

const { tireRate, recoverRate, restRecovery, lookSeconds, chooseSeconds } = THUMB_NUMBERS;

export const NUMBERS = {
  // One press
  pressLoad: { value: 0.1, low: 0.07, high: 0.15, kind: 'measured', unit: 'share of full strength', source: ['martin1996'], why: 'Fingers hit the keys with about 10% of their full strength. The range is assumed.' },
  pressSeconds: { value: 0.12, low: 0.08, high: 0.2, kind: 'assumed', unit: 's', why: 'How long the push lasts. It scales everything alike, so it hardly changes a comparison.' },
  ringFactor: { value: 1.2, low: 1, high: 1.5, kind: 'assumed', unit: 'times a press with the index finger', why: 'The ring finger is weaker and moves less freely.' },
  littleFactor: { value: 1.5, low: 1.1, high: 2, kind: 'assumed', unit: 'times a press with the index finger', why: 'The little finger is the weakest. People press more softly with it (1.8 against 2.5 newton on average, Martin et al. 1996), which makes up for a part of that.' },
  reachPerMm: { value: 0.0131, low: 0.007, high: 0.019, kind: 'measured', unit: 'more load per mm from where the finger lies', source: ['qin2011'], why: 'Tapping to and fro over 42 mm loaded the joints 55% more than tapping on one key. The range is assumed.' },

  // Two keys together
  holdLoad: { value: 0.05, low: 0.02, high: 0.1, kind: 'assumed', unit: 'share of full strength', why: 'Holding Shift, Fn or ⌘ down.' },
  holdSeconds: { value: 0.4, low: 0.25, high: 0.7, kind: 'assumed', unit: 's', why: 'How long it is held around the other key.' },
  sameHandFactor: { value: 1.5, low: 1, high: 2.5, kind: 'assumed', unit: 'times the same press alone', why: 'One hand spreads its fingers to hold one key and press another.' },
  spanPerHand: { value: 1, low: 0.9, high: 1.1, kind: 'assumed', unit: 'span between thumb and little finger ÷ hand length', why: 'Two keys further apart than this cannot be pressed with one hand.' },

  // Which finger
  nearlyAsEasy: { value: 1.25, low: 1, high: 1.5, kind: 'assumed', unit: 'times the effort of the easiest way', why: 'Of ways that cost up to this much, the one whose finger has worked least is taken, as people let their fingers take turns.' },

  // Moving the hand
  reachWithoutMoving: { value: 0.15, low: 0.11, high: 0.2, kind: 'assumed', unit: 'hand lengths', why: 'How far a finger goes from where it lies before the whole hand moves: 28 mm for a usual hand, one and a half keys.' },
  homingSeconds: { value: 0.4, low: 0.3, high: 0.5, kind: 'measured', unit: 's', source: ['card1980'], why: 'The time to move a hand between the keyboard and the mouse. The range is assumed.' },
  armLoad: { value: 0.08, low: 0.03, high: 0.15, kind: 'assumed', unit: 'share of full strength', why: 'Lifting the hand and moving it as far as from the letters to the mouse. A shorter way costs less, down to a third.' },

  // Time, and how strain builds up and goes away: as in the thumb simulation
  lookSeconds, chooseSeconds, tireRate, recoverRate, restRecovery,
};

/** The plain values, by name. `changed` replaces some of them. */
export function valuesOf(changed = {}) {
  for (const name of Object.keys(changed)) if (!(name in NUMBERS)) throw new Error(`No such number: ${name}`);
  return { ...Object.fromEntries(Object.entries(NUMBERS).map(([name, n]) => [name, n.value])), ...changed };
}
