import { signal } from '@preact/signals';
import { useLayoutEffect, useRef } from 'preact/hooks';

/**
 * Rule for everything that comes up on its own, not in answer to a press (the What's new card, a message offering to
 * back up, and the like): it never comes up under a pointer or finger in use, and a press meant for something else never
 * presses it (style guide 2.7).
 *
 * - It comes up only once the reader's hands are at rest: no press, key or wheel for REST_MS, and no finger or button
 *   held down. Closing a word with Escape and going for the menu brought the What's new card up at once, over the
 *   bottom bar, and the click meant for the menu closed it unread (random walks, 21 Dec 2026).
 * - Once up, it stays up while it is wanted, whatever the reader does next.
 * - A press that began within GUARD_MS after it came up is not taken: a hand already on its way when the thing
 *   appeared meant something else.
 */
export const REST_MS = 1000;
export const GUARD_MS = 500;

/** The reader's hands are at rest: nothing pressed, keyed or wheeled for REST_MS, and nothing held down. */
export const handsAtRest = signal(true);

/** When the reader last pressed a pointer or a key (performance.now()). */
let lastPressAt = -Infinity;
let held = 0;
let restTimer: ReturnType<typeof setTimeout> | undefined;

function restLater(): void {
  clearTimeout(restTimer);
  if (held > 0) return;
  restTimer = setTimeout(() => (handsAtRest.value = true), REST_MS);
}

function busy(): void {
  handsAtRest.value = false;
  restLater();
}

if (typeof window !== 'undefined') {
  const options = { capture: true, passive: true } as const;
  window.addEventListener(
    'pointerdown',
    () => {
      lastPressAt = performance.now();
      held++;
      busy();
    },
    options,
  );
  const lifted = () => {
    held = Math.max(0, held - 1);
    restLater();
  };
  window.addEventListener('pointerup', lifted, options);
  window.addEventListener('pointercancel', lifted, options);
  // A window left with a button down never hears it lifted: nothing is held any more.
  window.addEventListener('blur', () => ((held = 0), restLater()), options);
  window.addEventListener(
    'keydown',
    () => {
      lastPressAt = performance.now();
      busy();
    },
    options,
  );
  window.addEventListener('wheel', busy, options);
}

/**
 * Whether the press under way began within GUARD_MS after `since`, when the thing came up: a hand already on its way,
 * meant for something else. A press cannot have begun before it came up, as it comes up only with the hands at rest;
 * and a click with no press before it (a screen reader's, say) is taken.
 */
export function pressMeantForSomethingElse(since: number): boolean {
  return lastPressAt >= since && lastPressAt < since + GUARD_MS;
}

/**
 * For a thing that comes up on its own: `shown` is whether it shows now (wanted, and the hands at rest when it first
 * came up; then for as long as it is wanted), and `guard` wraps its buttons' handlers so that a press meant for something
 * else is not taken.
 */
export function useUnasked(wanted: boolean): { shown: boolean; guard: <A extends unknown[]>(handler: (...args: A) => void) => (...args: A) => void } {
  const up = useRef(false);
  const since = useRef(0);
  const shown = wanted && (up.current || handsAtRest.value);
  useLayoutEffect(() => {
    if (shown && !up.current) since.current = performance.now();
    up.current = shown;
  }, [shown]);
  const guard =
    <A extends unknown[]>(handler: (...args: A) => void) =>
    (...args: A) => {
      if (!pressMeantForSomethingElse(since.current)) handler(...args);
    };
  return { shown, guard };
}

/** For tests: the hands' state as at a fresh start. */
export function resetHandsForTest(): void {
  clearTimeout(restTimer);
  held = 0;
  lastPressAt = -Infinity;
  handsAtRest.value = true;
}
