/**
 * The row of dots at the top of a session (story P3): one per card, filled
 * a quarter, a half, three quarters or fully for Recognise, Remember, Choose
 * or Produce (story CH5; a short bar
 * for a phrase), green once answered right, hollow with the Unknown line once
 * missed (fix story FS5), ringed for the card shown now, dashed
 * for a missed word coming back. The row wraps rather than shrinks. The card
 * says its own step under the word (SP5), so the row needs no key. A screen
 * reader hears the card's place instead.
 */
import type { JSX } from 'preact';
import type { Step } from '../../../practice/steps';

export interface Dot {
  step: Step;
  phrase: boolean;
  /** Answered right (done) or wrong (missed), shown now, or still to come. */
  state: 'done' | 'missed' | 'now' | 'ahead';
  /** A missed word that comes back. */
  again: boolean;
}

export function SessionDots({ dots }: { dots: readonly Dot[] }): JSX.Element {
  const at = dots.findIndex((dot) => dot.state === 'now');
  return (
    <div class="practice-dots-area">
      <p class="visually-hidden">{at >= 0 ? `Card ${at + 1} of ${dots.length}` : `${dots.length} cards`}</p>
      <div class="practice-dots" aria-hidden="true">
        {dots.map((dot, i) => (
          <i
            key={i}
            class={`practice-dot ${dot.state}${dot.phrase ? ' phrase' : ''}${dot.again ? ' again' : ''}`}
            data-step={dot.step}
          />
        ))}
      </div>
    </div>
  );
}
