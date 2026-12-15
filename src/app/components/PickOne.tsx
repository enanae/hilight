/**
 * A pick-one row: a joined row of cells with no gaps, one of them chosen (docs/style-guide.md, "Pick one: the
 * joined row"). Pressing a cell applies the choice in the background; the row never takes the reader anywhere.
 * Use it for every pick-one choice and for nothing else: not for tabs.
 *
 * A cell holds one thing: a picture or one short word (`label`). A taller cell in a column may add a line under its
 * name (`detail`). The look lives in joined-row.css.
 */
import type { ComponentChildren, JSX } from 'preact';

export interface PickOneOption<T> {
  value: T;
  /** The cell's name: one short word or a picture. */
  label: ComponentChildren;
  /** In a column only: a line under the name, saying what the choice does. */
  detail?: ComponentChildren;
  /** The cell's own class, for a look of its own. */
  class?: string;
  /** A class for the name's own look, beside cell-label. */
  labelClass?: string;
  /** Said and shown when the cell is held or hovered, for a cell that is a picture. */
  title?: string;
  /** Greyed out: picking it would change nothing now (a session size larger than the words waiting). */
  disabled?: boolean;
}

/**
 * What the row is called, for a screen reader: its own words, or the id of the heading that names it. Left out only
 * for a row inside a group that already has the name.
 */
export type PickOneName = { label: string; labelledBy?: undefined } | { labelledBy: string; label?: undefined } | { label?: undefined; labelledBy?: undefined };

export type PickOneProps<T> = PickOneName & {
  options: readonly PickOneOption<T>[];
  /** The chosen value; null when none is chosen yet. */
  value: T | null;
  onChange(value: T): void;
  /** Cells stacked, each as wide as the row (for choices with a detail line). */
  column?: boolean;
  /** The row's own class, for its place on the page. */
  class?: string;
  /** The language of the cells' words, when they are the book's. */
  lang?: string;
};

export function PickOne<T>(props: PickOneProps<T>): JSX.Element {
  const { options, value, onChange, column = false, lang } = props;
  const classes = ['joined-row', column && 'joined-column', props.class].filter(Boolean).join(' ');
  return (
    <div class={classes} role={props.label || props.labelledBy ? 'group' : undefined} aria-label={props.label} aria-labelledby={props.labelledBy} lang={lang}>
      {options.map((option) => {
        return (
          <button
            key={String(option.value)}
            type="button"
            class={option.class}
            title={option.title}
            aria-pressed={option.value === value}
            disabled={option.disabled}
            onClick={() => onChange(option.value)}
          >
            <span class={option.labelClass ? `${option.labelClass} cell-label` : 'cell-label'}>{option.label}</span>
            {option.detail}
          </button>
        );
      })}
    </div>
  );
}
