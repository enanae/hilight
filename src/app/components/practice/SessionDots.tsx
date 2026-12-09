/**
 * The row of dots at the top of a session (story P3): one per card, filled
 * a quarter, a half, three quarters or fully for Recognise, Remember, Choose
 * or Produce (story CH5; a short bar for a phrase).
 *
 * Always one line (R21 C, the pick): the cards answered close up into a run,
 * green where right and hollow in the Unknown line where missed (fix story
 * FS5); the card shown now opens into its step's circle and name, which the
 * card no longer repeats under the word; the cards to come follow, a missed
 * word coming back dashed. When many cards are to come they draw closer
 * together rather than wrap, so the card under the row never moves. No count
 * is shown. A screen reader hears the card's place and step instead.
 */
import type { JSX } from 'preact';
import { STEP_NAMES, type Step } from '../../../practice/steps';

export interface Dot {
  step: Step;
  phrase: boolean;
  /** Answered right (done) or wrong (missed), shown now, or still to come. */
  state: 'done' | 'missed' | 'now' | 'ahead';
  /** A missed word that comes back. */
  again: boolean;
}

/** `rtl`: a right-to-left language's session, whose dots run from the right, the way its words do (R23 youssef-15). */
export function SessionDots({ dots, rtl = false }: { dots: readonly Dot[]; rtl?: boolean }): JSX.Element {
  const at = dots.findIndex((dot) => dot.state === 'now');
  const dot = (d: Dot, i: number) => (
    <i key={i} class={`practice-dot ${d.state}${d.phrase ? ' phrase' : ''}${d.again ? ' again' : ''}`} data-step={d.step} />
  );
  return (
    <div class="practice-dots-area">
      <p class="visually-hidden">{at >= 0 ? `Card ${at + 1} of ${dots.length}: ${STEP_NAMES[dots[at]!.step]}` : `${dots.length} cards`}</p>
      <div class="practice-dots" aria-hidden="true" dir={rtl ? 'rtl' : undefined}>
        {dots.map((d, i) =>
          i === at ? (
            <span key={i} class="practice-now">
              {dot(d, i)}
              <span class="practice-step" dir="ltr">
                {STEP_NAMES[d.step]}
              </span>
            </span>
          ) : (
            dot(d, i)
          ),
        )}
      </div>
    </div>
  );
}
