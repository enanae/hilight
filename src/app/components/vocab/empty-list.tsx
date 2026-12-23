/** What the list says when it has no rows. */
import { EmptyPage, type EmptyDrawing } from '../EmptyPage';
import type { Scan } from './use-book-scan';
import type { JSX } from 'preact';
import type { Level } from '../../../types';
import { panel } from '../../state';
import { howToMarkAWord } from '../../gesture-scheme';
import { pointsWithMouse } from '../../input-modality';

export type Filter = 'all' | Level;

/** Why the phrase list is empty. */
export function phraseEmpty(total: number, filter: Filter, query: string, hasBook: boolean): JSX.Element | string {
  if (total === 0) return <EmptyPlace drawing="phrases" text={`No phrases yet. ${pointsWithMouse() ? 'Drag across words in the book' : 'Hold a word in the book and slide along the line'}, then give the phrase a level.`} hasBook={hasBook} />;
  if (query) return `No phrases match “${query}” with these filters.`;
  if (filter === 0) return 'A phrase is saved only once you give it a level, so no phrase is Unknown.';
  return 'No phrases match the current filters.';
}

/**
 * An empty list with nothing to filter (rule B5): the shared empty page, as Practice, Sort words and the Reading log
 * have it (a drawing, one line, one button; design check, 17 Dec, F-2), with the way back to the book when one is open.
 */
export function EmptyPlace({ text, hasBook, drawing = 'vocabulary' }: { text: string; hasBook: boolean; drawing?: EmptyDrawing }): JSX.Element {
  return <EmptyPage drawing={drawing} line={text} button={hasBook ? { label: 'Back to the book', onClick: () => (panel.value = null) } : null} />;
}

export function emptyMessage(inBook: boolean, scan: Scan | null, total: number, filter: Filter, query: string, hasBook = true, filtered = filter !== 'all'): JSX.Element | string {
  if (inBook && scan && !scan.index) return 'Listing the words in the book…';
  if (inBook && total === 0) {
    return (
      <>
        No readable words were found in this book.
        <br />
        Close the book to see all your saved words.
      </>
    );
  }
  if (total === 0) return <EmptyPlace text={`No words yet. While you read, ${howToMarkAWord()}.`} hasBook={hasBook} />;
  if (filter === 0 && !inBook) {
    // Unknown words are listed only with a book open, from its text.
    return hasBook
      ? 'Unknown words are not saved in your vocabulary list.'
      : 'Unknown words are not saved in your vocabulary list. Open a book to browse the unknown words in it.';
  }
  // With a book open the list holds that book's words: a word saved from another book is not among them (R21, graham-3).
  if (query && !filtered) return inBook ? `No words in this book match “${query}”.` : `No words match “${query}”.`;
  if (query) return `No words match “${query}” with these filters.`;
  return 'No words match the current filters.';
}
