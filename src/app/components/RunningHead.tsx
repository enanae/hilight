/**
 * The top of the reading screen (stories R2 and R4): the book's name in small type, and the shelf it opens. A tap
 * on the name slides down a row of the reader's books, which pushes the page down whole (design rule 1: no reflow), each with how far they are,
 * then an "Open a book" tile. First comes a "Start page" tile with the Hi mark, as in the reader's menu (R21 D), which
 * opens the start page and keeps this book's place (DD7): the shelf is the one door to other books. The book open now has an outline. A tap on the name again folds it away, and so do
 * a click outside, Escape and a tap on a word.
 */
import { storyProgress } from '../story-range';
import { Icon } from './Icon';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { closeBook, openShelfBook } from '../open-book';
import { reader } from '../book-reader';
import { shelfOpen } from '../light-surfaces';
import { frameTitle, opening } from '../opening';
import { copyNote, openOnShelf, readShareText, shelf, shelfFinished, shelfOfLanguages, shelfReadShare } from '../shelf';
import { bookKey, language, languageName } from '../state';
import type { ShelfBook } from '../../vocab/db';
import { BookCover } from './BookCover';
import { BookStrip } from './BookStrip';
import { topStrip } from '../top-strip';
import { pageCovered } from '../cover';
import { HiMark } from './HiMark';
import { titleOf } from '../book-titles';
import { openStarterBook, starterBook, type StarterBook } from '../starter-books';

