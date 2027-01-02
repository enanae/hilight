/**
 * The level row at the foot of Vocabulary's list (story VT2, shared parts SP2): pick one level and the list shows only
 * its words; a second tap on it shows all of them again. All comes first and is narrower; then each level in the
 * reader's order as the level row draws it, an "Aa" in its mark: one thing per cell, no caption, no counts (the
 * count is in the search field). Holding or pointing at a sample shows its name. In Most frequent, Known is greyed
 * out.
 */
import type { ComponentChildren, JSX } from 'preact';
import { displayLevel, levelOf, type LevelConfig } from '../../../levels/config';
import { KNOWN, type Level } from '../../../types';
import { formatCount } from '../../format';
import { LevelMark, levelName } from '../LevelMark';

interface Props {
  config: LevelConfig;
  /** What the list holds: "words" or "phrases". */
  what: 'words' | 'phrases';
  counts: ReadonlyMap<Level, number>;
  /** A book is open and the counts are its words: said so, as the level totals are the language's (B-010). */
  inBook?: boolean;
  filter: Level | 'all';
  onFilter: (filter: Level | 'all') => void;
  /** Known words are left out of the list (Most frequent). */
  knownLeftOut?: boolean;
  /** The ignored words, behind a dotted "Aa" after the levels; not given where none is ignored. */
  ignored?: { count: number; shown: boolean; onShow(): void } | undefined;
  /** The Lists button (TP3), beside the row, 8 px from it: one of the reader's lists as a filter. */
  lists?: ComponentChildren;
}

export function LevelFilter({ config, what, counts, inBook = false, filter, onFilter, knownLeftOut = false, ignored, lists }: Props): JSX.Element {
  return (
    <div class={lists ? 'vt-levels vt-levels-with-lists' : 'vt-levels'}>
      <div class="joined-row icon-cells vt-level-row" role="group" aria-label={`Show ${what} at level`}>
        <button type="button" class="vt-level-all" aria-pressed={filter === 'all' && !ignored?.shown} aria-label={knownLeftOut ? 'All but Known' : 'All'} onClick={() => onFilter('all')}>
          All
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
              // Held or pointed at, a sample says its level's name.
              title={name}
              aria-label={off ? `${name}, left out here` : `${name}, ${formatCount(count)}${inBook ? ' in this book' : ''}`}
              onClick={() => onFilter(filter === level.id ? 'all' : level.id)}
            >
              <LevelMark level={level.id} class="vt-level-sample">
                Aa
              </LevelMark>
            </button>
          );
        })}
        {ignored && (
          <button type="button" aria-pressed={ignored.shown} title="Ignored" aria-label={`Ignored, ${formatCount(ignored.count)}`} onClick={() => (ignored.shown ? onFilter('all') : ignored.onShow())}>
            <span class="vt-level-sample ignored-look">Aa</span>
          </button>
        )}
      </div>
      {lists}
    </div>
  );
}
