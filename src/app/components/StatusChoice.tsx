import { displayLevel, type LevelDef } from '../../levels/config';
import type { Level } from '../../types';
import { levels } from '../state';
import { LevelMark } from './LevelMark';

/** A level as an option of the control: its definition and the digit that grades with it in review (1 for the first). */
export interface StatusOption {
  level: LevelDef;
  key: string;
}

/**
 * The reader's levels, in order, as one segmented control (.segmented), the
 * current status boxed (.status-choice > .current); each option's name wears
 * the mark its words get in the book. Review's grades and the definition
 * popup's status. `current` is a stored id (one the configuration does not
 * have boxes the level it is shown as). `label`: the group's accessible name,
 * when the control is a group of its own; `title`: a button's tooltip. With
 * more than three levels the options wrap on a narrow screen (style.css).
 */
export function StatusChoice(props: {
  current: number | null;
  onChoose(level: Level): void;
  class: string;
  buttonClass?: string;
  label?: string;
  title?(option: StatusOption): string;
}) {
  const { onChoose, buttonClass, label, title } = props;
  const config = levels.value;
  const current = props.current === null ? null : displayLevel(config, props.current);
  const many = config.length > 3 ? ' status-choice-many' : '';
  return (
    <div class={`segmented status-choice${many} ${props.class}`} role={label ? 'group' : undefined} aria-label={label}>
      {config.map((level, i) => (
        <button
          key={level.id}
          type="button"
          class={[buttonClass, level.id === current ? 'current' : ''].filter(Boolean).join(' ') || undefined}
          aria-current={level.id === current ? 'true' : undefined}
          title={title?.({ level, key: String(i + 1) })}
          onClick={() => onChoose(level.id)}
        >
          <LevelMark level={level.id}>{level.name}</LevelMark>
        </button>
      ))}
    </div>
  );
}
