/**
 * Taps, long presses, right-clicks, link clicks and selecting drags on a
 * section's content, turned into word-level calls. The gestures, which
 * docs/phrase-selection-plan.md lists as one table:
 *
 * - tap or click: the word moves one level along;
 * - press held still for 500 ms, or right-click: the word's definition
 *   (a later "hold, then slide" chooser of levels starts from this hold);
 * - drag starting on a word, moving more than 10 px before the hold time is
 *   up: a finger or pen mostly along the line selects words (a phrase), mostly
 *   across the line scrolls; a mouse selects in any direction;
 * - Shift+click: extends an open word or phrase to the clicked word.
 */
import { blockOf } from '../text/blocks';

export interface WordGestureHandlers {
  /** Click or short touch on a word. */
  onTap(span: HTMLElement): void;
  /** Long press (any pointer) or right-click on a word, or in the gap beside one (see wordNear). */
  onDefine(span: HTMLElement): void;
  /**
   * Tap on no word and no link, in the outer 15 % of the visible width on that side, and not on a line of
   * text; in vertical text also a tap in the outer 8 % that is not on a word (see VERTICAL_EDGE_FRACTION).
   */
  onEdgeTap(edge: 'left' | 'right'): void;
  /** Click on a link inside the content; its default navigation is prevented. */
  onLink(href: string): void;
  /**
   * A drag across words (see classifyDrag): `from` is the word it started on,
   * `to` the word under the pointer now; called again each time `to` changes,
   * and once more with `done` when the pointer lifts.
   */
  onSelect?(from: HTMLElement, to: HTMLElement, done: boolean): void;
  /** The browser took a selecting drag over (pointercancel): the selection so far is dropped. */
  onSelectCancel?(): void;
  /** Shift+click on a word. Returns whether it was taken; if not, it counts as a click. */
  onExtend?(span: HTMLElement): boolean;
}

const LONG_PRESS_MS = 500;
const MOVE_TOLERANCE_PX = 10;

/** What a press that has moved is: still too short to tell, a selecting drag, or not ours (a finger scrolling). */
export type DragKind = 'undecided' | 'select' | 'scroll';

/**
 * Decide a moving press from how far it has moved (dx, dy) since it came
 * down. Under MOVE_TOLERANCE_PX it is undecided (a tap or a hold). A mouse
 * selects in any direction: it does not scroll by dragging. A finger or pen
 * selects only when it moves mostly along the line (sideways in horizontal
 * text, up or down in vertical text); a move mostly across the line is
 * scrolling, which the browser does (touch-action in book-words.css lets it
 * scroll only across the lines).
 */
export function classifyDrag(dx: number, dy: number, { vertical, pointer }: { vertical: boolean; pointer: string }): DragKind {
  if (Math.hypot(dx, dy) <= MOVE_TOLERANCE_PX) return 'undecided';
  if (pointer === 'mouse') return 'select';
  const along = Math.abs(vertical ? dy : dx);
  const across = Math.abs(vertical ? dx : dy);
  return along > across ? 'select' : 'scroll';
}
const EDGE_FRACTION = 0.15;
/**
 * Vertical columns run to the screen's edges, so the 15 % zones hold
 * almost no free margin; the outer 8 % pages even beside a column.
 */
const VERTICAL_EDGE_FRACTION = 0.08;
/**
 * How far outside a word's box a finger tap still counts for it. The gap
 * between two words is about 4 to 8 px: a tap within this distance of both
 * neighbours could be meant for either and changes neither.
 */
const TAP_TOLERANCE_PX = 3;

function wordAt(target: EventTarget | null): HTMLElement | null {
  return target instanceof Element ? target.closest<HTMLElement>('.hl-word') : null;
}

/**
 * Where to look for a word around a press that missed one, nearest first:
 * along the line (left and right), then across it (up and down, which is
 * along the line in vertical text). Up to 12 px away: in justified text the
 * gap between two words is about 8 px.
 */
const NEAR_STEPS = [2, 4, 6, 8, 10, 12];
const NEAR_OFFSETS = [
  ...NEAR_STEPS.flatMap((d) => [[-d, 0], [d, 0]] as const),
  ...NEAR_STEPS.flatMap((d) => [[0, -d], [0, d]] as const),
];

/**
 * The word span under a long press or right-click, or the nearest one when
 * it landed in the gap between words. A tap does not use this: a tap that
 * missed would change a word the reader did not touch.
 */
function wordNear(content: HTMLElement, target: EventTarget | null, x: number, y: number): HTMLElement | null {
  const hit = wordAt(target);
  if (hit) return hit;
  // The content's shadow root, or the document; it sees only its own tree's elements.
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return null;
  for (const [dx, dy] of NEAR_OFFSETS) {
    const element = root.elementFromPoint(x + dx, y + dy);
    const span = element && content.contains(element) ? wordAt(element) : null;
    if (span) return span;
  }
  return null;
}

