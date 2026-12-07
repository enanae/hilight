/**
 * Under Vocabulary's "You know 64% of this book's text" (story PG4): how often the reader looks words up in this book,
 * now and when they began it, and what "% known" counts, with a button to sort the book's unknown words. Once the
 * reader has finished a round of Sort, the note folds to a small "What this counts" button that opens it in place.
 */
import type { JSX } from 'preact';
import { useState } from 'preact/hooks';
import { bookRates, rateSaid, type ReadCount } from '../../../diary/look-ups';
import { displayLevel } from '../../../levels/config';
import { UNKNOWN, type Book } from '../../../types';
import { vocabulary } from '../../../vocab/vocabulary';
import { bookIdOf, sittings } from '../../diary';
import { formatCount } from '../../format';
import { openSort, sortedOnce } from '../../sort';
import { language, levels, vocabularyVersion } from '../../state';

export function KnownNote({ book }: { book: Book }): JSX.Element {
  const [open, setOpen] = useState(false);
  const lang = language.value;
  const rates = bookRates(sittings.value, lang, bookIdOf(book));
  const folded = sortedOnce.value && !open;
  return (
    <div class="vt-known-note">
      {rates && <p class="vt-lookups">{lookUpLine(rates.now, rates.began)}</p>}
      {folded ? (
        <button type="button" class="btn btn-secondary btn-small vt-what-counts" aria-expanded="false" onClick={() => setOpen(true)}>
          What this counts
        </button>
      ) : (
        <div class="vt-counts-box">
          <p>
            This counts the words you have marked Known, including words marked all at once, so it can be higher or lower than what you know. Words you
            don’t mark stay Unknown.
          </p>
          <SortUnknown book={book} />
        </div>
      )}
    </div>
  );
}

/** "Sort this book's unknown words": Sort with the words met in this book that are still unknown. */
function SortUnknown({ book }: { book: Book }): JSX.Element | null {
  const lang = language.value;
  vocabularyVersion.value;
  const words = unknownMetIn(lang, bookIdOf(book));
  if (words.size === 0) return null;
  return (
    <button type="button" class="btn btn-secondary btn-small vt-sort-unknown" onClick={() => openSort(words, null, `Only the unknown words you have met in ${book.title}.`)}>
      Sort this book’s unknown words
    </button>
  );
}

/** The words passed on screen in this book's sittings that are still unknown. */
function unknownMetIn(lang: string, book: string): Set<string> {
  const config = levels.peek();
  const words = new Set<string>();
  for (const sitting of sittings.value) {
    if (sitting.language !== lang || sitting.book !== book) continue;
    for (const passed of sitting.passed ?? []) if (displayLevel(config, vocabulary.level(lang, passed.word)) === UNKNOWN) words.add(passed.word);
  }
  return words;
}

/**
 * "In this book you look up about 1 word in every 90 you read. When you began it, 1 in every 25." A span with no
 * look-ups says how many words were read without any.
 */
export function lookUpLine(now: ReadCount, began: ReadCount): string {
  const nowSaid = rateSaid(now);
  const beganSaid = rateSaid(began);
  const first =
    nowSaid && 'every' in nowSaid
      ? `In this book you look up about 1 word in every ${formatCount(nowSaid.every)} you read.`
      : `Lately in this book you read ${formatCount(now.read)} words without looking any up.`;
  const second =
    beganSaid && 'every' in beganSaid ? `When you began it, 1 in every ${formatCount(beganSaid.every)}.` : `When you began it, you looked none up in ${formatCount(began.read)} words.`;
  return `${first} ${second}`;
}
