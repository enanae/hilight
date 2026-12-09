/**
 * How much of some pages the reader knows, drawn (grey-text stories GT1 and GT2): one bar, Known in ink, then the
 * Learning words got right last time in the first middle level's colour, the rest the Unknown tint; and a key of two
 * lines, each a TOTAL after an "Aa" in the level's own look: "Aa 54% Known" and "Aa 57% with the Learning words you got
 * right" (guidelines round GP1: a level is shown as a word wearing its mark, and green is not a level colour). Never
 * "+3%": 8 of 8 readers read a plus as a gain.
 */
import type { JSX } from 'preact';
import type { Readiness } from '../../../practice/ahead';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { middleLevels, middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { percentText } from '../../percent';
import { levels } from '../../state';
import { LevelMark, levelName } from '../LevelMark';
import { ChapterStrip } from '../ChapterStrip';
import type { Strip } from '../../chapter-strip';

interface Props {
  readiness: Readiness;
  /** The book's chapters, with the one the figures count lit (R21 B); none where the part is not a chapter of the open book. */
  strip?: Strip | null;
}

export const share = (part: number, r: Readiness) => (r.total === 0 ? 0 : part / r.total);

export function KnownShareBar({ readiness, strip = null }: Props): JSX.Element {
  const config = levels.value;
  const middle = middleLevels(config, offPath.value);
  const middleLevel = middle[0]?.id ?? UNKNOWN;
  const names = middleNames(config, offPath.value);
  const known = share(readiness.known, readiness);
  const withMiddle = share(readiness.known + readiness.lately, readiness);
  return (
    <div class="known-share">
      {strip && <ChapterStrip strip={strip} />}
      <div class="known-share-bar" aria-hidden="true">
        <i data-level={KNOWN} style={{ width: `${known * 100}%` }} />
        {names && <i data-level={middleLevel} style={{ width: `${(withMiddle - known) * 100}%` }} />}
      </div>
      <ul class="known-share-key">
        <li>
          <Sample level={KNOWN} />
          <b>{percentText(known)}</b> {levelName(config, KNOWN)}
        </li>
        {names && (
          <li>
            <Sample level={middleLevel} />
            <b>{percentText(withMiddle)}</b>{' '}
            with the {names} words you got right
          </li>
        )}
      </ul>
    </div>
  );
}


/** The key's sample: "Aa" as a word at that level looks on the page. */
function Sample({ level }: { level: Level }): JSX.Element {
  return (
    <span class="known-share-sample" aria-hidden="true">
      <LevelMark level={level}>Aa</LevelMark>
    </span>
  );
}
