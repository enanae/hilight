/** Pieces every page of Settings uses: a section of rows on a card, a row that opens a page, a row with a choice, and a tick box row. */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useId, useRef, useState } from 'preact/hooks';
import { Icon, type IconName } from '../Icon';

/**
 * A part of a page under a heading in the book face (18 px), as the mockups' "Word by word" or "Goes out". Its rows
 * sit in one inset card under the heading, as everywhere in the ink look (R19 Q3).
 */
export function BookSection({ title, children, class: className }: { title: string; children: ComponentChildren; class?: string }): JSX.Element {
  const id = useId();
  return (
    <section class={className ? `book-section ${className}` : 'book-section'} aria-labelledby={id}>
      <h3 id={id} class="book-section-title">
        {title}
      </h3>
      <div class="book-section-card">{children}</div>
    </section>
  );
}

/**
 * A setting that is on or off: its name, at most one short line in ink under it (rule GT5), and the app's one tick box
 * (guidelines round GB1). `beside`: a small button after the name, as Sound's play button. `sample` draws what the setting does under the row, for a setting a picture shows better
 * than words.
 */
export function TickRow(props: { label: string; beside?: ComponentChildren; hint?: ComponentChildren; sample?: ComponentChildren; checked: boolean; onChange(on: boolean): void }): JSX.Element {
  const id = useId();
  const { label, beside, hint, sample, checked, onChange } = props;
  return (
    <div class="book-switch">
      <span class="book-switch-text">
        <span class="book-switch-name">
          <label class="book-switch-label" for={id}>
            {label}
          </label>
          {beside}
        </span>
        {hint && (
          <span id={`${id}-hint`} class="book-switch-hint">
            {hint}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        class="tick-box"
        checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.currentTarget.checked)}
        // Enter ticks it too, as Space does (story RT7).
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.repeat) return;
          event.preventDefault();
          event.currentTarget.click();
        }}
      />
      {sample && <div class="book-switch-sample">{sample}</div>}
    </div>
  );
}

/**
 * One pick-one setting (rule A1): its name (16 px) above a joined row of its cells; picking one changes the setting in
 * place, and the page stays where it is.
 */
