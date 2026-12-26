import { signal, type Signal } from '@preact/signals';

/**
 * Whether the window is at most so wide, asked of a media query. On a phone, and in a phone's browser on a computer,
 * reading `innerWidth` (or the visual viewport's width) lays the page out first when anything on it changed; a
 * media query answers without that. A tap on a word in a 14,500-word chapter asked "is the panel a sheet?" three times
 * between its changes, and each answer laid out the whole page again (15 to 50 ms each on a phone slowed 4 times;
 * thread "Remove lag from Next and Previous word", 21 Dec 2026).
 *
 * A component that asks while it renders is drawn again when the answer changes. Before, a phone turned on its side, a
 * folding phone opened or an iPad's split moved with a word open kept the other shape's buttons: Ignore stood on a row
 * of its own under Close, and the card's small buttons were pushed out of sight (24 Dec 2026).
 */
interface WidthQuery {
  list: MediaQueryList;
  /** Goes up when the answer changes. The answer itself is read from the list: a resize event comes before the list's own. */
  changes: Signal<number>;
}

const queries = new Map<number, WidthQuery>();

function queryFor(px: number): WidthQuery {
  const known = queries.get(px);
  if (known) return known;
  const query: WidthQuery = { list: window.matchMedia(`(max-width: ${px}px)`), changes: signal(0) };
  query.list.addEventListener?.('change', () => void query.changes.value++);
  queries.set(px, query);
  return query;
}

export function widthAtMost(px: number): boolean {
  // No media queries (the unit tests' page): the width itself.
  if (typeof window.matchMedia !== 'function') return window.innerWidth <= px;
  const { list, changes } = queryFor(px);
  // Read so that whoever asks while rendering is drawn again when it changes.
  void changes.value;
  return list.matches;
}
