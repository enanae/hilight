/**
 * A toast flicked sideways goes (Ane: "there should be a way to dismiss toasts like that"). It follows the finger or
 * pointer across, and past a third of its width, or a quick flick, it is put away; short of that it slides back.
 * A tap on its buttons is left alone: only a move sideways counts (sideways-swipe.ts), and once it is sideways the
 * page does not scroll under it.
 */
import { FingerSpeed } from '../../drag-motion';
import { sidewaysOrScroll } from '../../sideways-swipe';
import { sendCopyOff, swingBack } from '../../swipe-release';

const FLICK_PX_PER_MS = 0.6;

interface Swipe {
  x: number;
  y: number;
  t: number;
  id: number;
  sideways: boolean;
  speed: FingerSpeed;
}

/** The message `dx` px from its place: the farther it is, the fainter. */
const paling = (width: number) => (dx: number) => ({ transform: `translateX(${dx}px)`, opacity: String(Math.max(0.2, 1 - Math.abs(dx) / width)) });

/** Let a finger or pointer put `message` away with a swipe sideways; returns a function that stops listening. */
export function listenForSwipeAway(message: HTMLElement, putAway: () => void): () => void {
  let swipe: Swipe | null = null;
  /** The click that ends a swipe is on its way. */
  let swiped = false;

  const reset = () => {
    message.style.removeProperty('transform');
    message.style.removeProperty('opacity');
    swipe = null;
  };

  const onDown = (event: PointerEvent) => {
    // A second finger does not take over from the one that swipes.
    if (event.button !== 0 || swipe?.sideways) return;
    swipe = { x: event.clientX, y: event.clientY, t: event.timeStamp, id: event.pointerId, sideways: false, speed: new FingerSpeed() };
  };

  const onMove = (event: PointerEvent) => {
    if (event.pointerId !== swipe?.id) return;
    const dx = event.clientX - swipe.x;
    if (!swipe.sideways) {
      const kind = sidewaysOrScroll(dx, event.clientY - swipe.y);
      if (kind === 'undecided') return;
      // Up or down first: the page's scroll, not a swipe.
      if (kind === 'scroll') return void (swipe = null);
      swipe.sideways = true;
      message.setPointerCapture?.(event.pointerId);
    }
    swipe.speed.add(event.clientX, event.timeStamp);
    Object.assign(message.style, paling(message.offsetWidth)(dx));
  };

  // Once sideways, the move is the swipe's alone: Safari on an iPhone would otherwise scroll the page under it.
  const onTouchMove = (event: TouchEvent) => {
    if (event.cancelable && swipe?.sideways) event.preventDefault();
  };

  const onUp = (event: PointerEvent) => {
    const ended = swipe;
    if (event.pointerId !== ended?.id) return;
    if (!ended.sideways) return void (swipe = null);
    const width = message.offsetWidth;
    const dx = event.clientX - ended.x;
    const average = Math.abs(dx) / Math.max(1, event.timeStamp - ended.t);
    const letGoAt = ended.speed.at(event.clientX, event.timeStamp);
    reset();
    swiped = true;
    setTimeout(() => (swiped = false), 0);
    if (Math.abs(dx) <= width / 3 && average <= FLICK_PX_PER_MS) return swingBack(message, dx, letGoAt, paling(width));
    // Put away at once: a message that comes meanwhile is not the one that was swiped.
    sendCopyOff(message, dx, letGoAt, paling(width));
    putAway();
  };

  // A swipe that started on a button must not also press it.
  const onClick = (event: MouseEvent) => {
    if (swiped || swipe?.sideways) event.stopPropagation();
  };

  const listening = new AbortController();
  const { signal } = listening;
  message.addEventListener('pointerdown', onDown, { signal });
  message.addEventListener('pointermove', onMove, { signal });
  message.addEventListener('pointerup', onUp, { signal });
  message.addEventListener('pointercancel', reset, { signal });
  // Not passive: it keeps the page still under the swipe.
  message.addEventListener('touchmove', onTouchMove, { passive: false, signal });
  message.addEventListener('click', onClick, { capture: true, signal });
  return () => listening.abort();
}
