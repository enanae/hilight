import { useRef, useState } from 'preact/hooks';

/**
 * The rows above a word sought from the book, held behind Show earlier until the reader moves the list.
 *
 * Open in Vocabulary drew every row of the list up to the word (1,500 rows, 12,000 elements in a starter book), which
 * took seconds on a laptop, where the list stands beside the word's page (Ane, 21 Dec 2026: lag in the actions used
 * most). Only the rows around the word are drawn now, as after an A to Z jump. The Show earlier button then sits just
 * above the word, in reach of the observer that draws the rows above as the reader nears them: `held` keeps that
 * observer still until the reader wheels, touches or presses a key in the list (`letGo`), and `moved` changes then, so
 * that the observer starts afresh and draws them if the button is near.
 */
export function useHeldRows(): { held: { current: boolean }; moved: number; letGo: () => void } {
  const held = useRef(false);
  const [moved, setMoved] = useState(0);
  const letGo = () => {
    if (!held.current) return;
    held.current = false;
    setMoved((n) => n + 1);
  };
  return { held, moved, letGo };
}
