/**
 * ‹ Undo: takes the last answer back, for a press that went wrong. A small ordinary button (round B, S1 and S2), so
 * that the one main button of each screen (Next, Close) is the way on and Undo is never mistaken for it; still a
 * finger's 44 px to tap, as the bar's buttons reach over the whole bar. It sits first in every row of answer buttons and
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
    <button type="button" class="btn-secondary btn-small practice-back" title="Undo the last answer (Backspace)" aria-keyshortcuts="Backspace" disabled={back === null} onClick={() => back?.()}>
      <Icon name="chevron-left" class="btn-arrow btn-arrow-back" />
      Undo
    </button>
  );
}
