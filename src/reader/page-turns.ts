/**
 * Counts the reader's page turns: Next page and Previous page, a tap on the page's edge, a key, and a swipe across
 * vertical pages. The word panel closes at the first turn after its page went back low (word panel story WP9).
 */
import { signal } from '@preact/signals';

export const pageTurns = signal(0);

export function notePageTurn(): void {
  pageTurns.value++;
}
