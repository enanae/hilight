/**
 * The Diary's All books view opens with "Over time" (story PG5): for each month with enough reading, how many words the
 * reader read for each word they looked up, as a bar and a number, with the books read that month named under it,
 * then one sentence comparing the first month with the latest. Shown once two months have enough; nothing until then.
 * Longer bars are more words read per look-up; the bar is grey, never green, red or blue.
 */
import type { JSX } from 'preact';
import { monthCounts, monthName, monthOf, rateSaid, type MonthCount } from '../../../diary/look-ups';
import type { Sitting } from '../../../diary/sittings';
import { formatCount } from '../../format';

export function OverTime({ sittings, language }: { sittings: readonly Sitting[]; language: string }): JSX.Element | null {
  const months = monthCounts(sittings, language);
  if (months.length < 2) return null;
  const perLookUp = months.map((m) => rateSaid(m));
  const longest = Math.max(...perLookUp.map((r) => (r && 'every' in r ? r.every : 0)), 1);
  const thisYear = new Date().getFullYear();
  return (
    <section class="diary-over-time" aria-labelledby="diary-over-time-title">
      <h3 id="diary-over-time-title" class="diary-day-head">
        Over time
      </h3>
      <p class="diary-over-time-lede">How many words you read for each word you looked up, by month</p>
      <ul class="diary-months">
        {months.map((month, i) => {
          const said = perLookUp[i]!;
          const every = said && 'every' in said ? said.every : null;
          return (
            <li key={month.month} class="diary-month">
              <span class="diary-month-name">{shortMonth(month.month, thisYear)}</span>
              <span class="diary-month-bar" aria-hidden="true">
                <i style={{ width: `${((every ?? longest) / longest) * 100}%` }} />
              </span>
              <span class="diary-month-value">{every === null ? 'none' : formatCount(every)}</span>
              <span class="diary-month-books">{month.books.join(', ')}</span>
            </li>
          );
        })}
      </ul>
      <p class="diary-over-time-sum">{compared(months[0]!, months.at(-1)!)}</p>
      <p class="diary-ornament" aria-hidden="true">
        ❦
      </p>
    </section>
  );
}

/** "Sep", or "Sep 2025" for a month of another year: three letters, as the mockup has them (en-GB would say "Sept"). */
function shortMonth(month: string, thisYear: number): string {
  const [year, number] = month.split('-').map(Number);
  const name = new Date(year!, number! - 1, 1).toLocaleDateString('en-GB', { month: 'long' }).slice(0, 3);
  return year === thisYear ? name : `${name} ${year}`;
}

/** "In September you looked up 1 word in every 25 you read. This month, you looked up 1 word in every 90." */
export function compared(first: MonthCount, last: MonthCount, now = Date.now()): string {
  const firstSaid = rateSaid(first);
  const lastSaid = rateSaid(last);
  const opening = `In ${monthName(first.month)}`;
  const firstText =
    firstSaid && 'every' in firstSaid
      ? `${opening} you looked up 1 word in every ${formatCount(firstSaid.every)} you read.`
      : `${opening} you read ${formatCount(first.read)} words without looking any up.`;
  const when = last.month === monthOf(now) ? 'This month' : `In ${monthName(last.month)}`;
  const lastText = lastSaid && 'every' in lastSaid ? `${when}, you looked up 1 word in every ${formatCount(lastSaid.every)}.` : `${when}, you read ${formatCount(last.read)} words without looking any up.`;
  return `${firstText} ${lastText}`;
}
