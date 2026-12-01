import { displayLevel, type LevelDef } from '../../levels/config';
import { pressedLevel, rowLevels } from '../../levels/unknown-choice';
import type { Level } from '../../types';
import { levels } from '../state';
import { chooseInRow, unknownChoice } from '../unknown-choice';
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
 *
 * Whether Unknown is an option, or the pressed level is tapped again to clear
 * it, follows the reader's choice (unknown-choice.ts); `onChoose` is told
 * when a tap cleared the level.
 */
export function StatusChoice(props: {
  current: number | null;
  onChoose(level: Level, cleared: boolean): void;
  class: string;
  buttonClass?: string;
  label?: string;
  title?(option: StatusOption): string;
  keys?: boolean;
}) {
  const { onChoose, buttonClass, label, title, keys } = props;
  const choice = unknownChoice.value;
  const options = rowLevels(levels.value, choice);
  const shown = props.current === null ? null : displayLevel(levels.value, props.current);
  const pressed = pressedLevel(shown, choice);
  const choose = (place: number) => {
    const chosen = chooseInRow(props.current, place);
    if (chosen) onChoose(chosen.level, chosen.cleared);
  };
  return (
    <div class={`status-choice status-choice-${options.length} ${props.class}`} role={label ? 'group' : undefined} aria-label={label}>
      {options.map((level, i) => (
        <button
          key={level.id}
          type="button"
          class={[buttonClass, level.id === pressed ? 'current' : ''].filter(Boolean).join(' ') || undefined}
          aria-current={level.id === pressed ? 'true' : undefined}
          aria-keyshortcuts={keys ? String(i + 1) : undefined}
          title={title?.({ level, key: String(i + 1) })}
          onClick={() => choose(i + 1)}
        >
          {keys && (
            <kbd class="key-chip status-key" aria-hidden="true">
              {i + 1}
            </kbd>
          )}
          <LevelMark level={level.id}>{level.name}</LevelMark>
        </button>
      ))}
    </div>
  );
}
