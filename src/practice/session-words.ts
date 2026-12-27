/**
 * The words of a targeted Practice session (stories TP5 and TP6), and how the session is said: in a sentence on the
 * page for choosing words ("Practise the 20 most frequent Learning words") and as a row's name on the start screen ("Most
 * frequent Learning words"). The level's name and the list's name are left as pieces for the screen to draw, the
 * level's in its highlight.
 */
import type { Level } from '../types';
import { bookOrder } from './ahead';
import type { PracticeRecord } from './schedule';
import type { FirstOrder, SessionWords } from './sessions';
import type { PracticeSize } from './settings';

/** A piece of a session's name: plain words, or the level or list the session takes, drawn by the screen. */
export type NamePiece = string | { level: Level } | { list: string };

/** How "first" reads before "words" in a sentence. */
const BEFORE_WORDS: Record<FirstOrder, string> = { frequent: 'most frequent', waiting: 'most overdue', newest: 'newest' };
/** How "first" reads after the words: "most frequent first". */
const AFTER_WORDS: Record<FirstOrder, string> = { frequent: 'most frequent', waiting: 'most overdue', newest: 'newest' };
/** The choices under Which words first?, as the page for choosing words names them. */
export const FIRST_NAMES: Record<FirstOrder, string> = { frequent: 'Most frequent', waiting: 'Most overdue', newest: 'Newest' };

function whose(words: SessionWords): NamePiece {
  return words.list !== undefined ? { list: words.list } : { level: words.level };
}

/**
 * The sentence at the top of the page for choosing words (TP6), which changes as the reader chooses: "Practise the 20 most frequent
 * Learning words", "Practise the 12 newest words from Market words", "Practise all Learning words, most frequent first".
 */
export function sessionSentence(words: SessionWords, first: FirstOrder, size: PracticeSize): NamePiece[] {
  const onList = words.list !== undefined;
  if (size === 'all') return onList ? ['Practise all words from ', whose(words), `, ${AFTER_WORDS[first]} first`] : ['Practise all ', whose(words), ` words, ${AFTER_WORDS[first]} first`];
  return onList ? [`Practise the ${size} ${BEFORE_WORDS[first]} words from `, whose(words)] : [`Practise the ${size} ${BEFORE_WORDS[first]} `, whose(words), ' words'];
}

/** A kept session's name on the start screen: "Most frequent Learning words", "Newest words from Market words". */
export function sessionName(words: SessionWords, first: FirstOrder): NamePiece[] {
  const start = FIRST_NAMES[first];
  return words.list !== undefined ? [`${start} words from `, whose(words)] : [`${start} `, whose(words), ' words'];
}

/** The same name in plain text, with the level's and list's names filled in (for a screen reader and the tests). */
export function nameText(pieces: readonly NamePiece[], levelName: (level: Level) => string, listName: (id: string) => string): string {
  return pieces.map((piece) => (typeof piece === 'string' ? piece : 'level' in piece ? levelName(piece.level) : listName(piece.list))).join('');
}

export interface OrderFacts {
  /** How often each word comes up in the reader's books, under the word its level belongs to (PracticeView bookCounts). */
  counts: ReadonlyMap<string, number>;
  /** The word an item is counted under. */
  keyOf(item: string): string;
  recordOf(item: string): PracticeRecord | undefined;
  /** When the item was given its level (ms), when known. */
  markedAt(item: string): number | undefined;
}

/**
 * `items` with the ones to take first at the front:
 * - most frequent: as often as they come up in the reader's books, the order Practice already gives words never
 *   practised (bookOrder);
 * - longest waiting: by how long each has waited, since it fell due, or since it was marked when never practised;
 *   words not due yet come last;
 * - newest: the words marked last first.
 */
export function orderedFirst(items: readonly string[], first: FirstOrder, facts: OrderFacts): string[] {
  if (first === 'frequent') return bookOrder(facts.counts, items, facts.keyOf);
  const marked = (item: string) => facts.markedAt(item) ?? 0;
  if (first === 'newest') return [...items].sort((a, b) => marked(b) - marked(a));
  const since = (item: string) => facts.recordOf(item)?.due ?? marked(item);
  return [...items].sort((a, b) => since(a) - since(b));
}
