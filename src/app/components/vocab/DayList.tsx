import type { JSX } from 'preact';
import type { WordGroup } from '../../../vocab/groups';
import { countByHow, type DayPart } from '../../../vocab/recent';
import { dayName, dayOf } from '../../../diary/sittings';
import { formatCount } from '../../format';
import { WordList, type RowProps } from './WordList';
import { withBookText } from '../BookText';

/** Recent's days (VT3): a heading per day that sticks while its words scroll, with the day, its count and the chapters read. */
export function DayList(props: {
  days: DayPart<WordGroup>[];
  /** The rows before this many are behind Show earlier: days wholly before it are left out, the day it falls in keeps its heading. */
  from: number;
  limit: number;
  rowProps: RowProps;
  dayLine: (day: string) => string;
  atOnce: (group: WordGroup, day: string | null) => boolean;
}): JSX.Element {
  const { days, from, limit, rowProps, dayLine, atOnce } = props;
  let skip = from;
  let left = limit - from;
  const now = Date.now();
  return (
    <>
      {days.map((part) => {
        if (left <= 0) return null;
        const skipped = Math.min(skip, part.items.length);
        skip -= skipped;
        if (skipped === part.items.length) return null;
        const items = part.items.slice(skipped, skipped + left);
        left -= items.length;
        const line = part.day === null ? '' : dayLine(part.day);
        return (
          <section key={part.day ?? 'earlier'} class="vt-day" aria-label={dayTitle(part, now)}>
            <h3 class="vt-day-head">
              {/* The app's words keep their own order in a right-to-left book's list (R23 youssef-13), the book's in them theirs. */}
              <span class="vt-day-name" dir="ltr">
                {dayTitle(part, now)}
              </span>
              {part.unmarked ? <span class="vt-day-count">{formatCount(part.items.length)}</span> : <DayCount count={countByHow(part.items, (group) => atOnce(group, part.day))} />}
              {line && (
                <span class="vt-day-line" dir="ltr">
                  {withBookText(line)}
                </span>
              )}
            </h3>
            <WordList groups={items} {...rowProps} />
          </section>
        );
      })}
    </>
  );
}

/**
 * A day's count (R21 B, graham-21): the words marked one by one, then those marked all at once, in words: "6 words, plus
 * 74 marked all at once", or "74 marked all at once" alone (B-025: readers could not read the stack icon of "6 ≡ 74"). The phrase is
 * History's own. A day with only words marked one by one shows the number alone.
 */
function DayCount({ count }: { count: { oneByOne: number; atOnce: number } }): JSX.Element {
  const { oneByOne, atOnce } = count;
  if (atOnce === 0) return <span class="vt-day-count">{formatCount(oneByOne)}</span>;
  return (
    <span class="vt-day-count">
      {oneByOne > 0 && <>{formatCount(oneByOne)} {oneByOne === 1 ? 'word' : 'words'}, plus </>}
      {formatCount(atOnce)} marked all at once
    </span>
  );
}

/** "Today", "Yesterday", "Thursday 3 December", "Earlier" for saved words with no date, "Not marked yet" for the rest. */
function dayTitle(part: DayPart<unknown>, now: number): string {
  if (part.unmarked) return 'Not marked yet';
  if (part.day === null || part.at === null) return 'Earlier';
  if (part.day === dayOf(now)) return 'Today';
  if (part.day === dayOf(now - 24 * 60 * 60 * 1000)) return 'Yesterday';
  return dayName(part.at, now);
}
