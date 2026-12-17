/**
 * The one Undo (style guide part 7, shared parts SP1): a 32 px soft capsule that names what it takes back ("Undo
 * hermana", "Undo 164 words"). It is only drawn when there is something to undo, never greyed out.
 *
 * Where the line is too narrow for both (a 320 px phone), the name after "Undo" goes whole, before the message's own
 * word beside it is cut ("ta…: Learning  Undo taller" read as broken): the word still stands in the message.
 */
import { ACTION_KEYS } from '../action-keys';
import type { JSX } from 'preact';
import { undoLabel } from '../message-words';

export function UndoButton({ message, label, onUndo, class: extra }: { message: string; label?: string; onUndo: (event: MouseEvent) => void; class?: string }): JSX.Element {
  return (
    <button type="button" class={extra ? `btn btn-secondary btn-small undo-button ${extra}` : 'btn btn-secondary btn-small undo-button'} aria-keyshortcuts={ACTION_KEYS.undo} onClick={onUndo}>
      <UndoLabel text={label ?? undoLabel(message)} />
    </button>
  );
}

/** "Undo" and the name as two pieces: the name wraps onto a line that does not show when the button has no room for it. */
function UndoLabel({ text }: { text: string }): JSX.Element {
  const name = text.startsWith('Undo ') ? text.slice(5) : '';
  if (!name) return <span class="btn-label">{text}</span>;
  return (
    <span class="btn-label undo-label" data-fit="whole-or-none">
      {/* The space is for its name read aloud and copied ("Undo hermana"); a flex box lays out no space between its pieces. */}
      <span>Undo</span> <span class="undo-name" dir="auto">{name}</span>
    </span>
  );
}
