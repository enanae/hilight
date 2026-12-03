import { displayLevel, type LevelDef } from '../../levels/config';
import { shownLevels } from '../level-order';
import type { Level } from '../../types';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** A level as an option of the control: its definition and the digit that marks with it in the word-by-word mode (1 for the first). */
export interface StatusOption {
  level: LevelDef;
  key: string;
}

/**
 * The reader's levels, in order, as one grid of options with hairlines between
 * them (.status-choice, style.css): three in a row, four as two by two, five
 * as three and two, six as two rows of three, so that every option is whole
 * and no cell is empty. The current status has a darker fill and heavier text;
 * each option's name wears the mark its words get in the book: the definition
 * popup's status. `current` is a stored id (one the configuration does not
 * have shows as the level it is shown as). `label`: the group's accessible name,
 * when the control is a group of its own; `title`: a button's tooltip.
 * `keys`: each option carries its digit as a key chip (shown where a keyboard is used).
 */
export function StatusChoice(props: {
  current: number | null;
  onChoose(level: Level): void;
  class: string;
  buttonClass?: string;
  label?: string;
  title?(option: StatusOption): string;
  keys?: boolean;
  /** Each level's name as shown; its configured name when absent. */
  nameOf?(level: LevelDef): string;
}) {
  const { onChoose, buttonClass, label, title, keys, nameOf } = props;
  const config = shownLevels.value;
  const current = props.current === null ? null : displayLevel(levels.value, props.current);
  return (
    <div class={`status-choice status-choice-${config.length} ${props.class}`} role={label ? 'group' : undefined} aria-label={label}>
      {config.map((level, i) => (
        <button
          key={level.id}
          type="button"
          class={[buttonClass, level.id === current ? 'current' : ''].filter(Boolean).join(' ') || undefined}
          aria-current={level.id === current ? 'true' : undefined}
          aria-keyshortcuts={keys ? String(i + 1) : undefined}
          title={title?.({ level, key: String(i + 1) })}
          onClick={() => onChoose(level.id)}
        >
          {keys && (
            <kbd class="key-chip status-key" aria-hidden="true">
              {i + 1}
            </kbd>
          )}
          <LevelMark level={level.id}>{nameOf ? nameOf(level) : level.name}</LevelMark>
        </button>
      ))}
    </div>
  );
}
