/**
 * ‹ Undo: takes the last answer back (an ink button, kind 1: it records and moves you to another card), for a press that went wrong. It sits first in every row of answer buttons and
 * on the end screen, always in the same place, so the buttons beside it never move (design rule 5); on the first
 * card, with nothing to take back, it is there but disabled. Backspace does the same.
 */
import { createContext, type JSX } from 'preact';
import { useContext } from 'preact/hooks';
import { Icon } from '../Icon';

/** Takes the last answer back; null while there is none. */
export const PracticeBack = createContext<(() => void) | null>(null);

export function BackButton(): JSX.Element {
  const back = useContext(PracticeBack);
  return (
    <button type="button" class="btn-primary practice-back" title="Undo the last answer (Backspace)" aria-keyshortcuts="Backspace" disabled={back === null} onClick={() => back?.()}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      Undo
    </button>
  );
}
