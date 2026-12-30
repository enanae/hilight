/**
 * A press on the top of the reader's own word panel, beside its buttons, opens "More about this word" and closes it again
 * (Ane, 29 Dec 2026: "it should be possible to open the more panel just by pressing the top bar area"). It is a press only
 * when the finger lifts where it came down: one that pulls the panel down, swipes to the next word or drags is not.
 */
import { useEffect, useRef } from 'preact/hooks';
import { TAP_SLOP } from '../../../../reader/long-press';
import { PRESS_GUARD_MS } from '../../../press-guard';
import { asSheet, DRAG_SLOP } from '../../popup-place';

/** px. A second press this near and soon after belongs to the first. What the first did has put something else under the finger by then. */
const AGAIN = 30;

/**
 * px. Beside a button, a press on empty space is one that missed the button. The buttons there are 36 px, and about 95 of 100
 * presses of a thumb land within 21 px to each side of where it aims, and 26 px above and below (Parhi, Karlson and Bederson 2006).
 */
const MISSES = 14;

/** What is written on the panel's top, and the empty space around it, but not what stands in that space. */
const WRITTEN = '.own-line, .own-line-part';
const AROUND = '.word-panel-low, .hl-popup-body';

function isTop(target: Element, y: number, popup: HTMLElement): boolean {
  if (target.closest('button, a, input, textarea, .own-panel-scrolls, .own-panel-rows')) return false;
  const isAbove = target === popup && y < popup.querySelector('.own-line')!.getBoundingClientRect().bottom;
  return isAbove || target.closest(WRITTEN) !== null || target.matches(AROUND);
}

/** On the letters themselves: a definition's box goes on to the end of the line. */
function isOnText(target: Element, x: number): boolean {
  const text = document.createRange();
  text.selectNodeContents(target);
  return target.textContent!.trim() !== '' && !target.querySelector('button') && [...text.getClientRects()].some(({ left, right }) => x >= left && x <= right);
}

function missedButton(popup: HTMLElement, x: number, y: number): HTMLElement | null {
  const near = [...popup.querySelectorAll<HTMLElement>('.own-line button')].map((button) => {
    const { left, right, top, bottom } = button.getBoundingClientRect();
    return { button, away: Math.hypot(Math.max(left - x, 0, x - right), Math.max(top - y, 0, y - bottom)) };
  });
  const [nearest] = near.filter(({ away }) => away <= MISSES).sort((a, b) => a.away - b.away);
  return nearest?.button ?? null;
}

/** Call it after `useDragging`, whose listeners come first and prevent the clicks that end a hold or a drag. */
export function usePressOnTop(popup: () => HTMLElement | null, onPress: () => void): void {
  const latest = useRef(onPress);
  latest.current = onPress;
  useEffect(() => {
    const panel = popup();
    if (!panel) return;
    const listening = new AbortController();
    const { signal } = listening;
    let start: { x: number; y: number } | null = null;
    let last = { x: 0, y: 0, at: -Infinity, hasMoved: false };
    const down = ({ clientX, clientY, isPrimary }: PointerEvent) => void (start = isPrimary ? { x: clientX, y: clientY } : null);
    const move = ({ clientX, clientY }: PointerEvent) => {
      const isPull = start && asSheet() && Math.abs(clientY - start.y) >= DRAG_SLOP;
      if (start && (isPull || Math.hypot(clientX - start.x, clientY - start.y) > TAP_SLOP)) start = null;
    };
    const click = (event: MouseEvent) => {
      const from = start;
      start = null;
      // The end of a hold or a drag, or a press while the panel is edited (use-dragging.ts), or one from a key.
      if (event.defaultPrevented || !from) return;
      const before = last;
      const isSecond = performance.now() - before.at < PRESS_GUARD_MS && Math.hypot(from.x - before.x, from.y - before.y) < AGAIN;
      last = { ...from, at: performance.now(), hasMoved: false };
      if (isSecond && before.hasMoved) {
        event.preventDefault();
        return event.stopPropagation();
      }
      const target = event.target as Element;
      if (isSecond || !isTop(target, from.y, panel)) return;
      const missed = isOnText(target, from.x) ? null : missedButton(panel, from.x, from.y);
      if (missed) return missed.click();
      last.hasMoved = true;
      latest.current();
    };
    panel.addEventListener('pointerdown', down, { signal, capture: true });
    window.addEventListener('pointermove', move, { signal, capture: true });
    panel.addEventListener('click', click, { signal, capture: true });
    return () => listening.abort();
  }, []);
}
