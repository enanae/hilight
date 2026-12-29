/**
 * A toast flicked sideways goes (Ane: "there should be a way to dismiss toasts like that"). It follows the finger or
 * pointer across, and past a third of its width, or a quick flick, it is put away; short of that it slides back.
 * A tap on its buttons is left alone: only a move sideways counts (sideways-swipe.ts), and once it is sideways the
 * page does not scroll under it.
 *
 * The swipe's state is kept per element, not per call: the message is drawn again while a finger is on it (its words
 * change, a timer runs out), and each drawing calls swipeAway anew. A swipe kept in the call's closure was forgotten
 * at the next drawing, and the message stayed where the finger left it, pushed aside and faded.
 */
import { FingerSpeed } from '../../drag-motion';
import { sendCopyOff, swingBack } from '../../swipe-release';
import { sidewaysOrScroll } from '../../sideways-swipe';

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

const swipes = new WeakMap<Element, Swipe>();

export function swipeAway(onGone: () => void) {
  const reset = (el: HTMLElement) => {
    el.style.removeProperty('transform');
    el.style.removeProperty('opacity');
    swipes.delete(el);
  };

  return {
    onPointerDown: (event: PointerEvent) => {
      if (event.button !== 0) return;
      swipes.set(event.currentTarget as Element, { x: event.clientX, y: event.clientY, t: event.timeStamp, id: event.pointerId, sideways: false, speed: new FingerSpeed() });
    },
    onPointerMove: (event: PointerEvent) => {
      const el = event.currentTarget as HTMLElement;
      const from = swipes.get(el);
      if (!from || event.pointerId !== from.id) return;
      const dx = event.clientX - from.x;
      const dy = event.clientY - from.y;
      if (!from.sideways) {
        const kind = sidewaysOrScroll(dx, dy);
        if (kind === 'undecided') return;
        // Up or down first: the page's scroll, not a swipe.
        if (kind === 'scroll') return void swipes.delete(el);
        from.sideways = true;
        el.setPointerCapture?.(event.pointerId);
      }
      from.speed.add(event.clientX, event.timeStamp);
      Object.assign(el.style, paling(el.offsetWidth)(dx));
    },
    // Once sideways, the move is the swipe's alone: Safari on an iPhone would otherwise scroll the page under it.
    onTouchMove: (event: TouchEvent) => {
      if (event.cancelable && swipes.get(event.currentTarget as Element)?.sideways) event.preventDefault();
    },
    onPointerUp: (event: PointerEvent) => {
      const el = event.currentTarget as HTMLElement;
      const from = swipes.get(el);
      if (!from || event.pointerId !== from.id) return;
      if (!from.sideways) return void swipes.delete(el);
      const dx = event.clientX - from.x;
      const speed = Math.abs(dx) / Math.max(1, event.timeStamp - from.t);
      const gone = Math.abs(dx) > el.offsetWidth / 3 || speed > FLICK_PX_PER_MS;
      const letGoAt = from.speed.at(event.clientX, event.timeStamp);
      reset(el);
      // The click that ends the swipe comes after this: it is stopped by the mark below.
      el.dataset.swiped = '';
      setTimeout(() => delete el.dataset.swiped, 0);
      if (!gone) return swingBack(el, dx, letGoAt, paling(el.offsetWidth));
      // Put away at once: a message that comes meanwhile is not the one that was swiped.
      sendCopyOff(el, dx, letGoAt, paling(el.offsetWidth));
      onGone();
    },
    onPointerCancel: (event: PointerEvent) => reset(event.currentTarget as HTMLElement),
    // A swipe that started on a button must not also press it.
    onClickCapture: (event: MouseEvent) => {
      const el = event.currentTarget as HTMLElement;
      if (swipes.get(el)?.sideways || 'swiped' in el.dataset) event.stopPropagation();
    },
  };
}
