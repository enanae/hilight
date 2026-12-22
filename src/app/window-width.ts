/**
 * Whether the window is at most so wide, asked of a media query. On a phone, and in a phone's browser on a computer,
 * reading `innerWidth` (or the visual viewport's width) lays the page out first when anything on it changed; a
 * media query answers without that. A tap on a word in a 14,500-word chapter asked "is the panel a sheet?" three times
 * between its changes, and each answer laid out the whole page again (15 to 50 ms each on a phone slowed 4 times;
 * thread "Remove lag from Next and Previous word", 21 Dec 2026).
 */
const queries = new Map<number, MediaQueryList>();

export function widthAtMost(px: number): boolean {
  // No media queries (the unit tests' page): the width itself.
  if (typeof window.matchMedia !== 'function') return window.innerWidth <= px;
  let query = queries.get(px);
  if (!query) {
    query = window.matchMedia(`(max-width: ${px}px)`);
    queries.set(px, query);
  }
  return query.matches;
}
