/** All the reader's books in a list, opened with "See all" on Home: how far in each, and the way to remove one. */
import type { JSX } from 'preact';
import { useEffect } from 'preact/hooks';
import { percentOf } from '../../percent';
import type { ShelfBook } from '../../vocab/db';
import { currentBookOf, notStarted, shelfLoader } from '../compare-books';
import { openShelfBook } from '../later-actions';
import { BOOKS_PLACE_NAME } from '../place-names';
import { copyNote, howFar, removedFromShelf, removeFromShelf, shelf, shelfFinished, shelfOfLanguages, shelfReadText, shelfShare, shelfStrip } from '../shelf';
import { learningLanguage, languageName, messageAt, modal, undoInPlace } from '../state';
import { whileWorking } from '../while-working';
import { ActionMenu } from './ActionMenu';
import { BookCover } from './BookCover';
import { ChapterStrip } from './ChapterStrip';
import { ComparisonLine, useComparison, useHoldToShow } from './CoverComparison';
import { Modal } from './Modal';

const close = () => (modal.value = null);

export function HomeBooks(): JSX.Element {
  const books = shelf.value;
  // With the last book gone, Home welcomes a new reader, and says there what was removed (removeFromShelf).
  useEffect(() => {
    if (books.length === 0) close();
  }, [books.length]);
  return (
    <Modal title={BOOKS_PLACE_NAME} class="home-books" place="books" onClose={close}>
      <ul class="start-group-card start-recent-list">
        {rowsOf(books).map((row) => ('removed' in row ? <RemovedBook key={row.removed.id} book={row.removed} /> : <RecentBook key={row.id} book={row} />))}
      </ul>
    </Modal>
  );
}

/** The books, and a book just removed where it was, saying so with Undo until the reader's next step (MA4). */
function rowsOf(books: readonly ShelfBook[]): Array<ShelfBook | RemovedRow> {
  const removed = removedFromShelf.value;
  const rows: Array<ShelfBook | RemovedRow> = [...books];
  if (!removed || !messageAt('shelf-row', removed.book.id) || books.some((book) => book.id === removed.book.id)) return rows;
  rows.splice(removed.index, 0, { removed: removed.book });
  return rows;
}

/** One of the reader's books, as a row: the whole row opens it where it was left. One not started yet says how it compares with the book being read (PG6). */
function RecentBook({ book }: { book: ShelfBook }) {
  const fresh = notStarted(book) && book.language === learningLanguage.value;
  const compared = useComparison(`shelf:${book.id}`, shelfLoader(book), fresh && book.id !== currentBookOf(shelf.value, learningLanguage.value)?.id);
  const { shown, handlers } = useHoldToShow();
  const known = shelfReadText(book) !== null;
  return (
    <li class="start-book start-recent-book">
      <button type="button" class="start-recent-open" onClick={whileWorking(() => openShelfBook(book))} {...(compared ? handlers : {})}>
        <BookCover title={book.title} author="" language={book.language} size="small" />
        <span class="start-recent-text">
          <span class="start-book-name start-book-title" lang={book.language}>
            {book.title}
          </span>
          <span class="start-book-meta">
            {howFar(book)}
            {known && shelfOfLanguages.value ? ` · ${languageName(book.language)}` : null}
          </span>
          {copyNote(book, shelf.value) && <span class="start-book-meta start-book-copy">{copyNote(book, shelf.value)}</span>}
          {known && shelfStrip(book) ? (
            <span class="start-strip">
              <ChapterStrip strip={shelfStrip(book)!} lens={false} />
            </span>
          ) : known && (
            <span class="start-progress-bar" aria-hidden="true">
              <span style={{ width: `${shelfFinished(book) ? 100 : percentOf(shelfShare(book) ?? 0)}%` }} />
            </span>
          )}
          <ComparisonLine compared={compared} shown={shown} />
        </span>
      </button>
      <ActionMenu name={`More about ${book.title}`} actions={[{ label: 'Remove from Home', icon: 'close', run: () => void removeFromShelf(book.id) }]} />
    </li>
  );
}

/** A row of Your books for a book just removed. */
interface RemovedRow {
  removed: ShelfBook;
}

/** The row of a book just removed: that it was removed, and Undo where its ⋯ was (MA4). */
function RemovedBook({ book }: { book: ShelfBook }) {
  const placed = messageAt('shelf-row', book.id);
  return (
    <li class="start-book start-recent-book start-removed-book placed-message" role="status">
      <span class="start-recent-open">
        <BookCover title={book.title} author="" language={book.language} size="small" />
        <span class="start-recent-text">
          <span>
            <bdi class="start-book-title book-lang" lang={book.language}>
              {book.title}
            </bdi>{' '}
            was removed from Home.
          </span>
        </span>
      </span>
      {placed?.undo && (
        <button type="button" class="btn btn-secondary btn-small start-removed-undo" onClick={() => undoInPlace(placed)}>
          Undo
        </button>
      )}
    </li>
  );
}
