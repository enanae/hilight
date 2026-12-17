/**
 * One line where words outside the book answer a tap as the book does (R19 Q5): the chapter's end, the diary, "Last
 * time", Practice's end and the Vocabulary list. Shown only where a tap or click on a word marks it (a finger with "A tap on a word: Marks
 * it", or a mouse whose click moves a word a level), since that is the surprise; a tap that opens the word needs no
 * line. Closed with ×, it stays closed everywhere.
 */
import { signal } from '@preact/signals';
import type { JSX } from 'preact';
import { readStored, writeStored } from '../../../storage';
import { gestureScheme, tapGivesMeaning } from '../../gesture-scheme';
import { pointsWithMouse } from '../../input-modality';
import { clickChangesLevel } from '../../level-ring';
import { Icon } from '../Icon';

export const PANEL_TAP_HINT_KEY = 'hilight-panel-tap-hint';
const closed = signal(readStored(PANEL_TAP_HINT_KEY) === 'closed');

/** The line's words for the device in hand, or null where a tap on a word does not mark it. */
export function panelTapHint(): string | null {
  if (pointsWithMouse()) return clickChangesLevel.value ? 'Click a word to mark it, as in your book.' : null;
  return tapGivesMeaning(gestureScheme.value) ? null : 'Tap a word to mark it, as in your book.';
}

export function PanelTapHint(): JSX.Element | null {
  const text = panelTapHint();
  if (closed.value || text === null) return null;
  return (
    <p class="panel-tap-hint" role="note" dir="ltr">
      <span>{text}</span>
      <button
        type="button"
        class="panel-tap-hint-close"
        aria-label="Close tip"
        onClick={() => {
          closed.value = true;
          writeStored(PANEL_TAP_HINT_KEY, 'closed');
        }}
      >
        <Icon name="close" size={16} />
      </button>
    </p>
  );
}
