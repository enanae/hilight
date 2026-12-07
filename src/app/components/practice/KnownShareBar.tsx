/**
 * How much of some pages the reader knows, drawn (grey-text stories GT1 and GT2): one bar, Known in its green, then
 * the Learning words got right last time in the first middle level's colour, the rest the Unknown tint; and a key of
 * two lines in ink, each a TOTAL: "● 54% Known" and "● 57% with the Learning words you got right". Never "+3%":
 * 8 of 8 readers read a plus as a gain.
 *
 * With `before`, the second line reads "54% → 57%" (the end of a session).
 */
import type { JSX } from 'preact';
import type { Readiness } from '../../../practice/ahead';
import { KNOWN, UNKNOWN } from '../../../types';
import { middleLevels, middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { percentOf, percentText } from '../../percent';
import { levels } from '../../state';
import { levelName } from '../LevelMark';

interface Props {
  readiness: Readiness;
  before?: Readiness;
}

const share = (part: number, r: Readiness) => (r.total === 0 ? 0 : part / r.total);

export function KnownShareBar({ readiness, before }: Props): JSX.Element {
  const config = levels.value;
  const middle = middleLevels(config, offPath.value);
  const middleLevel = middle[0]?.id ?? UNKNOWN;
  const names = middleNames(config, offPath.value);
  const known = share(readiness.known, readiness);
  const withMiddle = share(readiness.known + readiness.lately, readiness);
  const from = before ? share(before.known + before.lately, before) : withMiddle;
  return (
    <div class="known-share">
      <div class="known-share-bar" aria-hidden="true">
        <i data-level={KNOWN} style={{ width: `${known * 100}%` }} />
        {names && <i data-level={middleLevel} style={{ width: `${(withMiddle - known) * 100}%` }} />}
      </div>
      <ul class="known-share-key">
        <li>
          <span class="known-share-dot" data-level={KNOWN} aria-hidden="true" />
          <b>{percentText(known)}</b> {levelName(config, KNOWN)}
        </li>
        {names && (
          <li>
            <span class="known-share-dot" data-level={middleLevel} aria-hidden="true" />
            <b>
              {percentOf(from) !== percentOf(withMiddle) ? `${percentText(from)} → ` : ''}
              {percentText(withMiddle)}
            </b>{' '}
            with the {names} words you got right
          </li>
        )}
      </ul>
    </div>
  );
}

