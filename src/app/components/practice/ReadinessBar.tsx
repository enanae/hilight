/**
 * How much of the pages ahead the reader knows (stories P4 and RK4), in two lines, each with its number and a bar:
 * "Known in Capítulo III", the Known level only, and "If you count the Learning words you got right…", which adds the Learning words the
 * reader got right last time and that are not due yet. With `before`, a number reads "82% → 91%" and its bar grows
 * from the old share to the new one; the Known line says a before only when Known changed.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import type { Readiness } from '../../../practice/ahead';
import { KNOWN, UNKNOWN } from '../../../types';
import { middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { percentOf, percentText } from '../../percent';
import { levels } from '../../state';

interface Props {
  readiness: Readiness;
  before?: Readiness;
  /** Where the pages ahead are, for the labels: "in Capítulo III", "on the next pages". */
  scope: string;
  /** More lines in the same box (the phrases at the end of a warm-up). */
  children?: ComponentChildren;
}

const knownOf = (r: Readiness) => (r.total === 0 ? 0 : r.known / r.total);
const latelyOf = (r: Readiness) => (r.total === 0 ? 0 : r.lately / r.total);

export function ReadinessBar({ readiness, before, scope, children }: Props): JSX.Element {
  const config = levels.value;
  // Learning words wear the colour of the first of the reader's own levels.
  const learningLevel = config.length > 2 ? config[1]!.id : UNKNOWN;
  // The line's label as the chapter end says it (story PG2, the wording nine readers understood).
  const names = middleNames(config, offPath.value);
  const withMiddle = names ? `If you count the ${names} words you got right when you last practised them` : null;
  const known = knownOf(readiness);
  const lately = latelyOf(readiness);
  return (
    <div class="practice-ready">
      <ShareLine label={`Known ${scope}`} from={before ? knownOf(before) : known} to={known} parts={(shown) => [[KNOWN, shown]]} />
      {withMiddle && (
        <ShareLine
          label={withMiddle}
          from={before ? knownOf(before) + latelyOf(before) : known + lately}
          to={known + lately}
          parts={(shown) => [
            [KNOWN, Math.min(known, shown)],
            [learningLevel, Math.max(0, shown - known)],
          ]}
        />
      )}
      {children}
    </div>
  );
}

/** One line, "Known in Capítulo III  64% → 66%", over its bar, which shows the old share first and grows on the next frame. */
function ShareLine({ label, from, to, parts }: { label: string; from: number; to: number; parts: (shown: number) => [number, number][] }): JSX.Element {
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (shown === to) return;
    const frame = requestAnimationFrame(() => setShown(to));
    return () => cancelAnimationFrame(frame);
  }, [to]);
  const changed = percentOf(from) !== percentOf(to);
  return (
    <>
      <p class="practice-ready-line">
        <span>{label}</span>{' '}
        <b>
          {changed ? `${percentText(from)} → ` : ''}
          {percentText(to)}
        </b>
      </p>
      <div class="practice-ready-bar" aria-hidden="true">
        {parts(shown).map(([level, share]) => (
          <i key={level} data-level={level} style={{ width: `${share * 100}%` }} />
        ))}
      </div>
    </>
  );
}
