import type { JSX } from 'preact';

/**
 * A row's level: its dictionary form's. A form the panel grouped under a dictionary form the saved levels do not
 * follow (yet) has a level of its own: the row then takes the first form's with a level.
 */

/** "All | No translation (N)" above the phrase list (PD6): two joined buttons, N the phrases with none. */
export function MissingFilter({ count, on, onPick }: { count: number; on: boolean; onPick(on: boolean): void }): JSX.Element {
  return (
    <div class="joined-row vb-missing-filter" role="group" aria-label="Show phrases">
      <button type="button" aria-pressed={!on} onClick={() => on && onPick(false)}>
        <span class="cell-label">All</span>
      </button>
      <button type="button" aria-pressed={on} onClick={() => !on && onPick(true)}>
        <span class="cell-label">No definition ({count})</span>
      </button>
    </div>
  );
}
