/**
 * A low sheet over a Practice card (a word's definitions, a phrase's definition), in the frame every sheet has: the
 * handle, the title row, a page that scrolls and the last row with Close. A press beside the sheet closes it.
 */
import type { ComponentChildren, JSX, Ref } from 'preact';
import { useRef } from 'preact/hooks';
import { FrameHandle, FrameLastRow } from '../frame/FrameParts';
import { usePartBehindKeyboard } from '../use-part-behind-keyboard';

interface PracticeSheetProps {
  /** The title's id, which names the sheet. */
  titleId: string;
  title: ComponentChildren;
  sheetRef?: Ref<HTMLDivElement>;
  onClose(): void;
  children: ComponentChildren;
}

export function PracticeSheet({ titleId, title, sheetRef, onClose, children }: PracticeSheetProps): JSX.Element {
  const scrim = useRef<HTMLDivElement>(null);
  const behindKeyboard = usePartBehindKeyboard(scrim, 'input, textarea', true);
  return (
    <div ref={scrim} class={behindKeyboard ? 'practice-sheet-scrim above-keyboard' : 'practice-sheet-scrim'} style={behindKeyboard ? { '--behind-keyboard': `${behindKeyboard}px` } : undefined} onClick={onClose}>
      <div
        ref={sheetRef}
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
