/**
 * The place a book opens at, edition by edition (R22, graham-1). A book's title and author (bookKey) name the book, but
 * a newer download may be another edition with its chapters renamed and split: each edition keeps its own place, and
 * a place from another edition is found again by its text, never by its section number.
 */
import { openEpub } from '../epub/epub';
import type { Book, TocItem } from '../types';
import { shelfBookFile, shelfCopiesOf, type ShelfBook } from '../vocab/db';
import { chapterAt, chapterByName, editionOf, findText, placeText, sectionText } from './editions';
import { positionsOf, rememberedPosition, type BookPosition, type ReadingPosition } from './state';

const editions = new WeakMap<Book, string>();

/** The open book's edition (editions.ts), worked out once per book. */
export function editionOfBook(book: Book): string {
  let edition = editions.get(book);
  if (edition === undefined) {
    edition = editionOf(book);
    editions.set(book, edition);
  }
  return edition;
}

const placeOfCopy = (copy: ShelfBook): ReadingPosition =>
  copy.textOffset === undefined ? { sectionIndex: copy.sectionIndex, scrollFraction: copy.scrollFraction } : { sectionIndex: copy.sectionIndex, scrollFraction: copy.scrollFraction, textOffset: copy.textOffset };

/**
 * Where this edition of the book was left, or null when it was never read. `keptId`: the shelf copy holding this very
 * file, if any. A place kept before editions were told apart belongs to the copy read last (it was written by whichever
 * copy was open); another copy on the shelf has its own place there.
 */
export async function ownPlace(book: Book, key: string, keptId: string | null): Promise<ReadingPosition | null> {
  const tagged = rememberedPosition(key, editionOfBook(book));
  if (tagged) return tagged;
  // No place kept for the book at all (a new book, or one whose places were cleared): it opens at its start, as before.
  if (positionsOf(key).length === 0) return null;
  const legacy = rememberedPosition(key);
  const copies = await shelfCopiesOf(key).catch((): ShelfBook[] => []);
  const copy = keptId === null ? undefined : copies.find((c) => c.id === keptId);
  if (copy) return legacy && copies[0] === copy ? legacy : placeOfCopy(copy);
  // Not on the shelf: the old place is this book's only when no other copy could have written it.
  return legacy && copies.every((c) => c.id === keptId) ? legacy : null;
}

/** A place carried over from another edition of the book: where it was found, or the chapter of the same name. */
export interface CarriedPlace {
  /** Where the place's text is in this edition; null when it is not there. */
  at: ReadingPosition | null;
  /** The chapter the place was in, in the other edition, when known. */
  from: string | null;
  /** When the text was not found: this edition's chapter with the same name, if any. */
  chapter: TocItem | null;
}

/**
 * The place the reader left another edition of this book at, found here by its text (R22, graham-1); null when no
 * other edition has a place. Called only when this edition has no place of its own (ownPlace).
 */
export async function carriedPlace(book: Book, key: string, keptId: string | null): Promise<CarriedPlace | null> {
  const edition = editionOfBook(book);
  const source = positionsOf(key).find((e) => e.edition !== edition);
  if (!source) return null;
  let sentence = source.sentence ?? null;
  let from = source.chapter ?? null;
  if (!sentence) {
    // A place kept before its text was: read in the other copy on the shelf.
    const read = await textInOtherCopy(key, keptId, source);
    sentence = read?.sentence ?? null;
    from ??= read?.chapter ?? null;
  }
  const found = sentence ? await findText(book, sentence, source.sectionIndex) : null;
  return {
    at: found && { sectionIndex: found.sectionIndex, scrollFraction: 0, textOffset: found.textOffset },
    from,
    chapter: found ? null : chapterByName(book.toc, from),
  };
}

/** The text and chapter at `place` in the shelf's other copy of the book of that edition (any, for an old place). */
async function textInOtherCopy(key: string, keptId: string | null, place: BookPosition): Promise<{ sentence: string; chapter: string | null } | null> {
  const copies = (await shelfCopiesOf(key).catch((): ShelfBook[] => [])).filter((c) => c.id !== keptId);
  for (const copy of copies) {
    const file = await shelfBookFile(copy.id).catch(() => null);
    const other = file && (await openEpub(file).catch(() => null));
    if (!other) continue;
    try {
      if (place.edition !== undefined && editionOf(other) !== place.edition) continue;
      if (place.sectionIndex >= other.sectionCount) continue;
      const raw = sectionText((await other.section(place.sectionIndex).catch(() => null))?.html ?? '');
      let offset = place.textOffset ?? Math.round(place.scrollFraction * raw.length);
      // A place kept by its fraction alone starts at the next word.
      if (place.textOffset === undefined) while (offset > 0 && offset < raw.length && !/\s/.test(raw[offset - 1]!)) offset++;
      const sentence = placeText(raw, offset);
      if (sentence) return { sentence, chapter: chapterAt(other.toc, place.sectionIndex) };
    } finally {
      other.close();
    }
  }
  return null;
}
