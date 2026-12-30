import type { JSX } from 'preact';
import { useRef } from 'preact/hooks';
import type { Book } from '../../../types';
import { knownShare, type Coverage } from '../../../vocab/coverage';
import { KnownNote } from './KnownNote';
import { openBookBegan } from '../../book-words';
import { dateSaid } from '../../../diary/then-levels';
import { KnownTextShare } from './KnownTextShare';
import { stripOf } from '../../chapter-strip';
import { WaitWords } from '../WaitWords';

/** The share's room while the book is counted: drawn hidden, at the size it will have. */
const NOTHING_COUNTED: Coverage = { total: 0, shares: [] };

/**
 * The share of the book marked Known, or its room while the book is still being read through (the panel opened right
 * after the book): the share then fades in there once counted. Before, the list was drawn at the top and pushed 139 px
 * down a moment later (launch checklist F4 and F6, 20 Dec 2026).
 */
export function ShareRoom({ coverage, book, reading }: { coverage: Coverage | null; book: Book | null; reading: string }): JSX.Element {
  const waited = useRef(false);
  if (coverage) {
    return (
      <div class={waited.current ? 'hl-arrived' : undefined}>
        <ShareLine coverage={coverage} book={book} />
      </div>
    );
  }
  waited.current = true;
  return (
    <div class="vt-share-waiting">
      <div class="vt-share-ghost" aria-hidden="true" inert>
        <ShareLine coverage={NOTHING_COUNTED} book={book} waiting />
      </div>
      {/* "Reading through the book…" in the share's room, not on a line of its own above it: a quick read added the
          line and took it away a frame later, moving everything under it twice. */}
      {reading && <p class="vt-info vocab-scan-status"><WaitWords>{reading}</WaitWords></p>}
    </div>
  );
}

/** How much of this book's text the reader has marked Known, and when they began (story GT3); then the note (PG4). */
function ShareLine({ coverage, book, waiting = false }: { coverage: Coverage; book: Book | null; waiting?: boolean }): JSX.Element {
  // Dated (R21 B): "40% on 4 October", the day the book was first opened; a book kept before that was says "when you began".
  // Waiting (hidden, keeping the room), the day is not known yet but its line will be there once the book is counted.
  const began = openBookBegan() ?? (waiting ? { start: { known: 0 }, at: null } : null);
  return (
    <KnownTextShare known={knownShare(coverage)} before={began && { share: began.start.known, when: began.at === null ? 'when you began' : `on ${dateSaid(began.at)}` }} strip={stripOf(book, null)}>
      {book && <KnownNote book={book} />}
    </KnownTextShare>
  );
}
