import type { Level } from '../../types';

/** Each status's label carries the mark its words get in the book (style.css, .word-mark-*): a line, a tint, nothing. */
export const STATUSES = [
  { level: 0, name: 'Unknown', key: '1', mark: 'word-mark-unknown' },
  { level: 1, name: 'Learning', key: '2', mark: 'word-mark-learning' },
  { level: 2, name: 'Known', key: '3', mark: '' },
] as const;

/**
 * Unknown, Learning, Known as one segmented control (.segmented), the
 * current status boxed (.status-choice > .current). Review's grades and the
 * definition popup's status. `label`: the group's accessible name, when the
 * control is a group of its own; `title`: a button's tooltip.
 */
export function StatusChoice(props: {
  current: number | null;
  onChoose(level: Level): void;
  class: string;
  buttonClass?: string;
  label?: string;
  title?(status: (typeof STATUSES)[number]): string;
}) {
  const { current, onChoose, buttonClass, label, title } = props;
  return (
    <div class={`segmented status-choice ${props.class}`} role={label ? 'group' : undefined} aria-label={label}>
      {STATUSES.map((s) => (
        <button
          key={s.level}
          type="button"
          class={[buttonClass, s.level === current ? 'current' : ''].filter(Boolean).join(' ') || undefined}
          aria-current={s.level === current ? 'true' : undefined}
          title={title?.(s)}
          onClick={() => onChoose(s.level)}
        >
          <span class={s.mark || undefined}>{s.name}</span>
        </button>
      ))}
    </div>
  );
}
