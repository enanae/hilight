/**
 * The row of dots at the top of a session (story P3): one per card, filled
 * a third, two thirds or fully for Recognise, Remember or Say it (a short bar
 * for a phrase), green once answered, ringed for the card shown now, dashed
 * for a missed word coming back. The row wraps rather than shrinks. Under it
 * a small key. A screen reader hears the card's place instead.
 */
import type { JSX } from 'preact';
import { STEP_NAMES, type Step } from '../../../practice/steps';

export interface Dot {
  step: Step;
  phrase: boolean;
  state: 'done' | 'now' | 'ahead';
  /** A missed word that comes back. */
  again: boolean;
}

/** `phrases`: the session holds phrases, and the key names a word's dot and a phrase's (round 5); else the steps (round 3). */
export function SessionDots({ dots, phrases }: { dots: readonly Dot[]; phrases: boolean }): JSX.Element {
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
      <div class="practice-dots-key" aria-hidden="true">
        {phrases ? (
          <>
            <span>
              <i class="practice-dot ahead" data-step={1} />
              word
            </span>
            <span>
              <i class="practice-dot ahead phrase" data-step={1} />
              phrase
            </span>
            <span>filled in thirds: the step</span>
          </>
        ) : (
          STEP_NAMES.map((name, step) => (
            <span key={name}>
              <i class="practice-dot ahead" data-step={step} />
              {name}
            </span>
          ))
        )}
      </div>
    </div>
  );
}
