/** Where the reader is in Vocabulary's list: the rows drawn, the row the keys are on, and the place to come back to. */
import { useRef, useState } from 'preact/hooks';
import type { ListOrder } from '../../../vocab/list-view';
import type { Book } from '../../../types';
import type { Filter } from './empty-list';
import type { ListKind } from './use-list-choices';
import { useHeldRows } from './use-held-rows';

/**
 * Rows rendered at first and added by each "Show more", or as the list is scrolled near its end. A few screens' worth:
 * 300 at once took a laptop at 4x slowdown about a second to style and lay out as Vocabulary opened (21 Dec 2026).
 */
export const PAGE = 60;
/** How many rows show above the word Vocabulary opens on, so that it reads as a place in the list (story VT7). */
export const ROWS_ABOVE = 3;

export type ListPosition = ReturnType<typeof useListPosition>;

export function useListPosition() {
  const [limit, setLimit] = useState(PAGE);
  // The first row shown, past 0 only after a jump in A to Z (see jumpTo): the rows above it wait behind Show earlier.
  const [from, setFrom] = useState(0);
  // The word the list is opening on (story VT7), until the list has settled or the reader takes over.
  const [goingTo, setGoingTo] = useState<string | null>(null);
  // The row the keys are on (story W2), by its key: shown with a blue edge.
  const [focused, setFocused] = useState<string | null>(null);
  /**
   * The row of the word whose page the reader just came back from: it keeps a soft fill until the reader scrolls the
   * list, presses in it or uses a key, so the eye finds its place again (motion round 5, study 2B). Only the reader's
   * own scrolling lets go of it, not the list bringing that row on screen.
   */
  const [cameBackTo, setCameBackTo] = useState<string | null>(null);
  const listScroll = useRef<HTMLDivElement>(null);
  /**
   * Where the reader left the list (motion round 11, 1C): kept until the book is closed or another is opened, as the
   * place in the book is. Recorded as the reader scrolls the list itself, with no search, page or choosing over it.
   */
  const leftAt = useRef<{ book: Book | null; lang: string; kind: ListKind; filter: Filter; order: ListOrder; narrowed: string; limit: number; top: number } | null>(null);
  /** The scroll top the list is going back to on opening, until its rows are there; null once there or let go of. */
  const returningTo = useRef<number | null>(null);
  /** The word pointed at in the book that the list is going to, if that is why it goes. */
  const seeking = useRef<string | null>(null);
  /** The word sought is being marked by the same click: its mark is still on its way. */
  const seekMarks = useRef(false);
  /** The panel was open at the last render. */
  const wasOpen = useRef(false);
  /** The seek was acted on as the panel opened: the opening's own clearing leaves what it set. */
  const seekedOnOpening = useRef(false);
  /** The rows above a word gone to are held behind Show earlier until the reader moves the list. */
  const earlierHeld = useHeldRows();
  return { limit, setLimit, from, setFrom, goingTo, setGoingTo, focused, setFocused, cameBackTo, setCameBackTo, listScroll, leftAt, returningTo, seekedOnOpening, seeking, seekMarks, wasOpen, earlierHeld };
}
