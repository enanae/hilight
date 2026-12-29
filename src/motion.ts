/**
 * The one motion rule (style guide 2.13), for the motion that code starts rather than CSS: the same lengths of time
 * and curves as the tokens in theme-tokens.css, read from there so that there is one place to change them.
 *
 * - A place comes in from where it lives and goes back out the same way: on a phone from the bottom, on a laptop
 *   from the right edge.
 * - A page turns from the side it comes from in reading order.
 * - What the reader asked for by touching the text (the word card) appears at once, where it is.
 * - With reduced motion nothing moves or fades: everything is at once.
 */

/** Whether the reader's system asks for reduced motion. */
export function reducedMotion(): boolean {
  return typeof window !== 'undefined' && window.matchMedia?.('(prefers-reduced-motion: reduce)').matches === true;
}

/** Whether `element` can be animated from code now: it can, and the reader has not asked for reduced motion. */
export function canAnimate(element: Element): boolean {
  return typeof (element as HTMLElement).animate === 'function' && !reducedMotion();
}

type Duration = '--dur-fast' | '--dur-panel' | '--dur-leave' | '--dur-turn' | '--dur-notice' | '--dur-knock' | '--dur-scroll';
type Easing = '--ease-arrive' | '--ease-leave';

const FALLBACK_MS: Record<Duration, number> = { '--dur-fast': 150, '--dur-panel': 250, '--dur-leave': 200, '--dur-turn': 200, '--dur-notice': 800, '--dur-knock': 200, '--dur-scroll': 450 };
const FALLBACK_EASE: Record<Easing, string> = { '--ease-arrive': 'cubic-bezier(0.2, 0, 0, 1)', '--ease-leave': 'cubic-bezier(0.4, 0, 1, 1)' };

function token(name: string): string {
  if (typeof document === 'undefined' || typeof getComputedStyle !== 'function') return '';
  return getComputedStyle(document.documentElement).getPropertyValue(name).trim();
}

/** Any motion token as the stylesheet sets it (a length such as --turn-shift), or `fallback`. */
export function motionToken(name: string, fallback: string): string {
  return token(name) || fallback;
}

/** A duration token in ms ("0.25s" or "250ms" in the stylesheet). */
export function motionMs(name: Duration): number {
  const value = token(name);
  const number = parseFloat(value);
  if (!Number.isFinite(number)) return FALLBACK_MS[name];
  return value.endsWith('ms') ? number : number * 1000;
}

/** An easing token, as a timing function for element.animate. */
export function motionEase(name: Easing): string {
  return token(name) || FALLBACK_EASE[name];
}

/**
 * The share of the way covered at `seconds`, for a critically damped spring that starts at `speed` (shares of the
 * way per second) and settles at `omega` (1/s). A spring that would carry past the end stops there instead: nothing overshoots.
 */
export function springShare(seconds: number, speed: number, omega: number): number {
  const share = 1 - (1 + (omega - speed) * seconds) * Math.exp(-omega * seconds);
  return Math.min(1, share);
}
