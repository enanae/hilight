/**
 * The books on the shelf, as the start screen lists them: the last few books
 * opened, most recent first (see saveBook in vocab/db.ts). Read again after
 * every change to the shelf.
 */
import { computed, signal } from '@preact/signals';
import type { Book } from '../types';
import { putBackShelfBook, removeShelfBook, setShelfLanguages, shelfBookForUndo, shelfBooks, shelfProgress, type RemovedShelfBook, type ShelfBook } from '../vocab/db';
import { bookReading, storyEdgesOf, type BookReading } from './book-reading';
import { percentOf, shareText } from '../percent';
import { BOOK_POSITIONS_KEY } from './remembered-places';
import { readStored } from '../storage';
import { languageName, rememberedLanguage, showError, showUndo, textLengthsOf } from './state';
import { placeShare, storyChars, storyShare } from './story-share';
import type { Strip } from './chapter-strip';
import { isStoryCollection, storiesReadSaid, type StoriesRead } from './starter-books';

export const shelf = signal<readonly ShelfBook[]>([]);

/** Whether the shelf has been read since the app started, so that no books can be told from not known yet. */
export const shelfRead = signal(false);

/** The book just taken off the shelf and where it was, so that its row can say "Removed" with Undo (MA4). */
export const removedFromShelf = signal<{ book: ShelfBook; index: number } | null>(null);

/** The book opened last and the id it is kept under. It may be closed since, so it is only asked about a book (shelfIdOf). */
const keptAs = signal<{ book: Book; id: string } | null>(null);

/** The book just opened is kept on the shelf under this id. */
export function noteShelfId(book: Book, id: string): void {
  keptAs.value = { book, id };
}

/**
 * The id a book open in the reader is kept under on the shelf; null with no book, or one not kept yet. Not always its
 * title and author: two files with the same title are kept under two ids (story M5).
 */
export function shelfIdOf(book: Book | null): string | null {
  const kept = keptAs.value;
  return book !== null && kept?.book === book ? kept.id : null;
}

/** Books the reader has taken off whose files are still being removed: a shelf read meanwhile leaves them out. */
const beingRemoved = new Set<string>();

/** Books put back with Undo whose files are not back yet, each with what ends once its file is. */
const beingPutBack = new Map<string, Promise<void>>();

/** Resolves once the file of a book just put back with Undo is on this device again; at once for any other book. */
export async function shelfFileIsBack(id: string): Promise<void> {
  await beingPutBack.get(id)?.catch(() => {});
}

/** Under the start page of a reader whose books could not be read, beside "Try again". */
export const SHELF_NOT_READ = 'HiLight could not read the books you have saved in this browser.';

/** Whether a book was read on this device before: a new reader has no books to miss. */
const hasReadBefore = (): boolean => readStored(BOOK_POSITIONS_KEY) !== null;

/** Read the shelf again; one that cannot be read stays as it is shown, and an empty start page says why it is empty. */
export function refreshShelf(): void {
  shelfBooks().then(
    (books) => {
      shelf.value = withChosenLanguages(books.filter((book) => !beingRemoved.has(book.id)));
      shelfRead.value = true;
    },
    (error: unknown) => {
      shelfRead.value = true;
      console.error('[hilight] could not read the shelf:', error);
      if (shelf.peek().length === 0 && hasReadBefore()) showError(SHELF_NOT_READ, refreshShelf);
    },
  );
}

/** What is needed to open a book kept on this device; its title, when known, is shown while it opens. */
export type KeptBook = Pick<ShelfBook, 'id' | 'name'> & Partial<Pick<ShelfBook, 'title'>>;

/** A book on the start screen whose stored copy is gone. */
export const SHELF_BOOK_GONE = 'This book is no longer saved in the browser. Open the book file again to keep reading from where you were.';

/** A book on the start screen that could not be removed. */
export const SHELF_BOOK_NOT_REMOVED = 'HiLight could not remove this book. Reload the page and try again.';

/** Remove a book's file from this device; gives what puts it back, or null when no file was kept. A file that cannot be read stays: Undo could not bring it back. */
async function removeFile(id: string): Promise<RemovedShelfBook | null> {
  beingRemoved.add(id);
  try {
    await shelfFileIsBack(id);
    const kept = await shelfBookForUndo(id);
    await removeShelfBook(id).catch(() => {});
    return kept;
  } finally {
    beingRemoved.delete(id);
  }
}