export function BookChoice<T extends string>(props: { label: string; options: readonly { value: T; label: string }[]; value: T; onChange(value: T): void }): JSX.Element {
  const id = useId();
  const { label, options, value, onChange } = props;
  return (
    <div class="book-choice">
      <span id={id} class="book-switch-label">
        {label}
      </span>
      <div class="joined-row" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
            <span class="cell-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A small action beside a row or under a section: drawn as a button (the
 * app's secondary button, or its danger button for an action that can't be
 * taken back), never as underlined text, so that it reads as something to press.
 */
export function SmallAction(props: { onClick(event: MouseEvent): void; children: ComponentChildren; label?: string; disabled?: boolean; waiting?: boolean; danger?: boolean; class?: string }): JSX.Element {
  const kind = props.danger ? 'btn-danger' : 'btn-secondary';
  return (
    <button type="button" class={`btn btn-small settings-action ${kind}${props.class ? ` ${props.class}` : ''}`} aria-label={props.label} disabled={props.disabled} aria-disabled={props.waiting || undefined} onClick={props.onClick}>
      {props.children}
    </button>
  );
}

/**
 * A group of rows on one rounded card on the desk tone, under a short heading (style guide part 7, Rows and grouped
 * sections).
 */
export function CardSection({ title, children, class: className }: { title: string; children: ComponentChildren; class?: string }): JSX.Element {
  const id = useId();
  return (
    <section class={className ? `card-section ${className}` : 'card-section'} aria-labelledby={id}>
      <h3 id={id} class="card-section-title">
        {title}
      </h3>
      <div class="card-section-card">{children}</div>
    </section>
  );
}

/** A row that opens a page: its name on the left, what it is set to on the right, then ›. */
export function PageRow({ label, value, onClick }: { label: string; value: ComponentChildren; onClick(): void }): JSX.Element {
  return (
    <button type="button" class="settings-row settings-row-page" onClick={onClick}>
      <span class="settings-row-label">{label}</span>
      <span class="settings-row-value">{value}</span>
      <Icon name="chevron-right" class="row-go" />
    </button>
  );
}

/** A choice made in place: its name on the left, the joined row of its cells on the right, at a fixed height. */
export function ChoiceRow<T extends string>(props: {
  label: ComponentChildren;
  /** Under the label, what an option does: a small sample (design guidelines 7, 9) or a short line. The same whichever
   * is chosen, so the row keeps its height. */
  hint?: ComponentChildren;
  options: readonly { value: T; label: string }[];
  value: T;
  onChange(value: T): void;
}): JSX.Element {
  const id = useId();
  const { label, hint, options, value, onChange } = props;
  return (
    <div class="settings-row settings-row-choice">
      <span class={hint ? 'settings-row-label with-hint' : 'settings-row-label'}>
        <span id={id}>{label}</span>
        {hint && <span class="settings-row-hint choice-row-hint">{hint}</span>}
      </span>
      <div class="joined-row" role="group" aria-labelledby={id}>
        {options.map((option) => (
          <button key={option.value} type="button" aria-pressed={option.value === value} onClick={() => onChange(option.value)}>
            <span class="cell-label">{option.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

/**
 * A row with its name, a line under it that says what is there now, and what it takes or holds on the right. With
 * `onClick` it opens a page, and ends in ›.
 */
export function FactRow(props: { icon?: IconName; label: ComponentChildren; hint?: ComponentChildren; value?: ComponentChildren; onClick?(): void }): JSX.Element {
  const { icon, label, hint, value, onClick } = props;
  const row = (
    <>
      {icon && <Icon name={icon} size={24} class="fact-row-icon" />}
      <span class="fact-row-text">
        <span class="fact-row-label">{label}</span>
        {hint && <span class="settings-row-hint">{hint}</span>}
      </span>
      {value !== undefined && <span class="fact-row-value">{value}</span>}
      {onClick && <Icon name="chevron-right" class="row-go" />}
    </>
  );
  if (!onClick) return <div class="settings-row fact-row">{row}</div>;
  return (
    <button type="button" class="settings-row settings-row-page fact-row" onClick={onClick}>
      {row}
    </button>
  );
}

/** How long a button that deletes takes no press after it appears, or turns red, under a finger that may press twice. */
export const DELETE_WAITS_MS = 400;

/**
 * `act`, for a button that deletes: a press less than DELETE_WAITS_MS after `shown` became true does nothing. `waiting`
 * is true until then, so that the button can look as if it takes no press.
 */
export function useDeliberatePress(shown: boolean, act: (event: MouseEvent) => void): { press(event: MouseEvent): void; waiting: boolean } {
  const since = useRef<number | null>(null);
  if (!shown) since.current = null;
  else since.current ??= Date.now();
  const [waited, setWaited] = useState(false);
  useEffect(() => {
    if (!shown) return;
    const timer = setTimeout(() => setWaited(true), DELETE_WAITS_MS);
    return () => {
      clearTimeout(timer);
      setWaited(false);
    };
  }, [shown]);
  const press = (event: MouseEvent): void => {
    if (since.current !== null && Date.now() - since.current >= DELETE_WAITS_MS) act(event);
  };
  return { press, waiting: shown && !waited };
}

/** The red button at the end of a question about deleting or resetting. */
export function DeleteButton({ children, disabled, onClick }: { children: ComponentChildren; disabled?: boolean; onClick(event: MouseEvent): void }): JSX.Element {
  const { press, waiting } = useDeliberatePress(true, onClick);
  return (
    <button type="button" class="btn btn-danger" disabled={disabled} aria-disabled={waiting || undefined} onClick={press}>
      {children}
    </button>
  );
}

/** One fact in a question about deleting or resetting, with its picture: what stays, how to undo it. */
export function QuestionFact({ icon, children }: { icon: IconName; children: ComponentChildren }): JSX.Element {
  return (
    <p class="question-fact">
      <Icon name={icon} />
      <span>{children}</span>
    </p>
  );
}
