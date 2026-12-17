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

/**
 * Where something goes when it leaves: back down to the bottom of the screen, out to the right edge, or, for a small
 * card that rose a little from its button (the Text card on a laptop), sinking back towards it as it fades.
 */
export type LeaveWay = 'down' | 'right' | 'sink';

/** The keyframes for leaving `way`, from `from` (a translate: where a place still coming in has got to). */
export function leavingFrames(way: LeaveWay, from = '0 0'): Keyframe[] {
  // The way the card rose (hl-rise, motion.css), backwards.
  if (way === 'sink') return [{ translate: from, opacity: 1 }, { translate: '0 16px', opacity: 0 }];
  // Past a laptop card's 12 px margin and its shadow (laptop-layers.css), so that no edge of it shows at the end.
  // A right-to-left book's columns open on the left (rtl-columns.css): they leave that way.
  const left = typeof document !== 'undefined' && document.documentElement.dataset.bookDir === 'rtl';
  const off = way === 'down' ? '0 100%' : left ? 'calc(-100% - 24px) 0' : 'calc(100% + 24px) 0';
  return [{ translate: from }, { translate: off }];
}

/** The copies on their way out, with their backdrops, by the place they are of: one opened again takes them away (stopLeaving). */
const leavingCopies = new Map<string, HTMLElement[]>();

/** The name the phone's word panel leaves under (DefinitionPopup's SinksWhenClosed). */
export const WORD_PANEL = 'word-panel';

/** Places whose next leave is at once (goesAtOnce). */
const atOnce = new Set<string>();

/**
 * The next time `place` goes, it goes at once instead of leaving: another place is coming in over it, and two sheets
 * moving at once, one down and one up, read as a glitch (Open in Vocabulary from the word panel, Ane 10 Dec). Cleared
 * when it goes, or when it is shown again (stopLeaving).
 */
export function goesAtOnce(place: string): void {
  atOnce.add(place);
}

/**
 * Lets `element` be seen leaving `way` after the app has taken it away (a place that Preact removes on closing):
 * a copy of it, which nothing can press or read, stays where it was, scrolled as it was, and slides out, then goes.
 * A place still coming in leaves from where it has got to. Call it just before the element is removed, with the
 * place's name for stopLeaving. Nothing happens with reduced motion, or when the element is not shown.
 */
export function leaveAfterRemoval(element: HTMLElement, way: LeaveWay, place: string): void {
  if (atOnce.delete(place)) return;
  if (!canAnimate(element) || !element.isConnected) return;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  // Already on its way (a finger swiped it down, swipe-close.ts): it is not copied back into place.
  if (movedByCode(element)) return;
  const from = shiftNow(element);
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
  // Nor does it come in again as an open place does (motion.css) in the frame before it starts to leave.
  copy.style.animation = 'none';
  if (from) copy.style.translate = from;
  // Read before the copy is in the page, while the place's layout is as it was drawn: read after, every box's scroll
  // made the browser lay out the copy too, in a long frame that ate the start of the leave (edge paths, motion 2).
  const scrolls = scrollsOf(element);
  // A modal dialog's dimmed backdrop goes with it: the copy is not in the top layer, so it has none of its own.
  const dim = leavingBackdrop(element);
  parent.insertBefore(copy, element.nextSibling);
  if (dim) parent.insertBefore(dim, copy);
  const leaving = dim ? [dim, copy] : [copy];
  stopLeaving(place);
  leavingCopies.set(place, leaving);
  const remove = () => {
    leaving.forEach((box) => box.remove());
    if (leavingCopies.get(place) === leaving) leavingCopies.delete(place);
  };
  // The first frame draws the page without the place, which can take a slow phone a quarter of a second: the copy is
  // scrolled in it and drawn at rest, and the leave starts with the next frame, so that all of it is seen.
  requestAnimationFrame(() => {
    keepScroll(copy, scrolls);
    requestAnimationFrame(() => {
      if (!copy.isConnected) return;
      const timing: KeyframeAnimationOptions = { duration: motionMs('--dur-leave'), easing: motionEase('--ease-leave'), fill: 'forwards' };
      dim?.animate([{ opacity: dim.style.opacity }, { opacity: 0 }], timing);
      const out = copy.animate(leavingFrames(way, from), timing);
      out.onfinish = remove;
      out.oncancel = remove;
    });
  });
}

/** A place opened again while its copy is still leaving: the copy goes at once, so that only one of it shows. */
export function stopLeaving(place: string): void {
  atOnce.delete(place);
  leavingCopies.get(place)?.forEach((box) => box.remove());
  leavingCopies.delete(place);
}

/**
 * A stand-in for the dimmed backdrop of `element`, a modal dialog (Sort's low sheet dims the page above it), drawn
 * as it is now, to fade out under the leaving copy; null for anything that is not modal or dims nothing.
 */
function leavingBackdrop(element: HTMLElement): HTMLElement | null {
  if (!element.matches(':modal')) return null;
  const backdrop = getComputedStyle(element, '::backdrop');
  const colour = backdrop.backgroundColor;
  // Not drawn at all: transparent, or any colour with nothing of it ("rgba(0, 0, 0, 0)").
  if (!colour || /,\s*0\)$/.test(colour)) return null;
  const dim = document.createElement('div');
  dim.className = 'leaving-backdrop';
  dim.setAttribute('aria-hidden', 'true');
  dim.style.background = colour;
  dim.style.opacity = backdrop.opacity || '1';
  return dim;
}

/** How far `element` is from its place now (its translate, partway in), or undefined where it is in place. */
function shiftNow(element: HTMLElement): string | undefined {
  const shift = getComputedStyle(element).translate;
  return shift && shift !== 'none' ? shift : undefined;
}

/** Whether code moves `element` now (a finger's swipe sending it off), not the stylesheet's coming in (motion.css). */
function movedByCode(element: HTMLElement): boolean {
  return element.getAnimations?.().some((animation) => animation.playState !== 'idle' && !('animationName' in animation)) ?? false;
}

/** Where a box of a place is scrolled: its place among the place's boxes (the place itself is 0), and how far. */
type Scroll = [index: number, top: number, left: number];

/** The boxes of `from` that are scrolled away from their start (a copy starts at the top of every list). */
function scrollsOf(from: HTMLElement): Scroll[] {
  const scrolls: Scroll[] = [];
  [from, ...from.querySelectorAll<HTMLElement>('*')].forEach((box, index) => {
    if (box.scrollTop !== 0 || box.scrollLeft !== 0) scrolls.push([index, box.scrollTop, box.scrollLeft]);
  });
  return scrolls;
}

/** Each box of `copy` scrolled as the same box of the place it copies was. */
function keepScroll(copy: HTMLElement, scrolls: readonly Scroll[]): void {
  if (scrolls.length === 0) return;
  const boxes = [copy, ...copy.querySelectorAll<HTMLElement>('*')];
  for (const [index, top, left] of scrolls) {
    const twin = boxes[index];
    if (!twin) continue;
    twin.scrollTop = top;
    twin.scrollLeft = left;
  }
}
