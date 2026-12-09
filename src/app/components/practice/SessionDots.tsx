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
 * together rather than wrap, so the card under the row never moves. A dot is
 * drawn inside its own slot and shrinks with it, so two dots never overlap;
 * when even the smallest dots do not fit, the run hides its far end (the
 * oldest answers, the last cards to come), fading out there so that the cut
 * reads as "more this way". No count is shown. A screen reader hears the card's place and step instead.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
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
  const now = at >= 0 ? dots[at] : undefined;
  const start = at >= 0 ? at + 1 : dots.length;
  const answered = dots.slice(0, at >= 0 ? at : dots.length);
  const ahead = dots.slice(start);
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => markCutRuns(row.current));
  useEffect(() => {
    const element = row.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(() => markCutRuns(element));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  const dot = (d: Dot, i: number) => (
    <i key={i} class={`practice-dot ${d.state}${d.phrase ? ' phrase' : ''}${d.again ? ' again' : ''}`} data-step={d.step} />
  );
  return (
    <div class="practice-dots-area">
      <p class="visually-hidden">{now ? `Card ${at + 1} of ${dots.length}: ${STEP_NAMES[now.step]}` : `${dots.length} cards`}</p>
      <div ref={row} class="practice-dots" aria-hidden="true" dir={rtl ? 'rtl' : undefined}>
        {answered.length > 0 && <span class="practice-run answered">{answered.map((d, i) => dot(d, i))}</span>}
        {now && (
          <span class="practice-now">
            {dot(now, at)}
            <span class="practice-step" dir="ltr">
              {STEP_NAMES[now.step]}
            </span>
          </span>
        )}
        {ahead.length > 0 && <span class="practice-run ahead">{ahead.map((d, i) => dot(d, start + i))}</span>}
      </div>
    </div>
  );
}

/** Marks each run of dots that does not fit its room (data-cut), so that its far end fades out instead of stopping short. */
function markCutRuns(row: HTMLElement | null): void {
  for (const run of row?.querySelectorAll<HTMLElement>('.practice-run') ?? []) {
    run.toggleAttribute('data-cut', run.scrollWidth > run.clientWidth + 1);
  }
}
