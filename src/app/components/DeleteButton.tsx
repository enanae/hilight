/**
 * The end of a question before something is deleted: the red button, how long it waits, and the sentence that says it is
 * for good. The way out comes first and the red button last (style guide part 7).
 */
import type { ComponentChildren, JSX } from 'preact';
import { useEffect, useRef, useState } from 'preact/hooks';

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

/** Said in the question when no Undo follows. */
export function CannotUndo(): JSX.Element {
  return <b>You cannot undo this.</b>;
}

/** The red button at the end of a question about deleting or resetting. */
export function DeleteButton({ children, disabled, small, onClick }: { children: ComponentChildren; disabled?: boolean; small?: boolean; onClick(event: MouseEvent): void }): JSX.Element {
  const { press, waiting } = useDeliberatePress(true, onClick);
  return (
    <button type="button" class={small ? 'btn btn-danger btn-small' : 'btn btn-danger'} disabled={disabled} aria-disabled={waiting || undefined} onClick={press}>
      {children}
    </button>
  );
}
