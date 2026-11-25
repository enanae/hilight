/**
 * Taps, long presses, right-clicks and link clicks on a section's content,
 * turned into word-level calls.
 */
import { blockOf } from '../text/blocks';

export interface WordGestureHandlers {
  /** Click or short touch on a word. */
  onTap(span: HTMLElement): void;
  /** Long press (any pointer) or right-click on a word. */
  onDefine(span: HTMLElement): void;
  /** Tap on no word and no link, in the outer 15 % of the content's width on that side, and not on a line of text. */
  onEdgeTap(edge: 'left' | 'right'): void;
  /** Click on a link inside the content; its default navigation is prevented. */
  onLink(href: string): void;
}

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;
const EDGE_FRACTION = 0.15;

function wordAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('.hl-word') : null;
}

/**
 * Whether the point is on or next to a line of text: within the target's
 * font size of a box of its own text or inline elements (a tap between two
 * words lands on the element that holds them, on the space between). A tap
 * there is aimed at a word, not at the margin.
 */
function nearText(target: EventTarget | null, x: number, y: number): boolean {
  if (!(target instanceof Element)) return false;
  const doc = target.ownerDocument;
  const range = doc.createRange();
  // jsdom lays nothing out.
  if (typeof range.getClientRects !== 'function') return false;
  const reach = parseFloat(doc.defaultView?.getComputedStyle(target).fontSize ?? '') || 16;
  for (const child of target.childNodes) {
    let rects: Iterable<DOMRect>;
    if (child.nodeType === Node.TEXT_NODE) {
      range.selectNodeContents(child);
      rects = range.getClientRects();
    } else if (child instanceof Element && blockOf(child, target) !== child) {
      rects = child.getClientRects();
    } else {
      // A block's box spans the whole width; its text is the target of taps on it.
      continue;
    }
    for (const r of rects) {
      if (x > r.left - reach && x < r.right + reach && y > r.top - reach && y < r.bottom + reach) return true;
    }
  }
  return false;
}

/** Returns a function that removes the listeners. */
export function listenForWordGestures(content: HTMLElement, handlers: WordGestureHandlers): () => void {
  let press: { x: number; y: number; timer: ReturnType<typeof setTimeout> } | null = null;
  // Set by a long press until the next pointerdown: the click and the touch
  // contextmenu that follow it belong to the same gesture.
  let longPressed = false;

  function cancelPress(): void {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  function define(span: HTMLElement): void {
    cancelPress();
    longPressed = true;
    handlers.onDefine(span);
  }

  function onPointerDown(event: PointerEvent): void {
    cancelPress();
    longPressed = false;
    const span = wordAt(event.target);
    if (!span || event.button !== 0) return;
    press = { x: event.clientX, y: event.clientY, timer: setTimeout(() => define(span), LONG_PRESS_MS) };
  }

  function onPointerMove(event: PointerEvent): void {
    if (press && Math.hypot(event.clientX - press.x, event.clientY - press.y) > MOVE_TOLERANCE_PX) cancelPress();
  }

  function onClick(event: MouseEvent): void {
    if (longPressed) {
      event.preventDefault();
      return;
    }
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link) {
      event.preventDefault();
      handlers.onLink(link.getAttribute('href') ?? '');
      return;
    }
    const span = wordAt(event.target);
    if (span) {
      handlers.onTap(span);
      return;
    }
    const rect = content.getBoundingClientRect();
    const x = (event.clientX - rect.left) / rect.width;
    const edge = x < EDGE_FRACTION ? 'left' : x > 1 - EDGE_FRACTION ? 'right' : null;
    if (edge && !nearText(event.target, event.clientX, event.clientY)) handlers.onEdgeTap(edge);
  }

  function onContextMenu(event: MouseEvent): void {
    const span = wordAt(event.target);
    if (!span) return;
    event.preventDefault();
    if (!longPressed) define(span);
  }

  const listeners = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', cancelPress],
    ['pointercancel', cancelPress],
    ['click', onClick],
    ['contextmenu', onContextMenu],
  ] as const;
  for (const [type, listener] of listeners) content.addEventListener(type, listener as EventListener);
  return () => {
    cancelPress();
    for (const [type, listener] of listeners) content.removeEventListener(type, listener as EventListener);
  };
}
