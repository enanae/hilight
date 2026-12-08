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

type Duration = '--dur-fast' | '--dur-panel' | '--dur-leave' | '--dur-turn';
type Easing = '--ease-arrive' | '--ease-leave';

const FALLBACK_MS: Record<Duration, number> = { '--dur-fast': 150, '--dur-panel': 250, '--dur-leave': 200, '--dur-turn': 200 };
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

/** Where something goes when it leaves: back down to the bottom of the screen, or out to the right edge. */
export type LeaveWay = 'down' | 'right';

/** The keyframes for leaving `way`. */
export function leavingFrames(way: LeaveWay): Keyframe[] {
  // Past a laptop card's 12 px margin and its shadow (laptop-layers.css), so that no edge of it shows at the end.
  const off = way === 'down' ? '0 100%' : 'calc(100% + 24px) 0';
  return [{ translate: '0 0' }, { translate: off }];
}

/**
 * Lets `element` be seen leaving `way` after the app has taken it away (a place that Preact removes on closing):
 * a copy of it, which nothing can press or read, stays where it was, scrolled as it was, and slides out, then goes.
 * Call it just before the element is removed. Nothing happens with reduced motion, or when the element is not shown.
 */
export function leaveAfterRemoval(element: HTMLElement, way: LeaveWay): void {
  if (!canAnimate(element) || !element.isConnected) return;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  // Already on its way (a finger swiped it down, swipe-close.ts) or still coming in: it is not copied back into place.
  if (element.getAnimations?.().some((animation) => animation.playState !== 'idle')) return;
  const parent = element.parentNode;
  if (!parent) return;
  const copy = element.cloneNode(true) as HTMLElement;
  copy.removeAttribute('id');
  copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  copy.classList.add('leaving');
  // Not in the browser's top layer as the open dialog was: drawn above the page by z-index instead.
  if (copy instanceof HTMLDialogElement) copy.setAttribute('open', '');
  parent.insertBefore(copy, element.nextSibling);
  keepScroll(element, copy);
  const out = copy.animate(leavingFrames(way), { duration: motionMs('--dur-leave'), easing: motionEase('--ease-leave'), fill: 'forwards' });
  const remove = () => copy.remove();
  out.onfinish = remove;
  out.oncancel = remove;
}

/** Each box of `copy` scrolled as the same box of `from` (a copy starts at the top of every list). */
function keepScroll(from: HTMLElement, copy: HTMLElement): void {
  const fromBoxes = [from, ...from.querySelectorAll<HTMLElement>('*')];
  const copyBoxes = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  fromBoxes.forEach((box, index) => {
    if (box.scrollTop === 0 && box.scrollLeft === 0) return;
    const twin = copyBoxes[index];
    if (!twin) return;
    twin.scrollTop = box.scrollTop;
    twin.scrollLeft = box.scrollLeft;
  });
}
