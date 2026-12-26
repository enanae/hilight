/**
 * A low sheet over a Practice card (a word's definitions, a phrase's definition), in the frame every sheet has: the
 * handle, the title row, a page that scrolls and the last row with Close. It closes as every sheet does (use-sheet.ts), and by a
 * press beside it.
 */
import type { ComponentChildren, JSX, RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { FrameHandle, FrameLastRow } from '../frame/FrameParts';
import { usePartBehindKeyboard } from '../use-part-behind-keyboard';
import { useSheetCloses } from '../use-sheet';

interface PracticeSheetProps {
  /** The title's id, which names the sheet. */
  titleId: string;
  title: ComponentChildren;
  onClose(): void;
  /** One step back inside the sheet (a note or a definition being written), or null. */
  stepBack: (() => void) | null;
  children: ComponentChildren;
}

export function PracticeSheet({ titleId, title, onClose, stepBack, children }: PracticeSheetProps): JSX.Element {
  const sheet = useRef<HTMLDivElement>(null);
  useSheetCloses(sheet, onClose, { stepBack });
  const scrim = useRef<HTMLDivElement>(null);
  const behindKeyboard = usePartBehindKeyboard(scrim, 'input, textarea', true);
  useKeepsKeysFromCard(sheet);
  return (
    <div ref={scrim} class={behindKeyboard ? 'practice-sheet-scrim above-keyboard' : 'practice-sheet-scrim'} style={behindKeyboard ? { '--behind-keyboard': `${behindKeyboard}px` } : undefined} onClick={onClose}>
      <div
        ref={sheet}
        class="practice-definitions-sheet frame-sheet"
        role="dialog"
        aria-modal="false"
        aria-labelledby={titleId}
        onClick={(event) => event.stopPropagation()}
        // Keys pressed in the sheet stay in it: 1 or 2 on one of its buttons never answers the card behind it.
        onKeyDown={(event) => event.stopPropagation()}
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

/** With the focus outside the sheet too, the card's own keys (1, 2, Space) wait while the sheet is open. */
function useKeepsKeysFromCard(sheet: RefObject<HTMLElement | null>): void {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      // Tab goes on into the sheet; Escape closes it (escape.ts).
      if (event.key !== 'Tab' && event.key !== 'Escape' && !sheet.current?.contains(event.target as Node)) event.stopPropagation();
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, []);
}
