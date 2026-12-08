/**
 * How a book not started yet compares with the book being read now (story PG6), from the share of each text the
 * reader knows; the app's side, which reads the books' words, is app/compare-books.ts.
 */

/** Two books whose "% known" differ by at most this many points are "like" each other for the reader. */
export const LIKE_POINTS = 3;

export type Comparison = 'easier' | 'like' | 'harder';

/** How a book compares with the one being read, from the two shares known (0..1). */
export function compareShares(other: number, current: number): Comparison {
  const points = Math.floor(other * 100) - Math.floor(current * 100);
  if (Math.abs(points) <= LIKE_POINTS) return 'like';
  return points > 0 ? 'easier' : 'harder';
}

/** "Easier for you than El reloj", "Like El reloj for you", "Harder for you than El reloj". */
export function comparisonSaid(comparison: Comparison, current: string): string {
  if (comparison === 'like') return `About as hard as ${current} for you`;
  return `${comparison === 'easier' ? 'Easier' : 'Harder'} for you than ${current}`;
}

/** A book's short title for these lines: before a colon or dash, at most its first two words ("El reloj"). */
export function shortTitle(title: string): string {
  const main = title.split(/\s*[:–—]\s*|\s+-\s+/u)[0]!.trim() || title;
  if (!/\s/u.test(main)) return [...main].length > 8 ? [...main].slice(0, 6).join('') : main;
  const words = main.split(/\s+/u);
  return words.length <= 2 ? main : words.slice(0, 2).join(' ');
}

