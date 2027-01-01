/**
 * The line over a session's card: one plain dot for each card, and what to do on the card shown now (Ane, 28 Dec 2026,
 * after 30 simulated readers: circles filled in quarters came last for 10 of 12, and "Recognise" and "Produce" said
 * nothing about what to press).
 *
 * A filled dot is a right answer, a ring a missed one, the long dot the card shown now, and a grey dot a card to come.
 * A missed word that comes back is a card to come like any other.
 *
 * The dots always stand on one line, so that the card under them never moves. With many cards the dots grow smaller,
 * and when even the smallest do not fit, each run becomes one rounded bar with a segment for each card, so that nothing
 * is cut off. No count is shown; a screen reader hears it.
 */
import type { JSX } from 'preact';
import { useEffect, useLayoutEffect, useRef } from 'preact/hooks';
import { PracticeDot, type DotState } from './PracticeDot';

interface Props {
  dots: readonly DotState[];
  /** What to do on the card shown now ("Pick the definition"); null until its step is known. */
  task: string | null;
  /** A right-to-left language's session, whose dots run from the right, the way its words do (R23 youssef-15). */
  rtl?: boolean;
}

export function SessionDots({ dots, task, rtl = false }: Props): JSX.Element {
  const at = dots.indexOf('now');
  const row = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => markCutRuns(row.current));
  useEffect(() => {
    const element = row.current;
    if (!element || typeof ResizeObserver === 'undefined') return;
    const watcher = new ResizeObserver(() => markCutRuns(element));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  const run = (states: readonly DotState[]) => states.map((state, i) => <PracticeDot key={i} state={state} />);
  return (
    <div class="practice-dots-area" dir={rtl ? 'rtl' : undefined}>
      <p class="visually-hidden">{`Card ${at + 1} of ${dots.length}`}</p>
      <div ref={row} class="practice-dots" aria-hidden="true">
        <span class="practice-run answered">{run(dots.slice(0, at))}</span>
        <PracticeDot state="now" />
        <span class="practice-run ahead">{run(dots.slice(at + 1))}</span>
      </div>
      <p class="practice-task" dir="ltr">
        {task}
      </p>
    </div>
  );
}

/** The narrowest slot a dot shrinks to (practice-card.css, .practice-run > .practice-dot min-width). */
const SMALLEST_DOT = 6;

/**
 * Marks each run of dots that does not fit its room even with its smallest dots (data-bar), so that it is drawn as one
 * bar instead, a segment per card. A bar takes all its room, so it goes back to dots once its cards' smallest dots fit
 * that room; the mark changes only when it must, so that the row does not keep redrawing itself.
 */
function markCutRuns(row: HTMLElement | null): void {
  for (const run of row?.querySelectorAll<HTMLElement>('.practice-run') ?? []) {
    // Counted, not measured from the overflow: the answered run overflows at its start, which scrollWidth leaves out.
    const bar = run.childElementCount * SMALLEST_DOT > run.clientWidth + 1;
    if (bar !== run.hasAttribute('data-bar')) run.toggleAttribute('data-bar', bar);
  }
}
