/** How long a finger is held still before it is a long press (gestures.ts). Its own module, so that the start page can use it without the reader. */
export const LONG_PRESS_MS = 500;
/** How far a press may move between down and up and still be a tap or click that closes a panel or a place, in px. */
export const TAP_SLOP = 10;

/** A press that becomes a long press when it lasts. */
export interface Hold {
  /** The press is something else (a slide), or is over. */
  cancel(): void;
  /**
   * The button or finger has lifted. A page that was busy when it came down started counting late, and the lift arrives
   * before the count ends (25 Dec 2026, on a browser slowed four times: 4 of 13 holds of 550 ms changed the word's
   * level instead of showing its definition). Each event says when it really happened, and that decides.
   */
  lifted(up: Event): void;
}

/** Calls `onHeld` once when the press that began with `down` has lasted LONG_PRESS_MS. */
export function startHold(down: Event, onHeld: () => void): Hold {
  let waiting = true;
  const held = () => {
    if (!waiting) return;
    waiting = false;
    clearTimeout(timer);
    onHeld();
  };
  const timer = setTimeout(held, LONG_PRESS_MS);
  return {
    cancel: () => {
      waiting = false;
      clearTimeout(timer);
    },
    lifted: (up) => {
      if (up.timeStamp - down.timeStamp >= LONG_PRESS_MS) held();
    },
  };
}
