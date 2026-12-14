import { effect } from '@preact/signals';
import type { JSX } from 'preact';
import { dismissPlaced, messageAt, modal, placedMessage, retryInPlace, undoInPlace, type MessagePlace } from '../state';
import { Icon } from './Icon';

/**
 * What an action just did, said in the place it happened (round A, story MA4): one line, with Undo when the action can be
 * taken back, or Try again when it failed and can be done again. It lasts until the reader's next step (MA9); Undo and the line itself are not a step. An error in its own
 * place (MA7) stays until the next message there, or until the place is closed.
 */
export function PlacedMessage({ place, itemKey, class: extra }: { place: MessagePlace; itemKey?: string; class?: string }): JSX.Element | null {
  const placed = messageAt(place, itemKey);
  if (!placed) return null;
  return (
    <p class={`placed-message${placed.error ? ' placed-message-error' : ''}${extra ? ` ${extra}` : ''}`} role={placed.error ? 'alert' : 'status'}>
      <span class="placed-message-text">{placed.message}</span>
      {placed.undo && (
        <button type="button" class="btn btn-secondary btn-small placed-message-undo" onClick={() => undoInPlace(placed)}>
          Undo
        </button>
      )}
      {placed.retry && (
        <button type="button" class="btn btn-secondary btn-small placed-message-undo" onClick={() => retryInPlace(placed)}>
          Try again
        </button>
      )}
      <button type="button" class="placed-message-close" aria-label="Dismiss" title="Dismiss" onClick={() => dismissPlaced(placed)}>
        <Icon name="close" size={18} />
      </button>
    </p>
  );
}

// A place opened or closed takes its messages with it, errors included.
let openPlace: typeof modal.value = null;
effect(() => {
  const now = modal.value;
  if (now !== openPlace && placedMessage.peek()?.error) placedMessage.value = null;
  openPlace = now;
});
