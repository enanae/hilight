/**
 * A card that follows the finger sideways and answers when let go far enough (stories SP4 and SP13): right past a
 * third of the card's width, or with a fast flick, is one answer, left the other. A drag that goes more up or down
 * than sideways is not a swipe, and the card goes back. While it moves the card leans a little, and `--yes` and `--no`
 * (0 to 1) say how near each answer is, for the labels in its corners. Only a finger or a pen drags: a mouse uses the
 * buttons and keys.
 */
import type { RefObject } from 'preact';
import { useEffect, useRef } from 'preact/hooks';
import { FingerSpeed } from '../../../drag-motion';
import { copyOnTop, sendOff, swingBack } from '../../../swipe-release';
import { canAnimate } from '../../../motion';
import { keepSwipeFromScrolling, sidewaysOrScroll } from '../../../sideways-swipe';

/** A flick this fast (px per ms) and this long answers however short it is. */
const FLICK_SPEED = 0.6;
const FLICK_MIN_PX = 30;
/** A move this many times longer up or down than sideways is not a swipe (a swipe may drift, Ane 8 Dec). */
const VERTICAL_SHARE = 1.5;

/** The card `dx` px from its place: it leans the way it goes. */
const leaning = (dx: number): Keyframe & { transform: string } => ({ transform: `translateX(${dx}px) rotate(${dx / 20}deg)` });

export function decideSwipe(dx: number, dy: number, ms: number, width: number): 'right' | 'left' | null {
  if (dx === 0 || Math.abs(dy) > Math.abs(dx) * VERTICAL_SHARE) return null;
  const fast = Math.abs(dx) / Math.max(1, ms) > FLICK_SPEED && Math.abs(dx) > FLICK_MIN_PX;
  if (Math.abs(dx) > width / 3 || fast) return dx > 0 ? 'right' : 'left';
  return null;
}

/**
 * `card` is the element to drag; `which` changes when another card takes its place, so that the new one is bound.
 * `area`, when given, is where a swipe may start: the whole room the card stands in, so that a swipe that begins beside
 * or under a short card still moves it (R23 jiwoo-3: four swipes under a one-line card did nothing).
 */
export function useSwipe(card: RefObject<HTMLElement | null>, onSwipe: (side: 'right' | 'left') => void, which: unknown = null, area?: RefObject<HTMLElement | null>): void {
  const answer = useRef(onSwipe);
  answer.current = onSwipe;
  useEffect(() => {
    // With an area, the listeners stay bound from card to card, and the card dragged is the one shown at the press:
    // bound again for each card, a swipe begun as the next card came lost its listeners halfway.
    const over = area?.current ?? card.current;
    if (!over) return;
    let el: HTMLElement = card.current ?? over;
    let start: { id: number; x: number; y: number; t: number; moving: boolean; speed: FingerSpeed } | null = null;
    // When the last drag ended: the click a drag ends with is not a tap (a practice card turns over on a tap).
    let dragEnded = -Infinity;
    const afterDrag = (click: MouseEvent) => {
      if (performance.now() - dragEnded < 400) click.stopPropagation();
    };
    const reset = () => {
      el.classList.remove('dragging');
      el.style.transform = '';
      el.style.setProperty('--yes', '0');
      el.style.setProperty('--no', '0');
    };
    const down = (e: PointerEvent) => {
      // A finger along the bar of where the word is met reads other places, it does not answer (R21 C).
      if (e.pointerType === 'mouse' || (e.target as Element).closest('button, .sort-bar.follows')) return;
      if (!card.current) return;
      el = card.current;
      start = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), moving: false, speed: new FingerSpeed() };
      start.speed.add(e.clientX, e.timeStamp);
    };
    const move = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const dx = e.clientX - start.x;
      const dy = e.clientY - start.y;
      if (!start.moving) {
        // Clearly up or down: not a swipe. A sideways swipe that drifts up or down a little is still one (Ane, 8 Dec:
        // a swipe right for Know it scrolled the sheet instead), and from here the page does not scroll under it.
        const kind = sidewaysOrScroll(dx, dy, VERTICAL_SHARE);
        if (kind === 'undecided') return;
        if (kind === 'scroll') {
          start = null;
          return;
        }
        start.moving = true;
        over.setPointerCapture(e.pointerId);
        el.classList.add('dragging');
      }
      start.speed.add(e.clientX, e.timeStamp);
      const third = el.offsetWidth / 3 || 1;
      el.style.transform = leaning(dx).transform;
      el.style.setProperty('--yes', String(Math.max(0, Math.min(1, dx / third))));
      el.style.setProperty('--no', String(Math.max(0, Math.min(1, -dx / third))));
    };
    const up = (e: PointerEvent) => {
      if (!start || e.pointerId !== start.id) return;
      const { x, y, t, moving, speed } = start;
      start = null;
      if (!moving) return;
      const dx = e.clientX - x;
      const side = decideSwipe(dx, e.clientY - y, performance.now() - t, el.offsetWidth);
      const letGoAt = speed.at(e.clientX, e.timeStamp);
      dragEnded = performance.now();
      // The copy keeps the answer shown in its corner, which goes from the card.
      el.style.transform = '';
      const sent = side && canAnimate(el) ? copyOnTop(el) : null;
      reset();
      if (sent) sendOff(sent, dx, letGoAt, leaning, () => sent.remove());
      if (side) answer.current(side);
      else swingBack(el, dx, letGoAt, leaning);
    };
    const cancel = () => {
      start = null;
      reset();
    };
    const unhold = keepSwipeFromScrolling(over, () => start?.moving === true);
    over.addEventListener('pointerdown', down);
    over.addEventListener('pointermove', move);
    over.addEventListener('pointerup', up);
    over.addEventListener('pointercancel', cancel);
    over.addEventListener('click', afterDrag, true);
    return () => {
      unhold();
      over.removeEventListener('click', afterDrag, true);
      over.removeEventListener('pointerdown', down);
      over.removeEventListener('pointermove', move);
      over.removeEventListener('pointerup', up);
      over.removeEventListener('pointercancel', cancel);
    };
  }, [card, area ? null : which, area]);
}
