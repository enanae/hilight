/**
 * How a place, a sheet or a small card goes once the app has taken it away (style guide 2.13): as a copy of itself that
 * nothing can press, sliding out the way it came in. A place that is a whole page on a phone goes as the card it is
 * (page-card.ts); anything else goes in one piece.
 */
import { canAnimate, motionEase, motionMs } from './motion';
import { CARD_RESTS, isWholePage, PageCard } from './page-card';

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
  // A right-to-left book's columns open on the left (column-side.css): they leave that way.
  const left = typeof document !== 'undefined' && document.documentElement.dataset.bookDir === 'rtl';
  const off = way === 'down' ? '0 100%' : left ? 'calc(-100% - 24px) 0' : 'calc(100% + 24px) 0';
  return [{ translate: from }, { translate: off }];
}

/** The copies on their way out, with their backdrops, by the place they are of: one opened again takes them away (stopLeaving). */
const leavingCopies = new Map<string, HTMLElement[]>();

/** The name the phone's word panel leaves under (DefinitionPopup's SinksWhenClosed). */
export const WORD_PANEL = 'word-panel';

/** Places whose next leave is to stand still under what comes over them (staysUnderTheNext). */
const standingStill = new Set<string>();
/** The longest that one stands there, ms: the card over it has long come to rest, or never came. */
const STANDS_FOR = 1000;

/**
 * The next time `place` goes, it stands where it is until the card of the place that comes in over it rests: two
 * sheets moving at once, one down and one up, read as a glitch (Open in Vocabulary from the word panel, Ane 10 Dec),
 * and taken away at once it left the foot of the page bare for some pictures (films of 30 Dec). Cleared when it goes,
 * or when it is shown again (stopLeaving).
 */
export function staysUnderTheNext(place: string): void {
  standingStill.add(place);
}

/** Calls `done` once what comes in over the page rests: a whole page's card, or a low sheet (motion.css moves that). */
function whenTheNextRests(done: () => void): void {
  const rested = (event: Event) => {
    if (event.type === CARD_RESTS || (event.target as Element).matches('.frame-low, .frame-sheet')) finish();
  };
  const signs = [CARD_RESTS, 'animationend', 'transitionend'];
  const finish = () => {
    for (const sign of signs) document.removeEventListener(sign, rested);
    clearTimeout(latest);
    done();
  };
  const latest = setTimeout(finish, STANDS_FOR);
  for (const sign of signs) document.addEventListener(sign, rested);
}

/** Leaves a copy of `element`, which the app is about to take away, under the place that comes in over it (staysUnderTheNext). */
export function standUnderTheNext(element: HTMLElement, place: string): void {
  staysUnderTheNext(place);
  leaveAfterRemoval(element, 'down', place);
}

/**
 * Lets `element` be seen leaving `way` after the app has taken it away (a place that Preact removes on closing):
 * a copy of it, which nothing can press or read, stays where it was, scrolled as it was, and slides out, then goes.
 * A place still coming in leaves from where it has got to. Call it just before the element is removed, with the
 * place's name for stopLeaving. Nothing happens with reduced motion, or when the element is not shown.
 */
export function leaveAfterRemoval(element: HTMLElement, way: LeaveWay, place: string): void {
  const stands = standingStill.delete(place);
  if (!canAnimate(element) || !element.isConnected) return;
  const box = element.getBoundingClientRect();
  if (box.width === 0 || box.height === 0) return;
  const page = isWholePage(element);
  const card = PageCard.moving(element);
  // Already on its way (a finger swiped it down, swipe-close.ts): it is not copied back into place.
  if (card ? card.sentOff : movedByCode(element)) return;
  const cardFrom = card?.shift() ?? 0;
  card?.rest();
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
  if (stands) {
    keepScroll(copy, scrolls);
    whenTheNextRests(remove);
    return;
  }
  // The first frame draws the page without the place, which can take a slow phone a quarter of a second: the copy is
  // scrolled in it and drawn at rest, and the leave starts with the next frame, so that all of it is seen.
  const lift = () => {
    const lifted = PageCard.lift(copy);
    lifted.moveTo(cardFrom);
    return lifted;
  };
  // Closed while its card still came in: drawn from the first moment where the card had got to.
  const liftedNow = page && cardFrom > 0 ? lift() : null;
  requestAnimationFrame(() => {
    keepScroll(copy, scrolls);
    const leavingCard = liftedNow ?? (page && copy.isConnected ? lift() : null);
    requestAnimationFrame(() => {
      if (!copy.isConnected) return leavingCard?.rest();
      if (leavingCard) return leavingCard.leave(cardFrom, remove);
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
  standingStill.delete(place);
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