function inBox(r: DOMRect, x: number, y: number, grow = 0): boolean {
  return x >= r.left - grow && x <= r.right + grow && y >= r.top - grow && y <= r.bottom + grow;
}

/**
 * Whether a finger that came down at (x, y) touched the word the browser
 * gave its click to. Touch adjustment moves a tap's click onto a word near
 * the finger; the pointerdown point is not moved. The tap counts when the
 * point is on one of the word's boxes (two when a line break cuts it), or
 * within TAP_TOLERANCE_PX of one and no other word is that close.
 */
function fingerOnWord(content: HTMLElement, span: HTMLElement, x: number, y: number): boolean {
  const rects = [...span.getClientRects()];
  // jsdom lays nothing out.
  if (rects.length === 0) return true;
  if (rects.some((r) => inBox(r, x, y))) return true;
  if (!rects.some((r) => inBox(r, x, y, TAP_TOLERANCE_PX))) return false;
  const root = content.getRootNode() as Document | ShadowRoot;
  if (typeof root.elementFromPoint !== 'function') return true;
  const d = TAP_TOLERANCE_PX;
  // Words are found by hit testing, which misses the last pixel or so of a word's box, so the
  // points looked at lie up to twice the tolerance away; a word found counts when its box is within it.
  for (const step of [d, 2 * d]) {
    for (const [dx, dy] of [[-step, 0], [step, 0], [0, -step], [0, step]] as const) {
      const element = root.elementFromPoint(x + dx, y + dy);
      const other = element && content.contains(element) ? wordAt(element) : null;
      if (other && other !== span && [...other.getClientRects()].some((r) => inBox(r, x, y, d))) return false;
    }
  }
  return true;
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

/**
 * Returns a function that removes the listeners. `visible` is the box of
 * the part of the page that shows the content (the scroller's); the edge
 * zones are measured on it where it is narrower than the content, as
 * vertical text is, being several screens wide.
 */
export function listenForWordGestures(
  content: HTMLElement,
  handlers: WordGestureHandlers,
  visible: () => DOMRect = () => content.getBoundingClientRect(),
): () => void {
  let press: { x: number; y: number; target: EventTarget | null; pointer: string; id: number; timer: ReturnType<typeof setTimeout> } | null = null;
  // A selecting drag under way: the word it started on, the word under the pointer, and whether a finger or pen makes it.
  let drag: { id: number; from: HTMLElement; to: HTMLElement; touch: boolean } | null = null;
  // Where the last finger came down, for the click that follows it (see fingerOnWord).
  let touchDown: { x: number; y: number } | null = null;
  // Set by a long press or a selecting drag until the next pointerdown: the
  // click and the touch contextmenu that follow it belong to the same gesture.
  let longPressed = false;

  function cancelPress(): void {
    if (press) clearTimeout(press.timer);
    press = null;
  }

  const isVertical = () => content.ownerDocument.defaultView?.getComputedStyle(content).writingMode?.startsWith('vertical') ?? false;

  /** The word under a point inside the content, or null. */
  function wordAtPoint(x: number, y: number): HTMLElement | null {
    const root = content.getRootNode() as Document | ShadowRoot;
    if (typeof root.elementFromPoint !== 'function') return null;
    const element = root.elementFromPoint(x, y);
    return element && content.contains(element) ? wordAt(element) : null;
  }

  /** A press that has moved past the tolerance: a drag starting on a word along the line selects; anything else is left alone. */
  function startDrag(event: PointerEvent): void {
    const started = press!;
    cancelPress();
    if (!handlers.onSelect) return;
    const kind = classifyDrag(event.clientX - started.x, event.clientY - started.y, { vertical: isVertical(), pointer: started.pointer });
    if (kind !== 'select') return;
    const from = wordNear(content, started.target, started.x, started.y);
    if (!from) return;
    drag = { id: started.id, from, to: from, touch: started.pointer !== 'mouse' };
    // A mouse leaving the content keeps sending its moves here; a finger does so by itself.
    if (started.pointer === 'mouse') {
      try {
        content.setPointerCapture?.(started.id);
      } catch {
        // The pointer is already gone.
      }
    }
    handlers.onSelect(from, from, false);
    moveDrag(event);
  }

  function moveDrag(event: PointerEvent): void {
    if (!drag) return;
    // In the gap between two words the selection stays where it was.
    const span = wordAtPoint(event.clientX, event.clientY);
    if (!span || span === drag.to) return;
    drag.to = span;
    handlers.onSelect?.(drag.from, span, false);
  }

  function endDrag(event: PointerEvent): void {
    if (!drag || drag.id !== event.pointerId) return;
    const { from, to } = drag;
    drag = null;
    longPressed = true;
    if (event.type === 'pointercancel') handlers.onSelectCancel?.();
    else handlers.onSelect?.(from, to, true);
  }

  function define(span: HTMLElement): void {
    cancelPress();
    longPressed = true;
    handlers.onDefine(span);
  }

  function onPointerDown(event: PointerEvent): void {
    cancelPress();
    // A second finger (a pinch) ends a selection under way.
    if (drag) handlers.onSelectCancel?.();
    drag = null;
    longPressed = false;
    if (event.button !== 0) return;
    const { target, clientX: x, clientY: y } = event;
    touchDown = event.pointerType === 'touch' ? { x, y } : null;
    // The word is looked for when the press has lasted, so a tap costs nothing.
    const timer = setTimeout(() => {
      const span = wordNear(content, target, x, y);
      if (span) define(span);
      else cancelPress();
    }, LONG_PRESS_MS);
    // Shift+click extends a selection; it never starts a drag of its own.
    press = { x, y, target, pointer: event.shiftKey ? '' : event.pointerType || 'mouse', id: event.pointerId, timer };
  }

  function onPointerMove(event: PointerEvent): void {
    if (drag) {
      if (drag.id === event.pointerId) moveDrag(event);
      return;
    }
    if (press && press.id === event.pointerId && classifyDrag(event.clientX - press.x, event.clientY - press.y, { vertical: false, pointer: 'mouse' }) !== 'undecided') {
      if (press.pointer) startDrag(event);
      else cancelPress();
    }
  }

  function onPointerEnd(event: PointerEvent): void {
    cancelPress();
    endDrag(event);
  }

  /**
   * While a finger selects, the page must not scroll: the finger may go down
   * to the next line, which touch-action (book-words.css) leaves to the
   * browser's scrolling. Chrome keeps a pan it did not start at the first
   * move from starting later; Safari starts one as soon as the finger moves
   * across the lines. Only a cancelled touchmove stops it there (pointer
   * events cannot), so every touchmove of a selecting drag is cancelled. The
   * pointermove of the same movement comes first, so the move that starts
   * the drag is cancelled too.
   */
  function onTouchMove(event: TouchEvent): void {
    if (drag?.touch && event.cancelable) event.preventDefault();
  }

  function onClick(event: MouseEvent): void {
    if (longPressed) {
      event.preventDefault();
      return;
    }
    const extended = event.shiftKey ? wordAt(event.target) : null;
    if (extended && handlers.onExtend?.(extended)) {
      event.preventDefault();
      return;
    }
    const link = event.target instanceof Element ? event.target.closest('a[href]') : null;
    if (link) {
      event.preventDefault();
      handlers.onLink(link.getAttribute('href') ?? '');
      return;
    }
    const down = touchDown;
    touchDown = null;
    // A finger tap is placed where the finger came down, not where the browser moved its click.
    const [x, y] = down ? [down.x, down.y] : [event.clientX, event.clientY];
    const span = wordAt(event.target);
    if (span && (!down || fingerOnWord(content, span, x, y))) {
      handlers.onTap(span);
      return;
    }
    const box = content.getBoundingClientRect();
    // A box of no width is not laid out (jsdom): the content's box stands for it.
    const shown = visible();
    const view = shown.width > 0 ? shown : box;
    const left = Math.max(box.left, view.left);
    const width = Math.min(box.right, view.right) - left;
    const at = (x - left) / width;
    const edge = at < EDGE_FRACTION ? 'left' : at > 1 - EDGE_FRACTION ? 'right' : null;
    if (!edge) return;
    // A tap on a word was taken above. In vertical text the outer 8 % pages beside a column too; elsewhere a tap next to text does not page.
    const outer = at < VERTICAL_EDGE_FRACTION || at > 1 - VERTICAL_EDGE_FRACTION;
    const vertical = content.ownerDocument.defaultView?.getComputedStyle(content).writingMode?.startsWith('vertical') ?? false;
    if ((vertical && outer) || !nearText(event.target, x, y)) handlers.onEdgeTap(edge);
  }

  function onContextMenu(event: MouseEvent): void {
    const span = wordNear(content, event.target, event.clientX, event.clientY);
    if (!span) return;
    event.preventDefault();
    if (!longPressed) define(span);
  }

  const listeners = [
    ['pointerdown', onPointerDown],
    ['pointermove', onPointerMove],
    ['pointerup', onPointerEnd],
    ['pointercancel', onPointerEnd],
    ['click', onClick],
    ['contextmenu', onContextMenu],
  ] as const;
  for (const [type, listener] of listeners) content.addEventListener(type, listener as EventListener);
  // Not passive: it cancels the touch's scrolling (see onTouchMove).
  content.addEventListener('touchmove', onTouchMove, { passive: false });
  return () => {
    cancelPress();
    drag = null;
    for (const [type, listener] of listeners) content.removeEventListener(type, listener as EventListener);
    content.removeEventListener('touchmove', onTouchMove);
  };
}
