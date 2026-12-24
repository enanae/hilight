/**
 * The row of dots at the top of a session (story P3): one per card, filled
 * a quarter, a half, three quarters or fully for Recognise, Remember, Choose
 * or Produce (story CH5; a short bar for a phrase).
 *
 * Always one line (R21 C, the pick): the cards answered close up into a run,
 * in ink, filled where right and an empty ring where missed (PracticeDot); the card shown now opens
 * into its step's circle and name, which the card no longer repeats under the
 * word; the cards to come follow, a missed word coming back as an empty ink ring too
 * (Ane, 10 Dec: answered dots carry no colour, so a miss is never read as a level). When many
 * cards are to come they draw closer together rather than wrap, so the card
 * under the row never moves. A dot is drawn inside its own slot and shrinks
 * with it, so two dots never overlap; when even the smallest dots do not fit,
 * the run becomes one rounded bar, a segment per card in its dot's colour, so
 * that every card stays in the row and nothing is cut off. No count is shown. A screen reader hears the card's place and step instead.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { STEP_NAMES, type Step } from '../../../practice/steps';
import { PracticeDot } from './PracticeDot';

export interface Dot {
  /** Null for the card shown now until it is known which step it can be asked at. */
  step: Step | null;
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
    <PracticeDot key={i} state={d.state} step={d.step ?? undefined} phrase={d.phrase} again={d.again} />
  );
  return (
    <div class="practice-dots-area">
      <p class="visually-hidden">{now ? `Card ${at + 1} of ${dots.length}${now.step === null ? '' : `: ${STEP_NAMES[now.step]}`}` : `${dots.length} cards`}</p>
      <div ref={row} class="practice-dots" aria-hidden="true" dir={rtl ? 'rtl' : undefined}>
        {answered.length > 0 && <span class="practice-run answered">{answered.map((d, i) => dot(d, i))}</span>}
        {now && (
          <span class="practice-now">
            {dot(now, at)}
            {now.step !== null && (
              <span class="practice-step" dir="ltr">
                {STEP_NAMES[now.step]}
              </span>
            )}
          </span>
        )}
        {ahead.length > 0 && <span class="practice-run ahead">{ahead.map((d, i) => dot(d, start + i))}</span>}
      </div>
    </div>
  );
}

/** The narrowest slot a dot shrinks to (practice-card.css, .practice-run > .practice-dot min-width). */
const SMALLEST_DOT = 6;

/**
 * Marks each run of dots that does not fit its room even with its smallest dots (data-bar), so that it is drawn as one
 * bar instead, a segment per card. A bar takes all its room, so it goes back to dots once its cards' smallest dots fit
 * that room; the mark changes only when it must, so that the row does not keep redrawing itself. Before, a run that did
 * not fit faded out at its far end, and the answered run, cut at its start, was never even marked.
 */
function markCutRuns(row: HTMLElement | null): void {
  for (const run of row?.querySelectorAll<HTMLElement>('.practice-run') ?? []) {
    // Counted, not measured from the overflow: the answered run overflows at its start, which scrollWidth leaves out.
    const bar = run.childElementCount * SMALLEST_DOT > run.clientWidth + 1;
    if (bar !== run.hasAttribute('data-bar')) run.toggleAttribute('data-bar', bar);
  }
}