/** Put a removed book's file back once its removal is over. */
async function putFileBack(removing: Promise<RemovedShelfBook | null>): Promise<void> {
  const kept = await removing.catch(() => 'still here' as const);
  if (kept === 'still here') return;
  if (kept) await putBackShelfBook(kept);
  else showError(SHELF_BOOK_GONE);
}

/**
 * Take a book off the shelf; its words and its place are kept. Its row says so with Undo at once (Ane, 25 Dec 2026),
 * and the file, which can be many megabytes, is removed behind it. Undo pressed meanwhile waits for that.
 */
export async function removeFromShelf(id: string): Promise<void> {
  const before = shelf.peek();
  const index = before.findIndex((book) => book.id === id);
  const book = before[index];
  if (!book) return;
  shelf.value = before.filter((other) => other !== book);
  // In the book's own row of Your books (MA4), which stays where the book was.
  removedFromShelf.value = { book, index };
  const removing = removeFile(id);
  let undone = false;
  showUndo(
    `Removed ${book.title || book.name} from Recent books.`,
    async () => {
      undone = true;
      const rest = shelf.peek().filter((other) => other.id !== id);
      shelf.value = [...rest.slice(0, index), book, ...rest.slice(index)];
      const puttingBack = putFileBack(removing);
      beingPutBack.set(id, puttingBack);
      try {
        await puttingBack;
      } finally {
        if (beingPutBack.get(id) === puttingBack) beingPutBack.delete(id);
      }
      refreshShelf();
    },
    // The last book gone, the start page welcomes a new reader and has no row to say it in: the Undo is a toast then.
    before.length <= 1 ? undefined : { place: 'shelf-row', key: id },
  );
  try {
    await removing;
  } catch (error) {
    console.error('[hilight] could not remove a book:', error);
    showError(SHELF_BOOK_NOT_REMOVED);
  }
  if (!undone) refreshShelf();
}

/**
 * The shelf with each book in the language the reader chose for it (hilight-book-languages), which wins over the
 * language the entry was kept in: the epub's tag when the reader changed the language after opening, as
 * earlier versions left it (R22 ruth-1, a French book tagged "en" put the start page in English). A stored entry
 * that differs is put right, so that what reads the shelf from storage agrees.
 */
function withChosenLanguages(books: readonly ShelfBook[]): ShelfBook[] {
  const chosen = new Map<string, string>();
  for (const book of books) {
    const language = chosenLanguage(book.id);
    if (language !== null && language !== book.language) chosen.set(book.id, language);
  }
  if (chosen.size === 0) return [...books];
  void setShelfLanguages(chosen).catch(() => {});
  return books.map((book) => (chosen.has(book.id) ? { ...book, language: chosen.get(book.id)! } : book));
}

/** The reader's choice for a shelf id: its title and author, or, for a second file of the same title, without its "\n2". */
export function chosenLanguage(id: string): string | null {
  return rememberedLanguage(id) ?? (/\n\d+$/.test(id) ? rememberedLanguage(id.replace(/\n\d+$/, '')) : null);
}

/**
 * The shelf holds books in more than one language: each cover then says its language, so that the reader knows
 * HiLight will switch language on opening it (seam fix Q9). With one language, nothing is added.
 */
export const shelfOfLanguages = computed(() => new Set(shelf.value.map((book) => book.language)).size > 1);

/**
 * Whether a book is finished (story RK3), the one rule every place uses (the start page, the Recent books tiles, the
 * bottom bar): its story's last page came on screen by reading on, kept in its reading record, and it stays finished
 * when the reader goes back. A book whose record is from before that (legacy) is finished at 100% of `share`, rounded
 * down as every percentage is (percent.ts), so 99.5% is not finished.
 */
export function bookFinished(record: BookReading | undefined, share: number | null): boolean {
  if (record && !record.legacy) return record.finished === true;
  return share !== null && percentOf(share) >= 100;
}

/** Whether a shelf book is finished (bookFinished), from its record and the place kept. */
export function shelfFinished(book: ShelfBook): boolean {
  return bookFinished(bookReading.value[book.id], shelfShare(book) ?? shelfProgress(book));
}

