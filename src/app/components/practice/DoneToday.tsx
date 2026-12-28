/**
 * "Done for today" beside today's page of a calendar with a tick on it, and the first words of tomorrow under it: at the
 * end of Practice, and when Practice is opened again that day (practice-today.ts says when, and which words). All ten
 * simulated readers who saw the tick said that they were finished (27 Dec 2026), but none could tell whether words were
 * left; with tomorrow's words under it, that was plain (28 Dec 2026).
 */
import type { JSX } from 'preact';
import { DONE_FOR_TODAY } from '../../practice-today';
import { RowWords } from './RowWords';

/** Tomorrow's words shown: as many as stand on one line on a phone. */
const SHOWN = 4;

export function DoneToday({ lang, tomorrow }: { lang: string; tomorrow: readonly string[] }): JSX.Element {
  return (
    <div>
      <div class="practice-done">
        <span class="practice-calendar" aria-hidden="true">
          <span class="practice-calendar-head">Today</span>
          <svg class="practice-calendar-tick" viewBox="0 0 44 36">
            <path d="M5 19l12 12L39 5" />
          </svg>
        </span>
        <h3 class="practice-end-title">{DONE_FOR_TODAY}</h3>
      </div>
      {tomorrow.length > 0 && (
        <p class="practice-tomorrow">
          <span>Tomorrow</span>
          <RowWords lang={lang} items={tomorrow} most={SHOWN} heard />
        </p>
      )}
    </div>
  );
}
