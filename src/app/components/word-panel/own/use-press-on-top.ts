/**
 * A press on the top of the reader's own word panel, beside its buttons, opens "More about this word" and closes it again
 * (Ane, 29 Dec 2026: "it should be possible to open the more panel just by pressing the top bar area"). It is a press only
 * when the finger lifts where it came down: one that pulls the panel down, swipes to the next word or drags is not.
 */
import { useEffect, useRef } from 'preact/hooks';

/** px. As far as a finger may slip in a press. */
const SLIPS = 10;
/** A second press this soon (ms) and this near (px) belongs to the first. The panel has grown, and something else is under the finger by then. */
const AGAIN = { ms: 400, px: 30 };

/**
 * px. Beside a button, a press on empty space is one that missed the button. The buttons there are 36 px, and about 95 of 100
 * presses of a thumb land within 21 px to each side of where it aims, and 26 px above and below (Parhi, Karlson and Bederson 2006).
 */
const MISSES = 14;

/** The word's line and the empty space around it. What scrolls below the line, and every button, has presses of its own. */
function isTop(target: Element, popup: HTMLElement): boolean {
  if (target.closest('button, a, input, textarea, .own-panel-scrolls')) return false;
  return target.closest('.own-panel') !== null || target === popup || target.matches('.hl-popup-body');
}

/** Call it after `useDragging`, whose listeners come first. */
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

export function usePressOnTop(popup: () => HTMLElement | null, onPress: () => void): void {
  const latest = useRef(onPress);
  latest.current = onPress;
  useEffect(() => {
    const panel = popup();
    if (!panel) return;
    const listening = new AbortController();
    const { signal } = listening;
    let start: { x: number; y: number } | null = null;
    let last = { x: 0, y: 0, at: -Infinity };
    const down = ({ clientX, clientY, isPrimary }: PointerEvent) => void (start = isPrimary ? { x: clientX, y: clientY } : null);
    const move = ({ clientX, clientY }: PointerEvent) => {
      if (start && Math.hypot(clientX - start.x, clientY - start.y) > SLIPS) start = null;
    };
    const click = (event: MouseEvent) => {
      const from = start;
      start = null;
      // The end of a hold or a drag, or a press while the panel is edited (use-dragging.ts), or one from a key.
      if (event.defaultPrevented || !from) return;
      if (performance.now() - last.at < AGAIN.ms && Math.hypot(from.x - last.x, from.y - last.y) < AGAIN.px) {
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const target = event.target as Element;
      if (!isTop(target, panel)) return;
      const missed = isOnText(target, from.x) ? null : missedButton(panel, from.x, from.y);
      if (missed) missed.click();
      else {
        last = { ...from, at: performance.now() };
        latest.current();
      }
    };
    panel.addEventListener('pointerdown', down, { signal, capture: true });
    window.addEventListener('pointermove', move, { signal, capture: true });
    panel.addEventListener('click', click, { signal, capture: true });
    return () => listening.abort();
  }, []);
}
