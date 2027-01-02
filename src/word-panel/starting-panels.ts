/**
 * The panels a reader can start from (Ane, 27 Dec 2026, on Less, As now and More as pictures: "this one is good for
 * picking between a couple of defaults too"). Whatever is not on a panel is under "More about this word" there.
 */
import { isIn, type Area, type Panel, type Placed } from './panel';
import { PARTS, part, type Look, type PartId } from './parts';

export const STARTING_NAMES = ['small', 'standard', 'full'] as const;
export type StartingName = (typeof STARTING_NAMES)[number];

const placed = (look: Look, ...ids: PartId[]): Placed[] => ids.map((id) => ({ id, look }));
const named = (...ids: PartId[]) => placed('name', ...ids);

const LINE: readonly Placed[] = [
  ...placed('line', 'word'),
  ...placed('icon', 'listen'),
  ...placed('line', 'definition', 'article', 'wordParts'),
  { id: 'dictionaryForm', look: 'line', side: 'under' },
  { id: 'phraseTimes', look: 'line', side: 'under' },
  { id: 'edit', look: 'icon', side: 'end' },
];
const LEVELS = named('levels');
const ARROWS = placed('icon', 'previous', 'next');
const LAST = [...ARROWS, ...named('ignore', 'close')];

/** What is there to read under More, in this order, and then the buttons. */
const TO_READ: readonly PartId[] = ['wordParts', 'definitions', 'forms', 'family', 'history', 'sentence', 'examples', 'wordByWord', 'times', 'phraseTimes', 'pattern'];
const TO_PRESS: readonly PartId[] = ['note', 'lists', 'vocabulary', 'fix', 'ignore', 'listen'];

function withMore(area: Area): Panel {
  const missing = (ids: readonly PartId[]) => ids.filter((id) => !isIn(area, id));
  const buttons = named(...missing(TO_PRESS));
  // Three in a row, or two and two: none is left alone in a row.
  const first = buttons.length === 4 ? 2 : 3;
  const rows = [buttons.slice(0, first), buttons.slice(first)].filter((row) => row.length > 0);
  return { letters: 1, ...area, more: { line: [], shown: missing(TO_READ), rows } };
}

export const STARTING_PANELS: Readonly<Record<StartingName, Panel>> = {
  small: withMore({
    line: LINE.filter(({ id }) => id !== 'wordParts'),
    shown: ['inPhrase'],
    rows: [LEVELS, [...ARROWS, ...named('more'), ...placed('icon', 'close')]],
  }),
  standard: withMore({ line: LINE, shown: ['inPhrase'], rows: [named('examples', 'wordByWord'), named('sentence', 'more'), LEVELS, LAST] }),
  full: withMore({ line: LINE, shown: ['inPhrase', 'sentence', 'definitions', 'forms'], rows: [named('examples', 'wordByWord', 'lists', 'more'), LEVELS, LAST] }),
};

/** The parts a panel must have to be of use: without them the reader could not see the word, give it a level or go on. */
export const FIXED_PARTS = (Object.keys(PARTS) as PartId[]).filter((id) => part(id).fixed);
