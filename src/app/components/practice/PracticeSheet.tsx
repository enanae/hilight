/**
 * A low sheet over a Practice card (a word's definitions, a phrase's definition) or over Vocabulary (Export to Anki), in the frame every sheet has: the
 * handle, the title row, a page that scrolls and the last row with Close. A press beside the sheet closes it.
 */
import type { ComponentChildren, JSX, RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { keepTabInside } from '../../focus';
import { lastInput } from '../../input-modality';
import { useSwipeDownToClose } from '../../swipe-close';
import { FrameHandle, FrameLastRow } from '../frame/FrameParts';

interface PracticeSheetProps {
  /** The title's id, which names the sheet. */
  titleId: string;
  title: ComponentChildren;
  sheetRef?: RefObject<HTMLDivElement | null>;
  onClose(): void;
  children: ComponentChildren;
}

export function PracticeSheet({ titleId, title, sheetRef, onClose, children }: PracticeSheetProps): JSX.Element {
  const own = useRef<HTMLDivElement>(null);
  const sheet = sheetRef ?? own;
  useSwipeDownToClose(sheet, onClose);
  return (
    <div class="practice-sheet-scrim" onClick={onClose}>
      <div
        ref={sheet}
        class="practice-definitions-sheet frame-sheet"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        // Keys pressed in the sheet stay in it: 1 or 2 on one of its buttons never answers the card behind it.
        onKeyDown={(event) => event.key !== 'Escape' && event.stopPropagation()}
      >
        <FrameHandle />
        <div class="frame-head">
          <h3 id={titleId} class="frame-title">
            {title}
          </h3>
        </div>
        <div class="frame-body practice-sheet-body">{children}</div>
        <FrameLastRow onClose={onClose} />
      </div>
    </div>
  );
}

/**
 * Escape closes the sheet (`close`, which may leave a note being written instead) and nothing behind it, and the card's own keys (1, 2,
 * Space) wait while it is open; opened from the keyboard, focus starts in the sheet.
 */
export function useSheetCloses(sheet: { current: HTMLElement | null }, close: () => void): void {
  const latest = useRef(close);
  latest.current = close;
  useEffect(() => {
    if (lastInput() === 'keyboard') sheet.current?.querySelector<HTMLElement>('button')?.focus({ preventScroll: true });
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        event.stopPropagation();
        event.preventDefault();
        latest.current();
        return;
      }
      if (event.key === 'Tab' && sheet.current) return keepTabInside(sheet.current, event);
      // Keys pressed in the sheet do their own work there; no key reaches the card behind it.
      if (!sheet.current?.contains(event.target as Node)) event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
