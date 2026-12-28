/**
 * Under Vocabulary's "54% of this book's text you marked Known" (stories PG4 and GT3): how often the reader looks words
 * up in this book, now and when they began it, and a button to sort the book's unknown words. What the number counts
 * is said by its label and key, not by a box of grey text (GT3).
 */
import { titleOf } from '../../book-titles';
import type { JSX } from 'preact';
import { bookRates, rateSaid, type ReadCount } from '../../../diary/look-ups';
import { displayLevel } from '../../../levels/config';
import { UNKNOWN, type Book } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { bookIdOf, sittings } from '../../diary';
import { formatCount } from '../../format';
import { openSort } from '../../sort';
import { language, levels } from '../../state';

export function KnownNote({ book }: { book: Book }): JSX.Element | null {
  const lang = language.value;
  const rates = bookRates(sittings.value, lang, bookIdOf(book));
  const line = rates && lookUpLine(rates.now, rates.began, rates.fromStart);
  // With no look-ups to tell, nothing at all: an empty note would leave a gap above the list (design guidelines 12).
  if (!line) return null;
  return (
    <div class="vt-known-note">
      <p class="vt-lookups">{line}</p>
    </div>
  );
}

/** "Sort this book's unknown words", from Vocabulary's ⋯: Sort with the words met in this book that are still unknown. */
export function sortUnknown(book: Book, words: Set<string>): void {
  openSort(words, null, `This sort has only the unknown words you have seen in ${titleOf(book)}.`);
}

/** The words passed on screen in this book's sittings that are still unknown. */
export function unknownMetIn(lang: string, book: string): Set<string> {
  const config = levels.peek();
  const words = new Set<string>();
  for (const sitting of sittings.value) {
    if (sitting.language !== lang || sitting.book !== book) continue;
    for (const passed of sitting.passed ?? []) if (displayLevel(config, vocabulary.level(lang, passed.word)) === UNKNOWN) words.add(passed.word);
  }
  return words;
}

/**
 * "In this book you look up about 1 word in every 90 you read. When you began it, you looked up 1 word in every 25." A span with no
 * look-ups says how many words were read without any. "Earlier in this book" in place of "When you began it" when the
 * book was begun before its look-ups were counted (`fromStart` false). Null when either span's rate cannot be told
 * (rateSaid): half a comparison, or one against a number that does not count the same thing, would mislead.
 */
export function lookUpLine(now: ReadCount, began: ReadCount, fromStart: boolean): string | null {
  const nowSaid = rateSaid(now);
  const beganSaid = rateSaid(began);
  if (!nowSaid || !beganSaid) return null;
  const first =
    'every' in nowSaid
      ? `In this book you look up about 1 word in every ${formatCount(nowSaid.every)} you read.`
      : `Lately in this book you read ${formatCount(now.read)} words without looking any up.`;
  const then = fromStart ? 'When you began it' : 'Earlier in this book';
  const second =
    'every' in beganSaid ? `${then}, you looked up 1 word in every ${formatCount(beganSaid.every)}.` : `${then}, you read ${formatCount(began.read)} words without looking any up.`;
  return `${first} ${second}`;
}
