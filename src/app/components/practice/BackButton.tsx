/**
 * Undo: takes the last answer back, for a press that went wrong. A small ordinary button (round B, S1 and S2), so
 * that the one main button of each screen (Next, Close) is the way on and Undo is never mistaken for it; still a
 * finger's 44 px to tap, as the bar's buttons reach over the whole bar. It sits first in every row of answer buttons and
 * on the end screen, always in the same place, so the buttons beside it never move (design rule 5); on the first
 * card, with nothing to take back, it is there but disabled. Backspace does the same. On the end screen
 * it sits beside the result, away from the Close row (round E, CF9).
 */
import { createContext, type JSX } from 'preact';
import { useContext } from 'preact/hooks';

/** Takes the last answer back; null while there is none. */
export const PracticeBack = createContext<(() => void) | null>(null);

/** `small`: on the end screen, a small secondary button beside the result, away from Close (round E, CF9). */
export function BackButton({ small = false }: { small?: boolean }): JSX.Element {
  const back = useContext(PracticeBack);
  return (
    <button type="button" class={small ? 'btn-secondary btn-small practice-back practice-end-undo' : 'btn-secondary btn-small practice-back'} title="Undo the last answer (Backspace)" aria-keyshortcuts="Backspace" disabled={back === null} onClick={() => back?.()}>
      {/* No chevron: Undo takes an answer back, it does not leave Practice (coordinator, 6 Dec). */}
      Undo
    </button>
  );
}
