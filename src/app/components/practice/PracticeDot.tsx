/**
 * One practice dot, the same everywhere a dot is drawn: over a session's cards (SessionDots), and for the last answers
 * on a word's Vocabulary page (WordSheet). An answer is drawn in ink, filled where it was right and an empty ring where
 * it was missed (Ane, 10 Dec: no colours on answered dots, so that a missed dot is never read as a level).
 */
import type { JSX } from 'preact';

export type DotState = 'done' | 'missed' | 'now' | 'ahead';

export function PracticeDot({ state }: { state: DotState }): JSX.Element {
  return <i class={`practice-dot ${state}`} aria-hidden="true" />;
}
