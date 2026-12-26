/** Which gesture a press on a word makes, told from how long it lasts and how far it moves (gestures.ts lists them all). */
import { LONG_PRESS_MS } from './long-press';

/** 'ring': a tap marks the word; 'hold-menu': a tap gives the definition (see the top of gestures.ts). */
export const GESTURE_SCHEMES = ['ring', 'hold-menu'] as const;
export type GestureScheme = (typeof GESTURE_SCHEMES)[number];

const MOVE_TOLERANCE_PX = 10;
/** How far a finger held still for LONG_PRESS_MS must then slide to open the ring of levels. */
export const RING_SLIDE_PX = 12;

/** What a press that has moved is: still too short to tell, a selecting drag, or not ours (a finger scrolling). */
export type DragKind = 'undecided' | 'select' | 'scroll';

/**
 * Decide a moving press from how far it has moved (dx, dy) since it came
 * down. Under MOVE_TOLERANCE_PX it is undecided (a tap or a hold). A mouse
 * selects in any direction: it does not scroll by dragging. A finger or pen
 * selects only when it moves mostly along the line (sideways in horizontal
 * text, up or down in vertical text); a move mostly across the line is
 * scrolling, which the browser does (touch-action in book-words.css lets it
 * scroll only across the lines).
 */
export function classifyDrag(dx: number, dy: number, { vertical, pointer }: { vertical: boolean; pointer: string }): DragKind {
  if (Math.hypot(dx, dy) <= MOVE_TOLERANCE_PX) return 'undecided';
  if (pointer === 'mouse') return 'select';
  const along = Math.abs(vertical ? dy : dx);
  const across = Math.abs(vertical ? dx : dy);
  return along > across ? 'select' : 'scroll';
}
/** Whether a finger held for LONG_PRESS_MS has slid far enough from where it came down to open the ring. */
export function slidAfterHold(dx: number, dy: number): boolean {
  return Math.hypot(dx, dy) > RING_SLIDE_PX;
}

/**
 * How steeply a held finger in the 'hold-menu' scheme must rise from the line
 * for its slide to go into the menu (tan 20°): the outer sectors of its half
 * ring lie 40° above the line, and a finger following a line drifts less.
 */
const MENU_RISE = Math.tan((20 * Math.PI) / 180);

/**
 * What a held finger that slid starts: the ring, or a selection of words. In
 * 'hold-menu' the ring only for a slide rising more than 20° from the line,
 * towards the line before (in vertical text: to the right, towards the column
 * before); in 'ring' always the ring.
 */
export function heldSlideKind(dx: number, dy: number, { scheme, vertical }: { scheme: GestureScheme; vertical: boolean }): 'ring' | 'select' {
  const before = vertical ? dx : -dy;
  const along = Math.abs(vertical ? dy : dx);
  if (scheme === 'hold-menu') return before > along * MENU_RISE ? 'ring' : 'select';
  return 'ring';
}

/** What a press on a word is: see classifyGesture. 'held': a finger still down after the hold time, not yet moved. */
export type Gesture = 'undecided' | 'tap' | 'define' | 'held' | 'ring' | 'select' | 'scroll';

/**
 * The gesture a press makes, from its samples (time in ms and position, the
 * first where it came down) and whether it has lifted at the last one. The
 * table of gestures in one place; the listener below follows it event by event:
 *
 * - moves more than 10 px before 500 ms: a drag (classifyDrag: select or scroll);
 * - a mouse or pen still down at 500 ms: define, at once;
 * - a finger still down at 500 ms is held; then sliding more than 12 px from
 *   where it came down opens the ring, and lifting before that defines;
 * - lifted before 500 ms without moving 10 px: a tap.
 *
 * In the 'hold-menu' scheme a held finger's slide is a ring or a selection by
 * its direction (heldSlideKind; it shows the ring while the finger is held,
 * but what the finger does is the same).
 */
export function classifyGesture(
  samples: readonly { t: number; x: number; y: number }[],
  { lifted, pointer, vertical = false, scheme = 'ring' }: { lifted: boolean; pointer: string; vertical?: boolean; scheme?: GestureScheme },
): Gesture {
  const [down, ...rest] = samples;
  if (!down) return 'undecided';
  const touch = pointer === 'touch';
  let held = false;
  for (const { t, x, y } of rest) {
    const dx = x - down.x;
    const dy = y - down.y;
    if (!held && t - down.t >= LONG_PRESS_MS) {
      if (!touch) return 'define';
      held = true;
    }
    if (held) {
      if (slidAfterHold(dx, dy)) return heldSlideKind(dx, dy, { scheme, vertical });
    } else {
      const kind = classifyDrag(dx, dy, { vertical, pointer });
      if (kind !== 'undecided') return kind;
    }
  }
  const last = samples.at(-1)!;
  if (!held && last.t - down.t >= LONG_PRESS_MS) {
    if (!touch) return 'define';
    held = true;
  }
  if (lifted) return held ? 'define' : 'tap';
  return held ? 'held' : 'undecided';
}