export function RunningHead({ onOpenBook }: { onOpenBook(): void }) {
  const open = shelfOpen.value;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const book = reader.book.value;
  const title = frameTitle(book && titleOf(book), opening.value) ?? '';
  const starter = starterOnShelf(shelf.value, language.value);
  // The whole book's words in their levels above the name (top-strip.ts); not while another book opens over this one.
  const strip = topStrip.value === 'show' && book !== null && opening.value === null && !pageCovered.value;
  // The name keeps the strip's room whenever the strip is on, drawn yet or not: a stored book reopening showed its name
  // first and the strip a moment later, and the name moved down 4 px (opening:phoneStoredBookOpensWithoutThePageJumping).
  const stripRoom = topStrip.value === 'show';

  useEffect(() => () => void (shelfOpen.value = false), []);
  // The page moves down by the shelf's height while it is open (running-head.css, --shelf-h), so the books never
  // cover the text.
  useLayoutEffect(() => {
    const area = root.current?.parentElement;
    const shelfRow = root.current?.querySelector<HTMLElement>('.shelf');
    if (!area || !shelfRow || !open || typeof ResizeObserver === 'undefined') return;
    // Every place beside the book lies on the page's card on a laptop, and moves down with it (laptop-layers.css).
    const places = () => document.querySelectorAll<HTMLElement>('.toc-panel, .vocab-panel, .modal.frame-column');
    const place = () => {
      const height = `${shelfRow.offsetHeight}px`;
      area.style.setProperty('--shelf-h', height);
      for (const panel of places()) panel.style.setProperty('--shelf-shift', `0 ${height}`);
    };
    place();
    const watcher = new ResizeObserver(place);
    watcher.observe(shelfRow);
    return () => {
      watcher.disconnect();
      area.style.removeProperty('--shelf-h');
      for (const panel of places()) panel.style.removeProperty('--shelf-shift');
    };
  }, [open]);
  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (!(event.target instanceof Node && root.current?.contains(event.target))) shelfOpen.value = false;
    };
    // Captured before the shortcut handler, so that this Escape only folds the shelf.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return;
      event.stopPropagation();
      if (root.current?.contains(document.activeElement)) button.current?.focus();
      shelfOpen.value = false;
    };
    document.addEventListener('click', onClick);
    window.addEventListener('keydown', onKeyDown, true);
    return () => {
      document.removeEventListener('click', onClick);
      window.removeEventListener('keydown', onKeyDown, true);
    };
  }, [open]);

  return (
    <div ref={root} class={['running-head', open && 'shelf-open', stripRoom && 'with-strip'].filter(Boolean).join(' ')}>
      {/* Keyed by the book, so that a new book's strip fills at once rather than growing from the last one's. */}
      {strip && <BookStrip key={bookKey(book) ?? title} />}
      {/* With no book and none opening (a file that did not open, over the start), there is no name to show: the head
          keeps its place, so that nothing below it moves, but shows no lone caret. */}
      <button
        ref={button}
        style={title ? undefined : { visibility: 'hidden' }}
        type="button"
        id="btn-shelf"
        class="running-head-title"
        aria-expanded={open}
        aria-controls="shelf"
        title={open ? 'Close recent books' : 'Recent books'}
        onClick={() => (shelfOpen.value = !open)}
      >
        {/* The book's own text: read in its language, and run right to left where it is written so. */}
        <span id="book-title" class="running-head-name" lang={language.value} dir="auto">
          {title}
        </span>
        <Icon name="chevron-down" class={open ? 'running-head-caret open' : 'running-head-caret'} />
      </button>
      <div id="shelf" class="shelf" role="group" aria-label="Recent books" hidden={!open}>
        {open && (
          <ul class="shelf-row">
            <li>
              <button
                type="button"
                class="shelf-tile shelf-home"
                onClick={() => {
                  shelfOpen.value = false;
                  closeBook();
                }}
              >
                <span class="shelf-open-epub shelf-home-mark">
                  <HiMark />
                </span>
                <small class="shelf-tile-text">Home</small>
              </button>
            </li>
            {inShelfOrder(shelf.value).map((book) => (
              <ShelfTile key={book.id} book={book} />
            ))}
            {starter && <StarterTile book={starter} />}
            <li>
              <button
                type="button"
                class="shelf-tile"
                onClick={() => {
                  shelfOpen.value = false;
                  onOpenBook();
                }}
              >
                <span class="shelf-open-epub">Open a book</span>
              </button>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}

/**
 * The shelf's books in a fixed order (story RT8): the order they first came onto the shelf, so that opening one
 * never moves the covers (press in place). Books kept before that was saved go first, as they were.
 */
export function inShelfOrder(books: readonly ShelfBook[]): ShelfBook[] {
  return books
    .map((book, i) => ({ book, at: book.firstOpenedAt ?? -(books.length - i) }))
    .sort((a, b) => a.at - b.at)
    .map(({ book }) => book);
}

/**
 * With a single book on the shelf, the language's starter book is offered beside it (story RT8), unless that book
 * is the starter itself; null otherwise.
 */
export function starterOnShelf(books: readonly ShelfBook[], language: string): StarterBook | null {
  if (books.length !== 1) return null;
  const starter = starterBook(language);
  return starter && books[0]!.name !== starter.file ? starter : null;
}

/** The language's starter book, offered on a shelf of one book: its cover, and a tap opens it. */
function StarterTile({ book }: { book: StarterBook }) {
  return (
    <li>
      <button
        type="button"
        class="shelf-tile"
        title={book.title}
        onClick={() => {
          shelfOpen.value = false;
          void openStarterBook(book);
        }}
      >
        <BookCover title={book.title} author="" language={book.language} size="shelf" />
        <small class="shelf-tile-text">Free book · {book.author}</small>
      </button>
    </li>
  );
}

/** A book on the shelf: its cover, how far through it the reader is (as the mockup: a percentage, no bar) and its author; a tap opens it where it was left. */
function ShelfTile({ book }: { book: ShelfBook }) {
  const current = reader.book.value;
  // By the shelf id the open book is kept under: two copies of one book share a title and author (R22, graham-2).
  const kept = openOnShelf.value;
  const isCurrent = current !== null && (kept?.book === current ? kept.id === book.id : (bookKey(current) ?? '') === book.id);
  const note = copyNote(book, shelf.value);
  // How far through the story, as the bottom bar counts it (story RK3); Finished only once read to its end.
  // The open book's live place, else the place kept: both counted the one way (story-share.ts), so this tile, the start
  // page and the bottom bar agree.
  const done = shelfReadShare(book, isCurrent ? storyProgress.value : null);
  const how = shelfFinished(book) ? 'Finished' : done === null ? null : readShareText(done);
  return (
    <li>
      <button
        type="button"
        class={isCurrent ? 'shelf-tile current' : 'shelf-tile'}
        aria-current={isCurrent ? 'true' : undefined}
        title={book.title}
        onClick={() => {
          shelfOpen.value = false;
          if (!isCurrent) void openShelfBook(book);
        }}
      >
        <BookCover
          title={book.title}
          author=""
          language={book.language}
          size="shelf"
          languageName={shelfOfLanguages.value ? languageName(book.language) : undefined}
        />
        <small class="shelf-tile-text">
          {how}
          {book.author && (how ? ` · ${book.author}` : book.author)}
          {note && <span class="shelf-tile-copy">{note}</span>}
        </small>
      </button>
    </li>
  );
}
