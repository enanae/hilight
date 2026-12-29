/**
 * What a finger swiped sideways goes on from where it was let go, at the finger's speed (style guide 2.13): back to its
 * place, or on off the side. A Sort or Practice card, a message and a page that turns are let go here (Ane, 29 Dec 2026: movements "should
 * be physical-feeling"); before, they were back or gone from one frame to the next.
 */
import { springFrames } from './drag-motion';
import { canAnimate } from './motion';

/** How the swiped thing is drawn `dx` px from its place. */
export type Swiped = (dx: number) => Keyframe;

/** A thing sent off is aimed past the edge and gone at this share of its way, rather than in its slow last stretch. */
const GONE_SHARE = 0.9;

/** `element`, let go `dx` px from its place, goes back to it; `speed` in px per ms, to the right. */
export function swingBack(element: HTMLElement, dx: number, speed: number, drawn: Swiped): void {
  if (!canAnimate(element)) return;
  const { frames, duration } = springFrames(dx, 0, speed, drawn);
  if (duration > 0) element.animate(frames, { duration });
}

/**
 * `element`, let go `dx` px from its place, goes on off that side of the screen; then `gone`. Returns the move, to be
 * finished early; null when it is gone already (reduced motion).
 */
export function sendOff(element: HTMLElement, dx: number, speed: number, drawn: Swiped, gone: () => void): Animation | null {
  if (!canAnimate(element)) return gone(), null;
  const off = Math.sign(dx) * innerWidth;
  const { frames, duration } = springFrames(dx, dx + (off - dx) / GONE_SHARE, speed, drawn, GONE_SHARE);
  const going = element.animate(frames, { duration, fill: 'forwards' });
  going.onfinish = () => {
    gone();
    // The same box may hold the next message or page: it is not to stay off the side.
    requestAnimationFrame(() => going.cancel());
  };
  return going;
}

/**
 * A copy of `card`, to be sent off while the next card is already in its place: the reader's next press or swipe waits
 * for nothing. Nothing can press the copy or read it. Made before the card changes.
 */
export function copyOnTop(card: HTMLElement): HTMLElement {
  const place = card.getBoundingClientRect();
  const copy = card.cloneNode(true) as HTMLElement;
  copy.querySelectorAll('[id]').forEach((node) => node.removeAttribute('id'));
  copy.setAttribute('aria-hidden', 'true');
  copy.inert = true;
  Object.assign(copy.style, { position: 'absolute', inset: '0 auto auto 0', width: `${place.width}px`, height: `${place.height}px`, margin: '0', zIndex: '2' });
  card.after(copy);
  const laid = copy.getBoundingClientRect();
  Object.assign(copy.style, { left: `${place.left - laid.left}px`, top: `${place.top - laid.top}px` });
  return copy;
}
