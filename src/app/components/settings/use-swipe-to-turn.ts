/**
 * A finger's sideways swipe across a page of Settings turns to the next or previous tab, and the page follows the
 * finger while it moves (motion rule 5, motion.css). Its first few pixels decide (sideways-swipe.ts): up or down is
 * the page's scroll, sideways is the swipe's, and the page does not scroll under it from then on.
 *
 * - While the finger moves, the page moves with it; towards a side with no page it gives less and less (rubberBand).
 * - Let go far enough, the page carries on out at the finger's speed, and the next one turns in (motion.css 3).
 * - Let go too soon, it springs back from where the finger left it.
 * - With reduced motion it still follows the finger, and on letting go is at once where it goes.
 */
import { useLayoutEffect, useRef } from 'preact/hooks';
import { canAnimate } from '../../../motion';
import { FingerSpeed, rubberBand, springFrames } from '../../drag-motion';
import { keepSwipeFromScrolling, sidewaysOrScroll } from '../../sideways-swipe';

/** A finger that moves this far sideways, and twice as far sideways as up or down, turns the page. */
const SWIPE_PX = 60;
/** Where a sideways swipe is the element's own (a slide on the book card, a drag, typing). */
const OWN_SWIPES = '.book-card, .level-handle, input, textarea, select, .ink-menu, .level-ring';
/** Towards a side with no page, the page gives at most this share of its width. */
const RUBBER_SHARE = 0.2;
/** A page leaving is aimed past the edge and turned at this share of its way, rather than in its slow last stretch. */
const LEAVE_SHARE = 0.9;

/** Next (1) is to the left, as a finger turns a page: a swipe left (dx < 0) turns to it. */
const turnOf = (dx: number): 1 | -1 => (dx < 0 ? 1 : -1);
const shifted = (x: number): Keyframe => ({ translate: `${x}px 0` });

/**
 * `body` is the scroller that holds the page (`.book-page`); `canTurn(by)` says whether there is a page that way, and
 * `turn(by)` turns to it: 1 the next page, -1 the one before.
 */
export function useSwipeToTurn(body: { current: HTMLElement | null }, canTurn: (by: 1 | -1) => boolean, turn: (by: 1 | -1) => void): void {
  const latest = useRef({ canTurn, turn });
  latest.current = { canTurn, turn };
  useLayoutEffect(() => {
    const element = body.current;
    if (!element) return;
    let press: { id: number; x: number; y: number; sideways: boolean; page: HTMLElement | null; width: number; speed: FingerSpeed } | null = null;
    /** A page on its way out after a swipe: no new swipe starts until the next page is in. */
    let leaving: Animation | null = null;

    /** The page `dx` px from its place, or less towards a side with no page. */
    const follow = (page: HTMLElement, dx: number, width: number) => {
      const x = dx === 0 || latest.current.canTurn(turnOf(dx)) ? dx : Math.sign(dx) * rubberBand(Math.abs(dx), RUBBER_SHARE * width);
      page.style.translate = `${x}px 0`;
      return x;
    };

    const onDown = (event: PointerEvent) => {
      const own = event.target instanceof Element && event.target.closest(OWN_SWIPES);
      press = null;
      if (event.pointerType !== 'touch' || own || leaving) return;
      press = { id: event.pointerId, x: event.clientX, y: event.clientY, sideways: false, page: null, width: 1, speed: new FingerSpeed() };
      press.speed.add(event.clientX, event.timeStamp);
    };
    const onMove = (event: PointerEvent) => {
      if (!press || press.id !== event.pointerId) return;
      const dx = event.clientX - press.x;
      if (!press.sideways) {
        // A turn wants a clearly sideways move (twice as far sideways as up or down), so that a scroll is never one.
        const kind = sidewaysOrScroll(dx, event.clientY - press.y, 1 / 2);
        if (kind === 'scroll') press = null;
        if (kind !== 'sideways' || !press) return;
        press.sideways = true;
        press.page = element.querySelector<HTMLElement>(':scope > .book-page');
        // Measured once, as the swipe starts: measured at each move, the browser laid the page out each time.
        press.width = Math.max(1, element.clientWidth);
        // A page still turning in is the finger's now, from where it is.
        press.page?.getAnimations().forEach((animation) => animation.finish());
      }
      press.speed.add(event.clientX, event.timeStamp);
      if (press.page) follow(press.page, dx, press.width);
    };
    const onUp = (event: PointerEvent) => {
      const ended = press;
      press = null;
      if (!ended || ended.id !== event.pointerId || !ended.sideways) return;
      const dx = event.clientX - ended.x;
      const dy = event.clientY - ended.y;
      const by = turnOf(dx);
      const turns = Math.abs(dx) >= SWIPE_PX && Math.abs(dx) > 2 * Math.abs(dy) && latest.current.canTurn(by);
      const speed = ended.speed.at(event.clientX, event.timeStamp);
      const page = ended.page;
      if (!page) return void (turns && latest.current.turn(by));
      const from = follow(page, dx, ended.width);
      page.style.translate = '';
      if (turns) carryOut(page, from, -by * ended.width, speed, () => latest.current.turn(by));
      else if (canAnimate(page)) {
        const { frames, duration } = springFrames(from, 0, speed, shifted);
        if (duration > 0) page.animate(frames, { duration });
      }
    };
    /** On out at the finger's speed until past the edge at `off`, then turned; at once with reduced motion. */
    const carryOut = (page: HTMLElement, from: number, off: number, speed: number, turned: () => void) => {
      if (!canAnimate(page)) return turned();
      const { frames, duration } = springFrames(from, from + (off - from) / LEAVE_SHARE, speed, shifted, LEAVE_SHARE);
      const out = page.animate(frames, { duration, fill: 'forwards' });
      leaving = out;
      out.onfinish = () => {
        leaving = null;
        turned();
      };
      out.oncancel = () => void (leaving = null);
    };
    const onCancel = () => {
      if (press?.page) press.page.style.translate = '';
      press = null;
    };
    const unhold = keepSwipeFromScrolling(element, () => press?.sideways === true);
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
  }, []);
}
