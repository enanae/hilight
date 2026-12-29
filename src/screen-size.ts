/**
 * Where a phone's screen ends and a computer's begins, in one place for the code (the CSS uses the same two lines:
 * max-width 600px for a phone, min-width 600.02px for wider; max-height 500px for a phone on its side, min-height
 * 500.02px for taller). Before, the code had 600, 601 and 599 in a dozen files: at exactly 600 px Contents stayed open
 * after a jump while it was drawn as a phone page, and the Text sheet was a computer's card while places opened as a
 * phone's pages. Imports nothing, so any module may use it.
 */

/**
 * A phone's width, the width every panel's layout is designed and checked at (375 CSS px, the e2e phone). On a computer
 * the word card and every place's column are at least this wide, so that nothing laid out for the phone is cut or broken
 * onto two lines there (Ane, 14 Dec: on her Mac the 360 px card cut "aparecer to appea…", and the 340 px column broke
 * "Most frequent" in two). The CSS has the same width as --phone-width (theme-tokens.css).
 */
export const PHONE_LAYOUT_WIDTH = 375;

/** A phone is at most this wide, held either way. */
export const PHONE_MAX_WIDTH = 600;

/** Wider than a phone: Contents and Vocabulary sit beside the page. */
export const WIDER_THAN_PHONE = '(min-width: 600.02px)';

/** A phone's width, held upright or on its side. */
export const PHONE_WIDTH = '(max-width: 600px)';

/** A computer's screen: wider than a phone and taller than a phone on its side. Places open as columns or cards. */
export const COMPUTER_SCREEN = '(min-width: 600.02px) and (min-height: 500.02px)';

/** A phone's screen, held either way, where a place covers the whole of it: all that is not a computer's. */
export const PHONE_SCREEN = '(max-width: 600px), (max-height: 500px)';

/** A phone held upright: phone width, taller than a phone on its side. */
export const PHONE_UPRIGHT = '(max-width: 600px) and (min-height: 500.02px)';

/** A window too short for the round ring of the Family page, whose lowest circles would be out of sight (FamilyRing.tsx). */
export const SHORT_WINDOW = '(max-height: 780px)';

/** Whether a query matches now (false where there is no window, as in tests without one). */
export function screenMatches(query: string): boolean {
  return typeof window !== 'undefined' && typeof window.matchMedia === 'function' && window.matchMedia(query).matches;
}
