/**
 * How often the reader looks words up, against the words they read (story PG3): a number that follows how reading
 * feels. Worked out from the diary's sittings: each sitting holds the running words read (`read`), the words the reader
 * opened themselves (`lookUps`, each word once per sitting) and the words the panel went on to by itself (`walked`:
 * Next, Previous, or after a mark). Sittings kept before both were noted are left out.
 *
 * Only a word the reader opened themselves is a look-up: it is the reader asking for help. A word the panel went on to
 * is shown whether or not the reader needed it. Counting those too, or some of them, made the number follow how the
 * reader moved through the words instead of how much help they needed: before 10 Dec 2026 a word reached by Next
 * counted and one reached after a mark did not, so a reader who marked their way through the words at the start of a
 * book seemed to look up 1 word in 80 then and 1 in 9 later. Over a span where the panel went on to more words than the
 * reader opened, how much help the reader needed cannot be told, and the rate says nothing.
 *
 * Said as "1 word in every N you read", N rounded to two significant figures (25, 90, 250, 1,200). Never per page or
 * per letter: it counts the analyser's words, so it works the same in Korean, Japanese and Chinese. A span with fewer
 * than MIN_READ words read says nothing.
 */
import type { Sitting } from './sittings';

/** Fewer words read than this in a span, and its rate is not shown. */
export const MIN_READ = 1000;
/** "When you began it": the first sittings of a book up to this many words read; "now", the last ones. */
export const BOOK_SPAN = 2000;

/** Words read, words looked up and words the panel went on to by itself, over a span of sittings. */
export interface ReadCount {
  read: number;
  looked: number;
  walked: number;
}

/** The sittings that noted words read, words looked up and words the panel went on to. */
function counted(all: readonly Sitting[]): Sitting[] {
  return all.filter((s) => s.read !== undefined && s.lookUps !== undefined && s.walked !== undefined);
}

/** Words read, looked up and gone on to over the sittings, those that did not note all three left out. */
export function countOf(all: readonly Sitting[]): ReadCount {
  let read = 0;
  let looked = 0;
  let walked = 0;
  for (const s of counted(all)) {
    read += s.read ?? 0;
    looked += s.lookUps ?? 0;
    walked += s.walked ?? 0;
  }
  return { read, looked, walked };
}

/** Whether a span's rate can be told: enough words read, and the panel did not go on to more words than the reader opened. */
export function measurable(count: ReadCount): boolean {
  return count.read >= MIN_READ && count.walked <= count.looked;
}

/** N rounded to two significant figures, at least 1: 24.6 → 25, 87 → 87, 1234 → 1,200 (as a number). */
export function roundTwo(n: number): number {
  if (!Number.isFinite(n) || n <= 1) return 1;
  if (n < 10) return Math.round(n);
  const step = 10 ** (Math.floor(Math.log10(n)) - 1);
  return Math.round(n / step) * step;
}

/** How many words are read for each word looked up, rounded; null with none looked up or too few words read. */
export function wordsPerLookUp(count: ReadCount): number | null {
  if (!measurable(count) || count.looked === 0) return null;
  return roundTwo(count.read / count.looked);
}

const formatted = (n: number): string => n.toLocaleString('en-GB');

/**
 * "1 word in every 90 you read", or "You read 2,400 words without looking any up." in the sentence's place when none
 * were looked up; null when the rate cannot be told (measurable).
 */
export function rateSaid(count: ReadCount): { every: number } | { none: string } | null {
  if (!measurable(count)) return null;
  if (count.looked === 0) return { none: `You read ${formatted(roundTwo(count.read))} words without looking any up.` };
  return { every: wordsPerLookUp(count)! };
}

/**
 * A book's rate earlier (its first counted sittings, up to BOOK_SPAN words read) and now (its last sittings, up to
 * BOOK_SPAN words). Null until the book has enough for both, with no sitting in both. `fromStart`: the earlier span
 * starts with the book's first sitting, so it is when the reader began the book; else the book was begun before its
 * sittings were counted, and the span is only earlier in it.
 */
export function bookRates(
  all: readonly Sitting[],
  language: string,
  book: string,
): { began: ReadCount; now: ReadCount; fromStart: boolean } | null {
  const ofBook = all.filter((s) => s.language === language && s.book === book).sort((a, b) => a.start - b.start);
  const sittings = counted(ofBook);
  const first = upTo(sittings, BOOK_SPAN);
  const last = upTo([...sittings].reverse(), BOOK_SPAN);
  if (first === null || last === null || first + last > sittings.length) return null;
  return {
    began: countOf(sittings.slice(0, first)),
    now: countOf(sittings.slice(sittings.length - last)),
    fromStart: ofBook[0] === sittings[0],
  };
}

/** How many sittings from the start of the list it takes to read `words` words; null when they never do. */
function upTo(sittings: readonly Sitting[], words: number): number | null {
  let read = 0;
  for (let i = 0; i < sittings.length; i++) {
    read += sittings[i]!.read ?? 0;
    if (read >= words) return i + 1;
  }
  return null;
}

/** One month of reading in a language: "2026-09", words read and looked up, and the books read in it, by title. */
export interface MonthCount extends ReadCount {
  month: string;
  books: string[];
}

/** The local month of a time, as "2026-09". */
export function monthOf(at: number): string {
  const d = new Date(at);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
}

/**
 * The language's months whose rate can be told (measurable), oldest first (story PG5); other months are left out, with
 * no gap. A sitting belongs to the month it began in.
 */
export function monthCounts(all: readonly Sitting[], language: string): MonthCount[] {
  const months = new Map<string, MonthCount>();
  for (const s of counted(all)) {
    if (s.language !== language) continue;
    const month = monthOf(s.start);
    const entry = months.get(month) ?? months.set(month, { month, read: 0, looked: 0, walked: 0, books: [] }).get(month)!;
    entry.read += s.read ?? 0;
    entry.looked += s.lookUps ?? 0;
    entry.walked += s.walked ?? 0;
    if (!entry.books.includes(s.title)) entry.books.push(s.title);
  }
  return [...months.values()].filter(measurable).sort((a, b) => a.month.localeCompare(b.month));
}

/** "September", from "2026-09". */
export function monthName(month: string): string {
  const [year, number] = month.split('-').map(Number);
  return new Date(year!, number! - 1, 1).toLocaleDateString('en-GB', { month: 'long' });
}
