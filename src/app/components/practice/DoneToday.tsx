/**
 * "Done for today" beside today's page of a calendar with a tick on it: at the end of Practice, and smaller at the top
 * of Practice when it is opened again that day (practice-today.ts says when). All ten simulated readers who saw it said
 * that they were finished (27 Dec 2026); a number on the page was read as a date, and a moon as bedtime.
 */
import type { JSX } from 'preact';
import { DONE_FOR_TODAY } from '../../practice-today';

export function DoneToday({ small = false }: { small?: boolean }): JSX.Element {
  return (
    <div class={small ? 'practice-done practice-done-small' : 'practice-done'}>
      <span class="practice-calendar" aria-hidden="true">
        <span class="practice-calendar-head">Today</span>
        <svg class="practice-calendar-tick" viewBox="0 0 44 36">
          <path d="M5 19l12 12L39 5" />
        </svg>
      </span>
      <h3 class="practice-end-title">{DONE_FOR_TODAY}</h3>
    </div>
  );
}
