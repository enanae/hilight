/**
 * Previous in a Practice session (Ane, 10 Dec): a short ‹ button at the start of the answer band, beside the card's
 * main button, as the word panel's ‹ stands beside Next word. It takes the reader back to the card before, with that
 * card's answer taken back, so that they can answer it again. It replaces the message line's Undo after each answer:
 * the session's dots already show how each card went.
 *
 * It is in every band of a session, greyed out on the first card, so that the main button beside it never moves from
 * one card to the next (design rule 5: a button just pressed stays under the finger).
 */
import { createContext, type JSX } from 'preact';
import { useContext } from 'preact/hooks';
import { Icon } from '../Icon';

/** What Previous does in this session, or null where there is no card before (the first card). */
export const PreviousCardAction = createContext<(() => void) | null>(null);

export function PreviousCard(): JSX.Element {
  const onPrevious = useContext(PreviousCardAction);
  return (
    <button
      type="button"
      class="btn-secondary practice-prev"
      aria-label="Previous card"
      title="Previous card (Backspace)"
      aria-keyshortcuts="Backspace"
      disabled={onPrevious === null}
      onClick={() => onPrevious?.()}
    >
      <Icon name="chevron-left" size={20} />
    </button>
  );
}
