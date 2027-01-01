/**
 * A finger's sideways swipe turns a page: a page of Settings to the next or previous tab, a page of vertical text to
 * the next or previous page. The page follows the finger while it moves (motion rule 5, motion.css). Its first few
 * pixels decide (sideways-swipe.ts): up or down is not this swipe, sideways is, and nothing scrolls under it from then
 * on.
 *
 * - While the finger moves, the page moves with it; towards a side with no page it stays put (no give past an edge,
 *   as the sheets have none since motion round 2, 3B).
 * - Let go far enough, the page carries on out at the finger's speed, and the next one turns in (motion.css 3).
 * - Let go too soon, it springs back from where the finger left it.
 * - With reduced motion it still follows the finger, and on letting go is at once where it goes.
 */
import { FingerSpeed } from './drag-motion';
import { keepSwipeFromScrolling, sidewaysOrScroll } from './sideways-swipe';
import { sendOff, swingBack } from './swipe-release';

/** The way a finger goes across the page, and the page with it. */
export type Way = 'left' | 'right';

export interface Turning {
  /** The box that follows the finger, inside `element` or `element` itself. */
  page(): HTMLElement | null;
  /** Whether a page comes when this one goes that way. */
  canTurn(way: Way): boolean;
  turn(way: Way): void;
  /** How far up or down a swipe may drift for each px sideways (sideways-swipe.ts). */
  lean: number;
  /** How far sideways a finger turns the page, in px. */
  far: number;
  /** Where a sideways swipe is the thing's own under the finger. */
  ownSwipes?: string;
}

const wayOf = (dx: number): Way => (dx < 0 ? 'left' : 'right');
/** By `transform`: a page of vertical text has a `translate` of its own, with a transition (reader-area.css). */
const shifted = (x: number): Keyframe & { transform: string } => ({ transform: `translateX(${x}px)` });

/** Turn pages by a finger's swipe across `element`; returns a function that stops listening. */
export function listenForTurns(element: HTMLElement, turning: Turning): () => void {
  let press: { id: number; x: number; y: number; sideways: boolean; page: HTMLElement | null; speed: FingerSpeed } | null = null;
  /** A page on its way out after a swipe. */
  let leaving: Animation | null = null;

  /** The page `dx` px from its place, or in place towards a side with no page. */
  const follow = (page: HTMLElement, dx: number) => {
    const x = dx === 0 || turning.canTurn(wayOf(dx)) ? dx : 0;
    page.style.transform = shifted(x).transform;
    return x;
  };

  const onDown = (event: PointerEvent) => {
    const own = event.target instanceof Element && turning.ownSwipes && event.target.closest(turning.ownSwipes);
    press = null;
    if (event.pointerType !== 'touch' || own) return;
    // The next page is there for a quick second swipe.
    leaving?.finish();
    press = { id: event.pointerId, x: event.clientX, y: event.clientY, sideways: false, page: null, speed: new FingerSpeed() };
    press.speed.add(event.clientX, event.timeStamp);
  };
  const onMove = (event: PointerEvent) => {
    if (!press || press.id !== event.pointerId) return;
    const dx = event.clientX - press.x;
    if (!press.sideways) {
      const kind = sidewaysOrScroll(dx, event.clientY - press.y, turning.lean);
      if (kind === 'scroll') press = null;
      if (kind !== 'sideways' || !press) return;
      press.sideways = true;
      press.page = turning.page();
      // A page still turning in is the finger's now, from where it is.
      press.page?.getAnimations?.().forEach((animation) => animation.finish());
    }
    press.speed.add(event.clientX, event.timeStamp);
    if (press.page) follow(press.page, dx);
  };
  const onUp = (event: PointerEvent) => {
    const ended = press;
    press = null;
    if (!ended || ended.id !== event.pointerId || !ended.sideways) return;
    const dx = event.clientX - ended.x;
    const dy = event.clientY - ended.y;
    const way = wayOf(dx);
    const turns = Math.abs(dx) >= turning.far && Math.abs(dx) * turning.lean > Math.abs(dy) && turning.canTurn(way);
    const speed = ended.speed.at(event.clientX, event.timeStamp);
    const page = ended.page;
    if (!page) return void (turns && turning.turn(way));
    const from = follow(page, dx);
    page.style.transform = '';
    if (!turns) return swingBack(page, from, speed, shifted);
    leaving = sendOff(page, from, speed, shifted, () => {
      leaving = null;
      turning.turn(way);
    });
  };
  const onCancel = () => {
    if (press?.page) press.page.style.transform = '';
    press = null;
  };
  const unhold = keepSwipeFromScrolling(element, () => press?.sideways === true, onCancel);
  element.addEventListener('pointerdown', onDown);
  element.addEventListener('pointermove', onMove);
  element.addEventListener('pointerup', onUp);
  element.addEventListener('pointercancel', onCancel);
  return () => {
    unhold();
    leaving?.cancel();
    element.removeEventListener('pointerdown', onDown);
    element.removeEventListener('pointermove', onMove);
    element.removeEventListener('pointerup', onUp);
    element.removeEventListener('pointercancel', onCancel);
  };
}
