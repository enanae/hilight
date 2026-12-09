/**
 * A book not started yet, compared with the book being read now (story PG6): "Easier for you than El reloj", "Like El
 * reloj for you" or "Harder for you than El reloj" under its cover. Nothing while either book's words are being read,
 * and nothing with no book being read.
 *
 * Under "Start another book" the cover itself draws the comparison (R21 C, the pick): it fills green up to how much of
 * its text the reader knows, with a dashed line at how much of the book being read they know. Below the line: harder.
 * Holding the cover (a long press; a right click, or the pointer resting on it, with a mouse) puts the two numbers on
 * the cover, on the fill and on the line, so the answer is where the finger is and nothing else changes size. No hint
 * line and no sample cover: the cover is the sample.
 */
import type { JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';
import { comparisonSaid, compareShares, currentBookOf, currentWords, shareKnown, shortTitle, wordsOf } from '../compare-books';
import type { Book } from '../../types';
import { LONG_PRESS_MS } from '../../reader/long-press';
import { percentText } from '../percent';
import { shelf } from '../shelf';
import { language, vocabularyVersion } from '../state';

export interface Compared {
  line: string;
  numbers: string;
  /** The share of this book's text the reader knows, 0..1. */
  mine: number;
  /** The share of the book being read that the reader knows, 0..1. */
  now: number;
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
  return { line: comparisonSaid(compareShares(mine, now), name), numbers: `You know ${percentText(mine)} of its text, and ${percentText(now)} of ${name}.`, mine, now };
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

/** The cover's height in px (CSS .start-compared-cover: 56 px wide, 2 by 3), for placing the numbers. */
const COVER_PX = 84;
/** A number's height on the cover, in px. */
const LABEL_PX = 15;

/**
 * Where a number sits on the cover, as its distance from the cover's foot in px: the higher of the two marks takes its
 * number just above it, the lower one just below it, so that the two never meet; each kept inside the cover. Two marks
 * close together near an edge both keep to it, apart sideways: the fill's number at the spine, the line's at the far edge.
 */
export function labelBottoms(mine: number, now: number): { mine: number; now: number } {
  const at = (share: number) => Math.round(Math.min(1, Math.max(0, share)) * COVER_PX);
  const clamp = (bottom: number) => Math.min(COVER_PX - LABEL_PX, Math.max(0, bottom));
  const fillHigher = mine >= now;
  // Clear of the 2 px line or the fill's edge by a little.
  const above = (share: number) => clamp(at(share) + 2);
  const below = (share: number) => clamp(at(share) - LABEL_PX - 1);
  return { mine: fillHigher ? above(mine) : below(mine), now: fillHigher ? below(now) : above(now) };
}

/**
 * A cover drawn with its comparison: green up to how much of its text the reader knows, a dashed line at the book
 * being read, and while held or pointed at, the two numbers on them. The picture is for the eye; the line under the
 * title carries the numbers for a screen reader.
 */
export function ComparedCover({ compared, shown, children }: { compared: Compared | null; shown: boolean; children: JSX.Element }): JSX.Element {
  const bottoms = compared ? labelBottoms(compared.mine, compared.now) : null;
  return (
    <span class={`start-compared-cover${shown && compared ? ' shown' : ''}`}>
      {children}
      {compared && bottoms && (
        <span class="start-compared-drawing" aria-hidden="true">
          <span class="start-compared-fill" style={{ height: `${percentOf(compared.mine)}%` }} />
          <span class="start-compared-mark" style={{ bottom: `${percentOf(compared.now)}%` }} />
          {shown && (
            <>
              <span class={numberClass('mine', bottoms.mine, compared.mine)} style={{ bottom: `${bottoms.mine}px` }}>
                {percentText(compared.mine)}
              </span>
              <span class={numberClass('now', bottoms.now, compared.mine)} style={{ bottom: `${bottoms.now}px` }}>
                {percentText(compared.now)}
              </span>
            </>
          )}
        </span>
      )}
    </span>
  );
}

/** A number's class: on the green fill (its middle below the fill's top) it takes the ink that reads on green. */
function numberClass(which: 'mine' | 'now', bottom: number, mine: number): string {
  const onFill = bottom + LABEL_PX / 2 < Math.round(Math.min(1, Math.max(0, mine)) * COVER_PX);
  return `start-compared-number start-compared-${which}${onFill ? ' on-fill' : ''}`;
}

/** A share as a whole percentage for a CSS length, 0..100. */
function percentOf(share: number): number {
  return Math.round(Math.min(1, Math.max(0, share)) * 1000) / 10;
}

/** The line under a cover drawn with its comparison: the words to the eye, and the numbers too for a screen reader. */
export function ComparedLine({ compared }: { compared: Compared | null }): JSX.Element | null {
  if (!compared) return null;
  return (
    <span class="start-compared">
      {compared.line}
      <span class="visually-hidden">. {compared.numbers}</span>
    </span>
  );
}
