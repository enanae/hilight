/**
 * Back: takes the last answer back, for a press that went wrong. It sits first in every row of answer buttons and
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
    <button type="button" class="btn-secondary practice-back" aria-label="Back to the last card" title="Back to the last card (Backspace)" aria-keyshortcuts="Backspace" disabled={back === null} onClick={() => back?.()}>
      <Icon name="undo" />
    </button>
  );
}
