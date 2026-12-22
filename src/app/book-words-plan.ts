/**
 * Which of the reader's words go with a book whose language they corrected (red team 21 Dec 2026, F3; settled by
 * reader and expert interviews, 22 Dec: /mnt/project-files/redteam-21dec/decisions/f3-ranks.md). HiLight asks before
 * moving anything (book-words-move.ts); this file holds the rules alone, read off the reading diary's sittings:
 *
 * - the words are those the reader marked while reading this book (a level given by hand or by a "Mark the rest
 *   known") that are saved in the old language; the phrases those first saved while reading it, still saved there;
 * - a word also met in another book of the old language stays there as well (it is copied): "de", "no" and "til" are
 *   words of both languages;
 * - a word the reader already has in the new language keeps the level they gave it there.
 */
import type { Sitting } from '../diary/sittings';
import type { Level } from '../types';

export interface BookWordsPlan {
  /** The words marked in the book, as saved in the old language. */
  words: string[];
  /** The ids of the phrases saved in the book. */
  phrases: string[];
  /** Of `words`, those also met in another book of the old language: copied, not moved. */
  shared: string[];
  /** Of `words`, those already saved in the new language: their level there is kept. */
  there: string[];
}

export interface PlanInput {
  sittings: readonly Sitting[];
  /** The book's key, as sittings name it. */
  book: string;
  from: string;
  /** The level of a word saved in the old language (0 when it is not saved). */
  levelFrom(word: string): Level;
  /** The level of a word saved in the new language (0 when it is not saved). */
  levelTo(word: string): Level;
  /** Whether a phrase is still saved in the old language. */
  hasPhrase(id: string): boolean;
}

/** What would go with the book, or null when the reader marked nothing in it in the old language. */
export function planBookWords({ sittings, book, from, levelFrom, levelTo, hasPhrase }: PlanInput): BookWordsPlan | null {
  const marked = new Set<string>();
  const phrases = new Set<string>();
  const elsewhere = new Set<string>();
  for (const sitting of sittings) {
    // Marked in this book in any language: the words moved by a correction go back by the next one (Spanish to
    // Danish and back), as long as they are saved in the old language.
    if (sitting.book === book) {
      for (const word of sitting.words) if (word.to !== undefined && word.to !== 0) marked.add(word.word);
      for (const bulk of sitting.bulk ?? []) for (const word of bulk.words) marked.add(word);
      for (const id of sitting.phrases ?? []) phrases.add(id);
    } else if (sitting.language === from) {
      for (const word of sitting.words) elsewhere.add(word.word);
      for (const word of sitting.passed ?? []) elsewhere.add(word.word);
      for (const bulk of sitting.bulk ?? []) for (const word of bulk.words) elsewhere.add(word);
    }
  }
  const words = [...marked].filter((word) => levelFrom(word) !== 0);
  const kept = [...phrases].filter(hasPhrase);
  if (words.length === 0 && kept.length === 0) return null;
  return {
    words,
    phrases: kept,
    shared: words.filter((word) => elsewhere.has(word)),
    there: words.filter((word) => levelTo(word) !== 0),
  };
}
