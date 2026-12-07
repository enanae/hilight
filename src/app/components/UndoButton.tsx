/**
 * The one Undo (style guide part 7, shared parts SP1): a 32 px soft capsule that names what it takes back ("Undo
 * hermana", "Undo 164 words"). It is only drawn when there is something to undo, never greyed out.
 */
import type { JSX } from 'preact';
import { undoLabel } from '../message-words';

export function UndoButton({ message, label, onUndo, class: extra }: { message: string; label?: string; onUndo: (event: MouseEvent) => void; class?: string }): JSX.Element {
  return (
    <button type="button" class={extra ? `btn btn-secondary btn-small undo-button ${extra}` : 'btn btn-secondary btn-small undo-button'} onClick={onUndo}>
      <span class="btn-label">{label ?? undoLabel(message)}</span>
    </button>
  );
}
