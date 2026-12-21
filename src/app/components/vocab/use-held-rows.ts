import { useLayoutEffect, useRef, useState } from 'preact/hooks';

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

/**
 * The row the keys are on stays drawn. A click on a word in the book, with Vocabulary beside it, finds the word's row and
 * also sets its level, which moves the row (to Today, at the top of Recent) after the rows around its old place were
 * drawn. When the row moves out of the rows drawn, `seek` goes to it again.
 */
export function useFocusedRowDrawn(list: { open: boolean; rows: readonly { key: string }[]; focused: string | null; seeking: boolean; first: number; from: number; limit: number }, seek: (key: string) => void): void {
  const at = useRef(-1);
  useLayoutEffect(() => {
    const { open, rows, focused, seeking, first, from, limit } = list;
    if (!open || focused === null || seeking) return;
    const now = rows.findIndex((row) => row.key === focused);
    const moved = now !== at.current;
    at.current = now;
    if (moved && now >= first && (now < from || now >= limit)) seek(focused);
  }, [list.open, list.rows, list.focused]);
}
