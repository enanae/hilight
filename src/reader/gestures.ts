/**
 * Taps, long presses, right-clicks and link clicks on a section's content,
 * turned into word-level calls.
 */

export interface WordGestureHandlers {
  /** Click or short touch on a word. */
  onTap(span: HTMLElement): void;
  /** Long press (any pointer) or right-click on a word. */
  onDefine(span: HTMLElement): void;
  /** Tap on no word and no link, in the outer 15 % of the content's width on that side. */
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
    if (x < EDGE_FRACTION) handlers.onEdgeTap('left');
    else if (x > 1 - EDGE_FRACTION) handlers.onEdgeTap('right');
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
