/**
 * One practice dot, the same everywhere a dot is drawn: a session's row (SessionDots), a word's last answers on its
 * Vocabulary page (WordSheet) and "Words you often miss" (StartChoice). An answered card is in ink, filled where it was
 * right and an empty ring where it was missed (Ane, 10 Dec: no colours on answered dots, so that a missed dot is never
 * read as a level). A card to come is filled in quarters for its step (CH5); a phrase is a short bar.
 */
import type { JSX } from 'preact';
import type { Step } from '../../../practice/steps';

export type DotState = 'done' | 'missed' | 'now' | 'ahead';

interface Props {
  state: DotState;
  step?: Step | undefined;
  phrase?: boolean;
  /** A missed word that comes back later in the session. */
  again?: boolean;
}

export function PracticeDot({ state, step, phrase = false, again = false }: Props): JSX.Element {
  return <i class={`practice-dot ${state}${phrase ? ' phrase' : ''}${again ? ' again' : ''}`} data-step={step} aria-hidden="true" />;
}
