/**
 * The level row at the foot of Vocabulary's list (story VT2): pick one level and the list shows only its words; a
 * second tap on it shows all of them again. All comes first and is narrower; then each level in the reader's order,
 * its name over a dot in its colour and the number of words it lists now (the search applied). Under a caption that
 * says what the row does. In Most frequent, Known is greyed out with "left out" in place of its count, and All says
 * "but Known".
 */
import type { JSX } from 'preact';
import { useId } from 'preact/hooks';
import { displayLevel, levelOf, type LevelConfig } from '../../../levels/config';
import { KNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { levelName } from '../LevelMark';

interface Props {
  config: LevelConfig;
  /** What the list holds: "words" or "phrases". */
  what: 'words' | 'phrases';
  counts: ReadonlyMap<Level, number>;
  filter: Level | 'all';
  onFilter: (filter: Level | 'all') => void;
  /** Known words are left out of the list (Most frequent). */
  knownLeftOut?: boolean;
}

export function LevelFilter({ config, what, counts, filter, onFilter, knownLeftOut = false }: Props): JSX.Element {
  const caption = useId();
  return (
    <div class="vt-levels">
      <p id={caption} class="vt-caption">
        Show {what} at level
      </p>
      <div class="joined-row icon-cells vt-level-row" role="group" aria-labelledby={caption}>
        <button type="button" class="vt-level-all" aria-pressed={filter === 'all'} onClick={() => onFilter('all')}>
          <span class="vt-level-name">All</span>
          {knownLeftOut && <span class="vt-level-count">but Known</span>}
        </button>
        {config.map((level) => {
          const off = knownLeftOut && level.id === KNOWN;
          const name = levelName(config, levelOf(config, level.id).id);
          const count = counts.get(displayLevel(config, level.id)) ?? 0;
          return (
            <button
              key={level.id}
              type="button"
              aria-pressed={filter === level.id}
              disabled={off}
              aria-label={off ? `${name}, left out here` : `${name}, ${formatCount(count)}`}
              onClick={() => onFilter(filter === level.id ? 'all' : level.id)}
            >
              <span class="vt-level-name">{name}</span>
              <span class="vt-level-count" aria-hidden="true">
                <i class="vb-band-dot" data-level={level.id} />
                {off ? 'left out' : formatCount(count)}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
