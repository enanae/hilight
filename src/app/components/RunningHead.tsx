/**
 * The top of the reading screen (stories R2 and R4): a house with the reader's books in it (Ane, 27 Dec 2026), and the
 * shelf it opens. A tap on the house slides down a row of the reader's books, which pushes the page down whole (design
 * rule 1: no reflow), each with how much of it they know, then an "Open a book" tile. First comes the Home tile, "Hi" in the
 * same house, as in the reader's menu (R21 D), which opens Home and keeps this book's place (DD7): the shelf is the one
 * door to other books. The book open now has an outline. A tap on the house again folds it away, and so do a click
 * outside, Escape and a tap on a word. The book's name is in the bottom bar (Footline.tsx).
 */
import { readShare } from '../reader-place';
import { shareText } from '../../percent';
import { knownShare, type Coverage } from '../../vocab/coverage';
import { useShelfCoverage } from '../shelf-known';
import { KnownWords } from './bottom-bar-parts';
import { LevelBar, levelParts } from './LevelBar';
import { Icon } from './Icon';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { useBackCloses } from '../back-closes';
import { useEscapeCloses } from '../escape';
import { closeBook, openShelfBook } from '../open-book';
import { reader } from '../book-reader';
import { shelfOpen } from '../light-surfaces';
import { frameTitle, opening } from '../opening';
import { coveredSinceLaunch } from '../cover';
import { copyNote, shelf, shelfFinished, shelfRead, shelfIdOf, shelfOfLanguages, shelfReadShare } from '../shelf';
import { bookKey, language, languageName } from '../state';
import type { ShelfBook } from '../../vocab/db';
import { BookCover, coverHue } from './BookCover';
import { BooksHouse, HomeMark } from './HouseMark';
import { titleOf } from '../book-titles';
import { openStarterBook, starterBook, type StarterBook } from '../starter-books';
import { PLACE_NAMES } from '../place-names';

export function RunningHead({ onOpenBook }: { onOpenBook(): void }) {
  const open = shelfOpen.value;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const book = reader.book.value;
  const hues = houseHues(shelf.value, frameTitle(book && titleOf(book), opening.value));
  const starter = starterOnShelf(shelf.value, language.value);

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
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [open]);
  useBackCloses(open, () => (shelfOpen.value = false));
  useEscapeCloses(open, () => {
    if (root.current?.contains(document.activeElement)) button.current?.focus();
    shelfOpen.value = false;
  });

  return (
    <div ref={root} class={open ? 'running-head shelf-open' : 'running-head'}>
      {/* The head keeps its place, so that nothing below it moves, but shows nothing until the shelf has been read (the
          house would grow under the reader's eyes) and the book open at launch is there, nor with no book and none opening. */}
      <button
        ref={button}
        style={shelfRead.value && hues.length > 0 && !coveredSinceLaunch.value ? undefined : { visibility: 'hidden' }}
        type="button"
        id="btn-shelf"
        class="running-head-title"
        aria-expanded={open}
        aria-controls="shelf"
        aria-label={open ? 'Close' : HOME_AND_BOOKS}
        title={open ? 'Close' : HOME_AND_BOOKS}
        onClick={() => (shelfOpen.value = !open)}
      >
        <BooksHouse hues={hues} />
        <Icon name="chevron-down" class={open ? 'running-head-caret open' : 'running-head-caret'} />
      </button>
      <div id="shelf" class="shelf" role="group" aria-label={HOME_AND_BOOKS} hidden={!open}>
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
                  <HomeMark />
                </span>
                <small class="shelf-tile-text">{PLACE_NAMES.home}</small>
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

/** What the house opens, said by a pointer that rests on it and by a screen reader. */
const HOME_AND_BOOKS = 'Home and your books';

/**
 * The colours of the books in the house: the shelf's, in its order. A book this browser had no room to keep is on no
 * shelf, so the house of an empty shelf holds the book open now, or the one being opened.
 */
export function houseHues(books: readonly ShelfBook[], openTitle: string | null): number[] {
  const covers = books.filter((book) => !book.pasted);
  if (covers.length > 0) return inShelfOrder(covers).map((book) => coverHue(book.title));
  return openTitle ? [coverHue(openTitle)] : [];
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

/** A book on the shelf: its cover and how much of it the reader knows (Ane, 27 Dec 2026), and how far they have read for a pointer that rests on it; a tap opens it where it was left. */
function ShelfTile({ book }: { book: ShelfBook }) {
  const current = reader.book.value;
  // By the shelf id the open book is kept under: two copies of one book share a title and author (R22, graham-2).
  const isCurrent = current !== null && (shelfIdOf(current) ?? bookKey(current) ?? '') === book.id;
  const note = copyNote(book, shelf.value);
  // How far through the story, as the bottom bar counts it (story RK3); Finished only once read to its end.
  // The open book's live place, else the place kept: both counted the one way (story-share.ts), so this tile, the start
  // page and the bottom bar agree.
  const done = shelfReadShare(book, isCurrent ? readShare.value : null);
  const finished = shelfFinished(book);
  const how = finished ? 'Finished' : done === null ? null : shareText(done);
  const place = [how, book.author].filter(Boolean).join(' · ');
  const coverage = useShelfCoverage(book, isCurrent);
  return (
    <li>
      <button
        type="button"
        class={isCurrent ? 'shelf-tile current' : 'shelf-tile'}
        aria-current={isCurrent ? 'true' : undefined}
        title={place ? `${book.title}. ${place}` : book.title}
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
        {/* A book whose words have not been counted says how far the reader is in it instead. */}
        {coverage !== null && <ShelfLevels coverage={coverage} />}
        <small class="shelf-tile-text">
          {coverage === null ? place : finished && how}
          {note && <span class="shelf-tile-copy">{note}</span>}
        </small>
      </button>
    </li>
  );
}

/** How much of a book the reader knows, under its cover; its room is kept while the count is looked up. */
function ShelfLevels({ coverage }: { coverage: Coverage | undefined }) {
  return (
    <span class="shelf-tile-levels" style={coverage ? undefined : { visibility: 'hidden' }}>
      <LevelBar parts={coverage ? levelParts(coverage) : []} />
      <KnownWords known={coverage ? knownShare(coverage) : 0} />
    </span>
  );
}
