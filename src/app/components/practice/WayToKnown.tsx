/**
 * How far the words that were right at Produce are on the way to Known: a circle for each right answer it takes
 * (schedule.ts, PASSES_FOR_KNOWN), ticked for those given, then "→ Known". It stands where the end of a session said
 * "passed every step", which 13 of 17 simulated readers took to mean that the word was Known (25 Dec 2026).
 */
import type { JSX } from 'preact';
import { PASSES_FOR_KNOWN } from '../../../practice/schedule';
import { KNOWN } from '../../../types';
import { formatCount } from '../../format';
import { levels } from '../../state';
import { LevelMark } from '../LevelMark';
import { ClimbChip, type Climb } from './ClimbChip';

const CIRCLES = Array.from({ length: PASSES_FOR_KNOWN }, (_, i) => i);

export function WayToKnown({ climbs }: { climbs: readonly Climb[] }): JSX.Element {
  const known = levels.value.find((level) => level.id === KNOWN)?.name ?? 'Known';
  return (
    <ul class="way-to-known">
      {climbs.map((climb) => (
        <li key={climb.item}>
          <ClimbChip climb={climb} />
          <PassCircles passes={climb.passes} />
          <span aria-hidden="true">→</span>
          <LevelMark level={KNOWN}>{known}</LevelMark>
        </li>
      ))}
    </ul>
  );
}

function PassCircles({ passes }: { passes: number }): JSX.Element {
  // A word that Practice made Known goes on being practised, so its record can hold more passes than it takes.
  const given = Math.min(PASSES_FOR_KNOWN, passes);
  return (
    <span class="way-to-known-circles" role="img" aria-label={`${formatCount(given)} of ${formatCount(PASSES_FOR_KNOWN)} right answers at Produce`}>
      {CIRCLES.map((i) => (
        <span key={i} class={i < given ? 'given' : ''}>
          {i < given && '✓'}
        </span>
      ))}
    </span>
  );
}
