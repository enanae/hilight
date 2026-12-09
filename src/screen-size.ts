/**
 * Where a phone's screen ends and a computer's begins, in one place for the code (the CSS uses the same two lines:
 * max-width 600px for a phone, min-width 600.02px for wider; max-height 500px for a phone on its side, min-height
 * 500.02px for taller). Before, the code had 600, 601 and 599 in a dozen files: at exactly 600 px Contents stayed open
 * after a jump while it was drawn as a phone page, and the Text sheet was a computer's card while places opened as a
 * phone's pages. Imports nothing, so any module may use it.
 */

/** A phone is at most this wide, held either way. */
export const PHONE_MAX_WIDTH = 600;

/** Wider than a phone: Contents and Vocabulary sit beside the page. */
export const WIDER_THAN_PHONE = '(min-width: 600.02px)';

/** A phone's width, held upright or on its side. */
export const PHONE_WIDTH = '(max-width: 600px)';

/** A computer's screen: wider than a phone and taller than a phone on its side. Places open as columns or cards. */
export const COMPUTER_SCREEN = '(min-width: 600.02px) and (min-height: 500.02px)';

/** A phone held upright: phone width, taller than a phone on its side. */
export const PHONE_UPRIGHT = '(max-width: 600px) and (min-height: 500.02px)';

/** Whether a query matches now (false where there is no window, as in tests without one). */
export function screenMatches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}
