/**
 * The top of the reading screen (stories R2 and R4): the book's name in small type, and the shelf it opens. A tap
 * on the name slides down a row of the reader's books over the page (design rule 1), each with how far they are,
 * then an "Open an epub" tile and a "More books" tile, which opens the start page and keeps this book's place (DD7):
 * the shelf is the one door to other books. The book open now has an outline. A tap on the name again folds it away, and so do
 * a click outside, Escape and a tap on a word.
 */
import { Icon } from './Icon';
import { useEffect, useRef } from 'preact/hooks';
import { formatCount } from '../format';
import { closeBook, openShelfBook, reader } from '../actions';
import { shelfOpen } from '../light-surfaces';
import { opening } from '../opening';
import { shelf, shelfOfLanguages } from '../shelf';
import { bookKey, language, languageName } from '../state';
import { shelfProgress, type ShelfBook } from '../../vocab/db';
import { BookCover } from './BookCover';
import { titleOf } from '../book-titles';

export function RunningHead({ onOpenBook }: { onOpenBook(): void }) {
  const open = shelfOpen.value;
  const root = useRef<HTMLDivElement>(null);
  const button = useRef<HTMLButtonElement>(null);
  const book = reader.book.value;
  const title = (book && titleOf(book)) ?? opening.value?.title ?? '';

  useEffect(() => () => void (shelfOpen.value = false), []);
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
    <div ref={root} class={open ? 'running-head shelf-open' : 'running-head'}>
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
        title={open ? 'Fold the shelf away' : 'Your books'}
        onClick={() => (shelfOpen.value = !open)}
      >
        {/* The book's own text: read in its language, and run right to left where it is written so. */}
        <span id="book-title" class="running-head-name" lang={language.value} dir="auto">
          {title}
        </span>
        <Icon name="chevron-down" class={open ? 'running-head-caret open' : 'running-head-caret'} />
      </button>
      <div id="shelf" class="shelf" role="group" aria-label="Your books" hidden={!open}>
        {open && (
          <ul class="shelf-row">
            {shelf.value.map((book) => (
              <ShelfTile key={book.id} book={book} />
            ))}
            <li>
              <button
                type="button"
                class="shelf-tile"
                onClick={() => {
                  shelfOpen.value = false;
                  onOpenBook();
                }}
              >
                <span class="shelf-open-epub">Open an epub</span>
              </button>
            </li>
            <li>
              <button
                type="button"
                class="shelf-tile"
                onClick={() => {
                  shelfOpen.value = false;
                  closeBook();
                }}
              >
                <span class="shelf-open-epub">More books</span>
              </button>
            </li>
          </ul>
        )}
      </div>
    </div>
  );
}

/** A book on the shelf: its cover, how far through it the reader is and its author; a tap opens it where it was left. */
function ShelfTile({ book }: { book: ShelfBook }) {
  const current = reader.book.value;
  const isCurrent = current !== null && (bookKey(current) ?? '') === book.id;
  const done = isCurrent ? (reader.progress.value ?? shelfProgress(book)) : shelfProgress(book);
  const percent = Math.round(done * 100);
  // Placeholder text, for the writer.
  const how = percent >= 100 ? 'Finished' : `${formatCount(percent)}%`;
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
          {book.author && ` · ${book.author}`}
        </small>
        <span class="shelf-tile-bar" aria-hidden="true">
          <b style={{ width: `${Math.min(100, percent)}%` }} />
        </span>
      </button>
    </li>
  );
}
