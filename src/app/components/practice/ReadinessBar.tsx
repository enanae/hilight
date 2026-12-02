/**
 * "Words you know there" (story P4): the share of the pages ahead the reader
 * knows, as a number and a bar in the Known, Learning and Unknown colours.
 * With `before`, the number reads "86% → 90%" and the bar grows from the old
 * share to the new one.
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { knownThere, type Readiness } from '../../../practice/ahead';
import { KNOWN, UNKNOWN } from '../../../types';
import { levels } from '../../state';

const percent = (share: number) => Math.floor(share * 100);

interface Props {
  readiness: Readiness;
  before?: Readiness;
  label?: string;
  /** More lines in the same box (the phrases at the end of a warm-up). */
  children?: ComponentChildren;
}

export function ReadinessBar({ readiness, before, label = 'Words you know there', children }: Props): JSX.Element {
  const config = levels.value;
  // Learning words wear the colour of the first of the reader's own levels.
  const learningLevel = config.length > 2 ? config[1]!.id : UNKNOWN;
  const now = knownThere(readiness);
  const from = before ? knownThere(before) : now;
  // The bar shows the old share first and grows on the next frame.
  const [shown, setShown] = useState(from);
  useEffect(() => {
    if (shown === now) return;
    const frame = requestAnimationFrame(() => setShown(now));
    return () => cancelAnimationFrame(frame);
  }, [now]);
  const unknown = readiness.total === 0 ? 0 : readiness.unknown / readiness.total;
  const learning = Math.max(0, 1 - shown - unknown);
  return (
    <div class="practice-ready">
      <p class="practice-ready-line">
        <span>{label}</span>{' '}
        <b>
          {before && percent(from) !== percent(now) ? `${percent(from)}% → ` : ''}
          {percent(now)}%
        </b>
      </p>
      <div class="practice-ready-bar" aria-hidden="true">
        <i data-level={KNOWN} style={{ width: `${shown * 100}%` }} />
        <i data-level={learningLevel} style={{ width: `${learning * 100}%` }} />
        <i data-level={UNKNOWN} style={{ width: `${unknown * 100}%` }} />
      </div>
      <p class="practice-ready-key" aria-hidden="true">
        <span>
          <i data-level={KNOWN} />
          {config.at(-1)!.name}
        </span>
        <span>
          <i data-level={learningLevel} />
          Learning
        </span>
        <span>
          <i data-level={UNKNOWN} />
          {config[0]!.name}
        </span>
      </p>
      {children}
    </div>
  );
}
