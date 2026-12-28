/**
 * A sort as it is kept on the device: read back when it is well formed, also one kept by an earlier version.
 *
 * Until January 2027 a sort had answers that were not saved yet ("know", "unsure") and a second round for the words
 * the reader was not sure of. HiLight can be updated in the middle of such a sort. Its answers are then handed on to
 * be saved, and the words still without a level are the sort to carry on with.
 */
import { KNOWN, type Level } from '../types';
import { SOURCES, startSort, type Before, type Outcome, type Sort, type SortItem } from './pile';

export interface StoredSort {
  /** The sort to carry on with, if any. */
  sort: Sort | null;
  /** The answers of an earlier version's sort that have not been saved. */
  unsaved: { language: string; outcomes: Record<string, Outcome> } | null;
}

const NOTHING: StoredSort = { sort: null, unsaved: null };

/** What a stored sort can hold: this version's fields, and those of versions before January 2027. */
type Stored = Partial<Omit<Sort, 'step' | 'answers'>> & {
  step?: string;
  answers?: unknown[];
  /** Only in an earlier version's sort. */
  saved?: unknown;
  card?: number;
  levels?: Record<string, Level>;
};

export function storedSort(value: unknown): StoredSort {
  const stored = value as Stored | null;
  if (typeof stored !== 'object' || stored === null || typeof stored.language !== 'string' || typeof stored.book !== 'string') return NOTHING;
  if (!SOURCES.some((source) => source.id === stored.source) || !Array.isArray(stored.items) || stored.items.length === 0) return NOTHING;
  const items = stored.items.map(cleanItem).filter((item) => item !== null);
  if (items.length !== stored.items.length) return NOTHING;
  const empty = startSort(stored.language, stored.book, stored.source!, items);
  return stored.saved === undefined ? { sort: thisVersions(stored, empty), unsaved: null } : fromEarlierVersion(stored, empty);
}

function thisVersions(stored: Stored, empty: Sort): Sort | null {
  if (stored.step !== 'pass' && stored.step !== 'end') return null;
  const answers = Array.isArray(stored.answers) ? stored.answers.filter(isOutcome) : [];
  if (answers.length !== stored.at || answers.length > empty.items.length) return null;
  return {
    ...empty,
    step: stored.step,
    at: answers.length,
    answers,
    before: typeof stored.before === 'object' && stored.before !== null ? (stored.before as Record<string, Before>) : {},
    ...(Array.isArray(stored.cut) && { cut: stored.cut.filter((word) => typeof word === 'string') }),
  };
}

const EARLIER_ANSWERS = new Map<unknown, Outcome>([['know', { level: KNOWN }], ['name', 'name'], ['skip', 'skip']]);

function fromEarlierVersion({ step, answers = [], card = 0, levels = {} }: Stored, empty: Sort): StoredSort {
  // The first round's answers were saved when the second one began.
  if (step === 'end') return NOTHING;
  if (step === 'cards') return { sort: sortOf(empty, wordsNotSureOf(answers, empty).slice(card)), unsaved: null };
  const outcomes: Record<string, Outcome> = {};
  empty.items.forEach(({ word }, i) => {
    const outcome = EARLIER_ANSWERS.get(answers[i]);
    if (outcome !== undefined) outcomes[word] = answers[i] === 'know' && levels[word] !== undefined ? { level: levels[word] } : outcome;
  });
  return { sort: sortOf(empty, empty.items.filter(({ word }) => !(Object.hasOwn(outcomes, word)))), unsaved: { language: empty.language, outcomes } };
}

const wordsNotSureOf = (answers: readonly unknown[], empty: Sort): SortItem[] => empty.items.filter((_, i) => answers[i] === 'unsure');

const sortOf = (empty: Sort, items: SortItem[]): Sort | null => (items.length > 0 ? { ...empty, items } : null);

function isOutcome(value: unknown): value is Outcome {
  return value === 'name' || value === 'skip' || (typeof value === 'object' && value !== null && Number.isInteger((value as { level?: unknown }).level));
}

/** A stored item, or null when it is none. One kept before January 2027 has its other sentences in `samples`, or none. */
function cleanItem(value: unknown): SortItem | null {
  if (typeof value !== 'object' || value === null) return null;
  const { word, met, ahead, looked, sentence, shown, moreSentences, samples = [] } = value as SortItem & { samples?: { sentence: string }[] };
  if (typeof word !== 'string') return null;
  return { word, met, ahead, looked, sentence, moreSentences: moreSentences ?? samples.map((sample) => sample.sentence).filter((other) => other !== sentence), ...(shown && { shown }) };
}
