import { useEffect } from 'preact/hooks';
import { mayLookAhead } from '../../../dictionary/fetch-ahead-page';
import type { SessionCards } from './use-session-cards';

/** How long a row stays chosen before its first card is got ready, ms: a reader going down the rows asks for none. */
const CHOSEN_FOR_MS = 400;
/** The words looked up: the first card's, and those that may be its wrong choices. */
const WORDS_AHEAD = 5;

/**
 * While Practice's start is shown, what the first card of the session chosen would wait for is got ready (`getReady`).
 * After the press on Start the card showed grey bars for up to 2 s on a slow phone, while its word was looked up and
 * its sentence translated (24 Dec 2026).
 */
export function useFirstCardAhead(items: readonly string[], section: number | undefined, getReady: SessionCards['getReady']): void {
  const first = items.slice(0, WORDS_AHEAD);
  useEffect(() => {
    if (first.length === 0) return;
    const timer = setTimeout(() => mayLookAhead() && getReady(first, section), CHOSEN_FOR_MS);
    return () => clearTimeout(timer);
  }, [first.join('\n'), section]);
}
