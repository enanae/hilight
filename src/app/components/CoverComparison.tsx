/**
 * A book not started yet, compared with the book being read now (story PG6): "Easier for you than El reloj", "Like El
 * reloj for you" or "Harder for you than El reloj" under its cover. Holding the cover (a long press; a right click, or
 * the pointer resting on it, with a mouse) shows the numbers in the line's place: "You know 93% of its text. El reloj:
 * 64%." Nothing while either book's words are being read, and nothing with no book being read.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { comparisonSaid, compareShares, currentBookOf, currentWords, shareKnown, shortTitle, wordsOf } from '../compare-books';
import type { Book } from '../../types';
import { LONG_PRESS_MS } from '../../reader/gestures';
import { percentText } from '../percent';
import { shelf } from '../shelf';
import { language, vocabularyVersion } from '../state';
import { pointsWithMouse } from '../input-modality';

export interface Compared {
  line: string;
  numbers: string;
}

/** The comparison for a book by its id and loader; null while it cannot be said. */
export function useComparison(id: string, load: () => Promise<Book | null>, wanted = true): Compared | null {
  const lang = language.value;
  vocabularyVersion.value;
  const current = currentBookOf(shelf.value, lang);
  if (!wanted || !current) return null;
  const currentCounts = currentWords(current);
  const counts = wordsOf(id, lang, load);
  if (!currentCounts || !counts || currentCounts.size === 0 || counts.size === 0) return null;
  const mine = shareKnown(counts, lang);
  const now = shareKnown(currentCounts, lang);
  const name = shortTitle(current.title);
  return { line: comparisonSaid(compareShares(mine, now), name), numbers: `You know ${percentText(mine)} of its text, and ${percentText(now)} of ${name}.` };
}

/**
 * Wraps a cover and its text: a long press, a right click or the pointer resting on it shows the numbers in place of
 * the line. A long press does not also open what the wrapped button opens.
 */
interface HoldHandlers {
  onPointerDown(event: PointerEvent): void;
  onPointerUp(): void;
  onPointerCancel(): void;
  onPointerEnter(event: PointerEvent): void;
  onPointerLeave(event: PointerEvent): void;
  onContextMenu(event: MouseEvent): void;
  onClickCapture(event: MouseEvent): void;
}

export function useHoldToShow(): { shown: boolean; handlers: HoldHandlers } {
  const [shown, setShown] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const held = useRef(false);
  useEffect(() => () => clearTimeout(timer.current), []);
  const handlers: HoldHandlers = {
    onPointerDown: (event) => {
      held.current = false;
      if (event.pointerType === 'mouse') return;
      clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        held.current = true;
        setShown(true);
      }, LONG_PRESS_MS);
    },
    onPointerUp: () => clearTimeout(timer.current),
    onPointerCancel: () => clearTimeout(timer.current),
    onPointerEnter: (event) => {
      if (event.pointerType === 'mouse') setShown(true);
    },
    onPointerLeave: (event) => {
      clearTimeout(timer.current);
      if (event.pointerType === 'mouse') setShown(false);
    },
    onContextMenu: (event) => {
      event.preventDefault();
      setShown(true);
    },
    onClickCapture: (event) => {
      // The press that showed the numbers opens nothing.
      if (!held.current) return;
      held.current = false;
      event.preventDefault();
      event.stopPropagation();
    },
  };
  return { shown, handlers };
}

/** The line under a cover, or the numbers while held. */
export function ComparisonLine({ compared, shown }: { compared: Compared | null; shown: boolean }): JSX.Element | null {
  if (!compared) return null;
  return (
    <span class="start-compared" aria-live="polite">
      {shown ? compared.numbers : compared.line}
    </span>
  );
}

/**
 * Under covers that carry a line: how to see the numbers, as one short line beside a tiny cover showing its number
 * (style guide 2.12). Each cover's own line already says what it is compared with ("Easier for you than El reloj").
 */
export function ComparisonNote({ children }: { children?: ComponentChildren }): JSX.Element {
  return (
    <p class="start-compared-note">
      <span class="start-compared-sample" aria-hidden="true">
        64%
      </span>
      {pointsWithMouse() ? 'Point to a cover to see its number' : 'Hold a cover to see its number'}
      {children}
    </p>
  );
}
