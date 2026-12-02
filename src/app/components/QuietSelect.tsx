/**
 * A choice drawn as quiet text with a caret right after it, which opens the
 * device's own list of choices. The browser sizes a select to its longest
 * option, which leaves the caret far from a short choice; here the text shown
 * is the chosen option's own, and the select lies invisibly over it, so the
 * device's list, the keyboard and screen readers work as with any select.
 */
import type { JSX } from 'preact';

export interface QuietOption<T extends string> {
  value: T;
  label: string;
}

interface Props<T extends string> {
  /** The select's class, by which the rest of the app finds it. */
  class: string;
  label: string;
  value: T;
  options: readonly QuietOption<T>[];
  /** The text shown in place of the chosen option's label ("16 words in this book"); the list keeps the labels. */
  shown?: string;
  onChange(value: T): void;
}

export function QuietSelect<T extends string>({ class: selectClass, label, value, options, shown: text, onChange }: Props<T>): JSX.Element {
  const shown = text ?? options.find((option) => option.value === value)?.label ?? '';
  return (
    <span class="quiet-select">
      <span class="quiet-select-text" aria-hidden="true">
        {shown}
      </span>
      <select class={selectClass} aria-label={label} value={value} onChange={(e) => onChange(e.currentTarget.value as T)}>
        {options.map((option) => (
          <option key={option.value} value={option.value}>
            {option.label}
          </option>
        ))}
      </select>
    </span>
  );
}
