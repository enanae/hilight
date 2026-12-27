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

/** The curve of a CSS cubic-bezier(x1, y1, x2, y2) as a function of time from 0 to 1; anything else is linear. */
export function easingCurve(css: string): (t: number) => number {
  const found = /cubic-bezier\(([^)]*)\)/.exec(css);
  const [x1, y1, x2, y2, ...rest] = (found?.[1] ?? '').split(',').map(Number);
  if (x1 === undefined || y1 === undefined || x2 === undefined || y2 === undefined || rest.length > 0 || ![x1, y1, x2, y2].every(Number.isFinite)) return (t) => t;
  const along = (a: number, b: number, u: number) => 3 * a * u * (1 - u) ** 2 + 3 * b * u * u * (1 - u) + u ** 3;
  return (t) => {
    if (t <= 0) return 0;
    if (t >= 1) return 1;
    // The point of the curve at time t, found by halving: x grows with u for any curve CSS allows.
    let low = 0;
    let high = 1;
    for (let i = 0; i < 24; i++) {
      const mid = (low + high) / 2;
      if (along(x1, x2, mid) < t) low = mid;
      else high = mid;
    }
    return along(y1, y2, (low + high) / 2);
  };
}

/**
 * Scroll `scroller` down by `delta` px (up when negative) over --dur-scroll on --ease-arrive, so that the reader sees
 * the text move and where it went (Ane, 10 Dec): it starts in the next frame and moves most at the start, so nothing
 * waits on it. With reduced motion it is at once. `done` runs once it has got there and its scroll events have been sent; the stop returned leaves it
 * where it has got to, without `done`.
 */
export function scrollBySmoothly(scroller: Element, delta: number, done: () => void = () => {}): () => void {
  if (typeof requestAnimationFrame !== 'function') {
    scroller.scrollBy({ top: delta, behavior: 'auto' });
    done();
    return () => {};
  }
  let frame = 0;
  // Done a frame after the last move, once the browser has sent the scroll events for it: whoever listens for the
  // reader's own scrolling can tell these apart until then.
  const finish = () => (frame = requestAnimationFrame(() => done()));
  if (reducedMotion()) {
    scroller.scrollBy({ top: delta, behavior: 'auto' });
    finish();
    return () => cancelAnimationFrame(frame);
  }
  const duration = motionMs('--dur-scroll');
  const ease = easingCurve(motionEase('--ease-arrive'));
  const from = scroller.scrollTop;
  let start: number | null = null;
  const step = (now: number) => {
    start ??= now;
    const share = duration > 0 ? Math.min(1, (now - start) / duration) : 1;
    scroller.scrollTop = from + delta * ease(share);
    if (share < 1) frame = requestAnimationFrame(step);
    else finish();
  };
  frame = requestAnimationFrame(step);
  return () => cancelAnimationFrame(frame);
}
