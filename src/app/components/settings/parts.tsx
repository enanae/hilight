/** Pieces every page of the settings book uses: a section with a book-face heading, and an on/off row. */
import type { ComponentChildren, JSX } from 'preact';
import { useId } from 'preact/hooks';

/** A part of a page under a heading in the book face (18 px), as the mockups' "Word by word" or "Goes out". */
export function BookSection({ title, children, class: className }: { title: string; children: ComponentChildren; class?: string }): JSX.Element {
  const id = useId();
  return (
    <section class={className ? `book-section ${className}` : 'book-section'} aria-labelledby={id}>
      <h3 id={id} class="book-section-title">
        {title}
      </h3>
      {children}
    </section>
  );
}

/** One on/off setting: its name (16 px) with a short muted line under it, and a switch on the right. */
export function BookSwitch(props: { label: string; hint?: ComponentChildren; checked: boolean; onChange(on: boolean): void }): JSX.Element {
  const id = useId();
  const { label, hint, checked, onChange } = props;
  return (
    <div class="book-switch">
      <span class="book-switch-text">
        <label class="book-switch-label" for={id}>
          {label}
        </label>
        {hint && (
          <span id={`${id}-hint`} class="book-switch-hint">
            {hint}
          </span>
        )}
      </span>
      <input
        id={id}
        type="checkbox"
        role="switch"
        class="switch"
        checked={checked}
        aria-describedby={hint ? `${id}-hint` : undefined}
        onChange={(event) => onChange(event.currentTarget.checked)}
        // Enter flips it too, as Space does: a switch reads as a button (story RT7).
        onKeyDown={(event) => {
          if (event.key !== 'Enter' || event.repeat) return;
          event.preventDefault();
          event.currentTarget.click();
        }}
      />
    </div>
  );
}

/**
 * A small action beside a row or under a section: drawn as a button (the
 * app's secondary button, or its danger button for an action that can't be
 * taken back), never as underlined text, so that it reads as something to press.
 */
export function SmallAction(props: { onClick(): void; children: ComponentChildren; label?: string; disabled?: boolean; danger?: boolean }): JSX.Element {
  return (
    <button type="button" class={'btn btn-small settings-action ' + (props.danger ? 'btn-danger' : 'btn-secondary')} aria-label={props.label} disabled={props.disabled} onClick={props.onClick}>
      {props.children}
    </button>
  );
}
