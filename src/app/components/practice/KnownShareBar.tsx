/**
 * How much of some pages the reader knows, drawn (grey-text stories GT1 and GT2): one bar, Known in ink, then the
 * middle-level words got right last time in the first middle level's colour, the rest the Unknown tint; and under it one
 * row of two TOTALS (R21 B): at its start "Aa 79%", the Known sample and the share at Known; at the bar's yellow end the
 * reader's middle levels as "Aa" samples, each in its own look, and "83%", the share with those words got right too.
 * The samples are the key, so no sentence: Hana and Lucía read "with the Learning, Seen before, Familiar and Almost
 * known words you got right" three times (R21 hana-16). The words stay for screen readers. Never "+3%": 8 of 8
 * readers read a plus as a gain. A pointer resting on a total shows its words as the browser's own tooltip (details when
 * asked, guideline 4): new readers on a laptop asked what "Aa 16%" counts (first-hour walk, 9 Dec).
 */
import type { JSX } from 'preact';
import type { Readiness } from '../../../practice/ahead';
import { KNOWN, UNKNOWN, type Level } from '../../../types';
import { middleLevels, middleNames } from '../../known-words';
import { offPath } from '../../level-order';
import { percentText } from '../../../percent';
import { language, levels } from '../../state';
import { levelSample } from '../../../levels/sample';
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
        <li class="known-share-known" title={`${percentText(known)} ${levelName(config, KNOWN)}`}>
          <Sample level={KNOWN} />
          <b>{percentText(known)}</b>
          <span class="known-share-said"> {levelName(config, KNOWN)}</span>
        </li>
        {names && (
          <li class="known-share-middle" title={`${percentText(withMiddle)} if you count the ${names} words you got right`}>
            {middle.map((level) => (
              <Sample key={level.id} level={level.id} />
            ))}
            <b>{percentText(withMiddle)}</b>
            <span class="known-share-said"> if you count the {names} words you got right</span>
          </li>
        )}
      </ul>
    </div>
  );
}


/** The key's sample: the book's letters as a word at that level looks on the page ("Aa", 字: levelSample). */
function Sample({ level }: { level: Level }): JSX.Element {
  return (
    <span class="known-share-sample" aria-hidden="true">
      <LevelMark level={level}>{levelSample(language.value)}</LevelMark>
    </span>
  );
}