/**
 * How far through a shelf book's story the reader is (0..1), counted as the open book's bottom bar counts it: from the
 * place kept, the book's measured text and its story's edges (story-share.ts). A book whose text was not measured on
 * this device says what was kept of its story when it was last read; null when that is not known either: never its
 * share of the whole file, front matter counted (12% on the start page, 10% in the book), nor a guess from the count of
 * its files (that said 51% where the text said 44%, and the number then went down as the reader read on, R21).
 */
export function shelfShare(book: ShelfBook): number | null {
  const lengths = textLengthsOf(book.id, book.sectionCount);
  const edges = storyEdgesOf(bookReading.value[book.id]);
  // How far through the whole text, as the open book counted it by its text when the place was kept (reader.ts,
  // textFraction), with the story's edges as they are now. The kept scroll is only a stand-in: rows the app draws
  // between the text take room on screen, and counted by the scroll one place read 25% here and 21% in the book (R23 nina-10).
  if (lengths && book.progress !== undefined) return storyShare(Math.min(1, Math.max(0, book.progress)), lengths, storyChars(lengths, edges));
  const share = lengths ? placeShare(lengths, book.sectionIndex, book.scrollFraction, edges) : null;
  if (share !== null) return share;
  // Kept at the last save, counted over the story.
  return book.story === undefined ? null : Math.min(1, Math.max(0, book.story));
}

/**
 * How far through a shelf book's story the reader is: `live`, the open book's place now (readShare in reader-place.ts), when the book
 * is the one open, else the place kept (shelfShare). Both are counted by storyShare, so they agree.
 */
export function shelfReadShare(book: ShelfBook, live: number | null = null): number | null {
  return live ?? shelfShare(book);
}

/** "15% read", "Under 1% read" or "Finished", as the start page says it; null when how far is not known. */
export function shelfReadText(book: ShelfBook, live: number | null = null): string | null {
  if (shelfFinished(book)) return 'Finished';
  const share = shelfReadShare(book, live);
  return share === null ? null : `${shareText(share)} read`;
}

/**
 * A shelf book's chapters as its strip (R21 B), those read filled, as kept when the book was last open; null for a
 * book of one chapter, or one whose chapters were not kept yet (the plain bar then shows how far).
 */
export function shelfStrip(book: ShelfBook): Strip | null {
  const record = bookReading.value[book.id];
  const chapters = record?.chapters ?? [];
  if (chapters.length < 2) return null;
  const done = new Set(record?.read);
  const finished = shelfFinished(book);
  return { chapters: chapters.length, read: new Set(chapters.flatMap((key, i) => (finished || done.has(key) ? [i] : []))), lit: null };
}

/** How many of a shelf book's chapters are read, one by one, whatever its place says; null before they are kept. */
export function chaptersRead(book: ShelfBook): StoriesRead | null {
  const record = bookReading.value[book.id];
  const chapters = record?.chapters ?? [];
  const done = new Set(record?.read);
  return chapters.length < 2 ? null : { read: chapters.filter((key) => done.has(key)).length, all: chapters.length };
}

/**
 * "15% read", "Finished", or the book's language when how far is not known. A free book of short stories says how many
 * are read: its first stories are a few lines each, so after four of 29 it said "1% read" (interviews, 24 Dec 2026).
 */
export function howFar(book: ShelfBook): string {
  const stories = isStoryCollection(book) ? chaptersRead(book) : null;
  if (stories && stories.read < stories.all) return storiesReadSaid(stories);
  return shelfReadText(book) ?? languageName(book.language);
}

/**
 * What tells a shelf book apart from another copy with the same title and author (R22, graham-2: two editions of one
 * novel were two identical rows): its file's name when the names differ, else the day it was added; null when no other
 * copy shares its title.
 */
export function copyNote(book: ShelfBook, all: readonly ShelfBook[]): string | null {
  const same = (a: string, b: string) => a.trim().toLocaleLowerCase() === b.trim().toLocaleLowerCase();
  const others = all.filter((other) => other.id !== book.id && same(other.title, book.title) && same(other.author, book.author));
  if (others.length === 0) return null;
  if (others.every((other) => other.name !== book.name)) return book.name.replace(/\.epub$/i, '');
  return book.firstOpenedAt === undefined ? null : `Added ${new Date(book.firstOpenedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}`;
}
