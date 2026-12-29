/**
 * Where Back leads from a word's or a phrase's page in Vocabulary, and where its button stands. Decided here for the
 * panel and for both pages.
 */
import type { Book } from '../../../types';
import { titleOf } from '../../book-titles';
import { useInColumn } from '../frame/frame-place';
import { backTo, type FrameBack } from '../frame/FrameParts';

/** How the reader came to the page shown. */
export interface WayIn {
  /** The words opened one from another, the one shown last; none on a phrase's own page. */
  words: readonly string[];
  /** The phrase whose page is open, or was the word's way in. */
  phrase: string | null;
  /** The word, or the phrase, was opened from the word panel while reading. */
  wordFromBook: boolean;
  phraseFromBook: boolean;
}

interface Panel {
  book: Book | null;
  language: string;
  /** Vocabulary stands beside the book, where the frame has no last row. */
  inColumn: boolean;
  goBack(): void;
}

/** The step back on the page itself, or in the frame's last row before Close; never both. */
export interface StepBack {
  onPage: FrameBack | null;
  inLastRow: FrameBack | null;
}

const NO_STEP_BACK: StepBack = { onPage: null, inLastRow: null };

/** The word or the phrase that the word shown was opened from. */
const openedFrom = ({ words, phrase }: WayIn): string | null => words.at(-2) ?? (words.length > 0 ? phrase : null);

/**
 * Whether one step back leaves Vocabulary: opened from the word panel while reading, a page goes back where the reader
 * came from, the book (Ane, 9 Dec): "Back to list" led to a list they never opened.
 */
export function leadsToBook(way: WayIn): boolean {
  return openedFrom(way) === null && (way.words.length > 0 ? way.wordFromBook : way.phraseFromBook);
}

export function stepBackFrom(way: WayIn, { book, language, inColumn, goBack }: Panel): StepBack {
  const earlier = openedFrom(way);
  const toBook = leadsToBook(way);
  const place = toBook ? (book ? titleOf(book) : 'Book') : (earlier ?? 'Vocabulary');
  const back = backTo(place, goBack, earlier === null ? undefined : language);
  if (inColumn) return { onPage: back, inLastRow: null };
  // Close goes to the book too: it is there alone.
  return { onPage: null, inLastRow: toBook ? null : back };
}

/** The step back while a page covers the list. Beside the list there is none: the list is in view. */
export function useStepBack(covered: boolean, way: WayIn, panel: Omit<Panel, 'inColumn'>): StepBack {
  const inColumn = useInColumn();
  return covered ? stepBackFrom(way, { ...panel, inColumn }) : NO_STEP_BACK;
}
